--!nocheck
--[[
	CardView — vẽ một lá bài bằng GUI.

	Thiết kế riêng của Card Legends (không theo khung của game bài nào khác):
	- Viền ngoài đổi màu theo LOẠI thẻ: Quái vật đồng thau, Phép ngọc bích, Bẫy đỏ thẫm,
	  Trang bị thép xanh. Viền trong và viên ngọc góc trái theo ĐỘ HIẾM; Huyền thoại có
	  vệt sáng chạy qua khung.
	- Ô tranh là ViewportFrame hiển thị chính model 3D của thẻ
	  (ReplicatedStorage.CardLegendsModels[CardId]) trên nền màu theo HỆ.
	  Có ArtworkId (rbxassetid://...) thì dùng ảnh thay cho model.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local CardData = require(ReplicatedStorage:WaitForChild("CardLegends"):WaitForChild("CardData"))
local UI = require(script.Parent.UI)

local CardView = {}

local TYPE_STYLE = {
	Monster = { a = Color3.fromRGB(226, 178, 96), b = Color3.fromRGB(96, 60, 28), plate = Color3.fromRGB(40, 28, 18) },
	Spell = { a = Color3.fromRGB(110, 220, 176), b = Color3.fromRGB(22, 84, 70), plate = Color3.fromRGB(16, 38, 34) },
	Trap = { a = Color3.fromRGB(226, 96, 120), b = Color3.fromRGB(86, 20, 44), plate = Color3.fromRGB(40, 14, 24) },
	Equipment = { a = Color3.fromRGB(176, 206, 236), b = Color3.fromRGB(52, 72, 104), plate = Color3.fromRGB(20, 28, 40) },
}
local TYPE_ICON = { Monster = "", Spell = "✦", Trap = "✕", Equipment = "⚔" }

local function models()
	return ReplicatedStorage:FindFirstChild("CardLegendsModels")
end

--[[
	Model 3D của một thẻ (hoặc nil). Dùng chung cho tranh thẻ và bàn đấu 3D.
	Thẻ chưa có model riêng thì dùng model gốc ghi ở CardData.Base (nhuộm màu Tint),
	nên thêm model riêng sau này chỉ cần đặt tên đúng CardId vào CardLegendsModels.
	Trả về model, màu nhuộm (Color3 hoặc nil).
]]
function CardView.model(cardId)
	local folder = models()
	if not folder then
		return nil
	end
	local own = folder:FindFirstChild(cardId)
	if own then
		return own, nil
	end
	local d = CardData.get(cardId)
	if d and d.Base then
		local base = folder:FindFirstChild(d.Base)
		if base then
			return base, d.Tint and UI.rgb(d.Tint) or nil
		end
	end
	return nil
end

--[[
	Đặt model của thẻ vào một ViewportFrame, camera nhìn chéo từ trước.
	Model mẫu quay mặt về -Z (LookVector), pivot ở tâm đáy.
]]
function CardView.fillViewport(vp, cardId)
	local src, tint = CardView.model(cardId)
	if not src then
		return false
	end
	if tint then
		-- nhuộm cả khung hình model theo màu riêng của thẻ (model dùng chung)
		vp.ImageColor3 = tint:Lerp(Color3.new(1, 1, 1), 0.35)
	end
	local m = src:Clone()
	m:PivotTo(CFrame.new())
	m.Parent = vp
	local cf, size = m:GetBoundingBox()
	local center = cf.Position
	local radius = math.max(size.X, size.Y, size.Z)
	local cam = Instance.new("Camera")
	cam.FieldOfView = 32
	local dist = radius / (2 * math.tan(math.rad(cam.FieldOfView / 2))) * 1.05
	local dir = Vector3.new(0.45, 0.22, -1).Unit -- trước mặt model, lệch phải, hơi từ trên
	cam.CFrame = CFrame.lookAt(center + dir * dist, center)
	cam.Parent = vp
	vp.CurrentCamera = cam
	vp.Ambient = Color3.fromRGB(150, 150, 160)
	vp.LightColor = Color3.fromRGB(255, 244, 228)
	vp.LightDirection = Vector3.new(-0.6, -1, 0.4)
	return true
end

local function gradient(a, b, rot)
	return UI.new("UIGradient", { Color = ColorSequence.new(a, b), Rotation = rot or 90 })
end

-- Vệt sáng chạy qua khung thẻ Huyền thoại
local function shimmer(stroke)
	local g = UI.new("UIGradient", {
		Color = ColorSequence.new({
			ColorSequenceKeypoint.new(0, Color3.fromRGB(255, 196, 70)),
			ColorSequenceKeypoint.new(0.45, Color3.fromRGB(255, 196, 70)),
			ColorSequenceKeypoint.new(0.5, Color3.fromRGB(255, 255, 236)),
			ColorSequenceKeypoint.new(0.55, Color3.fromRGB(255, 196, 70)),
			ColorSequenceKeypoint.new(1, Color3.fromRGB(255, 196, 70)),
		}),
		Rotation = 35,
		Offset = Vector2.new(-1, 0),
		Parent = stroke,
	})
	TweenService:Create(g, TweenInfo.new(2.2, Enum.EasingStyle.Linear, Enum.EasingDirection.InOut, -1, false, 0.8), {
		Offset = Vector2.new(1, 0),
	}):Play()
end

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
	local s = size.X / 110
	local el = CardData.Elements[d.Element]
	local rar = CardData.Rarities[d.Rarity]
	local rarColor = UI.rgb(rar.Color)
	local elColor = UI.rgb(el.Color)
	local st = TYPE_STYLE[d.Type] or TYPE_STYLE.Monster
	local legendary = d.Rarity == "Legendary"

	-- Khung ngoài theo loại thẻ
	local outerStroke = UI.stroke(Color3.new(1, 1, 1), math.max(2, 3 * s), 0)
	local btn = UI.new("TextButton", {
		Name = "Card_" .. cardId,
		Size = UDim2.fromOffset(size.X, size.Y),
		BackgroundColor3 = Color3.new(1, 1, 1),
		AutoButtonColor = false,
		Text = "",
		ClipsDescendants = false,
	}, { UI.corner(math.floor(7 * s)), gradient(st.a, st.b, 90), outerStroke })
	if legendary then
		shimmer(outerStroke)
	else
		gradient(st.a:Lerp(Color3.new(1, 1, 1), 0.3), st.b, 90).Parent = outerStroke
	end

	-- Mặt trong tối, viền theo độ hiếm
	local inner = UI.new("Frame", {
		Name = "Inner",
		Position = UDim2.fromOffset(4 * s, 4 * s),
		Size = UDim2.new(1, -8 * s, 1, -8 * s),
		BackgroundColor3 = st.plate,
		Parent = btn,
	}, { UI.corner(math.floor(5 * s)), UI.stroke(rarColor, math.max(1, 1.5 * s), 0.25) })

	-- Ô tranh
	local artH = 74 * s
	local art = UI.new("Frame", {
		Name = "Art",
		Position = UDim2.fromOffset(3 * s, 3 * s),
		Size = UDim2.new(1, -6 * s, 0, artH),
		BackgroundColor3 = Color3.new(1, 1, 1),
		ClipsDescendants = true,
		Parent = inner,
	}, {
		UI.corner(math.floor(4 * s)),
		gradient(elColor:Lerp(Color3.new(1, 1, 1), 0.25), elColor:Lerp(Color3.new(0, 0, 0), 0.6), 90),
	})
	local hasArt = false
	if d.ArtworkId and d.ArtworkId ~= "" then
		UI.new("ImageLabel", {
			BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Image = d.ArtworkId, ScaleType = Enum.ScaleType.Crop, Parent = art,
		})
		hasArt = true
	else
		local vp = UI.new("ViewportFrame", {
			Name = "Model", BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Parent = art,
		})
		hasArt = CardView.fillViewport(vp, cardId)
		if not hasArt then
			vp:Destroy()
		end
	end
	if not hasArt then
		UI.label({
			Size = UDim2.fromScale(1, 1),
			Text = (TYPE_ICON[d.Type] ~= "" and TYPE_ICON[d.Type] or el.Icon),
			TextScaled = true,
			TextXAlignment = Enum.TextXAlignment.Center,
			TextColor3 = Color3.fromRGB(255, 250, 236),
			Parent = art,
		})
	end
	-- viền tối mép dưới tranh để chữ dễ đọc
	UI.new("Frame", {
		Position = UDim2.new(0, 0, 1, -16 * s), Size = UDim2.new(1, 0, 0, 16 * s), BorderSizePixel = 0,
		BackgroundColor3 = Color3.new(0, 0, 0), Parent = art,
	}, {
		UI.new("UIGradient", {
			Rotation = 90,
			Transparency = NumberSequence.new(1, 0.35),
		}),
	})

	-- Ngọc độ hiếm (góc trái) và huy hiệu hệ (góc phải)
	local gem = UI.new("Frame", {
		Name = "Gem",
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromOffset(9 * s, 9 * s),
		Size = UDim2.fromOffset(11 * s, 11 * s),
		Rotation = 45,
		BackgroundColor3 = rarColor,
		ZIndex = 3,
		Parent = inner,
	}, {
		UI.stroke(Color3.fromRGB(255, 248, 226), math.max(1, s), 0.1),
		gradient(rarColor:Lerp(Color3.new(1, 1, 1), 0.5), rarColor:Lerp(Color3.new(0, 0, 0), 0.3), 45),
	})
	gem:SetAttribute("Rarity", d.Rarity)
	UI.label({
		Name = "Element",
		AnchorPoint = Vector2.new(1, 0),
		Position = UDim2.new(1, -2 * s, 0, 2 * s),
		Size = UDim2.fromOffset(17 * s, 17 * s),
		BackgroundTransparency = 0.1,
		BackgroundColor3 = Color3.fromRGB(16, 14, 12),
		Text = el.Icon,
		TextScaled = true,
		TextXAlignment = Enum.TextXAlignment.Center,
		ZIndex = 3,
		Parent = inner,
	}, { UI.new("UICorner", { CornerRadius = UDim.new(1, 0) }), UI.stroke(elColor, math.max(1, s), 0.1) })

	-- Băng tên
	UI.label({
		Name = "Title",
		Position = UDim2.fromOffset(2 * s, artH + 5 * s),
		Size = UDim2.new(1, -4 * s, 0, 15 * s),
		Text = d.Name,
		Font = Enum.Font.Merriweather,
		TextScaled = true,
		TextColor3 = Color3.fromRGB(252, 242, 214),
		TextXAlignment = Enum.TextXAlignment.Center,
		Parent = inner,
	})
	-- Dòng loại / cấp sao
	local typeLine
	if d.Type == "Monster" then
		typeLine = string.rep("★", d.Level)
	else
		typeLine = CardData.TypeNames[d.Type] .. " · " .. el.Name
	end
	UI.label({
		Name = "TypeLine",
		Position = UDim2.fromOffset(2 * s, artH + 21 * s),
		Size = UDim2.new(1, -4 * s, 0, 11 * s),
		Text = typeLine,
		TextScaled = true,
		TextColor3 = d.Type == "Monster" and Color3.fromRGB(255, 206, 92) or st.a,
		TextXAlignment = Enum.TextXAlignment.Center,
		Parent = inner,
	})

	-- Chỉ số hoặc hiệu ứng
	local bottomY = artH + 34 * s
	if d.Type == "Monster" then
		local atk = opts.atk or d.ATK
		local buffed = atk > d.ATK
		local function pill(x, icon, value, color)
			UI.label({
				Position = UDim2.new(x, x == 0 and 2 * s or 1 * s, 0, bottomY),
				Size = UDim2.new(0.5, -3 * s, 0, 16 * s),
				BackgroundTransparency = 0.05,
				BackgroundColor3 = Color3.fromRGB(14, 12, 10),
				Text = icon .. " " .. value,
				Font = Enum.Font.GothamBold,
				TextScaled = true,
				TextColor3 = color,
				TextXAlignment = Enum.TextXAlignment.Center,
				Parent = inner,
			}, { UI.corner(math.floor(4 * s)), UI.padding(math.max(1, math.floor(2 * s))) })
		end
		pill(0, "⚔", atk, buffed and Color3.fromRGB(124, 255, 138) or Color3.fromRGB(255, 226, 196))
		pill(0.5, "🛡", d.DEF, Color3.fromRGB(196, 222, 255))
	else
		UI.label({
			Name = "Effect",
			Position = UDim2.fromOffset(3 * s, bottomY - 1 * s),
			Size = UDim2.new(1, -6 * s, 1, -(bottomY + 2 * s)),
			Text = d.Description,
			TextScaled = true,
			TextColor3 = Color3.fromRGB(226, 220, 204),
			TextXAlignment = Enum.TextXAlignment.Center,
			Parent = inner,
		})
	end

	if opts.position == "DEF" then
		UI.label({
			Name = "DefBadge",
			AnchorPoint = Vector2.new(0.5, 0.5),
			Position = UDim2.fromScale(0.5, 0.36),
			Size = UDim2.fromOffset(70 * s, 20 * s),
			BackgroundTransparency = 0.1,
			BackgroundColor3 = Color3.fromRGB(30, 52, 86),
			Text = "THẾ THỦ",
			Font = Enum.Font.GothamBlack,
			TextScaled = true,
			TextXAlignment = Enum.TextXAlignment.Center,
			ZIndex = 4,
			Parent = btn,
		}, { UI.corner(4), UI.stroke(Color3.fromRGB(150, 196, 255), 1, 0.2) })
	end
	if opts.note then
		UI.label({
			Name = "Note",
			AnchorPoint = Vector2.new(1, 0),
			Position = UDim2.new(1, -2, 0, -10 * s),
			Size = UDim2.fromOffset(44 * s, 20 * s),
			BackgroundTransparency = 0,
			BackgroundColor3 = Color3.fromRGB(20, 18, 16),
			Text = opts.note,
			Font = Enum.Font.GothamBold,
			TextScaled = true,
			TextXAlignment = Enum.TextXAlignment.Center,
			ZIndex = 5,
			Parent = btn,
		}, { UI.corner(6), UI.stroke(UI.Colors.Trim, 1, 0.2) })
	end
	if opts.dim then
		UI.new("Frame", {
			Name = "Dim", Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0.5, ZIndex = 6, Parent = btn,
		}, { UI.corner(math.floor(7 * s)) })
	end
	return btn
end

--- Mặt sau lá bài (bài úp hoặc bài trên tay đối thủ): nền xanh đêm, ấn ký vàng.
function CardView.back(size)
	size = size or Vector2.new(110, 154)
	local s = size.X / 110
	local btn = UI.new("TextButton", {
		Name = "CardBack",
		Size = UDim2.fromOffset(size.X, size.Y),
		BackgroundColor3 = Color3.new(1, 1, 1),
		AutoButtonColor = false,
		Text = "",
	}, {
		UI.corner(math.floor(7 * s)),
		UI.stroke(Color3.fromRGB(206, 170, 96), math.max(1.5, 2.5 * s), 0),
		gradient(Color3.fromRGB(40, 48, 88), Color3.fromRGB(12, 14, 30), 45),
	})
	local ring = UI.new("Frame", {
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.5),
		Size = UDim2.new(0.62, 0, 0.62 * size.X / size.Y, 0),
		BackgroundTransparency = 1,
		Parent = btn,
	}, {
		UI.new("UIAspectRatioConstraint", { AspectRatio = 1 }),
		UI.new("UICorner", { CornerRadius = UDim.new(1, 0) }),
		UI.stroke(Color3.fromRGB(226, 190, 112), math.max(1, 2 * s), 0.1),
	})
	UI.label({
		Size = UDim2.fromScale(1, 1),
		Text = "◈",
		TextScaled = true,
		TextColor3 = Color3.fromRGB(236, 204, 128),
		TextXAlignment = Enum.TextXAlignment.Center,
		Parent = ring,
	})
	return btn
end

--- Ô trống trên sân (giao diện 2D dự phòng).
function CardView.slot(size, text)
	return UI.new("TextButton", {
		Name = "Slot",
		Size = UDim2.fromOffset(size.X, size.Y),
		BackgroundColor3 = Color3.fromRGB(255, 255, 255),
		BackgroundTransparency = 0.92,
		AutoButtonColor = false,
		Text = text or "",
		TextColor3 = Color3.fromRGB(170, 164, 150),
		Font = Enum.Font.Gotham,
		TextSize = 12,
	}, { UI.corner(8), UI.stroke(Color3.fromRGB(196, 164, 96), 1.5, 0.5) })
end

return CardView
