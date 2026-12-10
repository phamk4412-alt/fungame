--!nocheck
--[[
	CardView — vẽ một lá bài bằng GUI (không cần ảnh tải lên).
	Màu nền theo hệ, viền theo độ hiếm, biểu tượng hệ ở giữa.
	Khi có ArtworkId (rbxassetid://...) thì hiển thị ảnh thay cho biểu tượng.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local CardData = require(ReplicatedStorage:WaitForChild("CardLegends"):WaitForChild("CardData"))
local UI = require(script.Parent.UI)

local CardView = {}

local TYPE_ICON = { Monster = "", Spell = "📜", Trap = "🕸", Equipment = "🗡" }

--[[
	opts = {
	  size = Vector2 (mặc định 110x154),
	  atk = số (ATK hiện tại trên sân, nếu khác gốc),
	  position = "ATK"|"DEF",
	  dim = bool (làm mờ, ví dụ đã tấn công),
	  note = chuỗi nhỏ ở góc (ví dụ "x3"),
	}
	Trả về TextButton (bấm được).
]]
function CardView.create(cardId, opts)
	opts = opts or {}
	local d = CardData.get(cardId)
	local size = opts.size or Vector2.new(110, 154)
	local s = size.X / 110 -- hệ số chữ
	local el = CardData.Elements[d.Element]
	local rar = CardData.Rarities[d.Rarity]
	local elColor = UI.rgb(el.Color)

	local btn = UI.new("TextButton", {
		Name = "Card_" .. cardId,
		Size = UDim2.fromOffset(size.X, size.Y),
		BackgroundColor3 = Color3.fromRGB(28, 26, 34),
		AutoButtonColor = false,
		Text = "",
	}, { UI.corner(math.floor(8 * s)), UI.stroke(UI.rgb(rar.Color), d.Rarity == "Legendary" and 3 or 2) })

	-- tên
	UI.label({
		Name = "Title",
		Position = UDim2.fromOffset(5 * s, 3 * s),
		Size = UDim2.new(1, -10 * s, 0, 20 * s),
		Text = d.Name,
		Font = Enum.Font.GothamBold,
		TextScaled = true,
		TextColor3 = Color3.new(1, 1, 1),
		TextXAlignment = Enum.TextXAlignment.Center,
		Parent = btn,
	})
	-- tranh
	local art = UI.new("Frame", {
		Name = "Art",
		Position = UDim2.fromOffset(6 * s, 25 * s),
		Size = UDim2.new(1, -12 * s, 0, 70 * s),
		BackgroundColor3 = elColor,
		Parent = btn,
	}, {
		UI.corner(math.floor(6 * s)),
		UI.new("UIGradient", {
			Color = ColorSequence.new(elColor:Lerp(Color3.new(1, 1, 1), 0.35), elColor:Lerp(Color3.new(0, 0, 0), 0.45)),
			Rotation = 90,
		}),
	})
	if d.ArtworkId and d.ArtworkId ~= "" then
		UI.new("ImageLabel", {
			BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Image = d.ArtworkId, ScaleType = Enum.ScaleType.Crop, Parent = art,
		})
	else
		UI.label({
			Size = UDim2.fromScale(1, 1),
			Text = (TYPE_ICON[d.Type] ~= "" and TYPE_ICON[d.Type] or el.Icon),
			TextScaled = true,
			TextXAlignment = Enum.TextXAlignment.Center,
			Parent = art,
		})
	end
	-- dòng loại/cấp
	local typeLine = CardData.TypeNames[d.Type]
	if d.Type == "Monster" then
		typeLine = string.rep("★", d.Level) .. "  " .. el.Name
	else
		typeLine = typeLine .. " · " .. el.Name
	end
	UI.label({
		Name = "TypeLine",
		Position = UDim2.fromOffset(5 * s, 97 * s),
		Size = UDim2.new(1, -10 * s, 0, 14 * s),
		Text = typeLine,
		TextScaled = true,
		TextColor3 = d.Type == "Monster" and UI.Colors.Gold or UI.Colors.Muted,
		TextXAlignment = Enum.TextXAlignment.Center,
		Parent = btn,
	})
	-- chỉ số hoặc tóm tắt hiệu ứng
	if d.Type == "Monster" then
		local atk = opts.atk or d.ATK
		local buffed = atk > d.ATK
		UI.label({
			Name = "Stats",
			Position = UDim2.fromOffset(4 * s, 114 * s),
			Size = UDim2.new(1, -8 * s, 0, 34 * s),
			RichText = true,
			Text = ('<font color="%s">⚔ %d</font>\n🛡 %d'):format(buffed and "#7CFF8A" or "#FFFFFF", atk, d.DEF),
			TextScaled = true,
			Font = Enum.Font.GothamBold,
			TextXAlignment = Enum.TextXAlignment.Center,
			Parent = btn,
		})
	else
		UI.label({
			Name = "Effect",
			Position = UDim2.fromOffset(5 * s, 113 * s),
			Size = UDim2.new(1, -10 * s, 0, 37 * s),
			Text = d.Description,
			TextScaled = true,
			TextColor3 = Color3.fromRGB(215, 215, 225),
			TextXAlignment = Enum.TextXAlignment.Center,
			Parent = btn,
		})
	end
	if opts.position == "DEF" then
		UI.label({
			Name = "DefBadge",
			AnchorPoint = Vector2.new(0.5, 0.5),
			Position = UDim2.fromScale(0.5, 0.38),
			Size = UDim2.fromOffset(70 * s, 22 * s),
			BackgroundTransparency = 0.15,
			BackgroundColor3 = Color3.fromRGB(40, 90, 180),
			Text = "THẾ THỦ",
			Font = Enum.Font.GothamBlack,
			TextScaled = true,
			TextXAlignment = Enum.TextXAlignment.Center,
			Parent = btn,
		}, { UI.corner(4) })
		btn.BackgroundColor3 = Color3.fromRGB(26, 40, 70)
	end
	if opts.note then
		UI.label({
			Name = "Note",
			AnchorPoint = Vector2.new(1, 0),
			Position = UDim2.new(1, -2, 0, -10 * s),
			Size = UDim2.fromOffset(44 * s, 20 * s),
			BackgroundTransparency = 0,
			BackgroundColor3 = Color3.fromRGB(20, 20, 30),
			Text = opts.note,
			Font = Enum.Font.GothamBold,
			TextScaled = true,
			TextXAlignment = Enum.TextXAlignment.Center,
			ZIndex = 3,
			Parent = btn,
		}, { UI.corner(6) })
	end
	if opts.dim then
		UI.new("Frame", {
			Name = "Dim", Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0.5, ZIndex = 4, Parent = btn,
		}, { UI.corner(math.floor(8 * s)) })
	end
	return btn
end

--- Mặt sau lá bài (bài úp hoặc bài trên tay đối thủ).
function CardView.back(size)
	size = size or Vector2.new(110, 154)
	local btn = UI.new("TextButton", {
		Name = "CardBack",
		Size = UDim2.fromOffset(size.X, size.Y),
		BackgroundColor3 = Color3.fromRGB(50, 40, 90),
		AutoButtonColor = false,
		Text = "",
	}, {
		UI.corner(8),
		UI.stroke(Color3.fromRGB(200, 170, 90), 2),
		UI.new("UIGradient", {
			Color = ColorSequence.new(Color3.fromRGB(90, 70, 160), Color3.fromRGB(30, 20, 60)),
			Rotation = 45,
		}),
	})
	UI.label({
		Size = UDim2.fromScale(1, 1),
		Text = "◈",
		TextScaled = true,
		TextColor3 = Color3.fromRGB(230, 200, 120),
		TextXAlignment = Enum.TextXAlignment.Center,
		Parent = btn,
	})
	return btn
end

--- Ô trống trên sân.
function CardView.slot(size, text)
	return UI.new("TextButton", {
		Name = "Slot",
		Size = UDim2.fromOffset(size.X, size.Y),
		BackgroundColor3 = Color3.fromRGB(255, 255, 255),
		BackgroundTransparency = 0.92,
		AutoButtonColor = false,
		Text = text or "",
		TextColor3 = Color3.fromRGB(150, 150, 170),
		Font = Enum.Font.Gotham,
		TextSize = 12,
	}, { UI.corner(8), UI.stroke(Color3.fromRGB(150, 160, 200), 1.5, 0.5) })
end

return CardView
