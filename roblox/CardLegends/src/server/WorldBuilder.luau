--!nocheck
--[[
	WorldBuilder — dựng Làng Khởi Nguyên (Origin Village) và Đấu Trường bằng code.

	Dùng ở 2 nơi:
	  1) Công cụ build (Lune) gọi để "nướng" sẵn bản đồ vào file CardLegends.rbxlx,
	     nên mở file trong Studio là thấy làng ngay ở chế độ Edit.
	  2) Máy chủ gọi lúc chạy nếu Workspace chưa có "CardLegendsWorld" (ví dụ khi dùng Rojo
	     sync vào một place trống).

	R là bảng kiểu dữ liệu Roblox truyền vào (Instance, Vector3, CFrame, Color3, Enum, UDim2,
	ColorSequence, NumberSequence, NumberRange) để chạy được cả trong Roblox lẫn Lune.

	Tọa độ quan trọng được trả về trong bảng Layout để máy chủ dùng (bục PvP, NPC...).
]]

local WorldBuilder = {}

WorldBuilder.Layout = {
	Spawn = { 0, 1, 26 },
	Plaza = { 0, 0, 0 },
	Elder = { 10, 0, 12 },
	ArenaCenter = { 0, 0, -150 },
	PadA = { -12, 0, -150 },
	PadB = { 12, 0, -150 },
	Champion = { 0, 0, -172 },
}

function WorldBuilder.build(parent, R, lighting)
	local Instance, Vector3, CFrame, Color3, Enum, UDim2 = R.Instance, R.Vector3, R.CFrame, R.Color3, R.Enum, R.UDim2
	local L = WorldBuilder.Layout
	local function v3(t, dy)
		return Vector3.new(t[1], t[2] + (dy or 0), t[3])
	end
	local function rgb(r, g, b)
		return Color3.fromRGB(r, g, b)
	end

	local world = Instance.new("Model")
	world.Name = "CardLegendsWorld"

	local function folder(name)
		local f = Instance.new("Folder")
		f.Name = name
		f.Parent = world
		return f
	end

	local function part(p, props)
		local inst = Instance.new(props.Class or "Part")
		inst.Anchored = true
		inst.TopSurface = Enum.SurfaceType.Smooth
		inst.BottomSurface = Enum.SurfaceType.Smooth
		for k, v in pairs(props) do
			if k ~= "Class" then
				inst[k] = v
			end
		end
		inst.Parent = p
		return inst
	end

	-- Đĩa tròn nằm ngang (Cylinder trong Roblox nằm theo trục X, nên xoay 90°)
	local function disc(p, name, center, radius, height, color, material)
		return part(p, {
			Name = name,
			Shape = Enum.PartType.Cylinder,
			Size = Vector3.new(height, radius * 2, radius * 2),
			CFrame = CFrame.new(center) * CFrame.Angles(0, 0, math.rad(90)),
			Color = color,
			Material = material or Enum.Material.SmoothPlastic,
		})
	end

	local function column(p, name, base, radius, height, color, material)
		return part(p, {
			Name = name,
			Shape = Enum.PartType.Cylinder,
			Size = Vector3.new(height, radius * 2, radius * 2),
			CFrame = CFrame.new(base + Vector3.new(0, height / 2, 0)) * CFrame.Angles(0, 0, math.rad(90)),
			Color = color,
			Material = material or Enum.Material.SmoothPlastic,
		})
	end

	local function light(p, color, range, brightness)
		local l = Instance.new("PointLight")
		l.Color = color
		l.Range = range or 16
		l.Brightness = brightness or 1.5
		l.Parent = p
		return l
	end

	local function sign(p, text, sub, color, offsetY, size)
		local bb = Instance.new("BillboardGui")
		bb.Name = "Sign"
		bb.Size = size or UDim2.new(0, 260, 0, 70)
		bb.StudsOffset = Vector3.new(0, offsetY or 4, 0)
		bb.AlwaysOnTop = false
		bb.MaxDistance = 140
		bb.LightInfluence = 0
		local t = Instance.new("TextLabel")
		t.BackgroundTransparency = 1
		t.Size = UDim2.new(1, 0, sub and 0.62 or 1, 0)
		t.Font = Enum.Font.FredokaOne
		t.TextScaled = true
		t.Text = text
		t.TextColor3 = color or rgb(255, 240, 200)
		t.TextStrokeTransparency = 0.2
		t.Parent = bb
		if sub then
			local s = Instance.new("TextLabel")
			s.BackgroundTransparency = 1
			s.Position = UDim2.new(0, 0, 0.62, 0)
			s.Size = UDim2.new(1, 0, 0.38, 0)
			s.Font = Enum.Font.GothamMedium
			s.TextScaled = true
			s.Text = sub
			s.TextColor3 = rgb(230, 230, 230)
			s.TextStrokeTransparency = 0.4
			s.Parent = bb
		end
		bb.Parent = p
		return bb
	end

	-- ============ Mặt đất & đường ============
	local ground = folder("Ground")
	part(ground, {
		Name = "Grass", Size = Vector3.new(520, 4, 520), CFrame = CFrame.new(0, -2, -60),
		Color = rgb(96, 160, 72), Material = Enum.Material.Grass,
	})
	disc(ground, "Plaza", Vector3.new(0, 0.1, 0), 30, 0.4, rgb(196, 182, 156), Enum.Material.Cobblestone)
	part(ground, {
		Name = "RoadToArena", Size = Vector3.new(12, 0.4, 96), CFrame = CFrame.new(0, 0.1, -76),
		Color = rgb(170, 150, 120), Material = Enum.Material.Cobblestone,
	})
	-- Đèn dọc đường
	for i = 0, 5 do
		for _, x in ipairs({ -8, 8 }) do
			local z = -34 - i * 17
			part(ground, {
				Name = "LampPost", Size = Vector3.new(0.6, 7, 0.6), CFrame = CFrame.new(x, 3.5, z),
				Color = rgb(60, 50, 45), Material = Enum.Material.Wood,
			})
			local lamp = part(ground, {
				Name = "Lamp", Size = Vector3.new(1.4, 1.4, 1.4), CFrame = CFrame.new(x, 7.6, z),
				Color = rgb(255, 210, 120), Material = Enum.Material.Neon,
			})
			light(lamp, rgb(255, 200, 120), 18, 1.2)
		end
	end

	local spawn = part(world, {
		Class = "SpawnLocation", Name = "VillageSpawn", Size = Vector3.new(8, 1, 8), CFrame = CFrame.new(v3(L.Spawn, -0.4)),
		Color = rgb(120, 200, 255), Material = Enum.Material.Neon, Transparency = 0.35, CanCollide = true,
	})
	spawn.Duration = 0
	spawn.Neutral = true

	-- ============ Tượng Tinh Thạch giữa quảng trường ============
	local mon = folder("CrystalMonument")
	column(mon, "Pedestal", Vector3.new(0, 0, 0), 6, 1.5, rgb(120, 115, 130), Enum.Material.Slate)
	column(mon, "Pedestal2", Vector3.new(0, 1.5, 0), 4.5, 1.2, rgb(150, 145, 160), Enum.Material.Slate)
	local core = part(mon, {
		Name = "Core", Size = Vector3.new(3.2, 9, 3.2),
		CFrame = CFrame.new(0, 8, 0) * CFrame.Angles(0, math.rad(45), 0) * CFrame.Angles(0, 0, math.rad(8)),
		Color = rgb(120, 230, 255), Material = Enum.Material.Neon, Transparency = 0.15,
	})
	light(core, rgb(120, 220, 255), 30, 2)
	local sparkle = Instance.new("ParticleEmitter")
	sparkle.Rate = 12
	sparkle.Lifetime = R.NumberRange.new(2, 3.5)
	sparkle.Speed = R.NumberRange.new(1, 3)
	sparkle.LightEmission = 1
	sparkle.Size = R.NumberSequence.new(0.35, 0)
	sparkle.Color = R.ColorSequence.new(rgb(180, 245, 255))
	sparkle.Parent = core
	-- 5 mảnh Tinh Thạch Nguyên Sơ (5 nguyên tố trong cốt truyện) xoay quanh
	local shardColors = { rgb(255, 110, 60), rgb(70, 150, 255), rgb(150, 110, 70), rgb(110, 230, 160), rgb(255, 235, 140) }
	for i, c in ipairs(shardColors) do
		local a = (i - 1) / 5 * math.pi * 2
		local s = part(mon, {
			Name = "Shard" .. i, Size = Vector3.new(1.2, 2.6, 1.2),
			CFrame = CFrame.new(math.cos(a) * 4.2, 4.6, math.sin(a) * 4.2) * CFrame.Angles(math.rad(20), a, math.rad(25)),
			Color = c, Material = Enum.Material.Neon,
		})
		light(s, c, 8, 1)
	end
	local plaque = part(mon, {
		Name = "Plaque", Size = Vector3.new(0.2, 0.2, 0.2), CFrame = CFrame.new(0, 13, 0), Transparency = 1, CanCollide = false,
	})
	sign(plaque, "Làng Khởi Nguyên", "Origin Village", rgb(180, 240, 255), 1, UDim2.new(0, 300, 0, 80))

	-- ============ Nhà trong làng ============
	local houses = folder("Houses")
	local wallColors = { rgb(232, 214, 180), rgb(214, 190, 160), rgb(240, 226, 200), rgb(205, 180, 150) }
	local roofColors = { rgb(170, 70, 60), rgb(60, 100, 150), rgb(90, 130, 70), rgb(150, 90, 50) }
	local function house(i, pos, yaw)
		local W, D, H = 16, 12, 9
		local h = Instance.new("Model")
		h.Name = "House" .. i
		h.Parent = houses
		local base = CFrame.new(pos) * CFrame.Angles(0, yaw, 0)
		local wc = wallColors[(i - 1) % #wallColors + 1]
		local rc = roofColors[(i - 1) % #roofColors + 1]
		part(h, { Name = "Foundation", Size = Vector3.new(W + 2, 1, D + 2), CFrame = base * CFrame.new(0, 0.5, 0), Color = rgb(130, 125, 120), Material = Enum.Material.Cobblestone })
		part(h, { Name = "Walls", Size = Vector3.new(W, H, D), CFrame = base * CFrame.new(0, 1 + H / 2, 0), Color = wc, Material = Enum.Material.Plaster })
		-- khung gỗ góc nhà
		for _, sx in ipairs({ -1, 1 }) do
			for _, sz in ipairs({ -1, 1 }) do
				part(h, { Name = "Beam", Size = Vector3.new(1, H, 1), CFrame = base * CFrame.new(sx * W / 2, 1 + H / 2, sz * D / 2), Color = rgb(95, 65, 45), Material = Enum.Material.Wood })
			end
		end
		-- mái hai dốc
		local ang = math.rad(32)
		local half = D / 2 + 1.2
		local len = half / math.cos(ang)
		local rise = math.tan(ang) * (D / 4 + 0.6)
		for _, s in ipairs({ -1, 1 }) do
			part(h, {
				Name = "Roof", Size = Vector3.new(W + 2.4, 0.7, len),
				CFrame = base * CFrame.new(0, 1 + H + rise, s * half / 2) * CFrame.Angles(s * ang, 0, 0),
				Color = rc, Material = Enum.Material.Slate,
			})
		end
		-- đầu hồi tam giác (2 nêm mỗi bên)
		local gableH = math.tan(ang) * (D / 2)
		for _, sx in ipairs({ -1, 1 }) do
			for _, sz in ipairs({ -1, 1 }) do
				part(h, {
					Class = "WedgePart", Name = "Gable", Size = Vector3.new(0.8, gableH, D / 2),
					CFrame = base * CFrame.new(sx * (W / 2 - 0.4), 1 + H + gableH / 2, sz * D / 4) * CFrame.Angles(0, sz > 0 and math.rad(180) or 0, 0),
					Color = wc, Material = Enum.Material.Plaster,
				})
			end
		end
		-- cửa và cửa sổ phát sáng (mặt +Z của nhà hướng ra quảng trường)
		part(h, { Name = "Door", Size = Vector3.new(3.4, 6, 0.4), CFrame = base * CFrame.new(0, 4, D / 2 + 0.1), Color = rgb(110, 70, 40), Material = Enum.Material.Wood })
		for _, sx in ipairs({ -4.5, 4.5 }) do
			local w = part(h, { Name = "Window", Size = Vector3.new(2.6, 2.4, 0.3), CFrame = base * CFrame.new(sx, 6, D / 2 + 0.1), Color = rgb(255, 220, 140), Material = Enum.Material.Neon })
			light(w, rgb(255, 210, 140), 10, 0.8)
		end
		part(h, { Name = "Chimney", Size = Vector3.new(1.8, 5, 1.8), CFrame = base * CFrame.new(W / 3, 1 + H + 3.5, -D / 5), Color = rgb(120, 100, 95), Material = Enum.Material.Brick })
	end
	local spots = { -150, -100, -40, 40, 100, 150, 205 }
	for i, deg in ipairs(spots) do
		local a = math.rad(deg)
		local r = 52
		local pos = Vector3.new(math.sin(a) * r, 0, math.cos(a) * r)
		-- mặt trước nhà (+Z cục bộ) quay về tâm quảng trường
		house(i, pos, a + math.rad(180))
	end

	-- ============ Cây ============
	local trees = folder("Trees")
	local seed = 17
	local function rnd()
		seed = (seed * 1103515245 + 12345) % 2147483648
		return seed / 2147483648
	end
	local function tree(pos, s)
		column(trees, "Trunk", pos, 0.9 * s, 7 * s, rgb(110, 75, 50), Enum.Material.Wood)
		local leaf = { rgb(70, 140, 60), rgb(60, 125, 55), rgb(90, 160, 70) }
		for k = 1, 3 do
			part(trees, {
				Name = "Leaves", Shape = Enum.PartType.Ball, Size = Vector3.new(7 * s, 7 * s, 7 * s) * (1 - (k - 1) * 0.2),
				CFrame = CFrame.new(pos + Vector3.new((rnd() - 0.5) * 2 * s, (6 + k * 2.2) * s, (rnd() - 0.5) * 2 * s)),
				Color = leaf[k], Material = Enum.Material.Grass,
			})
		end
	end
	local placed = 0
	while placed < 46 do
		local x, z = (rnd() - 0.5) * 460, (rnd() - 0.5) * 460 - 60
		local nearVillage = math.sqrt(x * x + z * z) < 66
		local nearRoad = math.abs(x) < 14 and z < 0 and z > -128
		local nearArena = math.sqrt(x * x + (z + 150) ^ 2) < 70
		if not nearVillage and not nearRoad and not nearArena then
			tree(Vector3.new(x, 0, z), 0.8 + rnd() * 0.6)
			placed += 1
		end
	end

	-- ============ Đấu Trường ============
	local arena = folder("Arena")
	local ac = v3(L.ArenaCenter)
	disc(arena, "ArenaFloor", ac + Vector3.new(0, 0.3, 0), 34, 0.8, rgb(165, 160, 170), Enum.Material.Slate)
	disc(arena, "ArenaRing", ac + Vector3.new(0, 0.45, 0), 22, 0.6, rgb(120, 110, 150), Enum.Material.Marble)
	disc(arena, "ArenaSeal", ac + Vector3.new(0, 0.55, 0), 8, 0.6, rgb(130, 200, 255), Enum.Material.Neon).Transparency = 0.5
	-- khán đài 2 tầng
	local seg = 28
	for tier = 1, 2 do
		local r = 38 + tier * 4
		local h = tier * 2.6
		for i = 0, seg - 1 do
			local a = i / seg * math.pi * 2
			local isGate = math.abs(math.cos(a) - 1) < 0.08 -- chừa lối vào phía làng (+Z)
			if not isGate then
				part(arena, {
					Name = "Stand", Size = Vector3.new(4, h, 2 * math.pi * r / seg + 0.4),
					CFrame = CFrame.new(ac + Vector3.new(math.sin(a) * r, h / 2, math.cos(a) * r)) * CFrame.Angles(0, a + math.rad(90), 0),
					Color = tier == 1 and rgb(140, 130, 125) or rgb(120, 112, 108), Material = Enum.Material.Cobblestone,
				})
			end
		end
	end
	-- cột, cờ và đuốc
	local bannerColors = { rgb(230, 90, 50), rgb(60, 140, 230), rgb(90, 200, 150), rgb(240, 220, 120), rgb(110, 70, 150), rgb(140, 110, 70) }
	for i = 0, 11 do
		local a = (i + 0.5) / 12 * math.pi * 2
		local pos = ac + Vector3.new(math.sin(a) * 35, 0, math.cos(a) * 35)
		column(arena, "Pillar", pos, 1.3, 14, rgb(210, 205, 200), Enum.Material.Marble)
		part(arena, {
			Name = "Banner", Size = Vector3.new(3, 6, 0.2),
			CFrame = CFrame.lookAt(pos + Vector3.new(0, 9, 0), ac + Vector3.new(0, 9, 0)) * CFrame.new(0, 0, -1.4),
			Color = bannerColors[i % #bannerColors + 1], Material = Enum.Material.Fabric,
		})
		local brazier = part(arena, {
			Name = "Brazier", Size = Vector3.new(2.2, 1, 2.2), CFrame = CFrame.new(pos + Vector3.new(0, 14.5, 0)),
			Color = rgb(70, 60, 55), Material = Enum.Material.Metal,
		})
		local fire = Instance.new("Fire")
		fire.Size = 4
		fire.Heat = 6
		fire.Color = rgb(255, 150, 60)
		fire.SecondaryColor = rgb(255, 60, 20)
		fire.Parent = brazier
		light(brazier, rgb(255, 160, 80), 22, 1.6)
	end
	-- cổng vào
	local gateZ = ac.Z + 40
	for _, x in ipairs({ -8, 8 }) do
		part(arena, { Name = "GatePillar", Size = Vector3.new(3, 16, 3), CFrame = CFrame.new(x, 8, gateZ), Color = rgb(200, 190, 180), Material = Enum.Material.Marble })
	end
	local lintel = part(arena, { Name = "GateLintel", Size = Vector3.new(22, 3, 3.6), CFrame = CFrame.new(0, 17, gateZ), Color = rgb(150, 70, 60), Material = Enum.Material.Slate })
	sign(lintel, "ĐẤU TRƯỜNG", "Duel Arena", rgb(255, 210, 120), 3.5, UDim2.new(0, 320, 0, 90))

	-- bục thách đấu PvP
	local pads = folder("DuelPads")
	for key, label in pairs({ PadA = "A", PadB = "B" }) do
		local pad = disc(pads, key, v3(L[key], 0.7), 3.2, 0.5, key == "PadA" and rgb(90, 170, 255) or rgb(255, 110, 90), Enum.Material.Neon)
		pad.Transparency = 0.2
		light(pad, pad.Color, 12, 1.5)
		local anchor = part(pads, { Name = key .. "Label", Size = Vector3.new(0.2, 0.2, 0.2), CFrame = CFrame.new(v3(L[key], 5)), Transparency = 1, CanCollide = false })
		sign(anchor, "Bục " .. label, "2 người đứng lên 2 bục để đấu", rgb(255, 255, 255), 0, UDim2.new(0, 220, 0, 64))
	end

	-- ============ NPC ============
	local npcs = folder("NPCs")
	local function npc(name, displayName, pos, faceToward, colors, promptAction)
		local m = Instance.new("Model")
		m.Name = name
		local cf = CFrame.lookAt(pos, Vector3.new(faceToward.X, pos.Y, faceToward.Z))
		local function piece(n, size, offset, color, material, shape)
			return part(m, {
				Name = n, Size = size, CFrame = cf * CFrame.new(offset), Color = color,
				Material = material or Enum.Material.SmoothPlastic, Shape = shape or Enum.PartType.Block,
			})
		end
		local root = piece("HumanoidRootPart", Vector3.new(2, 2, 1), Vector3.new(0, 3, 0), colors.robe)
		root.Transparency = 1
		root.CanCollide = false
		piece("Torso", Vector3.new(2, 2, 1), Vector3.new(0, 3, 0), colors.robe, Enum.Material.Fabric)
		piece("Robe", Vector3.new(2.3, 1.6, 1.3), Vector3.new(0, 1.7, 0), colors.robe, Enum.Material.Fabric)
		piece("Left Leg", Vector3.new(1, 2, 1), Vector3.new(-0.5, 1, 0), colors.pants)
		piece("Right Leg", Vector3.new(1, 2, 1), Vector3.new(0.5, 1, 0), colors.pants)
		piece("Left Arm", Vector3.new(1, 2, 1), Vector3.new(-1.5, 3, 0), colors.robe, Enum.Material.Fabric)
		piece("Right Arm", Vector3.new(1, 2, 1), Vector3.new(1.5, 3, 0), colors.robe, Enum.Material.Fabric)
		piece("Head", Vector3.new(1.25, 1.25, 1.25), Vector3.new(0, 4.6, 0), rgb(245, 205, 170), nil, Enum.PartType.Ball)
		piece("Hair", Vector3.new(1.4, 0.6, 1.4), Vector3.new(0, 5.15, 0.05), colors.hair)
		-- mắt (mặt trước của model là -Z cục bộ)
		for _, ex in ipairs({ -0.25, 0.25 }) do
			piece("Eye", Vector3.new(0.18, 0.28, 0.1), Vector3.new(ex, 4.7, -0.6), rgb(30, 30, 40))
		end
		if colors.hat then
			piece("Hat", Vector3.new(1.8, 0.3, 1.8), Vector3.new(0, 5.45, 0), colors.hat)
			piece("HatTop", Vector3.new(1, 1, 1), Vector3.new(0, 6.05, 0), colors.hat)
		end
		if colors.cape then
			piece("Cape", Vector3.new(2.2, 3.4, 0.2), Vector3.new(0, 2.5, 0.65), colors.cape, Enum.Material.Fabric)
		end
		if colors.staff then
			piece("Staff", Vector3.new(0.3, 6, 0.3), Vector3.new(2.1, 3, -0.3), rgb(110, 80, 50), Enum.Material.Wood)
			local orb = piece("StaffOrb", Vector3.new(0.9, 0.9, 0.9), Vector3.new(2.1, 6.3, -0.3), colors.staff, Enum.Material.Neon, Enum.PartType.Ball)
			light(orb, colors.staff, 10, 1.2)
		end
		local hum = Instance.new("Humanoid")
		hum.DisplayName = displayName
		hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.Viewer
		hum.NameDisplayDistance = 60
		hum.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff
		hum.Parent = m
		m.PrimaryPart = root
		local prompt = Instance.new("ProximityPrompt")
		prompt.Name = "Prompt"
		prompt.ActionText = promptAction
		prompt.ObjectText = displayName
		prompt.HoldDuration = 0
		prompt.MaxActivationDistance = 12
		prompt.RequiresLineOfSight = false
		prompt.Parent = root
		local mark = part(m, { Name = "QuestMark", Size = Vector3.new(0.2, 0.2, 0.2), CFrame = cf * CFrame.new(0, 7.3, 0), Transparency = 1, CanCollide = false })
		sign(mark, "!", nil, rgb(255, 220, 60), 0, UDim2.new(0, 40, 0, 50))
		m.Parent = npcs
		return m
	end
	npc("NPC_Elder", "Trưởng Làng Lam", v3(L.Elder), Vector3.new(0, 0, 26), {
		robe = rgb(70, 110, 170), pants = rgb(50, 60, 90), hair = rgb(235, 235, 240), hat = rgb(50, 80, 140), staff = rgb(120, 230, 255),
	}, "Nói chuyện")
	npc("NPC_Champion", "Đấu Sĩ Kha", v3(L.Champion), ac, {
		robe = rgb(150, 40, 45), pants = rgb(40, 35, 40), hair = rgb(40, 30, 30), cape = rgb(220, 170, 60),
	}, "Thách đấu")

	world.Parent = parent

	-- ============ Ánh sáng ============
	if lighting then
		lighting.ClockTime = 16.2
		lighting.Brightness = 2.2
		lighting.Ambient = rgb(90, 90, 110)
		lighting.OutdoorAmbient = rgb(140, 140, 150)
		lighting.EnvironmentDiffuseScale = 0.6
		lighting.EnvironmentSpecularScale = 0.6
		if not lighting:FindFirstChild("CL_Atmosphere") then
			local atm = Instance.new("Atmosphere")
			atm.Name = "CL_Atmosphere"
			atm.Density = 0.3
			atm.Haze = 1.2
			atm.Color = rgb(200, 215, 240)
			atm.Decay = rgb(110, 120, 160)
			atm.Parent = lighting
			local bloom = Instance.new("BloomEffect")
			bloom.Name = "CL_Bloom"
			bloom.Intensity = 0.6
			bloom.Size = 30
			bloom.Threshold = 1.6
			bloom.Parent = lighting
			local cc = Instance.new("ColorCorrectionEffect")
			cc.Name = "CL_Color"
			cc.Saturation = 0.12
			cc.Contrast = 0.05
			cc.Parent = lighting
		end
	end

	return world
end

return WorldBuilder
