--!nocheck
--[[
	UI — hàm tiện ích dựng giao diện cho client.
	Mọi màn hình được thiết kế trên khung 1280x720 rồi co giãn bằng UIScale,
	nên hiển thị được trên cả PC và điện thoại (xoay ngang).
]]

local UI = {}

UI.Colors = {
	Bg = Color3.fromRGB(18, 20, 32),
	Panel = Color3.fromRGB(22, 36, 78),
	Panel2 = Color3.fromRGB(34, 54, 108),
	Accent = Color3.fromRGB(120, 210, 255),
	Gold = Color3.fromRGB(255, 205, 80),
	Text = Color3.fromRGB(240, 240, 248),
	Muted = Color3.fromRGB(160, 165, 190),
	Good = Color3.fromRGB(90, 210, 120),
	Bad = Color3.fromRGB(240, 90, 90),
	Button = Color3.fromRGB(48, 112, 230),
	Button2 = Color3.fromRGB(70, 84, 130),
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
		Font = Enum.Font.GothamBold,
		TextColor3 = UI.Colors.Text,
		TextSize = 18,
		TextWrapped = true,
	}
	for k, v in pairs(props) do
		p[k] = v
	end
	local b = UI.new("TextButton", p, { UI.corner(8) })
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
