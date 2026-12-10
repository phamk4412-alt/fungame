--[[
	Arena: dựng đấu trường bằng code khi server khởi động (không cần mô hình có sẵn).
	Sàn tròn đá tối, vòng neon đỏ, bục giữa, 8 cột che chắn, 4 bức tường đổ, tường bao.
]]

local Lighting = game:GetService("Lighting")

local Config = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared"):WaitForChild("Config"))

local Arena = {}

local RED = Color3.fromRGB(255, 34, 52)
local STONE = Color3.fromRGB(34, 34, 40)
local DARK = Color3.fromRGB(18, 18, 22)

local folder: Folder

local function part(props: { [string]: any }): BasePart
	local p = Instance.new(props.ClassName or "Part")
	props.ClassName = nil
	p.Anchored = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	for k, v in props do
		(p :: any)[k] = v
	end
	p.Parent = props.Parent or folder
	return p
end

-- Đĩa tròn nằm ngang: tâm (x, yTop - h/2, z), bán kính r, dày h.
local function disc(r: number, h: number, yTop: number, color: Color3, material: Enum.Material, name: string)
	return part({
		Name = name,
		Shape = Enum.PartType.Cylinder,
		Size = Vector3.new(h, r * 2, r * 2),
		CFrame = CFrame.new(0, yTop - h / 2, 0) * CFrame.Angles(0, 0, math.rad(90)),
		Color = color,
		Material = material,
	})
end

local function ringAt(r: number, yTop: number)
	-- vòng neon = đĩa neon to hơn nằm dưới đĩa đá nhỏ hơn một chút
	disc(r + 0.8, 0.2, yTop + 0.06, RED, Enum.Material.Neon, "VongNeon")
	disc(r, 0.25, yTop + 0.1, STONE, Enum.Material.Slate, "VongDa")
end

local function pillar(angle: number, dist: number)
	local pos = Vector3.new(math.cos(angle) * dist, 0, math.sin(angle) * dist)
	local cf = CFrame.lookAt(pos, Vector3.zero)
	part({ Name = "Cot", Size = Vector3.new(6, 18, 6), CFrame = cf + Vector3.new(0, 9, 0), Color = DARK, Material = Enum.Material.Concrete })
	-- dải neon đỏ bốn mặt
	for i = 0, 3 do
		local face = cf * CFrame.Angles(0, math.rad(90 * i), 0)
		part({
			Name = "DaiNeon",
			Size = Vector3.new(0.6, 14, 0.2),
			CFrame = face * CFrame.new(0, 9, -3.05),
			Color = RED,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
	end
	local cap = part({ Name = "DinhCot", Size = Vector3.new(7, 1, 7), CFrame = cf + Vector3.new(0, 18.5, 0), Color = STONE, Material = Enum.Material.Slate })
	local light = Instance.new("PointLight")
	light.Color = RED
	light.Range = 22
	light.Brightness = 1.6
	light.Parent = cap
end

local function brokenWall(angle: number, dist: number)
	local pos = Vector3.new(math.cos(angle) * dist, 0, math.sin(angle) * dist)
	local cf = CFrame.lookAt(pos, Vector3.zero)
	part({ Name = "Tuong", Size = Vector3.new(14, 5, 2), CFrame = cf + Vector3.new(0, 2.5, 0), Color = STONE, Material = Enum.Material.Brick })
	part({ Name = "Tuong", Size = Vector3.new(5, 3, 2), CFrame = cf * CFrame.new(-4.5, 6.5, 0) * CFrame.Angles(0, 0, math.rad(8)), Color = STONE, Material = Enum.Material.Brick })
	part({ Name = "VienNeon", Size = Vector3.new(14.2, 0.25, 2.2), CFrame = cf + Vector3.new(0, 5.05, 0), Color = RED, Material = Enum.Material.Neon, CanCollide = false })
end

local function boundary(radius: number)
	local n = 40
	local seg = 2 * math.pi * radius / n + 1
	for i = 1, n do
		local a = (i / n) * math.pi * 2
		local pos = Vector3.new(math.cos(a) * radius, 0, math.sin(a) * radius)
		local cf = CFrame.lookAt(pos, Vector3.zero)
		part({ Name = "TuongBao", Size = Vector3.new(seg, 6, 3), CFrame = cf + Vector3.new(0, 3, 0), Color = DARK, Material = Enum.Material.Concrete })
		part({ Name = "VienBao", Size = Vector3.new(seg, 0.3, 3.2), CFrame = cf + Vector3.new(0, 6.1, 0), Color = RED, Material = Enum.Material.Neon, CanCollide = false })
		part({ Name = "RaoVoHinh", Size = Vector3.new(seg, 60, 3), CFrame = cf + Vector3.new(0, 36, 0), Transparency = 1, CanQuery = false })
		if i % 5 == 0 then
			-- đuốc
			part({ Name = "Duoc", Size = Vector3.new(2, 12, 2), CFrame = cf * CFrame.new(0, 6, 1.5), Color = DARK, Material = Enum.Material.Metal })
			local post = part({ Name = "DauDuoc", Size = Vector3.new(2.6, 0.8, 2.6), CFrame = cf * CFrame.new(0, 12.4, 1.5), Color = RED, Material = Enum.Material.Neon, CanCollide = false })
			local fire = Instance.new("Fire")
			fire.Color = RED
			fire.SecondaryColor = Color3.fromRGB(255, 150, 60)
			fire.Size = 6
			fire.Heat = 12
			fire.Parent = post
			local l = Instance.new("PointLight")
			l.Color = Color3.fromRGB(255, 90, 60)
			l.Range = 30
			l.Brightness = 2
			l.Parent = post
		end
	end
end

local function centerPlatform()
	disc(13.5, 3, 3, STONE, Enum.Material.Slate, "BucGiua")
	disc(14.3, 0.3, 0.2, RED, Enum.Material.Neon, "VienBuc")
	-- huy hiệu biệt đội: hình thoi lồng nhau trên mặt bục
	part({ Name = "HuyHieu", Size = Vector3.new(9, 0.2, 9), CFrame = CFrame.new(0, 3.05, 0) * CFrame.Angles(0, math.rad(45), 0), Color = RED, Material = Enum.Material.Neon, CanCollide = false })
	part({ Name = "HuyHieu", Size = Vector3.new(6.6, 0.25, 6.6), CFrame = CFrame.new(0, 3.1, 0) * CFrame.Angles(0, math.rad(45), 0), Color = DARK, Material = Enum.Material.Slate, CanCollide = false })
	part({ Name = "HuyHieu", Size = Vector3.new(3, 0.3, 3), CFrame = CFrame.new(0, 3.15, 0), Color = RED, Material = Enum.Material.Neon, CanCollide = false })
	-- bậc lên bục bốn hướng
	for i = 0, 3 do
		local a = math.rad(90 * i + 45)
		local pos = Vector3.new(math.cos(a) * 15, 0, math.sin(a) * 15)
		part({ Name = "Bac", Size = Vector3.new(6, 1.5, 4), CFrame = CFrame.lookAt(pos, Vector3.zero) + Vector3.new(0, 0.75, 0), Color = STONE, Material = Enum.Material.Slate })
	end
end

local function spawns(radius: number): { CFrame }
	local list = {}
	for i = 1, 8 do
		local a = (i / 8) * math.pi * 2 + math.rad(22.5)
		local pos = Vector3.new(math.cos(a) * radius, 0.6, math.sin(a) * radius)
		local cf = CFrame.lookAt(pos, Vector3.new(0, 0.6, 0))
		local sp = Instance.new("SpawnLocation")
		sp.Name = "DiemHoiSinh"
		sp.Anchored = true
		sp.Size = Vector3.new(6, 1, 6)
		sp.CFrame = cf
		sp.Transparency = 1
		sp.CanCollide = false
		sp.Neutral = true
		sp.Duration = Config.SPAWN_SHIELD
		sp.Parent = folder
		part({ Name = "VongHoiSinh", Shape = Enum.PartType.Cylinder, Size = Vector3.new(0.15, 7, 7), CFrame = CFrame.new(pos.X, 0.08, pos.Z) * CFrame.Angles(0, 0, math.rad(90)), Color = RED, Material = Enum.Material.Neon, Transparency = 0.5, CanCollide = false })
		table.insert(list, cf + Vector3.new(0, 3, 0))
	end
	return list
end

local function lighting()
	Lighting.ClockTime = 18.7
	Lighting.Brightness = 2
	Lighting.Ambient = Color3.fromRGB(40, 30, 36)
	Lighting.OutdoorAmbient = Color3.fromRGB(90, 70, 80)
	Lighting.EnvironmentDiffuseScale = 0.5
	Lighting.EnvironmentSpecularScale = 0.6
	local atm = Lighting:FindFirstChildOfClass("Atmosphere") or Instance.new("Atmosphere")
	atm.Density = 0.32
	atm.Color = Color3.fromRGB(200, 120, 120)
	atm.Decay = Color3.fromRGB(90, 40, 50)
	atm.Glare = 0.4
	atm.Haze = 1.4
	atm.Parent = Lighting
	local bloom = Lighting:FindFirstChildOfClass("BloomEffect") or Instance.new("BloomEffect")
	bloom.Intensity = 0.8
	bloom.Size = 30
	bloom.Threshold = 1.4
	bloom.Parent = Lighting
	local cc = Lighting:FindFirstChild("DauTruongMau") or Instance.new("ColorCorrectionEffect")
	cc.Name = "DauTruongMau"
	cc.Contrast = 0.12
	cc.Saturation = 0.08
	cc.Parent = Lighting
end

--- Dựng đấu trường. Trả về { folder, spawns, rayParams, floorY }.
function Arena.build()
	-- dọn sàn mẫu của Roblox nếu có
	for _, name in { "Baseplate", "SpawnLocation" } do
		local old = workspace:FindFirstChild(name)
		if old then
			old:Destroy()
		end
	end
	local old = workspace:FindFirstChild("DauTruong_Arena")
	if old then
		old:Destroy()
	end

	folder = Instance.new("Folder")
	folder.Name = "DauTruong_Arena"
	folder.Parent = workspace

	local R = Config.ARENA_RADIUS
	disc(R + 2, 4, 0, STONE, Enum.Material.Slate, "San")
	disc(R + 40, 2, -6, Color3.fromRGB(14, 10, 14), Enum.Material.Basalt, "NenNgoai")
	ringAt(R - 6, 0)
	ringAt(34, 0)
	centerPlatform()
	for i = 0, 7 do
		pillar(math.rad(45 * i + 22.5), 46)
	end
	for i = 0, 3 do
		brokenWall(math.rad(90 * i), 27)
	end
	boundary(R)
	lighting()

	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	params.FilterDescendantsInstances = { folder }

	return {
		folder = folder,
		spawns = spawns(R - 14),
		rayParams = params,
		floorY = 0,
	}
end

return Arena
