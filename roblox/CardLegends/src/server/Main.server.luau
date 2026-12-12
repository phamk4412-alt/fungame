--!nocheck
--[[
	Main (Server) — điểm khởi động phía máy chủ của Card Legends.
	Tạo RemoteEvent, khởi động DataService + DuelService, dựng bản đồ nếu thiếu,
	nối NPC (ProximityPrompt) và bục thách đấu PvP.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")

local Shared = ReplicatedStorage:WaitForChild("CardLegends")
local CardData = require(Shared.CardData)
local Config = require(Shared.Config)
local Engine = require(Shared.DuelEngine)

local DataService = require(script.Parent.DataService)
local DuelService = require(script.Parent.DuelService)
local DuelAI = require(script.Parent.DuelAI)
local WorldBuilder = require(script.Parent.WorldBuilder)

-- ===== Remotes =====
local remotesFolder = ReplicatedStorage:FindFirstChild("CardLegendsRemotes") or Instance.new("Folder")
remotesFolder.Name = "CardLegendsRemotes"
local Remotes = {}
for _, name in ipairs({ "DuelAction", "DuelUpdate", "DuelEnd", "Notify", "ProfileUpdate", "Dialogue", "DialogueChoice" }) do
	local r = remotesFolder:FindFirstChild(name) or Instance.new("RemoteEvent")
	r.Name = name
	r.Parent = remotesFolder
	Remotes[name] = r
end
local Request = remotesFolder:FindFirstChild("Request") or Instance.new("RemoteFunction")
Request.Name = "Request"
Request.Parent = remotesFolder
remotesFolder.Parent = ReplicatedStorage

-- ===== Bản đồ =====
local world = workspace:FindFirstChild("CardLegendsWorld")
if not world then
	world = WorldBuilder.build(workspace, {
		Instance = Instance, Vector3 = Vector3, CFrame = CFrame, Color3 = Color3, Enum = Enum, UDim2 = UDim2,
		ColorSequence = ColorSequence, NumberSequence = NumberSequence, NumberRange = NumberRange,
		Vector2 = Vector2, NumberSequenceKeypoint = NumberSequenceKeypoint,
	}, Lighting)
end
-- Địa hình thật (cỏ lay theo gió, hồ nước, đồi, mây động) chỉ tạo được khi game chạy
WorldBuilder.buildTerrain(world, workspace.Terrain)

-- ===== Dịch vụ =====
DataService.init({ Config = Config, CardData = CardData, Engine = Engine, Remotes = Remotes })
DuelService.init({
	Config = Config, CardData = CardData, Engine = Engine, DuelAI = DuelAI, DataService = DataService, Remotes = Remotes,
})

-- ===== Yêu cầu từ client (deck, gói thẻ) =====
local lastRequest = {}
Request.OnServerInvoke = function(player, kind, payload)
	local now = os.clock()
	if lastRequest[player] and now - lastRequest[player] < 0.3 then
		return { ok = false, err = "Thao tác quá nhanh." }
	end
	lastRequest[player] = now
	if kind == "SaveDeck" then
		if DuelService.isDueling(player) then
			return { ok = false, err = "Không sửa deck khi đang đấu." }
		end
		local ok, err = DataService.setDeck(player, payload)
		return { ok = ok, err = err }
	elseif kind == "OpenPack" then
		local ok, result = DataService.openPack(player)
		if ok then
			return { ok = true, cards = result }
		end
		return { ok = false, err = result }
	elseif kind == "Profile" then
		DataService.push(player)
		return { ok = true }
	end
	return { ok = false, err = "Yêu cầu không hợp lệ." }
end
Players.PlayerRemoving:Connect(function(player)
	lastRequest[player] = nil
end)

-- ===== NPC =====
local npcs = world:WaitForChild("NPCs")
local elder = npcs:WaitForChild("NPC_Elder")
local champion = npcs:WaitForChild("NPC_Champion")

local function near(player, model, dist)
	local char = player.Character
	local root = char and char:FindFirstChild("HumanoidRootPart")
	return root and (root.Position - model.PrimaryPart.Position).Magnitude <= dist
end

local RULES = {
	"Mỗi bên có " .. Config.Duel.StartingLP .. " LP và deck " .. Config.Duel.DeckSize .. "–" .. Config.Duel.DeckMax .. " lá. Ai làm LP đối thủ về 0, hoặc đối thủ hết bài để rút, là thắng.",
	"Đầu lượt bạn rút 1 lá. Trong Pha Chính, bạn được triệu hồi 1 quái vật ở thế Công, hoặc úp nó mặt xuống ở thế Thủ.",
	"Quái vật cấp " .. Config.Duel.TributeLevel .. "–" .. (Config.Duel.Tribute2Level - 1) .. " cần hiến tế 1 quái vật, cấp " .. Config.Duel.Tribute2Level .. " trở lên cần hiến tế 2.",
	"Quái vật úp có thể lật lên ở lượt sau (kích hoạt hiệu ứng LẬT). Bị tấn công thì nó cũng tự lật.",
	"Thẻ Phép và Trang bị dùng ngay từ tay; Phép Duy trì nằm lại trên sân. Thẻ Bẫy phải úp xuống trước, sang lượt sau mới tự bật khi đối thủ tấn công hoặc triệu hồi.",
	"Pha Chiến Đấu: Công đánh Công, bên ATK thấp bị tiêu diệt và mất phần chênh lệch. Đánh vào thế Thủ thì không ai mất LP, trừ khi DEF cao hơn ATK của bạn hoặc quái vật có Xuyên giáp.",
	"Người đi trước không được tấn công ở lượt đầu tiên. Mỗi lượt có " .. Config.Duel.TurnTimeLimit .. " giây.",
}

local function elderTalk(player)
	local d = DataService.get(player)
	if not d then
		return
	end
	local q = d.QuestProgress.FirstWin
	local lines
	if q == nil then
		d.QuestProgress.FirstWin = "active"
		DataService.push(player)
		lines = {
			"A, Triệu Hồi Sư mới thức tỉnh! Ta là Lam, trưởng làng Khởi Nguyên.",
			"Từ ngày Đại Phân Liệt, linh hồn quái vật bị phong ấn trong những lá bài cổ. Ta đã trao cho con một bộ bài 40 lá.",
			"Ta nghe nói con còn giữ một lá bài không thư viện nào ghi chép... Chuyện đó để sau.",
			"Nhiệm vụ đầu tiên: đi theo con đường lát đá về phía bắc tới Đấu Trường và thắng Đấu Sĩ Kha. Thưởng " .. Config.Quests.FirstWin.RewardGold .. " vàng!",
		}
	elseif q == "active" then
		lines = {
			"Đấu Trường ở cuối con đường phía bắc. Thắng 1 trận ở đó rồi quay lại gặp ta.",
			"Nếu chưa vững luật, cứ đấu tập với ta trước.",
		}
	elseif q == "done" then
		d.QuestProgress.FirstWin = "claimed"
		DataService.addGold(player, Config.Quests.FirstWin.RewardGold)
		DataService.addExp(player, Config.Quests.FirstWin.RewardExp)
		DataService.push(player)
		lines = {
			"Ta đã nghe tiếng reo hò từ Đấu Trường. Làm tốt lắm!",
			"Đây là phần thưởng: " .. Config.Quests.FirstWin.RewardGold .. " vàng và " .. Config.Quests.FirstWin.RewardExp .. " kinh nghiệm. Dùng vàng mở gói thẻ trong mục Bộ Sưu Tập nhé.",
		}
		Remotes.Notify:FireClient(player, "+" .. Config.Quests.FirstWin.RewardGold .. " vàng (nhiệm vụ)", "reward")
	else
		lines = { "Thế giới còn rộng lắm. Khi các vùng đất mới mở ra, ta sẽ báo cho con." }
	end
	Remotes.Dialogue:FireClient(player, {
		npc = "Trưởng Làng Lam",
		lines = lines,
		options = {
			{ id = "rules", text = "Dạy con luật đấu bài" },
			{ id = "tutorial", text = "Đấu tập với trưởng làng" },
			{ id = "close", text = "Tạm biệt" },
		},
	})
end

local function championTalk(player)
	local d = DataService.get(player)
	local wins = d and d.Statistics.Wins or 0
	Remotes.Dialogue:FireClient(player, {
		npc = "Đấu Sĩ Kha",
		lines = {
			wins == 0 and "Tân binh à? Đấu Trường này không dành cho kẻ run tay." or "Lại là ngươi. Lần này ta sẽ không nương tay.",
			"Thắng ta, ngươi nhận " .. Config.Opponents.Arena.Rewards.Win.Gold .. " vàng và 1 thẻ bài ngẫu nhiên.",
		},
		options = {
			{ id = "arena", text = "Thách đấu!" },
			{ id = "close", text = "Để sau" },
		},
	})
end

elder.PrimaryPart:WaitForChild("Prompt").Triggered:Connect(function(player)
	if not DuelService.isDueling(player) then
		elderTalk(player)
	end
end)
champion.PrimaryPart:WaitForChild("Prompt").Triggered:Connect(function(player)
	if not DuelService.isDueling(player) then
		championTalk(player)
	end
end)

Remotes.DialogueChoice.OnServerEvent:Connect(function(player, choice)
	if type(choice) ~= "string" or DuelService.isDueling(player) then
		return
	end
	if choice == "rules" and near(player, elder, 20) then
		Remotes.Dialogue:FireClient(player, {
			npc = "Trưởng Làng Lam",
			lines = RULES,
			options = {
				{ id = "tutorial", text = "Đấu tập với trưởng làng" },
				{ id = "close", text = "Con hiểu rồi" },
			},
		})
	elseif choice == "tutorial" and near(player, elder, 20) then
		DuelService.startAI(player, "Tutorial")
	elseif choice == "arena" and near(player, champion, 20) then
		DuelService.startAI(player, "Arena")
	end
end)

-- ===== Bục thách đấu PvP =====
local pads = world:WaitForChild("DuelPads")
local padA, padB = pads:WaitForChild("PadA"), pads:WaitForChild("PadB")

-- Người vừa đấu xong phải bước khỏi bục rồi mới được ghép trận tiếp (tránh đấu lại liên tục)
local mustLeavePad = {}

local function isOn(player, pad)
	local char = player.Character
	local root = char and char:FindFirstChild("HumanoidRootPart")
	if not root then
		return false
	end
	local off = root.Position - pad.Position
	return Vector3.new(off.X, 0, off.Z).Magnitude < 3.4 and math.abs(off.Y) < 6
end

local function playerOnPad(pad)
	for _, player in ipairs(Players:GetPlayers()) do
		if not DuelService.isDueling(player) and not mustLeavePad[player] and isOn(player, pad) then
			return player
		end
	end
	return nil
end

task.spawn(function()
	local readySince = nil
	while true do
		task.wait(0.5)
		for player in pairs(mustLeavePad) do
			if not player.Parent or (not DuelService.isDueling(player) and not isOn(player, padA) and not isOn(player, padB)) then
				mustLeavePad[player] = nil
			end
		end
		local a, b = playerOnPad(padA), playerOnPad(padB)
		if a and b and a ~= b then
			if not readySince then
				readySince = os.clock()
				Remotes.Notify:FireClient(a, "Đối thủ đã vào bục. Trận đấu bắt đầu sau 2 giây...", "info")
				Remotes.Notify:FireClient(b, "Đối thủ đã vào bục. Trận đấu bắt đầu sau 2 giây...", "info")
			elseif os.clock() - readySince >= 2 then
				readySince = nil
				mustLeavePad[a], mustLeavePad[b] = true, true
				DuelService.startPvP(a, b)
			end
		else
			readySince = nil
		end
	end
end)

print("[CardLegends] Máy chủ sẵn sàng — " .. #CardData.List .. " thẻ bài.")
