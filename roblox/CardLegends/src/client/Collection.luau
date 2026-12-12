--!nocheck
--[[
	Collection — Bộ Sưu Tập: xem thẻ đang có, sửa deck 20 lá, mở gói thẻ.
	Deck chỉ được lưu khi máy chủ kiểm tra hợp lệ (đủ 20 lá, tối đa 3 bản, có sở hữu).
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("CardLegends")
local CardData = require(Shared:WaitForChild("CardData"))
local Config = require(Shared:WaitForChild("Config"))
local UI = require(script.Parent.UI)
local CardView = require(script.Parent.CardView)

local Collection = {}
Collection.__index = Collection

local C = UI.Colors

function Collection.new(gui, request, hud)
	local self = setmetatable({}, Collection)
	self.request = request
	self.hud = hud
	self.profile = nil
	self.draft = nil -- { [cardId] = số lá trong deck đang sửa }

	self.root = UI.new("Frame", {
		Name = "Collection", Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0.35,
		Visible = false, ZIndex = 20, Parent = gui,
	})
	local cv = UI.canvas(self.root, "Canvas", 21)
	local panel = UI.new("Frame", {
		Position = UDim2.fromOffset(40, 30), Size = UDim2.fromOffset(1200, 660), BackgroundColor3 = C.Panel, Parent = cv,
	}, { UI.corner(16), UI.stroke(C.Accent, 2, 0.3), UI.padding(16) })
	UI.label({ Size = UDim2.new(1, -60, 0, 34), Text = "📖 Bộ Sưu Tập & Deck", Font = Enum.Font.GothamBlack, TextSize = 28, Parent = panel })
	UI.button({
		AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, 0, 0, 0), Size = UDim2.fromOffset(44, 44), Text = "✕",
		BackgroundColor3 = Color3.fromRGB(140, 60, 60), Parent = panel,
	}, function()
		self:close()
	end)

	self.grid = UI.new("ScrollingFrame", {
		Position = UDim2.fromOffset(0, 50), Size = UDim2.fromOffset(820, 578), BackgroundTransparency = 1,
		ScrollBarThickness = 8, CanvasSize = UDim2.new(), AutomaticCanvasSize = Enum.AutomaticSize.Y, Parent = panel,
	}, {
		UI.new("UIGridLayout", { CellSize = UDim2.fromOffset(150, 262), CellPadding = UDim2.fromOffset(12, 12) }),
		UI.padding(10),
	})

	local side = UI.new("Frame", {
		Position = UDim2.fromOffset(836, 50), Size = UDim2.fromOffset(332, 578), BackgroundColor3 = C.Panel2, Parent = panel,
	}, { UI.corner(12), UI.padding(12) })
	self.deckCount = UI.label({ Size = UDim2.new(1, 0, 0, 30), Font = Enum.Font.GothamBlack, TextSize = 22, Parent = side })
	self.deckList = UI.label({
		Position = UDim2.fromOffset(0, 36), Size = UDim2.new(1, 0, 0, 260), TextSize = 15, TextYAlignment = Enum.TextYAlignment.Top, Parent = side,
	})
	self.saveBtn = UI.button({ Position = UDim2.fromOffset(0, 306), Size = UDim2.new(1, 0, 0, 48), Text = "💾 Lưu deck", BackgroundColor3 = C.Good, Parent = side }, function()
		self:saveDeck()
	end)
	UI.button({ Position = UDim2.fromOffset(0, 362), Size = UDim2.new(1, 0, 0, 40), Text = "Hoàn tác", BackgroundColor3 = C.Button2, TextSize = 16, Parent = side }, function()
		self:resetDraft()
		self:render()
	end)
	self.packBtn = UI.button({
		Position = UDim2.fromOffset(0, 422), Size = UDim2.new(1, 0, 0, 60),
		Text = "🎁 Mở gói thẻ (" .. Config.Pack.Price .. " vàng)", BackgroundColor3 = Color3.fromRGB(150, 112, 44), Parent = side,
	}, function()
		self:openPack()
	end)
	UI.label({
		Position = UDim2.fromOffset(0, 490), Size = UDim2.new(1, 0, 0, 70), TextSize = 13, TextColor3 = C.Muted,
		Text = "Mỗi gói " .. Config.Pack.Size .. " thẻ ngẫu nhiên. Vàng chỉ kiếm bằng cách chơi (thắng trận, nhiệm vụ, lên cấp).",
		Parent = side,
	})

	-- Kết quả mở gói
	self.packResult = UI.new("Frame", {
		AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromOffset(640, 360), Size = UDim2.fromOffset(900, 380),
		BackgroundColor3 = C.Bg, Visible = false, ZIndex = 30, Parent = cv,
	}, { UI.corner(16), UI.stroke(C.Gold, 3), UI.padding(16) })
	return self
end

function Collection:setProfile(p)
	self.profile = p
	if not self.draft or not self.root.Visible then
		self:resetDraft()
	end
	if self.root.Visible then
		self:render()
	end
end

function Collection:resetDraft()
	self.draft = {}
	if self.profile then
		for _, id in ipairs(self.profile.Deck) do
			self.draft[id] = (self.draft[id] or 0) + 1
		end
	end
end

function Collection:open()
	self:resetDraft()
	self.root.Visible = true
	self:render()
end

function Collection:close()
	self.root.Visible = false
	self.packResult.Visible = false
end

function Collection:isOpen()
	return self.root.Visible
end

function Collection:total()
	local n = 0
	for _, c in pairs(self.draft) do
		n += c
	end
	return n
end

function Collection:render()
	local p = self.profile
	if not p then
		return
	end
	for _, c in ipairs(self.grid:GetChildren()) do
		if c:IsA("GuiObject") then
			c:Destroy()
		end
	end
	for _, d in ipairs(CardData.List) do
		local owned = p.CardCollection[d.CardId] or 0
		local inDeck = self.draft[d.CardId] or 0
		local cell = UI.new("Frame", { BackgroundTransparency = 1, Parent = self.grid })
		local card = CardView.create(d.CardId, { size = Vector2.new(150, 210), note = "x" .. owned, dim = owned == 0 })
		card.Parent = cell
		card.Activated:Connect(function()
			self.hud:toast(d.Name .. ": " .. d.Description, "info")
		end)
		local row = UI.new("Frame", { Position = UDim2.fromOffset(0, 216), Size = UDim2.fromOffset(150, 40), BackgroundTransparency = 1, Parent = cell })
		UI.button({ Size = UDim2.fromOffset(40, 40), Text = "−", BackgroundColor3 = C.Button2, Parent = row }, function()
			if inDeck > 0 then
				self.draft[d.CardId] = inDeck - 1
				self:render()
			end
		end)
		UI.label({
			Position = UDim2.fromOffset(42, 0), Size = UDim2.fromOffset(66, 40), Text = inDeck .. " trong deck", TextSize = 13,
			TextXAlignment = Enum.TextXAlignment.Center, Parent = row,
		})
		UI.button({ Position = UDim2.fromOffset(110, 0), Size = UDim2.fromOffset(40, 40), Text = "+", Parent = row }, function()
			if inDeck >= owned then
				self.hud:toast("Bạn chỉ có " .. owned .. " lá " .. d.Name .. ".", "error")
			elseif inDeck >= (d.Limit or Config.Duel.MaxCopies) then
				self.hud:toast("Tối đa " .. (d.Limit or Config.Duel.MaxCopies) .. " bản lá " .. d.Name .. ".", "error")
			elseif self:total() >= (Config.Duel.DeckMax or Config.Duel.DeckSize) then
				self.hud:toast("Deck tối đa " .. (Config.Duel.DeckMax or Config.Duel.DeckSize) .. " lá.", "error")
			else
				self.draft[d.CardId] = inDeck + 1
				self:render()
			end
		end)
	end
	local total = self:total()
	local maxSize = Config.Duel.DeckMax or Config.Duel.DeckSize
	self.deckCount.Text = ("Deck: %d lá (%d–%d)"):format(total, Config.Duel.DeckSize, maxSize)
	self.deckCount.TextColor3 = (total >= Config.Duel.DeckSize and total <= maxSize) and C.Good or C.Bad
	local lines = {}
	for _, d in ipairs(CardData.List) do
		local n = self.draft[d.CardId] or 0
		if n > 0 then
			table.insert(lines, ("%d× %s"):format(n, d.Name))
		end
	end
	self.deckList.Text = table.concat(lines, "\n")
	self.packBtn.Text = "🎁 Mở gói thẻ (" .. Config.Pack.Price .. " vàng)\nĐang có " .. p.Gold .. " vàng"
end

function Collection:saveDeck()
	local deck = {}
	for _, d in ipairs(CardData.List) do
		for _ = 1, self.draft[d.CardId] or 0 do
			table.insert(deck, d.CardId)
		end
	end
	local res = self.request:InvokeServer("SaveDeck", deck)
	if res and res.ok then
		self.hud:toast("Đã lưu deck!", "quest")
	else
		self.hud:toast(res and res.err or "Không lưu được deck.", "error")
	end
end

function Collection:openPack()
	local res = self.request:InvokeServer("OpenPack")
	if not res or not res.ok then
		self.hud:toast(res and res.err or "Không mở được gói.", "error")
		return
	end
	local box = self.packResult
	for _, c in ipairs(box:GetChildren()) do
		if c:IsA("GuiObject") then
			c:Destroy()
		end
	end
	box.Visible = true
	UI.label({ Size = UDim2.new(1, 0, 0, 34), Text = "🎁 Bạn nhận được", Font = Enum.Font.GothamBlack, TextSize = 26, TextXAlignment = Enum.TextXAlignment.Center, ZIndex = 31, Parent = box })
	local row = UI.new("Frame", { Position = UDim2.fromOffset(0, 44), Size = UDim2.new(1, 0, 0, 230), BackgroundTransparency = 1, ZIndex = 31, Parent = box }, {
		UI.new("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, HorizontalAlignment = Enum.HorizontalAlignment.Center, Padding = UDim.new(0, 16) }),
	})
	for _, id in ipairs(res.cards) do
		local card = CardView.create(id, { size = Vector2.new(148, 207) })
		card.ZIndex = 31
		card.Parent = row
	end
	UI.button({
		AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, 0), Size = UDim2.fromOffset(200, 48), Text = "Tuyệt!", ZIndex = 31, Parent = box,
	}, function()
		box.Visible = false
	end)
end

return Collection
