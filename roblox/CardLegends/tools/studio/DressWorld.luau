--!nocheck
--[[
	DressWorld — chạy trong Roblox Studio (chế độ Edit, command bar hoặc MCP execute_luau).

	Thay đồ trang trí dựng bằng khối của WorldBuilder bằng model thật lấy từ
	ServerStorage.CardLegendsAssets (nhà, cây, đá, đèn, lâu đài từ Creator Store,
	đã xoá hết script bên trong). Thư viện model nằm trong file place, nên phải
	lưu place (Ctrl+S) sau khi chạy.

	Giữ nguyên phần chức năng: Spawn, NPC, sàn đấu, bục PvP, đường đi.
	Chạy lại nhiều lần được: lần sau xoá thư mục Dressing cũ rồi đặt lại.
]]

local Lighting = game:GetService("Lighting")
local ServerStorage = game:GetService("ServerStorage")

local lib = ServerStorage:WaitForChild("CardLegendsAssets")
local world = workspace:WaitForChild("CardLegendsWorld")
local terrain = workspace.Terrain

-- ===== 1. Xoá đồ trang trí cũ (khối, crystal neon, linh thú khối, đảo bay, chữ to) =====
for _, name in ipairs({ "Houses", "Ruins", "Nature", "FloatingIslands", "Castle", "Spirits", "Motes", "CrystalMonument", "Dressing" }) do
	local f = world:FindFirstChild(name)
	if f then
		f:Destroy()
	end
end
for _, d in ipairs(world:GetDescendants()) do
	if d.Name == "CrystalCluster" or d.Name == "LampPost" then
		d:Destroy()
	end
end

-- ===== 2. Vật liệu tự nhiên cho quảng trường, đường, sàn đấu =====
local STONE = Color3.fromRGB(150, 144, 132)
local STONE_DARK = Color3.fromRGB(104, 100, 94)
local WOOD = Color3.fromRGB(92, 66, 44)
for _, d in ipairs(world:GetDescendants()) do
	if d:IsA("BasePart") then
		if d.Material == Enum.Material.Neon then
			-- bỏ neon: đổi thành đá tối, chỉ giữ lửa ở chậu than
			if not d.Name:find("Fire") and not d.Name:find("Flame") then
				d.Material = Enum.Material.Slate
				d.Color = STONE_DARK
			end
		end
		if d.Material == Enum.Material.SmoothPlastic and d.Color.R > 0.8 and d.Color.G > 0.6 and d.Color.B < 0.5 then
			-- viền vàng nhựa -> đồng cũ
			d.Material = Enum.Material.Slate
			d.Color = Color3.fromRGB(120, 98, 66)
		end
	end
end
local G = world.Ground
local function mat(name, m, c)
	for _, p in ipairs(G:GetChildren()) do
		if p.Name == name then
			p.Material = m
			p.Color = c
		end
	end
end
mat("Plaza", Enum.Material.Cobblestone, STONE)
mat("PlazaGoldRing", Enum.Material.Slate, STONE_DARK)
mat("PlazaInner", Enum.Material.Slate, Color3.fromRGB(128, 124, 116))
mat("PlazaInlay", Enum.Material.Cobblestone, STONE_DARK)
mat("PlazaInner2", Enum.Material.Slate, Color3.fromRGB(138, 132, 122))
mat("RoadToArena", Enum.Material.Cobblestone, STONE)
mat("RoadEdge", Enum.Material.Slate, STONE_DARK)
mat("PathToLake", Enum.Material.Cobblestone, Color3.fromRGB(140, 132, 118))

-- Biển tên to trên trời: thu nhỏ lại, chỉ hiện khi đến gần
for _, bb in ipairs(world:GetDescendants()) do
	if bb:IsA("BillboardGui") and bb.Name == "Sign" then
		local isQuest = bb.Parent and bb.Parent.Name == "QuestMark"
		if not isQuest then
			bb.Size = UDim2.fromOffset(220, 44)
			bb.MaxDistance = 70
			for _, t in ipairs(bb:GetDescendants()) do
				if t:IsA("TextLabel") then
					t.TextScaled = true
					t.Font = Enum.Font.Merriweather
					t.TextColor3 = Color3.fromRGB(244, 232, 204)
					t.TextStrokeTransparency = 0.5
				end
			end
		end
	end
end

-- Núi: trường độ cao bằng noise trong vành 200..640 studs quanh làng (xoá vành cũ trước)
if terrain:GetAttribute("CL_MountainsV") ~= 3 then
	terrain:SetAttribute("CL_MountainsV", 3)
	local C0 = Vector3.new(0, 0, -120)
	local CELL = 12
	local function fbm(x, z)
		local v, amp, f = 0, 1, 1 / 260
		for _ = 1, 4 do
			v += amp * math.noise(x * f, z * f, 7.3)
			amp *= 0.5
			f *= 2.1
		end
		return v
	end
	for x = -640, 640, CELL do
		for z = -760, 520, CELL do
			local r = (Vector3.new(x, 0, z) - C0).Magnitude
			if r > 200 and r < 640 then
				terrain:FillBlock(CFrame.new(x, 150, z), Vector3.new(CELL, 300, CELL), Enum.Material.Air)
				local t = math.clamp((r - 230) / 190, 0, 1)
				t = t * t * (3 - 2 * t)
				local h = t * (70 + 150 * (fbm(x, z) * 0.5 + 0.5)) + 2
				local top = h > 85 and Enum.Material.Rock or Enum.Material.Grass
				if h > 10 then
					terrain:FillBlock(CFrame.new(x, (h - 8 - 12) / 2, z), Vector3.new(CELL, h - 8 + 12, CELL), Enum.Material.Rock)
					terrain:FillBall(Vector3.new(x, h - 8, z), CELL * 0.85, top)
				else
					terrain:FillBlock(CFrame.new(x, -6, z), Vector3.new(CELL, 12, CELL), Enum.Material.Grass)
				end
			end
		end
	end
end

local rayParams = RaycastParams.new()
rayParams.FilterType = Enum.RaycastFilterType.Include
rayParams.FilterDescendantsInstances = { terrain }
--- Độ cao mặt đất Terrain tại (x, z), để cây/đá nằm đúng trên sườn đồi
local function ground(p)
	local hit = workspace:Raycast(Vector3.new(p.X, 500, p.Z), Vector3.new(0, -600, 0), rayParams)
	return Vector3.new(p.X, hit and hit.Position.Y or p.Y, p.Z), hit and hit.Material
end

-- ===== 3. Đặt model =====
local dressing = Instance.new("Folder")
dressing.Name = "Dressing"
dressing.Parent = world

local seed = 4412
local function rnd()
	seed = (seed * 1103515245 + 12345) % 2147483648
	return seed / 2147483648
end
local function rr(a, b)
	return a + (b - a) * rnd()
end

-- Góc xoay thêm để mặt tiền của từng loại model quay đúng hướng (đo bằng mắt trong Studio)
local FRONT = { Cottage = 0, StoneHouse = 0, Tavern = 0, Smithy = 0, MarketStall = 0, Windmill = 0, Watchtower = 0 }

--- Đặt pivot của model mẫu ở tâm đáy theo hộp bao thẳng trục thế giới.
--- (GetBoundingBox xoay theo PrimaryPart; mesh nhập từ FBX hay bị xoay nên đáy sai.)
local function normalize(m)
	if m:GetAttribute("CL_PivotFixed") == 2 then
		return
	end
	local minV = Vector3.new(math.huge, math.huge, math.huge)
	local maxV = -minV
	for _, d in ipairs(m:GetDescendants()) do
		if d:IsA("BasePart") and d.Transparency < 1 then
			local h = d.Size / 2
			for _, sx in ipairs({ -1, 1 }) do
				for _, sy in ipairs({ -1, 1 }) do
					for _, sz in ipairs({ -1, 1 }) do
						local c = d.CFrame * Vector3.new(h.X * sx, h.Y * sy, h.Z * sz)
						minV = minV:Min(c)
						maxV = maxV:Max(c)
					end
				end
			end
		end
	end
	local mid = (minV + maxV) / 2
	-- Có PrimaryPart thì GetPivot dùng PrimaryPart và bỏ qua WorldPivot, nên bỏ PrimaryPart
	m.PrimaryPart = nil
	m.WorldPivot = CFrame.new(mid.X, minV.Y, mid.Z)
	m:SetAttribute("CL_PivotFixed", 2)
end
for _, m in ipairs(lib:GetChildren()) do
	if m:IsA("Model") and not m.Name:find("Rig$") then
		normalize(m)
	end
end

local function place(name, pos, yaw, scale, parent)
	local tpl = lib:FindFirstChild(name)
	if not tpl then
		warn("Thiếu model " .. name)
		return nil
	end
	local m = tpl:Clone()
	if scale and scale ~= 1 then
		m:ScaleTo(scale)
	end
	m:PivotTo(CFrame.new(pos) * CFrame.Angles(0, math.rad((yaw or 0) + (FRONT[name] or 0)), 0))
	m.Parent = parent or dressing
	return m
end

local function facing(pos, target)
	local d = target - pos
	return math.deg(math.atan2(-d.X, -d.Z))
end

local CENTER = Vector3.new(0, 0, 0)

-- Thanh kiếm trong đá ở giữa quảng trường (thay cột pha lê phát sáng)
place("SwordStone", Vector3.new(0, 0.45, 0), 20, 2.4)

-- Nhà quanh quảng trường, quay mặt vào giữa
local houses = {
	{ "Tavern", Vector3.new(-30, 0, -52) },
	{ "StoneHouse", Vector3.new(-58, 0, -18) },
	{ "Cottage", Vector3.new(-48, 0, 40) },
	{ "Smithy", Vector3.new(44, 0, 44) },
	{ "Cottage", Vector3.new(60, 0, -10) },
	{ "StoneHouse", Vector3.new(32, 0, -54) },
	{ "Cottage", Vector3.new(-14, 0, 62) },
	{ "Tavern", Vector3.new(-82, 0, 16) },
	{ "StoneHouse", Vector3.new(-76, 0, -56) },
	{ "Cottage", Vector3.new(74, 0, 34) },
}
for _, h in ipairs(houses) do
	place(h[1], ground(h[2]) - Vector3.new(0, 0.4, 0), facing(h[2], CENTER), 2.3)
end

-- Sạp chợ ở rìa quảng trường
for i, a in ipairs({ 140, 165, 195 }) do
	local r = 36
	local p = Vector3.new(math.cos(math.rad(a)) * r, 0, math.sin(math.rad(a)) * r)
	place("MarketStall", ground(p), facing(p, CENTER), 1.7)
end

-- Cối xay gió, tháp canh, xe cỏ, bù nhìn
place("Windmill", ground(Vector3.new(-120, 0, 70)) - Vector3.new(0, 0.5, 0), 30, 2.6)
place("Scarecrow", ground(Vector3.new(-100, 0, 92)), 10, 1.6)
place("HayCart", ground(Vector3.new(-96, 0, 60)), 70, 1.8)

-- Đèn đường: dọc đường lên đấu trường và quanh quảng trường
for z = -36, -108, -16 do
	place("Lamp", Vector3.new(-8, 0.3, z), 90, 1.25)
	place("Lamp", Vector3.new(8, 0.3, z), -90, 1.25)
end
for i = 0, 7 do
	local a = math.rad(i * 45 + 22.5)
	local p = Vector3.new(math.cos(a) * 29, 0.45, math.sin(a) * 29)
	place("Lamp", p, facing(p, CENTER) + 180, 1.25)
end
for _, deg in ipairs({ 125, 165, 205, 300 }) do -- tránh chỗ Trưởng Làng (~54°), đường lên đấu trường (270°) và lối ra hồ (0°)
	local a = math.rad(deg)
	local p = Vector3.new(math.cos(a) * 23, 0.45, math.sin(a) * 23)
	place("Bench", p, facing(p, CENTER), 1.1)
end

-- Cây và bụi: rải ngẫu nhiên (cố định) quanh làng, tránh đường, hồ, sàn đấu
local function blocked(p)
	if p.Magnitude < 70 then
		return true
	end
	for _, h in ipairs(houses) do
		if (p - h[2]).Magnitude < 22 then
			return true
		end
	end
	if math.abs(p.X) < 26 and p.Z < 0 and p.Z > -125 then
		return true
	end
	if (p - Vector3.new(0, 0, -150)).Magnitude < 58 then
		return true
	end
	if (p - Vector3.new(112, 0, -40)).Magnitude < 50 then
		return true
	end
	if p.X > 20 and p.X < 90 and math.abs(p.Z + 20) < 10 then
		return true
	end
	if (p - Vector3.new(-170, 0, -340)).Magnitude < 125 then
		return true
	end
	if (p - Vector3.new(-120, 0, 70)).Magnitude < 30 then
		return true
	end
	return false
end
local trees = {}
for i = 1, 20 do
	trees[i] = string.format("Tree_%02d", i)
end
local placed = 0
local tries = 0
while placed < 120 and tries < 3000 do
	tries += 1
	local a = rr(0, math.pi * 2)
	local r = rr(72, 330)
	local p = Vector3.new(math.cos(a) * r, 0, math.sin(a) * r)
	local g, gm = ground(p)
	if not blocked(p) and gm ~= Enum.Material.Water and gm ~= Enum.Material.Rock then
		local name = trees[math.floor(rr(1, 19.99))] -- bỏ Tree_20 (quá cao)
		place(name, g - Vector3.new(0, 0.5, 0), rr(0, 360), rr(0.5, 0.75))
		placed += 1
		if rnd() < 0.5 then
			local q = p + Vector3.new(rr(-12, 12), 0, rr(-12, 12))
			if not blocked(q) then
				place("Bush_0" .. math.floor(rr(1, 3.99)), ground(q), rr(0, 360), rr(0.7, 1.1))
			end
		end
	end
end

-- Bụi cây sát nhà cho đỡ trống
for _, h in ipairs(houses) do
	local side = h[2].Unit
	for k = 1, 2 do
		local q = h[2] + side * rr(10, 16) + Vector3.new(rr(-10, 10), 0, rr(-10, 10))
		place("Bush_0" .. math.floor(rr(1, 3.99)), q, rr(0, 360), rr(0.5, 0.8))
	end
end

-- Đá rêu quanh hồ và rải rác
for i = 1, 16 do
	local a = rr(0, math.pi * 2)
	local p = Vector3.new(112, 0, -40) + Vector3.new(math.cos(a), 0, math.sin(a)) * rr(36, 48)
	place("Mossy_Rock_" .. math.floor(rr(1, 32.99)), ground(p) - Vector3.new(0, 0.6, 0), rr(0, 360), rr(3, 6))
end
for i = 1, 26 do
	local a = rr(0, math.pi * 2)
	local r = rr(80, 240)
	local p = Vector3.new(math.cos(a) * r, 0, math.sin(a) * r)
	if not blocked(p) then
		local group = rnd() < 0.4
		local name = (group and "Mossy_Rock_Group_" .. math.floor(rr(1, 14.99))) or ("Plain_Rock_" .. math.floor(rr(1, 32.99)))
		place(name, ground(p) - Vector3.new(0, 0.8, 0), rr(0, 360), group and rr(2.2, 3.4) or rr(3, 7))
	end
end
-- Đá lớn hai bên cổng đấu trường
for _, x in ipairs({ -40, 40 }) do
	place("Mossy_Rock_Group_" .. (x < 0 and 3 or 7), Vector3.new(x, -0.8, -112), x < 0 and 40 or 220, 3.2)
end

-- Lâu đài ở xa làm nền
place("Castle", ground(Vector3.new(-190, 0, -390)) - Vector3.new(0, 4, 0), 25, 0.75)

-- ===== 4. Ánh sáng tự nhiên =====
Lighting.ClockTime = 15.6
Lighting.GeographicLatitude = 35
Lighting.Brightness = 2.4
Lighting.Ambient = Color3.fromRGB(62, 64, 72)
Lighting.OutdoorAmbient = Color3.fromRGB(118, 118, 126)
Lighting.ColorShift_Top = Color3.fromRGB(255, 244, 228)
Lighting.ColorShift_Bottom = Color3.fromRGB(0, 0, 0)
Lighting.EnvironmentDiffuseScale = 1
Lighting.EnvironmentSpecularScale = 0.6
Lighting.ExposureCompensation = 0
Lighting.GlobalShadows = true
Lighting.ShadowSoftness = 0.15
for _, e in ipairs(Lighting:GetChildren()) do
	if e:IsA("BloomEffect") then
		e.Intensity = 0.25
		e.Size = 24
		e.Threshold = 2.4
	elseif e:IsA("ColorCorrectionEffect") then
		e.Saturation = 0.04
		e.Contrast = 0.1
		e.Brightness = 0
		e.TintColor = Color3.fromRGB(255, 249, 240)
	elseif e:IsA("SunRaysEffect") then
		e.Intensity = 0.04
		e.Spread = 0.6
	elseif e:IsA("Atmosphere") then
		e.Density = 0.32
		e.Offset = 0.1
		e.Color = Color3.fromRGB(198, 206, 214)
		e.Decay = Color3.fromRGB(110, 120, 132)
		e.Glare = 0.2
		e.Haze = 1.4
	end
end

-- ===== 5. Màu Terrain thật hơn, núi bao quanh =====
terrain:SetMaterialColor(Enum.Material.Grass, Color3.fromRGB(98, 128, 62))
terrain:SetMaterialColor(Enum.Material.LeafyGrass, Color3.fromRGB(86, 116, 56))
terrain:SetMaterialColor(Enum.Material.Rock, Color3.fromRGB(116, 112, 106))
terrain:SetMaterialColor(Enum.Material.Pavement, Color3.fromRGB(140, 134, 124))
terrain:SetMaterialColor(Enum.Material.Ground, Color3.fromRGB(104, 88, 66))
terrain.WaterColor = Color3.fromRGB(36, 92, 104)
terrain.WaterTransparency = 0.4
terrain.WaterReflectance = 0.5
terrain.GrassLength = 0.7

-- Cỏ mọc xuyên mặt quảng trường/đường: đổi cỏ dưới các mặt đá thành Pavement (không có cỏ)
local function noGrass(cf, size)
	local half = size / 2
	local region = Region3.new(cf.Position - Vector3.new(half.X, 6, half.Z), cf.Position + Vector3.new(half.X, 2, half.Z)):ExpandToGrid(4)
	terrain:ReplaceMaterial(region, 4, Enum.Material.Grass, Enum.Material.Pavement)
	terrain:ReplaceMaterial(region, 4, Enum.Material.LeafyGrass, Enum.Material.Pavement)
end
noGrass(CFrame.new(0, 0, 0), Vector3.new(64, 0, 64))
noGrass(CFrame.new(0, 0, -72), Vector3.new(16, 0, 88))
noGrass(CFrame.new(0, 0, -150), Vector3.new(72, 0, 72))
noGrass(CFrame.new(58, 0, -20), Vector3.new(62, 0, 10))

-- Đấu trường: bỏ đá trắng/xanh, dùng đá xám ấm và cờ đỏ sậm
for _, d in ipairs(world.Arena:GetDescendants()) do
	if d:IsA("BasePart") then
		if d.Material == Enum.Material.Marble then
			local light = d.Color.R > 0.85
			d.Material = (d.Name == "Stand" or d.Name == "Pillar" or d.Name == "ArchPillar") and Enum.Material.Cobblestone or Enum.Material.Slate
			d.Color = light and Color3.fromRGB(150, 144, 134) or Color3.fromRGB(124, 118, 110)
			if d.Name == "ArenaRing" then
				d.Color = Color3.fromRGB(96, 58, 46)
			elseif d.Name == "ArenaFloor" then
				d.Material = Enum.Material.Cobblestone
				d.Color = Color3.fromRGB(138, 130, 118)
			end
		elseif d.Name == "Banner" then
			d.Color = d.Color.B > 0.9 and Color3.fromRGB(214, 200, 168) or Color3.fromRGB(122, 34, 30)
		end
	end
end
-- Lửa chậu than và đèn: màu lửa ấm thay vì xanh lam
local WARM = Color3.fromRGB(255, 170, 96)
for _, d in ipairs(world:GetDescendants()) do
	if d:IsA("Fire") then
		d.Color = Color3.fromRGB(255, 140, 60)
		d.SecondaryColor = Color3.fromRGB(255, 70, 20)
	elseif d:IsA("PointLight") and not d:IsDescendantOf(dressing) then
		d.Color = WARM
		d.Brightness = math.min(d.Brightness, 1.2)
	end
end
for _, d in ipairs(world.DuelPads:GetDescendants()) do
	if d:IsA("BasePart") and (d.Material == Enum.Material.Marble or d.Material == Enum.Material.Glass) then
		d.Material = Enum.Material.Slate
		d.Color = Color3.fromRGB(118, 112, 104)
	end
end

return "Dressing: " .. #dressing:GetChildren() .. " model"
