--!nocheck
--[[
	Hud — bảng hồ sơ góc trái, thông báo nổi, hộp thoại NPC và bảng hướng dẫn.
]]

local TweenService = game:GetService("TweenService")
local UI = require(script.Parent.UI)

local Hud = {}
Hud.__index = Hud

local C = UI.Colors

function Hud.new(gui, remotes, callbacks)
	local self = setmetatable({}, Hud)
	self.remotes = remotes

	-- ===== Hồ sơ =====
	local panel = UI.new("Frame", {
		Name = "Profile", AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0, 12, 1, -12), Size = UDim2.fromOffset(250, 118),
		BackgroundColor3 = C.Panel, BackgroundTransparency = 0.1, Parent = gui,
	}, { UI.corner(12), UI.stroke(C.Accent, 1.5, 0.4), UI.padding(10) })
	UI.autoScale(panel)
	self.panel = panel
	self.title = UI.label({ Size = UDim2.new(1, 0, 0, 22), Font = Enum.Font.GothamBlack, TextSize = 18, Text = "Triệu Hồi Sư", Parent = panel })
	local expBg = UI.new("Frame", {
		Position = UDim2.fromOffset(0, 28), Size = UDim2.new(1, 0, 0, 12), BackgroundColor3 = Color3.fromRGB(15, 15, 25), Parent = panel,
	}, { UI.corner(6) })
	self.expFill = UI.new("Frame", { Size = UDim2.fromScale(0, 1), BackgroundColor3 = C.Accent, Parent = expBg }, { UI.corner(6) })
	self.stats = UI.label({ Position = UDim2.fromOffset(0, 44), Size = UDim2.new(1, 0, 0, 20), TextSize = 15, Parent = panel })
	self.quest = UI.label({ Position = UDim2.fromOffset(0, 66), Size = UDim2.new(1, 0, 0, 32), TextSize = 13, TextColor3 = C.Gold, Parent = panel })

	-- ===== Nút menu (góc phải) =====
	local menu = UI.new("Frame", {
		Name = "Menu", AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -12, 0, 12), Size = UDim2.fromOffset(190, 112),
		BackgroundTransparency = 1, Parent = gui,
	}, { UI.new("UIListLayout", { Padding = UDim.new(0, 8), HorizontalAlignment = Enum.HorizontalAlignment.Right }) })
	UI.autoScale(menu)
	self.menu = menu
	UI.button({ Size = UDim2.fromOffset(190, 50), Text = "📖 Bộ Sưu Tập", Parent = menu }, callbacks.openCollection)
	UI.button({ Size = UDim2.fromOffset(190, 50), Text = "❓ Cách chơi", BackgroundColor3 = C.Button2, Parent = menu }, function()
		self:showHelp()
	end)

	-- Băng cảnh báo khi không lưu được
	self.saveBanner = UI.label({
		AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -8), Size = UDim2.fromOffset(560, 28),
		BackgroundTransparency = 0.2, BackgroundColor3 = Color3.fromRGB(120, 60, 30), TextSize = 14,
		TextXAlignment = Enum.TextXAlignment.Center, Visible = false,
		Text = "⚠ Chế độ thử: tiến trình KHÔNG được lưu (DataStore chưa bật). Xem hướng dẫn.",
		Parent = gui,
	}, { UI.corner(8) })

	-- ===== Thông báo =====
	self.toasts = UI.new("Frame", {
		AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 12), Size = UDim2.fromOffset(520, 300),
		BackgroundTransparency = 1, ZIndex = 80, Parent = gui,
	}, { UI.new("UIListLayout", { Padding = UDim.new(0, 6), HorizontalAlignment = Enum.HorizontalAlignment.Center }) })
	UI.autoScale(self.toasts)

	-- ===== Hộp thoại =====
	self.dialog = UI.new("Frame", {
		AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -20), Size = UDim2.fromOffset(760, 210),
		BackgroundColor3 = C.Panel, Visible = false, ZIndex = 30, Parent = gui,
	}, { UI.corner(14), UI.stroke(C.Gold, 2, 0.2), UI.padding(14) })
	UI.autoScale(self.dialog)
	self.dialogName = UI.label({ Size = UDim2.new(1, 0, 0, 24), Font = Enum.Font.GothamBlack, TextSize = 20, TextColor3 = C.Gold, ZIndex = 31, Parent = self.dialog })
	self.dialogText = UI.label({
		Position = UDim2.fromOffset(0, 30), Size = UDim2.new(1, 0, 0, 96), TextSize = 19, TextYAlignment = Enum.TextYAlignment.Top, ZIndex = 31, Parent = self.dialog,
	})
	self.dialogOptions = UI.new("Frame", {
		Position = UDim2.new(0, 0, 1, -50), Size = UDim2.new(1, 0, 0, 50), BackgroundTransparency = 1, ZIndex = 31, Parent = self.dialog,
	}, {
		UI.new("UIListLayout", {
			FillDirection = Enum.FillDirection.Horizontal, HorizontalAlignment = Enum.HorizontalAlignment.Right, Padding = UDim.new(0, 8),
		}),
	})

	-- ===== Hướng dẫn =====
	self.help = UI.new("Frame", {
		AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(720, 400),
		BackgroundColor3 = C.Panel, Visible = false, ZIndex = 40, Parent = gui,
	}, { UI.corner(14), UI.stroke(C.Accent, 2), UI.padding(18) })
	UI.autoScale(self.help)
	UI.label({ Size = UDim2.new(1, 0, 0, 32), Text = "Cách chơi Card Legends", Font = Enum.Font.GothamBlack, TextSize = 26, ZIndex = 41, Parent = self.help })
	UI.label({
		Position = UDim2.fromOffset(0, 42), Size = UDim2.new(1, 0, 1, -100), TextSize = 17, ZIndex = 41, TextYAlignment = Enum.TextYAlignment.Top,
		Text = table.concat({
			"• Đi lại: WASD / cần điều khiển trên điện thoại. Lại gần NPC và bấm E (hoặc chạm nút) để nói chuyện.",
			"• Trưởng Làng Lam (quảng trường): dạy luật, giao nhiệm vụ, đấu tập.",
			"• Đấu Trường (đi theo đường đá về phía bắc): thách đấu Đấu Sĩ Kha để nhận vàng và thẻ mới.",
			"• Muốn đấu với bạn: mỗi người đứng lên một Bục (A và B) giữa Đấu Trường.",
			"• Trong trận: bấm lá trên tay → chọn thao tác. Pha Chiến Đấu: bấm quái vật của bạn rồi bấm mục tiêu.",
			"• Bộ Sưu Tập: xem thẻ, sửa deck 20 lá (tối đa 3 bản mỗi thẻ), mở gói thẻ bằng vàng.",
		}, "\n"),
		Parent = self.help,
	})
	UI.button({
		AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, 0), Size = UDim2.fromOffset(200, 46), Text = "Đã hiểu", ZIndex = 41, Parent = self.help,
	}, function()
		self.help.Visible = false
	end)
	return self
end

function Hud:setVisible(v)
	self.panel.Visible = v
	self.menu.Visible = v
	if not v then
		self.dialog.Visible = false
		self.help.Visible = false
	end
end

function Hud:showHelp()
	self.help.Visible = true
end

local QUEST_TEXT = {
	active = "📜 Nhiệm vụ: Thắng 1 trận tại Đấu Trường",
	done = "📜 Xong! Về gặp Trưởng Làng Lam nhận thưởng",
}

function Hud:setProfile(p)
	self.title.Text = "Triệu Hồi Sư · Cấp " .. p.PlayerLevel
	self.expFill.Size = UDim2.fromScale(math.clamp(p.Experience / p.ExpToNext, 0, 1), 1)
	self.stats.Text = ("💰 %d vàng   🏆 %d thắng / %d thua"):format(p.Gold, p.Statistics.Wins, p.Statistics.Losses)
	local q = p.QuestProgress and p.QuestProgress.FirstWin
	self.quest.Text = q and QUEST_TEXT[q] or (q == nil and "📜 Gặp Trưởng Làng Lam ở quảng trường" or "")
	self.saveBanner.Visible = not p.Saving
end

local KIND_COLOR = {
	error = Color3.fromRGB(150, 50, 50),
	reward = Color3.fromRGB(150, 110, 20),
	quest = Color3.fromRGB(40, 120, 80),
	info = Color3.fromRGB(40, 60, 110),
}

function Hud:toast(text, kind)
	local t = UI.label({
		Size = UDim2.fromOffset(500, 40), BackgroundTransparency = 0.1, BackgroundColor3 = KIND_COLOR[kind] or KIND_COLOR.info,
		Text = text, TextSize = 17, Font = Enum.Font.GothamBold, TextXAlignment = Enum.TextXAlignment.Center, ZIndex = 81, Parent = self.toasts,
	}, { UI.corner(10) })
	task.delay(3.2, function()
		local tw = TweenService:Create(t, TweenInfo.new(0.4), { BackgroundTransparency = 1, TextTransparency = 1 })
		tw:Play()
		tw.Completed:Wait()
		t:Destroy()
	end)
end

--- Mở hộp thoại NPC: hiện từng câu, câu cuối hiện các lựa chọn.
function Hud:openDialogue(data)
	self.dialog.Visible = true
	self.dialogName.Text = data.npc
	local i = 1
	local function show()
		self.dialogText.Text = data.lines[i]
		for _, c in ipairs(self.dialogOptions:GetChildren()) do
			if c:IsA("GuiObject") then
				c:Destroy()
			end
		end
		if i < #data.lines then
			UI.button({ Size = UDim2.fromOffset(140, 44), Text = "Tiếp ▶", ZIndex = 32, Parent = self.dialogOptions }, function()
				i += 1
				show()
			end)
		else
			for _, opt in ipairs(data.options or {}) do
				UI.button({
					Size = UDim2.fromOffset(230, 44), Text = opt.text, TextSize = 16, ZIndex = 32, Parent = self.dialogOptions,
					BackgroundColor3 = opt.id == "close" and C.Button2 or C.Button,
				}, function()
					self.dialog.Visible = false
					if opt.id ~= "close" then
						self.remotes.DialogueChoice:FireServer(opt.id)
					end
				end)
			end
		end
	end
	show()
end

return Hud
