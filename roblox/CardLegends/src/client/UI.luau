--!nocheck
--[[
	UI — hàm tiện ích dựng giao diện cho client.
	Mọi màn hình được thiết kế trên khung 1280x720 rồi co giãn bằng UIScale,
	nên hiển thị được trên cả PC và điện thoại (xoay ngang).
]]

local UI = {}

UI.Colors = {
	-- Bảng màu "đá tối + viền vàng ngà": nền than xanh rêu trong mờ,
	-- viền vàng kim nhạt, chữ màu kem. Tránh xanh dương rực.
	Bg = Color3.fromRGB(14, 16, 14),
	Panel = Color3.fromRGB(24, 28, 26),
	Panel2 = Color3.fromRGB(38, 42, 38),
	Accent = Color3.fromRGB(236, 214, 150),
	Gold = Color3.fromRGB(222, 190, 112),
	Trim = Color3.fromRGB(196, 164, 96),
	Text = Color3.fromRGB(242, 236, 220),
	Muted = Color3.fromRGB(168, 162, 146),
	Good = Color3.fromRGB(96, 176, 112),
	Bad = Color3.fromRGB(196, 72, 64),
	Button = Color3.fromRGB(52, 58, 50),
	Button2 = Color3.fromRGB(40, 42, 40),
}

--- Tạo Instance với bảng thuộc tính; children là danh sách Instance con.
function UI.new(class, props, children)
	local inst = Instance.new(class)
	for k, v in pairs(props or {}) do
		if k ~= "Parent" then
			inst[k] = v
		end
	end
	for _, c in ipairs(children or {}) do
		c.Parent = inst
	end
	if props and props.Parent then
		inst.Parent = props.Parent
	end
	return inst
end

function UI.corner(r)
	return UI.new("UICorner", { CornerRadius = UDim.new(0, r or 10) })
end

function UI.stroke(color, thickness, transparency)
	return UI.new("UIStroke", {
		Color = color or Color3.new(1, 1, 1),
		Thickness = thickness or 1.5,
		Transparency = transparency or 0,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
	})
end

function UI.padding(px)
	return UI.new("UIPadding", {
		PaddingTop = UDim.new(0, px), PaddingBottom = UDim.new(0, px),
		PaddingLeft = UDim.new(0, px), PaddingRight = UDim.new(0, px),
	})
end

function UI.label(props, children)
	local p = {
		BackgroundTransparency = 1,
		Font = Enum.Font.GothamMedium,
		TextColor3 = UI.Colors.Text,
		TextScaled = false,
		TextSize = 16,
		TextWrapped = true,
		TextXAlignment = Enum.TextXAlignment.Left,
	}
	for k, v in pairs(props) do
		p[k] = v
	end
	return UI.new("TextLabel", p, children)
end

--- Nút bấm bo góc. onClick được gọi khi bấm (chuột hoặc chạm).
function UI.button(props, onClick)
	local p = {
		AutoButtonColor = true,
		BackgroundColor3 = UI.Colors.Button,
		Font = Enum.Font.Merriweather,
		TextColor3 = UI.Colors.Text,
		TextSize = 18,
		TextWrapped = true,
	}
	for k, v in pairs(props) do
		p[k] = v
	end
	local b = UI.new("TextButton", p, {
		UI.corner(6),
		UI.stroke(UI.Colors.Trim, 1.5, 0.15),
		UI.new("UIGradient", {
			Rotation = 90,
			Color = ColorSequence.new(Color3.new(1, 1, 1), Color3.fromRGB(150, 150, 150)),
		}),
	})
	if onClick then
		b.Activated:Connect(onClick)
	end
	return b
end

--[[
	Khung 1280x720 căn giữa màn hình, tự co giãn theo kích thước màn hình.
	Trả về frame để đặt nội dung bên trong bằng tọa độ pixel của khung chuẩn.
]]
function UI.canvas(parent, name, zIndex)
	local frame = UI.new("Frame", {
		Name = name,
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.5),
		Size = UDim2.fromOffset(1280, 720),
		BackgroundTransparency = 1,
		ZIndex = zIndex or 1,
		Parent = parent,
	})
	local scale = UI.new("UIScale", { Parent = frame })
	local cam = workspace.CurrentCamera
	local function update()
		local vp = cam.ViewportSize
		scale.Scale = math.clamp(math.min(vp.X / 1280, vp.Y / 720), 0.4, 1.6)
	end
	update()
	cam:GetPropertyChangedSignal("ViewportSize"):Connect(update)
	return frame
end

--- UIScale cho các khung neo ở góc màn hình (HUD).
function UI.autoScale(frame)
	local scale = UI.new("UIScale", { Parent = frame })
	local cam = workspace.CurrentCamera
	local function update()
		local vp = cam.ViewportSize
		scale.Scale = math.clamp(math.min(vp.X / 1280, vp.Y / 720), 0.55, 1.3)
	end
	update()
	cam:GetPropertyChangedSignal("ViewportSize"):Connect(update)
	return scale
end

function UI.rgb(t)
	return Color3.fromRGB(t[1], t[2], t[3])
end

return UI
