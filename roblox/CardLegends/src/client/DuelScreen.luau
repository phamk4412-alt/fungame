--!nocheck
--[[
	DuelScreen — màn hình đấu bài.
	Chỉ HIỂN THỊ bản view máy chủ gửi về và GỬI ý định thao tác lên máy chủ.
	Client không tự tính sát thương, không tự đổi LP, không tự rút bài.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("CardLegends")
local CardData = require(Shared:WaitForChild("CardData"))
local Config = require(Shared:WaitForChild("Config"))
local UI = require(script.Parent.UI)
local CardView = require(script.Parent.CardView)
local Board3D = require(script.Parent.Board3D)

local DuelScreen = {}
DuelScreen.__index = DuelScreen

local C = UI.Colors
local FIELD = Vector2.new(96, 134)
local SPELL = Vector2.new(70, 98)
local HAND = Vector2.new(96, 134)

local PHASE_NAMES = {
	Draw = "Rút bài", Standby = "Chuẩn bị", Main1 = "Pha Chính 1", Battle = "Pha Chiến Đấu",
	Main2 = "Pha Chính 2", End = "Kết thúc", Over = "Hết trận",
}

local REASONS = {
	LP = "LP về 0", DECK_OUT = "Hết bài để rút", SURRENDER = "Đầu hàng", LEFT = "Đối thủ rời trận",
}

function DuelScreen.new(gui, remotes)
	local self = setmetatable({}, DuelScreen)
	self.remotes = remotes
	self.view = nil
	self.sel = nil -- { kind = "hand", uid } | { kind = "attacker", slot }
	self.pending = nil -- { type, uid, position, need = "tribute"|"oppMonster"|"myMonster" }

	self.root = UI.new("Frame", {
		Name = "Duel",
		Size = UDim2.fromScale(1, 1),
		BackgroundColor3 = Color3.fromRGB(0, 0, 0),
		BackgroundTransparency = 1, -- bàn đấu 3D nằm phía sau giao diện
		Visible = false,
		ZIndex = 10,
		Parent = gui,
	}, {
		-- tối nhẹ hai mép trái/phải để bảng thông tin dễ đọc
		UI.new("UIGradient", {
			Transparency = NumberSequence.new({
				NumberSequenceKeypoint.new(0, 0.35),
				NumberSequenceKeypoint.new(0.22, 1),
				NumberSequenceKeypoint.new(0.78, 1),
				NumberSequenceKeypoint.new(1, 0.35),
			}),
		}),
	})
	self.root.BackgroundTransparency = 0
	local cv = UI.canvas(self.root, "Canvas", 11)
	self.canvas = cv

	-- Sân (nền)
	-- Bàn đấu 3D trên sàn Đấu Trường (Board3D). Bấm vào ô trên bàn = bấm ô trên sân.
	self.board = Board3D.new(function(isMe, kind, slot)
		local v = self.view
		if not v then
			return
		end
		local side = isMe and v.me or v.opp
		if kind == "monsters" then
			self:onMonsterClick(isMe, slot, side.monsters[slot])
		else
			local sp = side.spells[slot]
			local p = self.pending
			if p and p.need == "oppSpell" and not isMe and sp and v.yourTurn then
				self:send({ type = "Activate", uid = p.uid, target = slot })
				return
			end
			if sp and sp.faceUp then
				self:showDetail(sp.id, "Phép Duy trì đang có hiệu lực.")
			elseif sp and not sp.hidden then
				self:showDetail(sp.id, sp.ready and "Bẫy đã úp — sẽ tự bật khi đúng điều kiện." or "Bẫy vừa úp — từ lượt sau mới bật được.")
			elseif sp then
				self:showDetail(nil, "Lá bài úp của đối thủ.")
			end
		end
	end)

	-- Thông tin 2 bên
	local function infoPanel(y, isMe)
		local f = UI.new("Frame", {
			Position = UDim2.fromOffset(12, y), Size = UDim2.fromOffset(244, 92),
			BackgroundColor3 = C.Panel, Parent = cv,
		}, { UI.corner(12), UI.stroke(isMe and C.Accent or C.Bad, 2, 0.3), UI.padding(8) })
		local name = UI.label({ Size = UDim2.new(1, 0, 0, 22), Font = Enum.Font.GothamBold, TextSize = 18, Parent = f })
		local lpBg = UI.new("Frame", {
			Position = UDim2.fromOffset(0, 26), Size = UDim2.new(1, 0, 0, 22), BackgroundColor3 = Color3.fromRGB(15, 15, 25), Parent = f,
		}, { UI.corner(6) })
		local lpFill = UI.new("Frame", {
			Size = UDim2.fromScale(1, 1), BackgroundColor3 = isMe and C.Good or C.Bad, Parent = lpBg,
		}, { UI.corner(6) })
		local lpText = UI.label({
			Size = UDim2.fromScale(1, 1), Font = Enum.Font.GothamBlack, TextSize = 17, ZIndex = 2,
			TextXAlignment = Enum.TextXAlignment.Center, Parent = lpBg,
		})
		local stats = UI.label({ Position = UDim2.fromOffset(0, 52), Size = UDim2.new(1, -64, 0, 20), TextSize = 14, TextColor3 = C.Muted, Parent = f })
		UI.button({
			Position = UDim2.new(1, -60, 0, 50), Size = UDim2.fromOffset(60, 24), Text = "💀 Mộ", TextSize = 13,
			BackgroundColor3 = C.Button2, Parent = f,
		}, function()
			self:showGrave(isMe)
		end)
		return { name = name, lpFill = lpFill, lpText = lpText, stats = stats, frame = f, lastLP = nil }
	end
	self.oppInfo = infoPanel(70, false)
	self.meInfo = infoPanel(338, true)

	-- Tay bài đối thủ (mặt sau)
	self.oppHand = UI.new("Frame", {
		Position = UDim2.fromOffset(268, 6), Size = UDim2.fromOffset(732, 58), BackgroundTransparency = 1, Parent = cv,
	}, {
		UI.new("UIListLayout", {
			FillDirection = Enum.FillDirection.Horizontal, HorizontalAlignment = Enum.HorizontalAlignment.Center,
			Padding = UDim.new(0, 4),
		}),
	})

	-- Ô trên sân
	local function zoneRow(y, isMe)
		local monsters, spells = {}, {}
		for i = 1, Config.Duel.MonsterSlots do
			monsters[i] = UI.new("Frame", {
				Position = UDim2.fromOffset(290 + (i - 1) * 108, y), Size = UDim2.fromOffset(FIELD.X, FIELD.Y),
				BackgroundTransparency = 1, Visible = false, Parent = cv,
			})
		end
		for i = 1, Config.Duel.SpellSlots do
			spells[i] = UI.new("Frame", {
				Position = UDim2.fromOffset(640 + (i - 1) * 80, y + (isMe and FIELD.Y - SPELL.Y or 0)), Size = UDim2.fromOffset(SPELL.X, SPELL.Y),
				BackgroundTransparency = 1, Visible = false, Parent = cv,
			})
		end
		local pile = UI.label({
			Position = UDim2.fromOffset(12, isMe and 434 or 166), Size = UDim2.fromOffset(244, 20),
			TextSize = 13, TextColor3 = C.Muted, TextXAlignment = Enum.TextXAlignment.Left, Parent = cv,
		})
		return { monsters = monsters, spells = spells, pile = pile }
	end
	self.oppZone = zoneRow(80, false)
	self.meZone = zoneRow(288, true)

	-- Thanh pha ở giữa
	local bar = UI.new("Frame", {
		Position = UDim2.fromOffset(290, 66), Size = UDim2.fromOffset(700, 58), BackgroundTransparency = 1, Parent = cv,
	}, {
		UI.new("UIGradient", { Transparency = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.15, 0.3), NumberSequenceKeypoint.new(0.85, 0.3), NumberSequenceKeypoint.new(1, 1),
		}) }),
		UI.padding(4),
	})
	bar.BackgroundTransparency = 0
	bar.BackgroundColor3 = Color3.fromRGB(10, 10, 12)
	self.phaseLabel = UI.label({
		Position = UDim2.fromOffset(90, 0), Size = UDim2.new(0.5, 0, 0, 30), Font = Enum.Font.Merriweather, TextSize = 24, Parent = bar,
	})
	self.timerLabel = UI.label({
		Position = UDim2.new(0.5, 0, 0, 0), Size = UDim2.new(0.5, -90, 0, 30), Font = Enum.Font.GothamBold, TextSize = 20,
		TextXAlignment = Enum.TextXAlignment.Right, Parent = bar,
	})
	self.hintLabel = UI.label({
		Position = UDim2.fromOffset(90, 30), Size = UDim2.new(1, -180, 0, 24), TextSize = 16, TextColor3 = C.Gold, Parent = bar,
	})

	-- Nhật ký trận
	local logFrame = UI.new("Frame", {
		Position = UDim2.fromOffset(12, 190), Size = UDim2.fromOffset(244, 140), BackgroundColor3 = C.Panel, BackgroundTransparency = 0.25, Parent = cv,
	}, { UI.corner(10), UI.padding(8) })
	self.logLabel = UI.label({
		Size = UDim2.fromScale(1, 1), TextSize = 13, TextYAlignment = Enum.TextYAlignment.Bottom, TextColor3 = Color3.fromRGB(210, 215, 235),
		Parent = logFrame,
	})

	-- Chi tiết lá bài + nút thao tác (bên phải)
	local detail = UI.new("Frame", {
		Name = "Detail", Position = UDim2.fromOffset(1012, 70), Size = UDim2.fromOffset(256, 470), BackgroundColor3 = C.Panel, Parent = cv,
	}, { UI.corner(12), UI.padding(10) })
	self.detail = detail
	self.detailCard = UI.new("Frame", { Position = UDim2.fromOffset(58, 0), Size = UDim2.fromOffset(120, 168), BackgroundTransparency = 1, Parent = detail })
	self.detailText = UI.label({
		Position = UDim2.fromOffset(0, 174), Size = UDim2.new(1, 0, 0, 96), TextSize = 14, TextYAlignment = Enum.TextYAlignment.Top, Parent = detail,
	})
	self.actions = UI.new("Frame", {
		Name = "Actions", Position = UDim2.fromOffset(0, 274), Size = UDim2.new(1, 0, 0, 176), BackgroundTransparency = 1, Parent = detail,
	}, { UI.new("UIListLayout", { Padding = UDim.new(0, 6) }) })

	-- Tay bài của mình
	self.hand = UI.new("ScrollingFrame", {
		Position = UDim2.fromOffset(268, 556), Size = UDim2.fromOffset(732, 160), BackgroundTransparency = 1,
		ScrollBarThickness = 6, ScrollingDirection = Enum.ScrollingDirection.X, CanvasSize = UDim2.new(),
		AutomaticCanvasSize = Enum.AutomaticSize.X, Parent = cv,
	}, {
		UI.new("UIListLayout", {
			FillDirection = Enum.FillDirection.Horizontal, HorizontalAlignment = Enum.HorizontalAlignment.Center,
			VerticalAlignment = Enum.VerticalAlignment.Center, Padding = UDim.new(0, 8),
		}),
	})

	-- Nút pha
	local phaseBar = UI.new("Frame", {
		Position = UDim2.fromOffset(1012, 552), Size = UDim2.fromOffset(256, 80), BackgroundTransparency = 1, Parent = cv,
	}, {
		UI.new("UIListLayout", {
			FillDirection = Enum.FillDirection.Horizontal, HorizontalAlignment = Enum.HorizontalAlignment.Center, Padding = UDim.new(0, 8),
		}),
	})
	local function phaseBtn(text, color, fn)
		return UI.button({ Size = UDim2.fromOffset(124, 54), Text = text, TextSize = 15, BackgroundColor3 = color, Parent = phaseBar }, fn)
	end
	self.btnBattle = phaseBtn("⚔ Chiến Đấu", Color3.fromRGB(128, 52, 40), function()
		self:send({ type = "ToBattle" })
	end)
	self.btnMain2 = phaseBtn("Pha Chính 2", C.Button2, function()
		self:send({ type = "ToMain2" })
	end)
	self.btnEnd = phaseBtn("Kết thúc lượt ▶", C.Button, function()
		self:send({ type = "EndTurn" })
	end)
	self.btnSurrender = UI.button({
		Position = UDim2.fromOffset(1012, 640), Size = UDim2.fromOffset(120, 40), Text = "Đầu hàng", TextSize = 15,
		BackgroundColor3 = Color3.fromRGB(90, 50, 55), Parent = cv,
	}, function()
		self:confirmSurrender()
	end)

	-- Lớp kết quả
	self.result = UI.new("Frame", {
		Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0.35,
		Visible = false, ZIndex = 50, Parent = self.root,
	})

	-- Đồng hồ lượt
	task.spawn(function()
		while true do
			task.wait(0.25)
			self:updateTimer()
		end
	end)
	return self
end

function DuelScreen:isOpen()
	return self.root.Visible
end

function DuelScreen:send(action)
	self.pending = nil
	self.sel = nil
	self.remotes.DuelAction:FireServer(action)
end

function DuelScreen:confirmSurrender()
	if self.surrenderArmed then
		self.surrenderArmed = false
		self:send({ type = "Surrender" })
	else
		self.surrenderArmed = true
		self.btnSurrender.Text = "Bấm lần nữa!"
		task.delay(2.5, function()
			self.surrenderArmed = false
			self.btnSurrender.Text = "Đầu hàng"
		end)
	end
end

function DuelScreen:updateTimer()
	local v = self.view
	if not v or not v.turnEndsAt or v.winner then
		self.timerLabel.Text = ""
		return
	end
	local left = math.max(0, math.floor(v.turnEndsAt - workspace:GetServerTimeNow()))
	self.timerLabel.Text = "⏱ " .. left .. "s"
	self.timerLabel.TextColor3 = left <= 10 and C.Bad or C.Text
end

local function clear(frame)
	for _, c in ipairs(frame:GetChildren()) do
		if c:IsA("GuiObject") then
			c:Destroy()
		end
	end
end

local function place(container, gui)
	gui.Position = UDim2.fromOffset(0, 0)
	gui.Size = UDim2.fromScale(1, 1)
	gui.Parent = container
	return gui
end

function DuelScreen:highlight(gui, color)
	local st = UI.stroke(color or C.Gold, 4)
	st.Name = "Highlight"
	st.Parent = gui
end

-- ===== Vẽ lại toàn bộ theo view máy chủ =====
function DuelScreen:update(view)
	local first = not self.root.Visible
	self.view = view
	self.root.Visible = true
	if first then
		self.result.Visible = false
		self.sel, self.pending = nil, nil
	end
	if not view.yourTurn then
		self.sel, self.pending = nil, nil
	end
	-- bàn 3D diễn hiệu ứng trước; LP chỉ đổi đúng lúc đòn đánh trúng
	local lpDelay = self:renderZones() or 0
	self:renderInfo(self.oppInfo, view.opp, lpDelay)
	self:renderInfo(self.meInfo, view.me, lpDelay)
	self:renderHand()
	self:renderPhase()
	self:renderDetail()
	self.logLabel.Text = table.concat(view.log, "\n")
end

function DuelScreen:renderInfo(info, side, delay)
	info.name.Text = side.name
	local lp = side.lp
	info.token = (info.token or 0) + 1
	local token = info.token
	local function apply()
		if info.token ~= token then
			return
		end
		local from = info.shownLP or lp
		info.lpFill:TweenSize(UDim2.fromScale(math.clamp(lp / Config.Duel.StartingLP, 0, 1), 1), Enum.EasingDirection.Out, Enum.EasingStyle.Quad, 0.6, true)
		if from ~= lp then
			local flash = lp < from and C.Bad or C.Good
			info.frame.BackgroundColor3 = flash
			TweenService:Create(info.frame, TweenInfo.new(0.6), { BackgroundColor3 = C.Panel }):Play()
			-- số LP chạy dần, khung rung nhẹ
			local nv = Instance.new("NumberValue")
			nv.Value = from
			nv.Changed:Connect(function(v)
				if info.token == token then
					info.lpText.Text = "LP " .. math.floor(v + 0.5)
				end
			end)
			local tw = TweenService:Create(nv, TweenInfo.new(0.7, Enum.EasingStyle.Quad), { Value = lp })
			tw.Completed:Connect(function()
				nv:Destroy()
				if info.token == token then
					info.lpText.Text = "LP " .. lp
				end
			end)
			tw:Play()
			if lp < from then
				info.basePos = info.basePos or info.frame.Position
				local p0 = info.basePos
				for i = 1, 6 do
					task.delay(i * 0.04, function()
						info.frame.Position = i == 6 and p0 or p0 + UDim2.fromOffset(math.random(-6, 6), math.random(-4, 4))
					end)
				end
			end
		else
			info.lpText.Text = "LP " .. lp
		end
		info.shownLP = lp
	end
	if delay and delay > 0 and info.shownLP and info.shownLP ~= lp then
		task.delay(delay, apply)
	else
		apply()
	end
	info.lastLP = lp
	info.stats.Text = ("Tay %d · Deck %d · Mộ %d"):format(side.handCount, side.deckCount, side.graveCount)
end

function DuelScreen:renderZones()
	local v = self.view
	local hl = { me = { monsters = {}, spells = {} }, opp = { monsters = {}, spells = {} } }
	for i, m in ipairs(v.me.monsters) do
		if self.sel and self.sel.kind == "attacker" and self.sel.slot == i then
			hl.me.monsters[i] = C.Bad
		elseif self.sel and self.sel.kind == "mine" and self.sel.slot == i then
			hl.me.monsters[i] = C.Gold
		elseif self.pending and self.pending.need == "tribute" and m then
			hl.me.monsters[i] = self.pending.chosen[i] and C.Bad or C.Gold
		elseif self.pending and self.pending.need == "myMonster" and m and not m.faceDown then
			hl.me.monsters[i] = C.Gold
		end
	end
	for i, m in ipairs(v.opp.monsters) do
		if m and ((self.pending and self.pending.need == "oppMonster" and not m.hidden) or (self.sel and self.sel.kind == "attacker")) then
			hl.opp.monsters[i] = C.Bad
		end
	end
	for i, sp in ipairs(v.opp.spells) do
		if sp and self.pending and self.pending.need == "oppSpell" then
			hl.opp.spells[i] = C.Bad
		end
	end
	local lpDelay = self.board:render(v, hl)
	for _, pair in ipairs({ { v.opp, self.oppZone }, { v.me, self.meZone } }) do
		local side, zone = pair[1], pair[2]
		local top = side.graveTop and CardData.get(side.graveTop)
		zone.pile.Text = ("📚 Deck %d   💀 Mộ %d%s"):format(side.deckCount, side.graveCount, top and (" (" .. top.Name .. ")") or "")
	end
	-- tay bài đối thủ
	clear(self.oppHand)
	for _ = 1, v.opp.handCount do
		CardView.back(Vector2.new(38, 54)).Parent = self.oppHand
	end
	return lpDelay
end

function DuelScreen:renderHand()
	clear(self.hand)
	for _, h in ipairs(self.view.me.hand) do
		local gui = CardView.create(h.id, { size = HAND })
		if self.sel and self.sel.kind == "hand" and self.sel.uid == h.uid then
			self:highlight(gui, C.Accent)
		end
		gui.Parent = self.hand
		gui.Activated:Connect(function()
			if not self.view.yourTurn then
				self:showDetail(h.id, "Chưa tới lượt của bạn.")
				return
			end
			self.pending = nil
			self.sel = { kind = "hand", uid = h.uid, id = h.id }
			self:update(self.view)
		end)
	end
end

function DuelScreen:renderPhase()
	local v = self.view
	local ph = PHASE_NAMES[v.phase] or v.phase
	self.phaseLabel.Text = (v.yourTurn and "LƯỢT CỦA BẠN · " or "Lượt đối thủ · ") .. ph
	self.phaseLabel.TextColor3 = v.yourTurn and C.Accent or C.Muted
	local main = v.phase == "Main1" or v.phase == "Main2"
	self.btnBattle.Visible = v.yourTurn and v.phase == "Main1" and not v.firstTurn
	self.btnMain2.Visible = v.yourTurn and v.phase == "Battle"
	self.btnEnd.Visible = v.yourTurn and (main or v.phase == "Battle")
	local hint = ""
	if self.pending then
		if self.pending.need == "tribute" then
			local n = 0
			for _ in pairs(self.pending.chosen) do
				n += 1
			end
			hint = ("Chọn %d quái vật của bạn để hiến tế (đã chọn %d)."):format(self.pending.count, n)
		elseif self.pending.need == "oppSpell" then
			hint = "Chọn 1 lá Phép/Bẫy của đối thủ."
		elseif self.pending.need == "oppMonster" then
			hint = "Chọn 1 quái vật của đối thủ."
		elseif self.pending.need == "myMonster" then
			hint = "Chọn 1 quái vật của bạn."
		end
	elseif v.yourTurn and v.phase == "Battle" then
		hint = self.sel and self.sel.kind == "attacker" and "Chọn mục tiêu để tấn công." or "Bấm quái vật thế Công của bạn để tấn công."
	elseif v.yourTurn and main then
		hint = "Bấm một lá trên tay để xem thao tác."
	elseif not v.yourTurn then
		hint = "Đối thủ đang suy nghĩ..."
	end
	self.hintLabel.Text = hint
end

function DuelScreen:showDetail(cardId, extra)
	clear(self.detailCard)
	clear(self.actions)
	if not cardId then
		self.detailText.Text = extra or ""
		return
	end
	local d = CardData.get(cardId)
	place(self.detailCard, CardView.create(cardId, { size = Vector2.new(120, 168) }))
	local rar = CardData.Rarities[d.Rarity]
	local lines = {
		("<b>%s</b>  <font color=\"#%s\">%s</font>"):format(d.Name, UI.rgb(rar.Color):ToHex(), rar.Name),
		CardData.TypeNames[d.Type] .. (d.Type == "Monster" and (" · Cấp " .. d.Level .. " · ATK " .. d.ATK .. " / DEF " .. d.DEF) or ""),
		d.Description,
	}
	if extra then
		table.insert(lines, '<font color="#FFD060">' .. extra .. "</font>")
	end
	self.detailText.RichText = true
	self.detailText.Text = table.concat(lines, "\n")
end

function DuelScreen:actionButton(text, color, fn)
	return UI.button({ Size = UDim2.new(1, 0, 0, 38), Text = text, TextSize = 16, BackgroundColor3 = color or C.Button, Parent = self.actions }, fn)
end

local function countMonsters(side)
	local n = 0
	for _, m in ipairs(side.monsters) do
		if m then
			n += 1
		end
	end
	return n
end

-- Phép cần chọn mục tiêu (khớp với DuelEngine.TargetNeed)
local TARGET_NEED = {
	DESTROY_TARGET_MAX_ATK = "oppMonster",
	EQUIP_ATK = "myMonster",
	EQUIP_ATK_DEF = "myMonster",
	DESTROY_TARGET_ST = "oppSpell",
}

--- Hiện danh sách lá trong Mộ (thông tin công khai) ở bảng chi tiết.
function DuelScreen:showGrave(isMe)
	local v = self.view
	if not v then
		return
	end
	local side = isMe and v.me or v.opp
	local names = {}
	for i = #(side.grave or {}), 1, -1 do
		local d = CardData.get(side.grave[i])
		table.insert(names, "• " .. (d and d.Name or "?"))
		if #names >= 14 then
			table.insert(names, "…")
			break
		end
	end
	self:showDetail(side.graveTop, (isMe and "Mộ của bạn" or "Mộ đối thủ") .. " (" .. side.graveCount .. " lá):\n" .. (#names > 0 and table.concat(names, "\n") or "trống"))
end

local function hasFree(zone)
	for _, s in ipairs(zone) do
		if not s then
			return true
		end
	end
	return false
end

function DuelScreen:renderDetail()
	local v = self.view
	if self.pending then
		self:showDetail(self.pending.id, nil)
		self:actionButton("Hủy", C.Button2, function()
			self.pending = nil
			self:update(self.view)
		end)
		return
	end
	if not self.sel then
		self:showDetail(nil, v.yourTurn and "Bấm vào lá bài để xem chi tiết." or "")
		return
	end
	if self.sel.kind == "hand" then
		local d = CardData.get(self.sel.id)
		local main = v.phase == "Main1" or v.phase == "Main2"
		local uid = self.sel.uid
		self:showDetail(self.sel.id, not main and "Chỉ dùng bài trong Pha Chính." or nil)
		if not main then
			return
		end
		if d.Type == "Monster" then
			local need = Config.tributesFor(d.Level)
			if v.me.normalSummoned then
				self.detailText.Text ..= '\n<font color="#FF8080">Lượt này bạn đã triệu hồi rồi.</font>'
				return
			end
			if need > 0 then
				self.detailText.Text ..= ('\n<font color="#FFD060">Cần hiến tế %d quái vật.</font>'):format(need)
			end
			for _, pos in ipairs({ "ATK", "SET" }) do
				self:actionButton(pos == "ATK" and "⚔ Triệu hồi (thế Công)" or "▼ Úp xuống (thế Thủ)", pos == "ATK" and Color3.fromRGB(128, 58, 42) or Color3.fromRGB(46, 70, 96), function()
					if need > 0 then
						if countMonsters(v.me) < need then
							self:showDetail(self.sel.id, ("Cần %d quái vật trên sân để hiến tế."):format(need))
							return
						end
						self.pending = { type = "Summon", uid = uid, id = d.CardId, position = pos, need = "tribute", count = need, chosen = {} }
						self.sel = nil
						self:update(self.view)
					else
						self:send({ type = "Summon", uid = uid, position = pos })
					end
				end)
			end
		elseif d.Type == "Trap" then
			if hasFree(v.me.spells) then
				self:actionButton("Úp bẫy xuống sân", Color3.fromRGB(78, 58, 96), function()
					self:send({ type = "SetTrap", uid = uid })
				end)
			end
		else
			local need = TARGET_NEED[d.EffectId]
			self:actionButton("Kích hoạt", Color3.fromRGB(48, 100, 76), function()
				if need then
					self.pending = { type = "Activate", uid = uid, id = d.CardId, need = need }
					self.sel = nil
					self:update(self.view)
				else
					self:send({ type = "Activate", uid = uid })
				end
			end)
		end
	elseif self.sel.kind == "attacker" then
		local m = v.me.monsters[self.sel.slot]
		self:showDetail(m and m.id, "Đang chọn tấn công.")
		if m and m.canDirect then
			self:actionButton("Tấn công trực tiếp!", Color3.fromRGB(140, 48, 36), function()
				self:send({ type = "Attack", slot = self.sel.slot })
			end)
		end
		self:actionButton("Bỏ chọn", C.Button2, function()
			self.sel = nil
			self:update(self.view)
		end)
	elseif self.sel.kind == "mine" then
		local slot = self.sel.slot
		local m = v.me.monsters[slot]
		if not m then
			self.sel = nil
			self:showDetail(nil)
			return
		end
		local note = m.faceDown and "Đang úp (đối thủ không thấy lá này)." or ((m.atkBonus or 0) > 0 and ("Được cộng: +" .. m.atkBonus .. " ATK") or nil)
		self:showDetail(m.id, note)
		if m.canChangePosition and (v.phase == "Main1" or v.phase == "Main2") and v.yourTurn then
			local label = m.faceDown and "✦ Lật ngửa (thế Công)" or (m.position == "ATK" and "Đổi sang thế Thủ" or "Đổi sang thế Công")
			self:actionButton(label, m.faceDown and Color3.fromRGB(150, 110, 40) or C.Button, function()
				self:send({ type = "ChangePosition", slot = slot })
			end)
		end
	end
end

function DuelScreen:onMonsterClick(isMe, slot, m)
	local v = self.view
	local p = self.pending
	if p and v.yourTurn then
		if isMe and m and p.need == "tribute" then
			p.chosen[slot] = not p.chosen[slot] or nil
			local list = {}
			for i in pairs(p.chosen) do
				table.insert(list, i)
			end
			if #list >= p.count then
				table.sort(list)
				self:send({ type = "Summon", uid = p.uid, position = p.position, tributes = list })
			else
				self:update(v)
			end
			return
		elseif isMe and m and p.need == "myMonster" then
			self:send({ type = "Activate", uid = p.uid, target = slot })
			return
		elseif not isMe and m and not m.hidden and p.need == "oppMonster" then
			self:send({ type = "Activate", uid = p.uid, target = slot })
			return
		end
	end
	if not m then
		return
	end
	if v.yourTurn and v.phase == "Battle" then
		if isMe then
			if m.position == "ATK" and not m.faceDown and (m.attacksLeft or (m.attacked and 0 or 1)) > 0 then
				self.sel = { kind = "attacker", slot = slot }
			else
				self.sel = { kind = "mine", slot = slot }
			end
			self:update(v)
			return
		elseif self.sel and self.sel.kind == "attacker" then
			self:send({ type = "Attack", slot = self.sel.slot, target = slot })
			return
		end
	end
	if isMe then
		self.sel = { kind = "mine", slot = slot }
		self:update(v)
	else
		self.sel = nil
		self:update(v)
		if m.hidden then
			self:showDetail(nil, "Quái vật úp của đối thủ. Tấn công nó để lật lên.")
		else
			self:showDetail(m.id, ("ATK %d · DEF %d · %s"):format(m.atk, m.def or 0, m.position == "ATK" and "thế Công" or "thế Thủ"))
		end
	end
end

-- ===== Kết thúc trận =====
function DuelScreen:ended(result, onClose)
	clear(self.result)
	self.result.Visible = true
	local box = UI.new("Frame", {
		AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(520, 360),
		BackgroundColor3 = C.Panel, ZIndex = 51, Parent = self.result,
	}, { UI.corner(18), UI.stroke(result.won and C.Gold or C.Bad, 3), UI.padding(18) })
	UI.autoScale(box)
	UI.label({
		Size = UDim2.new(1, 0, 0, 64), Text = result.won and "CHIẾN THẮNG!" or "THẤT BẠI",
		Font = Enum.Font.Merriweather, TextSize = 50, TextColor3 = result.won and C.Gold or C.Bad,
		TextXAlignment = Enum.TextXAlignment.Center, ZIndex = 52, Parent = box,
	})
	local r = result.rewards or {}
	local lines = { "Lý do: " .. (REASONS[result.reason] or tostring(result.reason)) }
	if r.Gold then
		table.insert(lines, ("+%d vàng   +%d kinh nghiệm"):format(r.Gold, r.Exp))
	end
	if r.LevelUps and r.LevelUps > 0 then
		table.insert(lines, "⬆ Lên cấp " .. r.Level .. "!")
	end
	if r.Cards and #r.Cards > 0 then
		local names = {}
		for _, id in ipairs(r.Cards) do
			table.insert(names, CardData.get(id).Name)
		end
		table.insert(lines, "Thẻ mới: " .. table.concat(names, ", "))
	end
	UI.label({
		Position = UDim2.fromOffset(0, 74), Size = UDim2.new(1, 0, 0, 170), Text = table.concat(lines, "\n"),
		TextSize = 20, TextXAlignment = Enum.TextXAlignment.Center, TextYAlignment = Enum.TextYAlignment.Top, ZIndex = 52, Parent = box,
	})
	UI.button({
		AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, 0), Size = UDim2.fromOffset(220, 54),
		Text = "Về làng", ZIndex = 52, Parent = box,
	}, function()
		self.result.Visible = false
		self.root.Visible = false
		self.view = nil
		self.board:close()
		if onClose then
			onClose()
		end
	end)
end

return DuelScreen
