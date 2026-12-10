--[[
	Weapons: gắn vũ khí trang trí, băng tay màu và bảng tên nhân vật lên mô hình.
	Chỉ để nhìn: sát thương do Skills tính, không dựa vào va chạm của vũ khí.
]]

local Weapons = {}

local DARK = Color3.fromRGB(22, 22, 26)
local STEEL = Color3.fromRGB(170, 175, 185)

local function limb(model: Model, r15: string, r6: string): BasePart?
	return (model:FindFirstChild(r15) or model:FindFirstChild(r6)) :: BasePart?
end

local function weld(model: Model, to: BasePart?, size: Vector3, offset: CFrame, col: Color3, material: Enum.Material, shape: Enum.PartType?)
	if not to then
		return nil
	end
	local p = Instance.new("Part")
	p.Name = "VuKhi"
	p.Size = size
	p.Color = col
	p.Material = material
	p.Shape = shape or Enum.PartType.Block
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.Massless = true
	p.CastShadow = false
	p.CFrame = to.CFrame * offset
	local w = Instance.new("WeldConstraint")
	w.Part0 = to
	w.Part1 = p
	w.Parent = p
	p.Parent = model
	return p
end

local function hands(model: Model)
	return limb(model, "RightHand", "Right Arm"), limb(model, "LeftHand", "Left Arm")
end

local function handOffset(model: Model): number
	-- tay R6 dài hơn tay R15: vũ khí cần đặt thấp hơn
	return model:FindFirstChild("RightHand") and -0.3 or -1
end

local builders = {}

function builders.sword(model: Model, color: Color3)
	local r = hands(model)
	local y = handOffset(model)
	weld(model, r, Vector3.new(0.35, 0.35, 1.2), CFrame.new(0, y, 0), DARK, Enum.Material.Metal)
	weld(model, r, Vector3.new(0.25, 0.5, 4.2), CFrame.new(0, y, -2.6), STEEL, Enum.Material.Metal)
	weld(model, r, Vector3.new(0.1, 0.55, 4.0), CFrame.new(0, y + 0.05, -2.6), color, Enum.Material.Neon)
end

function builders.fists(model: Model, color: Color3)
	local r, l = hands(model)
	local y = handOffset(model)
	weld(model, r, Vector3.new(1.1, 1.1, 1.1), CFrame.new(0, y, 0), color, Enum.Material.Neon, Enum.PartType.Ball)
	weld(model, l, Vector3.new(1.1, 1.1, 1.1), CFrame.new(0, y, 0), color, Enum.Material.Neon, Enum.PartType.Ball)
end

function builders.daggers(model: Model, color: Color3)
	local r, l = hands(model)
	local y = handOffset(model)
	for _, h in { r, l } do
		weld(model, h, Vector3.new(0.15, 0.35, 2), CFrame.new(0, y, -1.2), STEEL, Enum.Material.Metal)
		weld(model, h, Vector3.new(0.06, 0.4, 1.9), CFrame.new(0, y + 0.03, -1.2), color, Enum.Material.Neon)
	end
end

function builders.pack(model: Model, color: Color3)
	local torso = limb(model, "UpperTorso", "Torso")
	weld(model, torso, Vector3.new(2, 2.2, 1), CFrame.new(0, 0, 1), Color3.fromRGB(60, 64, 50), Enum.Material.Fabric)
	weld(model, torso, Vector3.new(2.05, 0.25, 1.05), CFrame.new(0, 0.4, 1), color, Enum.Material.Neon)
	weld(model, torso, Vector3.new(0.15, 1.6, 0.15), CFrame.new(0.7, 1.6, 1.2), DARK, Enum.Material.Metal) -- ăng-ten
end

function builders.rifle(model: Model, color: Color3)
	local _, l = hands(model)
	local y = handOffset(model)
	weld(model, l, Vector3.new(0.4, 0.6, 4.4), CFrame.new(0, y, -1.6), DARK, Enum.Material.Metal)
	weld(model, l, Vector3.new(0.12, 0.12, 1.4), CFrame.new(0, y + 0.15, -4.4), DARK, Enum.Material.Metal)
	weld(model, l, Vector3.new(0.42, 0.12, 3), CFrame.new(0, y + 0.32, -1.6), color, Enum.Material.Neon)
end

function builders.kunai(model: Model, color: Color3)
	local _, l = hands(model)
	local y = handOffset(model)
	weld(model, l, Vector3.new(0.12, 0.3, 1.6), CFrame.new(0, y, -1), STEEL, Enum.Material.Metal)
	weld(model, l, Vector3.new(0.5, 0.5, 0.2), CFrame.new(0, y, 0.1), color, Enum.Material.Neon, Enum.PartType.Ball)
	local head = model:FindFirstChild("Head") :: BasePart?
	weld(model, head, Vector3.new(1.4, 0.25, 1.3), CFrame.new(0, -0.55, 0.05), color, Enum.Material.Fabric) -- khăn bịt mặt
end

--- Gắn vũ khí, băng tay, ánh sáng và bảng tên cho nhân vật.
function Weapons.equip(model: Model, hero: any, displayName: string)
	for _, d in model:GetChildren() do
		if d.Name == "VuKhi" or d.Name == "TheTen" then
			d:Destroy()
		end
	end
	local build = builders[hero.weapon]
	if build then
		build(model, hero.color)
	end
	-- băng tay màu nhân vật
	local arm = limb(model, "LeftUpperArm", "Left Arm")
	weld(model, arm, Vector3.new(1.15, 0.35, 1.15), CFrame.new(0, 0.1, 0), hero.color, Enum.Material.Neon)

	local root = model:FindFirstChild("HumanoidRootPart")
	if root and not root:FindFirstChild("HaoQuang") then
		local light = Instance.new("PointLight")
		light.Name = "HaoQuang"
		light.Color = hero.color
		light.Range = 9
		light.Brightness = 1.2
		light.Parent = root
	end

	local head = model:FindFirstChild("Head")
	if head then
		local gui = Instance.new("BillboardGui")
		gui.Name = "TheTen"
		gui.Size = UDim2.fromOffset(200, 36)
		gui.StudsOffset = Vector3.new(0, 3.2, 0)
		gui.AlwaysOnTop = true
		gui.MaxDistance = 120
		gui.Adornee = head
		local label = Instance.new("TextLabel")
		label.Size = UDim2.new(1, 0, 0, 24)
		label.BackgroundTransparency = 1
		label.Font = Enum.Font.GothamBold
		label.TextScaled = true
		label.TextColor3 = hero.color
		label.TextStrokeTransparency = 0.3
		label.Text = hero.name .. " · " .. displayName
		label.Parent = gui
		-- thanh máu trên đầu
		local back = Instance.new("Frame")
		back.Name = "MauNen"
		back.AnchorPoint = Vector2.new(0.5, 0)
		back.Position = UDim2.new(0.5, 0, 0, 27)
		back.Size = UDim2.new(0.6, 0, 0, 7)
		back.BackgroundColor3 = Color3.fromRGB(20, 20, 24)
		back.BorderSizePixel = 0
		back.Parent = gui
		local fill = Instance.new("Frame")
		fill.Name = "Mau"
		fill.Size = UDim2.fromScale(1, 1)
		fill.BackgroundColor3 = hero.color
		fill.BorderSizePixel = 0
		fill.Parent = back
		gui.Parent = model
		local hum = model:FindFirstChildOfClass("Humanoid")
		if hum then
			local function update()
				fill.Size = UDim2.fromScale(math.clamp(hum.Health / math.max(1, hum.MaxHealth), 0, 1), 1)
			end
			hum.HealthChanged:Connect(update)
			update()
		end
	end
end

return Weapons
