--!nocheck
--[[
	WorldBuilder — dựng Làng Khởi Nguyên và Đấu Trường theo phong cách fantasy anime:
	trời xanh rực nắng, tàn tích đá trắng có tinh thể xanh phát sáng, đảo bay, lâu đài xa,
	thác nước, cỏ xanh với hoa xanh, linh thú bay quanh làng.

	Dùng ở 2 nơi:
	  1) Công cụ build (Lune) "nướng" sẵn bản đồ vào CardLegends.rbxlx (thấy ngay ở chế độ Edit).
	  2) Máy chủ gọi lúc chạy nếu Workspace chưa có "CardLegendsWorld".
	Địa hình Terrain (cỏ động, hồ nước, đồi) chỉ tạo được trong Roblox: xem buildTerrain().

	R là bảng kiểu dữ liệu Roblox truyền vào để chạy được cả trong Roblox lẫn Lune.
	Các chuyển động (tinh thể xoay, linh thú bay, chim lượn) do client/Ambient.luau làm.
]]

local WorldBuilder = {}

WorldBuilder.Layout = {
	Spawn = { 0, 1, 30 },
	Plaza = { 0, 0, 0 },
	Elder = { 10, 0, 14 },
	ArenaCenter = { 0, 0, -150 },
	PadA = { -12, 0, -150 },
	PadB = { 12, 0, -150 },
	Champion = { 0, 0, -172 },
	Lake = { 112, 0, -40 },
	Castle = { -200, 0, -400 },
}

-- Bảng màu chung (tông trắng – xanh – vàng của ảnh mẫu)
local PALETTE = {
	marble = { 238, 240, 246 },
	marbleShade = { 205, 210, 224 },
	gold = { 232, 190, 90 },
	roof = { 52, 92, 196 },
	roofDark = { 38, 66, 150 },
	crystal = { 90, 205, 255 },
	crystalDeep = { 60, 130, 255 },
	grass = { 96, 172, 64 },
	moss = { 96, 170, 70 },
	path = { 226, 222, 210 },
	trunk = { 120, 86, 60 },
	leaf = { 104, 190, 78 },
	leafLight = { 140, 214, 96 },
	blossom = { 200, 230, 255 },
	water = { 110, 200, 255 },
}

function WorldBuilder.build(parent, R, lighting)
	local Instance, Vector3, CFrame, Color3, Enum, UDim2 = R.Instance, R.Vector3, R.CFrame, R.Color3, R.Enum, R.UDim2
	local L = WorldBuilder.Layout
	local rad = math.rad
	local function v3(t, dy)
		return Vector3.new(t[1], t[2] + (dy or 0), t[3])
	end
	local function c(t)
		return Color3.fromRGB(t[1], t[2], t[3])
	end
	local function rgb(r, g, b)
		return Color3.fromRGB(r, g, b)
	end

	-- RNG cố định để bản đồ giống nhau mỗi lần build
	local seed = 20261210
	local function rnd()
		seed = (seed * 1103515245 + 12345) % 2147483648
		return seed / 2147483648
	end
	local function rr(a, b)
		return a + (b - a) * rnd()
	end

	local world = Instance.new("Model")
	world.Name = "CardLegendsWorld"

	local function folder(name, p)
		local f = Instance.new("Folder")
		f.Name = name
		f.Parent = p or world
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

	local function model(name, p)
		local m = Instance.new("Model")
		m.Name = name
		m.Parent = p
		return m
	end

	-- Trụ tròn dựng đứng (Cylinder của Roblox nằm theo trục X nên phải xoay)
	local function column(p, name, base, radius, height, color, material)
		return part(p, {
			Name = name,
			Shape = Enum.PartType.Cylinder,
			Size = Vector3.new(height, radius * 2, radius * 2),
			CFrame = CFrame.new(base + Vector3.new(0, height / 2, 0)) * CFrame.Angles(0, 0, rad(90)),
			Color = color,
			Material = material or Enum.Material.SmoothPlastic,
		})
	end

	local function disc(p, name, center, radius, height, color, material)
		return column(p, name, center - Vector3.new(0, height / 2, 0), radius, height, color, material)
	end

	local function ball(p, name, center, size, color, material)
		return part(p, {
			Name = name, Shape = Enum.PartType.Ball, Size = Vector3.new(size, size, size),
			CFrame = CFrame.new(center), Color = color, Material = material or Enum.Material.SmoothPlastic,
		})
	end

	local function light(p, color, range, brightness, shadows)
		local l = Instance.new("PointLight")
		l.Color = color
		l.Range = range or 16
		l.Brightness = brightness or 1.5
		l.Shadows = shadows or false
		l.Parent = p
		return l
	end

	local function sparkles(p, color, rate, size, spread)
		local e = Instance.new("ParticleEmitter")
		e.Name = "Sparkles"
		e.Rate = rate or 6
		e.Lifetime = R.NumberRange.new(2, 4)
		e.Speed = R.NumberRange.new(0.5, 2)
		e.SpreadAngle = R.Vector2.new(spread or 180, spread or 180)
		e.LightEmission = 1
		e.LightInfluence = 0
		e.Size = R.NumberSequence.new({
			R.NumberSequenceKeypoint.new(0, 0),
			R.NumberSequenceKeypoint.new(0.2, size or 0.35),
			R.NumberSequenceKeypoint.new(1, 0),
		})
		e.Transparency = R.NumberSequence.new(0.1)
		e.Color = R.ColorSequence.new(color)
		e.Acceleration = Vector3.new(0, 0.6, 0)
		e.Parent = p
		return e
	end

	local function sign(p, text, sub, color, offsetY, size)
		local bb = Instance.new("BillboardGui")
		bb.Name = "Sign"
		bb.Size = size or UDim2.new(0, 260, 0, 70)
		bb.StudsOffset = Vector3.new(0, offsetY or 4, 0)
		bb.MaxDistance = 160
		bb.LightInfluence = 0
		local t = Instance.new("TextLabel")
		t.BackgroundTransparency = 1
		t.Size = UDim2.new(1, 0, sub and 0.62 or 1, 0)
		t.Font = Enum.Font.FredokaOne
		t.TextScaled = true
		t.Text = text
		t.TextColor3 = color or rgb(255, 240, 200)
		t.TextStrokeColor3 = rgb(20, 40, 90)
		t.TextStrokeTransparency = 0
		t.Parent = bb
		if sub then
			local s = Instance.new("TextLabel")
			s.BackgroundTransparency = 1
			s.Position = UDim2.new(0, 0, 0.62, 0)
			s.Size = UDim2.new(1, 0, 0.38, 0)
			s.Font = Enum.Font.GothamBold
			s.TextScaled = true
			s.Text = sub
			s.TextColor3 = rgb(240, 248, 255)
			s.TextStrokeColor3 = rgb(20, 40, 90)
			s.TextStrokeTransparency = 0.2
			s.Parent = bb
		end
		bb.Parent = p
		return bb
	end

	-- Cụm tinh thể xanh phát sáng
	local function crystalCluster(p, pos, s, withLight)
		local m = model("CrystalCluster", p)
		local n = 3 + math.floor(rnd() * 3)
		for i = 1, n do
			local h = (i == 1 and 4.5 or rr(1.6, 3.4)) * s
			local w = (i == 1 and 1.3 or rr(0.6, 1)) * s
			local tilt = i == 1 and 0 or rr(18, 40)
			local yaw = rr(0, 360)
			local cf = CFrame.new(pos) * CFrame.Angles(0, rad(yaw), 0) * CFrame.Angles(rad(tilt), 0, 0)
				* CFrame.new(0, h / 2 - 0.3 * s, 0) * CFrame.Angles(0, rad(45), 0)
			part(m, {
				Name = "Crystal", Size = Vector3.new(w, h, w), CFrame = cf,
				Color = i % 2 == 0 and c(PALETTE.crystalDeep) or c(PALETTE.crystal),
				Material = Enum.Material.Neon, CanCollide = i == 1,
			})
			part(m, {
				Class = "WedgePart", Name = "CrystalTip", Size = Vector3.new(w, w * 0.9, w),
				CFrame = cf * CFrame.new(0, h / 2 + w * 0.45, 0), Color = c(PALETTE.crystal), Material = Enum.Material.Neon, CanCollide = false,
			})
		end
		if withLight ~= false then
			light(m:FindFirstChild("Crystal"), c(PALETTE.crystal), 14 * s, 1.6)
		end
		return m
	end

	-- Mái chóp tháp nhiều tầng (thay cho hình nón)
	local function spire(p, base, radius, height, color, tipColor)
		local tiers = 6
		for i = 0, tiers - 1 do
			local t = i / tiers
			local r = radius * (1 - t) + 0.15
			local h = height / tiers
			column(p, "Spire", base + Vector3.new(0, i * h, 0), r, h + 0.05, i % 2 == 0 and color or color:Lerp(Color3.new(0, 0, 0), 0.12), Enum.Material.SmoothPlastic)
		end
		ball(p, "SpireTip", base + Vector3.new(0, height + 0.4, 0), math.max(0.8, radius * 0.35), tipColor or c(PALETTE.gold), Enum.Material.Neon)
	end

	-- Tháp tròn trắng có mái xanh, viền vàng
	local function tower(p, base, radius, height, roofH)
		local m = model("Tower", p)
		column(m, "TowerBase", base, radius * 1.12, 1.6, c(PALETTE.marbleShade), Enum.Material.Marble)
		column(m, "TowerBody", base, radius, height, c(PALETTE.marble), Enum.Material.Marble)
		column(m, "TowerTrim", base + Vector3.new(0, height - 1.2, 0), radius * 1.1, 1.2, c(PALETTE.gold), Enum.Material.SmoothPlastic)
		column(m, "TowerBand", base + Vector3.new(0, height * 0.5, 0), radius * 1.04, 0.6, c(PALETTE.gold), Enum.Material.SmoothPlastic)
		for k = 0, 3 do
			local a = k / 4 * math.pi * 2
			part(m, {
				Name = "TowerWindow", Size = Vector3.new(radius * 0.45, radius * 0.9, 0.3),
				CFrame = CFrame.new(base + Vector3.new(math.sin(a) * radius, height * 0.72, math.cos(a) * radius)) * CFrame.Angles(0, a, 0),
				Color = c(PALETTE.crystal), Material = Enum.Material.Neon,
			})
		end
		spire(m, base + Vector3.new(0, height, 0), radius * 1.25, roofH or radius * 3, c(PALETTE.roof))
		return m
	end

	-- Vòm cổng đá trắng (2 trụ + cung bán nguyệt), broken = bị vỡ một bên
	local function arch(p, cf, width, height, thick, broken)
		local m = model("Arch", p)
		for _, sx in ipairs({ -1, 1 }) do
			local h = height
			if broken and sx == 1 then
				h = height * rr(0.35, 0.6)
			end
			part(m, {
				Name = "ArchPillar", Size = Vector3.new(thick, h, thick), CFrame = cf * CFrame.new(sx * width / 2, h / 2, 0),
				Color = c(PALETTE.marble), Material = Enum.Material.Marble,
			})
			part(m, {
				Name = "ArchBase", Size = Vector3.new(thick * 1.3, 1, thick * 1.3), CFrame = cf * CFrame.new(sx * width / 2, 0.5, 0),
				Color = c(PALETTE.marbleShade), Material = Enum.Material.Marble,
			})
			part(m, {
				Name = "Moss", Size = Vector3.new(thick * 1.05, 0.5, thick * 1.05), CFrame = cf * CFrame.new(sx * width / 2, h + 0.2, 0),
				Color = c(PALETTE.moss), Material = Enum.Material.Grass,
			})
			part(m, {
				Name = "Rune", Size = Vector3.new(thick * 0.25, h * 0.5, 0.15), CFrame = cf * CFrame.new(sx * width / 2, h * 0.5, -thick / 2 - 0.05),
				Color = c(PALETTE.crystal), Material = Enum.Material.Neon,
			})
		end
		local segs = 9
		local r = width / 2
		for i = 0, segs - 1 do
			local a0 = i / segs * math.pi
			local a1 = (i + 1) / segs * math.pi
			local am = (a0 + a1) / 2
			if not (broken and am < math.pi * 0.45) then
				local len = 2 * r * math.sin((a1 - a0) / 2) + 0.4
				part(m, {
					Name = "ArchStone", Size = Vector3.new(len, thick * 0.8, thick),
					CFrame = cf * CFrame.new(math.cos(am) * r, height + math.sin(am) * r, 0) * CFrame.Angles(0, 0, am + math.pi / 2),
					Color = i % 2 == 0 and c(PALETTE.marble) or c(PALETTE.marbleShade), Material = Enum.Material.Marble,
				})
			end
		end
		if not broken then
			part(m, {
				Name = "Keystone", Size = Vector3.new(thick * 0.9, thick * 1.1, thick * 1.1), CFrame = cf * CFrame.new(0, height + r, 0),
				Color = c(PALETTE.crystal), Material = Enum.Material.Neon,
			})
		end
		return m
	end

	-- ================= MẶT ĐẤT =================
	local ground = folder("Ground")
	part(ground, {
		Name = "Grass", Size = Vector3.new(1200, 4, 1200), CFrame = CFrame.new(0, -2, -150),
		Color = c(PALETTE.grass), Material = Enum.Material.Grass,
	})
	part(ground, {
		Name = "LakeFallback", Shape = Enum.PartType.Cylinder, Size = Vector3.new(0.3, 66, 66),
		CFrame = CFrame.new(v3(L.Lake, 0.08)) * CFrame.Angles(0, 0, rad(90)),
		Color = c(PALETTE.water), Material = Enum.Material.Glass, Transparency = 0.2, CanCollide = false,
	})

	-- Quảng trường đá trắng viền vàng
	disc(ground, "PlazaGoldRing", Vector3.new(0, 0.12, 0), 31, 0.24, c(PALETTE.gold), Enum.Material.SmoothPlastic)
	disc(ground, "Plaza", Vector3.new(0, 0.2, 0), 30, 0.3, c(PALETTE.path), Enum.Material.Pavement)
	disc(ground, "PlazaInner", Vector3.new(0, 0.3, 0), 16, 0.3, c(PALETTE.marble), Enum.Material.Marble)
	disc(ground, "PlazaInlay", Vector3.new(0, 0.38, 0), 13, 0.2, c(PALETTE.crystal), Enum.Material.Neon).Transparency = 0.55
	disc(ground, "PlazaInner2", Vector3.new(0, 0.42, 0), 12.2, 0.2, c(PALETTE.marble), Enum.Material.Marble)

	-- Đường đá trắng tới Đấu Trường
	part(ground, {
		Name = "RoadToArena", Size = Vector3.new(12, 0.3, 86), CFrame = CFrame.new(0, 0.15, -72),
		Color = c(PALETTE.path), Material = Enum.Material.Pavement,
	})
	for _, x in ipairs({ -6.4, 6.4 }) do
		part(ground, {
			Name = "RoadEdge", Size = Vector3.new(0.8, 0.5, 86), CFrame = CFrame.new(x, 0.25, -72),
			Color = c(PALETTE.gold), Material = Enum.Material.SmoothPlastic,
		})
	end
	part(ground, {
		Name = "PathToLake", Size = Vector3.new(60, 0.3, 7), CFrame = CFrame.new(58, 0.14, -20) * CFrame.Angles(0, rad(-18), 0),
		Color = c(PALETTE.path), Material = Enum.Material.Pavement,
	})

	-- Đèn đường: trụ trắng, mũ vàng, tinh thể xanh
	for i = 0, 4 do
		for _, x in ipairs({ -9, 9 }) do
			local z = -36 - i * 19
			local m = model("LampPost", ground)
			column(m, "LampBase", Vector3.new(x, 0, z), 0.9, 0.8, c(PALETTE.marbleShade), Enum.Material.Marble)
			column(m, "LampPole", Vector3.new(x, 0.8, z), 0.35, 8, c(PALETTE.marble), Enum.Material.Marble)
			column(m, "LampCap", Vector3.new(x, 8.8, z), 0.8, 0.4, c(PALETTE.gold), Enum.Material.SmoothPlastic)
			local cr = part(m, {
				Name = "LampCrystal", Size = Vector3.new(1, 2, 1), CFrame = CFrame.new(x, 10.2, z) * CFrame.Angles(0, rad(45), 0),
				Color = c(PALETTE.crystal), Material = Enum.Material.Neon,
			})
			light(cr, c(PALETTE.crystal), 18, 1.4)
		end
	end

	local spawn = part(world, {
		Class = "SpawnLocation", Name = "VillageSpawn", Size = Vector3.new(8, 0.6, 8), CFrame = CFrame.new(v3(L.Spawn, -0.4)),
		Color = c(PALETTE.crystal), Material = Enum.Material.Neon, Transparency = 0.5, CanCollide = true,
	})
	spawn.Duration = 0
	spawn.Neutral = true

	-- ================= TƯỢNG TINH THẠCH =================
	local mon = folder("CrystalMonument")
	column(mon, "Pedestal", Vector3.new(0, 0.4, 0), 7, 1.4, c(PALETTE.marbleShade), Enum.Material.Marble)
	column(mon, "PedestalTrim", Vector3.new(0, 1.8, 0), 6.2, 0.4, c(PALETTE.gold), Enum.Material.SmoothPlastic)
	column(mon, "Pedestal2", Vector3.new(0, 2.2, 0), 5.4, 1.4, c(PALETTE.marble), Enum.Material.Marble)
	column(mon, "Pedestal3", Vector3.new(0, 3.6, 0), 3.2, 1.2, c(PALETTE.marble), Enum.Material.Marble)
	local core = part(mon, {
		Name = "FloatingCrystal", Size = Vector3.new(3.6, 10, 3.6),
		CFrame = CFrame.new(0, 11, 0) * CFrame.Angles(0, rad(45), 0),
		Color = c(PALETTE.crystal), Material = Enum.Material.Neon, CanCollide = false,
	})
	light(core, c(PALETTE.crystal), 40, 2.2, true)
	sparkles(core, rgb(190, 240, 255), 18, 0.5)
	local halo = part(mon, {
		Name = "CrystalHalo", Size = Vector3.new(6, 13, 6), CFrame = core.CFrame,
		Color = rgb(170, 230, 255), Material = Enum.Material.ForceField, CanCollide = false, Transparency = 0.2,
	})
	halo.CastShadow = false
	local orbit = folder("Orbit", mon)
	local shardColors = { rgb(255, 120, 70), rgb(80, 160, 255), rgb(170, 130, 80), rgb(120, 240, 170), rgb(255, 240, 150) }
	for i, col in ipairs(shardColors) do
		local a = (i - 1) / 5 * math.pi * 2
		local s = part(orbit, {
			Name = "Shard" .. i, Size = Vector3.new(1.1, 2.6, 1.1),
			CFrame = CFrame.new(math.cos(a) * 6.5, 10, math.sin(a) * 6.5) * CFrame.Angles(rad(15), a, rad(20)),
			Color = col, Material = Enum.Material.Neon, CanCollide = false,
		})
		light(s, col, 9, 1.2)
	end
	for i = 0, 7 do
		local a = (i + 0.5) / 8 * math.pi * 2
		local pos = Vector3.new(math.sin(a) * 24, 0, math.cos(a) * 24)
		if math.abs(math.cos(a)) < 0.95 then
			column(mon, "PlazaPillar", pos, 1, 9, c(PALETTE.marble), Enum.Material.Marble)
			column(mon, "PlazaPillarCap", pos + Vector3.new(0, 9, 0), 1.3, 0.6, c(PALETTE.gold), Enum.Material.SmoothPlastic)
			local cr = part(mon, {
				Name = "PillarCrystal", Size = Vector3.new(0.9, 1.8, 0.9), CFrame = CFrame.new(pos + Vector3.new(0, 10.8, 0)) * CFrame.Angles(0, rad(45), 0),
				Color = c(PALETTE.crystal), Material = Enum.Material.Neon,
			})
			light(cr, c(PALETTE.crystal), 12, 1)
		end
	end
	local plaque = part(mon, { Name = "Plaque", Size = Vector3.new(0.2, 0.2, 0.2), CFrame = CFrame.new(0, 18, 0), Transparency = 1, CanCollide = false })
	sign(plaque, "Làng Khởi Nguyên", "Origin Village", rgb(200, 245, 255), 1, UDim2.new(0, 320, 0, 86))

	-- ================= NHÀ FANTASY =================
	local houses = folder("Houses")
	local function house(i, pos, yaw)
		local W, D, H = 16, 12, 10
		local h = model("House" .. i, houses)
		local base = CFrame.new(pos) * CFrame.Angles(0, yaw, 0)
		local function at(x, y, z)
			return base * CFrame.new(x, y, z)
		end
		part(h, { Name = "Foundation", Size = Vector3.new(W + 2, 1.2, D + 2), CFrame = at(0, 0.6, 0), Color = c(PALETTE.marbleShade), Material = Enum.Material.Marble })
		part(h, { Name = "Walls", Size = Vector3.new(W, H, D), CFrame = at(0, 1.2 + H / 2, 0), Color = c(PALETTE.marble), Material = Enum.Material.Plaster })
		part(h, { Name = "Trim", Size = Vector3.new(W + 0.4, 0.5, D + 0.4), CFrame = at(0, 1.45, 0), Color = c(PALETTE.gold), Material = Enum.Material.SmoothPlastic })
		part(h, { Name = "Trim", Size = Vector3.new(W + 0.4, 0.5, D + 0.4), CFrame = at(0, 1.2 + H, 0), Color = c(PALETTE.gold), Material = Enum.Material.SmoothPlastic })
		for _, sx in ipairs({ -1, 1 }) do
			for _, sz in ipairs({ -1, 1 }) do
				part(h, { Name = "Corner", Size = Vector3.new(1.2, H, 1.2), CFrame = at(sx * W / 2, 1.2 + H / 2, sz * D / 2), Color = c(PALETTE.marbleShade), Material = Enum.Material.Marble })
			end
		end
		local ang = rad(35)
		local half = D / 2 + 1.4
		local len = half / math.cos(ang)
		local rise = math.tan(ang) * (D / 4 + 0.7)
		for _, s in ipairs({ -1, 1 }) do
			part(h, {
				Name = "Roof", Size = Vector3.new(W + 2.6, 0.8, len),
				CFrame = at(0, 1.2 + H + rise, s * half / 2) * CFrame.Angles(s * ang, 0, 0),
				Color = c(PALETTE.roof), Material = Enum.Material.Slate,
			})
		end
		local ridgeY = 1.2 + H + math.tan(ang) * half + 0.2
		part(h, { Name = "Ridge", Size = Vector3.new(W + 3, 0.7, 0.7), CFrame = at(0, ridgeY, 0), Color = c(PALETTE.gold), Material = Enum.Material.SmoothPlastic })
		local gableH = math.tan(ang) * (D / 2)
		for _, sx in ipairs({ -1, 1 }) do
			for _, sz in ipairs({ -1, 1 }) do
				part(h, {
					Class = "WedgePart", Name = "Gable", Size = Vector3.new(0.8, gableH, D / 2),
					CFrame = at(sx * (W / 2 - 0.4), 1.2 + H + gableH / 2, sz * D / 4) * CFrame.Angles(0, sz > 0 and rad(180) or 0, 0),
					Color = c(PALETTE.marble), Material = Enum.Material.Plaster,
				})
			end
			part(h, {
				Name = "GableWindow", Shape = Enum.PartType.Cylinder, Size = Vector3.new(0.3, 2.2, 2.2),
				CFrame = at(sx * (W / 2 + 0.05), 1.2 + H + gableH * 0.38, 0), Color = c(PALETTE.crystal), Material = Enum.Material.Neon,
			})
		end
		part(h, { Name = "Door", Size = Vector3.new(3.6, 6.4, 0.4), CFrame = at(0, 4.4, D / 2 + 0.15), Color = rgb(110, 80, 60), Material = Enum.Material.Wood })
		part(h, { Name = "DoorFrame", Size = Vector3.new(4.6, 0.6, 0.6), CFrame = at(0, 7.8, D / 2 + 0.2), Color = c(PALETTE.gold), Material = Enum.Material.SmoothPlastic })
		part(h, { Name = "Step", Size = Vector3.new(6, 0.6, 2.4), CFrame = at(0, 0.3, D / 2 + 2), Color = c(PALETTE.marbleShade), Material = Enum.Material.Marble })
		for _, sx in ipairs({ -5, 5 }) do
			local w = part(h, { Name = "Window", Size = Vector3.new(2.8, 3, 0.3), CFrame = at(sx, 6.8, D / 2 + 0.1), Color = rgb(255, 236, 170), Material = Enum.Material.Neon })
			light(w, rgb(255, 225, 160), 10, 0.7)
			part(h, { Name = "WindowFrame", Size = Vector3.new(3.4, 0.4, 0.5), CFrame = at(sx, 8.5, D / 2 + 0.2), Color = c(PALETTE.roofDark), Material = Enum.Material.Wood })
			part(h, { Name = "FlowerBox", Size = Vector3.new(3.2, 0.8, 1), CFrame = at(sx, 4.9, D / 2 + 0.6), Color = rgb(140, 100, 70), Material = Enum.Material.Wood })
			for k = -1, 1 do
				ball(h, "BoxFlower", at(sx + k * 0.9, 5.6, D / 2 + 0.7).Position, 0.7, k == 0 and rgb(255, 255, 255) or rgb(110, 170, 255))
			end
		end
		tower(h, at(W / 2, 0, -D / 2).Position, 2.6, H + 6, 8)
	end
	for i, deg in ipairs({ -150, -105, -45, 45, 105, 150, 200 }) do
		local a = rad(deg)
		house(i, Vector3.new(math.sin(a) * 54, 0, math.cos(a) * 54), a + rad(180))
	end

	-- ================= TÀN TÍCH ĐÁ TRẮNG =================
	local ruins = folder("Ruins")
	local ruinSpots = {
		{ -88, -30, 20 }, { -96, 40, -30 }, { 70, 72, 160 }, { -40, 92, 10 },
		{ 40, -118, 80 }, { -48, -110, -70 }, { 150, 30, 90 }, { -150, -60, 40 },
	}
	for i, s in ipairs(ruinSpots) do
		local cf = CFrame.new(s[1], 0, s[2]) * CFrame.Angles(0, rad(s[3]), 0)
		arch(ruins, cf, rr(10, 14), rr(10, 15), rr(2, 2.8), i % 3 == 0)
		crystalCluster(ruins, (cf * CFrame.new(rr(-6, 6), 0, rr(3, 6))).Position, rr(1, 1.8))
		part(ruins, {
			Name = "FallenPillar", Shape = Enum.PartType.Cylinder, Size = Vector3.new(rr(7, 11), 2.4, 2.4),
			CFrame = cf * CFrame.new(rr(-8, 8), 1.1, rr(-7, -4)) * CFrame.Angles(0, rad(rr(0, 180)), 0),
			Color = c(PALETTE.marbleShade), Material = Enum.Material.Marble,
		})
	end
	for _ = 1, 22 do
		local a = rr(0, math.pi * 2)
		local r = rr(36, 160)
		local x, z = math.sin(a) * r, math.cos(a) * r - 20
		if math.abs(x) > 12 or z > -10 then
			crystalCluster(ruins, Vector3.new(x, 0, z), rr(0.6, 1.3), rnd() < 0.5)
		end
	end

	-- ================= CÂY, BỤI, HOA =================
	local nature = folder("Nature")
	local function tree(pos, s, blossom)
		local m = model(blossom and "BlossomTree" or "Tree", nature)
		column(m, "Trunk", pos, 0.9 * s, 8 * s, c(PALETTE.trunk), Enum.Material.Wood)
		local cols = blossom and { c(PALETTE.blossom), rgb(230, 240, 255), rgb(170, 210, 255) } or { c(PALETTE.leaf), c(PALETTE.leafLight), rgb(90, 176, 70) }
		for k = 1, 4 do
			local off = Vector3.new(rr(-2.2, 2.2) * s, (7 + k * 1.8) * s, rr(-2.2, 2.2) * s)
			ball(m, "Leaves", pos + off, (8.5 - k) * s, cols[(k - 1) % 3 + 1])
		end
	end
	local function clear(x, z)
		local nearVillage = math.sqrt(x * x + z * z) < 70
		local nearRoad = math.abs(x) < 16 and z < 0 and z > -120
		local nearArena = math.sqrt(x * x + (z + 150) ^ 2) < 72
		local nearLake = math.sqrt((x - L.Lake[1]) ^ 2 + (z - L.Lake[3]) ^ 2) < 52
		return not (nearVillage or nearRoad or nearArena or nearLake)
	end
	local placed = 0
	while placed < 70 do
		local x, z = rr(-300, 300), rr(-360, 240)
		if clear(x, z) then
			tree(Vector3.new(x, 0, z), rr(0.8, 1.5), rnd() < 0.3)
			placed += 1
		end
	end
	for _ = 1, 50 do
		local x, z = rr(-200, 200), rr(-260, 180)
		local d = math.sqrt(x * x + z * z)
		if clear(x, z) or (d > 33 and d < 44) then
			ball(nature, "Bush", Vector3.new(x, 0.8, z), rr(2.5, 4.5), rnd() < 0.5 and c(PALETTE.leaf) or c(PALETTE.leafLight))
		end
	end
	local flowers = folder("Flowers", nature)
	local flowerCols = { rgb(90, 160, 255), rgb(120, 200, 255), rgb(255, 255, 255), rgb(170, 140, 255) }
	for _ = 1, 360 do
		local x, z = rr(-170, 170), rr(-230, 140)
		local d = math.sqrt(x * x + z * z)
		local inLake = math.sqrt((x - L.Lake[1]) ^ 2 + (z - L.Lake[3]) ^ 2) < 36
		if d > 31 and not inLake and not (math.abs(x) < 7 and z < 0 and z > -116) and math.sqrt(x * x + (z + 150) ^ 2) > 36 then
			local col = flowerCols[math.floor(rnd() * #flowerCols) + 1]
			part(flowers, {
				Name = "Flower", Shape = Enum.PartType.Ball, Size = Vector3.new(1.2, 1.2, 1.2), CFrame = CFrame.new(x, 1.3, z),
				Color = col, Material = rnd() < 0.25 and Enum.Material.Neon or Enum.Material.SmoothPlastic, CanCollide = false, CastShadow = false,
			})
			part(flowers, {
				Name = "FlowerStem", Size = Vector3.new(0.15, 1.3, 0.15), CFrame = CFrame.new(x, 0.65, z),
				Color = rgb(70, 150, 60), CanCollide = false, CastShadow = false,
			})
			part(flowers, {
				Name = "FlowerCenter", Shape = Enum.PartType.Ball, Size = Vector3.new(0.5, 0.5, 0.5), CFrame = CFrame.new(x, 1.75, z),
				Color = rgb(255, 230, 120), CanCollide = false, CastShadow = false,
			})
		end
	end

	-- ================= HỒ & THÁC NƯỚC =================
	local lake = folder("Lake")
	local lc = v3(L.Lake)
	local cliffX = lc.X + 40
	part(lake, {
		Name = "Cliff", Size = Vector3.new(26, 46, 70), CFrame = CFrame.new(cliffX + 10, 23, lc.Z),
		Color = rgb(200, 205, 220), Material = Enum.Material.Rock,
	})
	part(lake, {
		Name = "CliffTop", Size = Vector3.new(27, 2, 71), CFrame = CFrame.new(cliffX + 10, 46.5, lc.Z),
		Color = c(PALETTE.grass), Material = Enum.Material.Grass,
	})
	for k = 1, 3 do
		part(lake, {
			Name = "CliffStep", Size = Vector3.new(14, 46 - k * 11, 22), CFrame = CFrame.new(cliffX - 2 - k * 2, (46 - k * 11) / 2, lc.Z + (k % 2 == 0 and 30 or -30)),
			Color = rgb(190, 196, 212), Material = Enum.Material.Rock,
		})
	end
	local fall = part(lake, {
		Name = "Waterfall", Size = Vector3.new(1, 46, 14), CFrame = CFrame.new(cliffX - 3.2, 23, lc.Z),
		Color = rgb(190, 235, 255), Material = Enum.Material.Glass, Transparency = 0.15, CanCollide = false,
	})
	local fallFx = Instance.new("ParticleEmitter")
	fallFx.Name = "Stream"
	fallFx.Rate = 60
	fallFx.Lifetime = R.NumberRange.new(1, 1.4)
	fallFx.Speed = R.NumberRange.new(0)
	fallFx.Acceleration = Vector3.new(0, -40, 0)
	fallFx.EmissionDirection = Enum.NormalId.Left
	fallFx.Size = R.NumberSequence.new(1.6)
	fallFx.Transparency = R.NumberSequence.new(0.4)
	fallFx.Color = R.ColorSequence.new(rgb(240, 250, 255))
	fallFx.LightEmission = 0.6
	fallFx.Parent = fall
	local mist = part(lake, {
		Name = "Mist", Size = Vector3.new(10, 1, 16), CFrame = CFrame.new(cliffX - 8, 0.5, lc.Z), Transparency = 1, CanCollide = false,
	})
	local mistFx = Instance.new("ParticleEmitter")
	mistFx.Rate = 25
	mistFx.Lifetime = R.NumberRange.new(2, 3)
	mistFx.Speed = R.NumberRange.new(2, 5)
	mistFx.SpreadAngle = R.Vector2.new(60, 60)
	mistFx.Size = R.NumberSequence.new(4, 8)
	mistFx.Transparency = R.NumberSequence.new(0.6, 1)
	mistFx.Color = R.ColorSequence.new(rgb(255, 255, 255))
	mistFx.Parent = mist
	for _ = 1, 4 do
		local a = rr(math.pi * 0.6, math.pi * 1.4)
		crystalCluster(lake, lc + Vector3.new(math.cos(a) * 36, 0, math.sin(a) * 36), rr(1, 1.6))
	end

	-- ================= ĐẢO BAY =================
	local islands = folder("FloatingIslands")
	local function island(center, s)
		local m = model("FloatingIsland", islands)
		disc(m, "IslandTop", center, 12 * s, 2.5 * s, c(PALETTE.grass), Enum.Material.Grass)
		local rock = rgb(205, 200, 215)
		for k = 1, 5 do
			local r = (11 - k * 2) * s
			ball(m, "IslandRock", center - Vector3.new(rr(-1, 1) * s, k * 3.4 * s, rr(-1, 1) * s), r * 2, rock:Lerp(rgb(150, 150, 175), k / 6), Enum.Material.Rock)
		end
		local tpos = center + Vector3.new(rr(-4, 4) * s, 1.2 * s, rr(-4, 4) * s)
		column(m, "IslandTrunk", tpos, 0.7 * s, 6 * s, c(PALETTE.trunk), Enum.Material.Wood)
		ball(m, "IslandLeaves", tpos + Vector3.new(0, 7 * s, 0), 7 * s, c(PALETTE.leafLight))
		crystalCluster(m, center + Vector3.new(rr(-6, 6) * s, 1.2 * s, rr(-6, 6) * s), 1.4 * s)
		part(m, {
			Name = "IslandFall", Size = Vector3.new(1.5 * s, 18 * s, 1.5 * s), CFrame = CFrame.new(center + Vector3.new(10 * s, -9 * s, 0)),
			Color = rgb(200, 240, 255), Material = Enum.Material.Glass, Transparency = 0.35, CanCollide = false,
		})
		return m
	end
	island(Vector3.new(-120, 95, -260), 1.4)
	island(Vector3.new(160, 120, -300), 1.1)
	island(Vector3.new(60, 150, -480), 2)
	island(Vector3.new(-260, 130, -120), 1.2)
	island(Vector3.new(240, 90, 60), 0.9)
	island(Vector3.new(-40, 175, -620), 2.6)

	-- ================= LÂU ĐÀI XA =================
	local castle = folder("Castle")
	local cc = v3(L.Castle)
	part(castle, { Name = "CastleHill", Shape = Enum.PartType.Ball, Size = Vector3.new(220, 220, 220), CFrame = CFrame.new(cc - Vector3.new(0, 80, 0)), Color = c(PALETTE.grass), Material = Enum.Material.Grass })
	local top = cc + Vector3.new(0, 28, 0)
	part(castle, { Name = "CastleWall", Size = Vector3.new(120, 26, 70), CFrame = CFrame.new(top + Vector3.new(0, 13, 0)), Color = c(PALETTE.marble), Material = Enum.Material.Marble })
	part(castle, { Name = "CastleTrim", Size = Vector3.new(122, 2, 72), CFrame = CFrame.new(top + Vector3.new(0, 26, 0)), Color = c(PALETTE.gold), Material = Enum.Material.SmoothPlastic })
	part(castle, { Name = "Keep", Size = Vector3.new(50, 40, 40), CFrame = CFrame.new(top + Vector3.new(0, 46, -6)), Color = c(PALETTE.marble), Material = Enum.Material.Marble })
	arch(castle, CFrame.new(top + Vector3.new(0, 0, 36)), 24, 18, 5, false)
	local portal = part(castle, {
		Name = "Portal", Shape = Enum.PartType.Cylinder, Size = Vector3.new(1, 26, 26),
		CFrame = CFrame.new(top + Vector3.new(0, 18, 35.6)) * CFrame.Angles(0, rad(90), 0),
		Color = rgb(120, 220, 255), Material = Enum.Material.Neon, Transparency = 0.25, CanCollide = false,
	})
	light(portal, rgb(120, 220, 255), 60, 3)
	sparkles(portal, rgb(200, 245, 255), 20, 1.2)
	for _, t in ipairs({ { -60, -35, 7, 60 }, { 60, -35, 7, 60 }, { -60, 35, 6, 44 }, { 60, 35, 6, 44 }, { 0, -10, 9, 90 }, { -26, -20, 5, 70 }, { 26, -20, 5, 70 } }) do
		tower(castle, top + Vector3.new(t[1], 0, t[2]), t[3], t[4], t[3] * 4)
	end
	for _ = 1, 6 do
		tower(castle, cc + Vector3.new(rr(-180, 180), 0, rr(-120, 60)), rr(4, 7), rr(40, 80), rr(20, 30))
	end
	for _ = 1, 4 do
		tower(castle, Vector3.new(rr(-380, 380), 0, rr(-560, -460)), rr(5, 8), rr(50, 90), rr(24, 36))
	end
	for _ = 1, 9 do
		local a = rr(-1.2, 1.2)
		ball(castle, "Mountain", Vector3.new(math.sin(a) * 700, -60, -math.cos(a) * 700 - 150), rr(220, 380), rgb(150, 175, 215):Lerp(rgb(200, 215, 240), rnd()), Enum.Material.Rock)
	end

	-- ================= ĐẤU TRƯỜNG =================
	local arena = folder("Arena")
	local ac = v3(L.ArenaCenter)
	disc(arena, "ArenaGoldEdge", ac + Vector3.new(0, 0.3, 0), 35, 0.6, c(PALETTE.gold), Enum.Material.SmoothPlastic)
	disc(arena, "ArenaFloor", ac + Vector3.new(0, 0.45, 0), 34, 0.6, rgb(176, 190, 220), Enum.Material.Marble)
	disc(arena, "ArenaRing", ac + Vector3.new(0, 0.6, 0), 22, 0.4, rgb(92, 128, 205), Enum.Material.Marble)
	disc(arena, "ArenaRingInner", ac + Vector3.new(0, 0.65, 0), 20.5, 0.4, rgb(150, 172, 220), Enum.Material.Marble)
	disc(arena, "ArenaSeal", ac + Vector3.new(0, 0.7, 0), 8, 0.3, c(PALETTE.crystal), Enum.Material.Neon).Transparency = 0.35
	disc(arena, "ArenaSealInner", ac + Vector3.new(0, 0.75, 0), 6.5, 0.3, c(PALETTE.marble), Enum.Material.Marble)
	local seg = 32
	for tier = 1, 2 do
		local r = 39 + tier * 4.2
		local h = tier * 2.8
		for i = 0, seg - 1 do
			local a = i / seg * math.pi * 2
			if math.abs(math.cos(a) - 1) > 0.07 then
				part(arena, {
					Name = "Stand", Size = Vector3.new(4.2, h, 2 * math.pi * r / seg + 0.4),
					CFrame = CFrame.new(ac + Vector3.new(math.sin(a) * r, h / 2, math.cos(a) * r)) * CFrame.Angles(0, a + rad(90), 0),
					Color = tier == 1 and c(PALETTE.marble) or c(PALETTE.marbleShade), Material = Enum.Material.Marble,
				})
			end
		end
	end
	for i = 0, 11 do
		local a = (i + 0.5) / 12 * math.pi * 2
		local pos = ac + Vector3.new(math.sin(a) * 36, 0, math.cos(a) * 36)
		column(arena, "Pillar", pos, 1.4, 15, c(PALETTE.marble), Enum.Material.Marble)
		column(arena, "PillarTrim", pos + Vector3.new(0, 12, 0), 1.6, 0.6, c(PALETTE.gold), Enum.Material.SmoothPlastic)
		part(arena, {
			Name = "Banner", Size = Vector3.new(3.2, 7, 0.2),
			CFrame = CFrame.lookAt(pos + Vector3.new(0, 8.5, 0), ac + Vector3.new(0, 8.5, 0)) * CFrame.new(0, 0, -1.5),
			Color = i % 2 == 0 and c(PALETTE.roof) or rgb(245, 245, 255), Material = Enum.Material.Fabric,
		})
		part(arena, {
			Name = "BannerEmblem", Size = Vector3.new(1.4, 1.4, 0.3),
			CFrame = CFrame.lookAt(pos + Vector3.new(0, 9, 0), ac + Vector3.new(0, 9, 0)) * CFrame.new(0, 0, -1.65) * CFrame.Angles(0, 0, rad(45)),
			Color = c(PALETTE.gold), Material = Enum.Material.Neon,
		})
		local brazier = column(arena, "Brazier", pos + Vector3.new(0, 15, 0), 1.9, 1, c(PALETTE.gold), Enum.Material.SmoothPlastic)
		local flame = Instance.new("Fire")
		flame.Size = 5
		flame.Heat = 8
		flame.Color = rgb(90, 200, 255)
		flame.SecondaryColor = rgb(200, 245, 255)
		flame.Parent = brazier
		light(brazier, c(PALETTE.crystal), 24, 1.8)
	end
	local gateZ = ac.Z + 41
	arch(arena, CFrame.new(0, 0, gateZ), 18, 14, 3.4, false)
	local gateSign = part(arena, { Name = "GateSign", Size = Vector3.new(0.2, 0.2, 0.2), CFrame = CFrame.new(0, 26, gateZ), Transparency = 1, CanCollide = false })
	sign(gateSign, "ĐẤU TRƯỜNG", "Duel Arena", rgb(255, 222, 130), 0, UDim2.new(0, 340, 0, 96))
	crystalCluster(arena, Vector3.new(-13, 0, gateZ + 3), 1.5)
	crystalCluster(arena, Vector3.new(13, 0, gateZ + 3), 1.5)

	-- bục thách đấu PvP
	local pads = folder("DuelPads")
	for key, label in pairs({ PadA = "A", PadB = "B" }) do
		local col = key == "PadA" and rgb(90, 180, 255) or rgb(255, 120, 150)
		disc(pads, key .. "Rim", v3(L[key], 0.65), 3.7, 0.4, c(PALETTE.gold), Enum.Material.SmoothPlastic)
		local pad = disc(pads, key, v3(L[key], 0.8), 3.2, 0.5, col, Enum.Material.Neon)
		pad.Transparency = 0.15
		light(pad, col, 14, 1.8)
		sparkles(pad, col, 10, 0.4, 20)
		local anchor = part(pads, { Name = key .. "Label", Size = Vector3.new(0.2, 0.2, 0.2), CFrame = CFrame.new(v3(L[key], 5)), Transparency = 1, CanCollide = false })
		sign(anchor, "Bục " .. label, "2 người đứng lên 2 bục để đấu", rgb(255, 255, 255), 0, UDim2.new(0, 230, 0, 66))
	end

	-- ================= NPC =================
	local npcs = folder("NPCs")
	local function npc(name, displayName, pos, faceToward, colors, promptAction)
		local m = model(name, npcs)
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
		piece("Belt", Vector3.new(2.1, 0.35, 1.1), Vector3.new(0, 2.2, 0), c(PALETTE.gold), Enum.Material.SmoothPlastic)
		piece("Robe", Vector3.new(2.3, 1.6, 1.3), Vector3.new(0, 1.3, 0), colors.robe, Enum.Material.Fabric)
		piece("Left Leg", Vector3.new(1, 2, 1), Vector3.new(-0.5, 1, 0), colors.pants)
		piece("Right Leg", Vector3.new(1, 2, 1), Vector3.new(0.5, 1, 0), colors.pants)
		piece("Left Arm", Vector3.new(1, 2, 1), Vector3.new(-1.5, 3, 0), colors.robe, Enum.Material.Fabric)
		piece("Right Arm", Vector3.new(1, 2, 1), Vector3.new(1.5, 3, 0), colors.robe, Enum.Material.Fabric)
		for _, sx in ipairs({ -1, 1 }) do
			piece("Pauldron", Vector3.new(1.3, 0.5, 1.3), Vector3.new(sx * 1.5, 4.1, 0), c(PALETTE.gold), Enum.Material.SmoothPlastic)
		end
		piece("Head", Vector3.new(1.3, 1.3, 1.3), Vector3.new(0, 4.7, 0), rgb(255, 222, 196), nil, Enum.PartType.Ball)
		piece("Hair", Vector3.new(1.5, 0.7, 1.5), Vector3.new(0, 5.25, 0.08), colors.hair)
		for _, ex in ipairs({ -0.27, 0.27 }) do
			piece("Eye", Vector3.new(0.22, 0.34, 0.1), Vector3.new(ex, 4.75, -0.62), rgb(40, 60, 120))
			piece("EyeShine", Vector3.new(0.08, 0.1, 0.05), Vector3.new(ex + 0.04, 4.84, -0.68), rgb(255, 255, 255), Enum.Material.Neon)
		end
		if colors.hat then
			piece("Hat", Vector3.new(2, 0.3, 2), Vector3.new(0, 5.55, 0), colors.hat)
			piece("HatTop", Vector3.new(1.1, 1, 1.1), Vector3.new(0, 6.15, 0), colors.hat)
			piece("HatGem", Vector3.new(0.35, 0.35, 0.2), Vector3.new(0, 5.9, -0.58), c(PALETTE.crystal), Enum.Material.Neon)
		end
		if colors.cape then
			piece("Cape", Vector3.new(2.3, 3.6, 0.2), Vector3.new(0, 2.5, 0.65), colors.cape, Enum.Material.Fabric)
		end
		if colors.staff then
			piece("Staff", Vector3.new(0.3, 6.2, 0.3), Vector3.new(2.1, 3.1, -0.3), rgb(245, 240, 230), Enum.Material.Marble)
			piece("StaffRing", Vector3.new(1.1, 0.25, 1.1), Vector3.new(2.1, 6.1, -0.3), c(PALETTE.gold), Enum.Material.SmoothPlastic)
			local orb = piece("StaffOrb", Vector3.new(1, 1, 1), Vector3.new(2.1, 6.6, -0.3), colors.staff, Enum.Material.Neon, Enum.PartType.Ball)
			light(orb, colors.staff, 12, 1.4)
			sparkles(orb, colors.staff, 6, 0.25)
		end
		if colors.sword then
			piece("Blade", Vector3.new(0.25, 4.2, 0.6), Vector3.new(1.6, 2.2, -0.7), colors.sword, Enum.Material.Neon)
			piece("Guard", Vector3.new(0.4, 0.3, 1.4), Vector3.new(1.6, 4.4, -0.7), c(PALETTE.gold), Enum.Material.SmoothPlastic)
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
		local mark = part(m, { Name = "QuestMark", Size = Vector3.new(0.2, 0.2, 0.2), CFrame = cf * CFrame.new(0, 7.6, 0), Transparency = 1, CanCollide = false })
		sign(mark, "!", nil, rgb(255, 220, 60), 0, UDim2.new(0, 44, 0, 54))
		local ring = disc(m, "NpcAura", pos + Vector3.new(0, 0.15, 0), 3, 0.1, colors.aura, Enum.Material.Neon)
		ring.Transparency = 0.5
		ring.CanCollide = false
		return m
	end
	npc("NPC_Elder", "Trưởng Làng Lam", v3(L.Elder), Vector3.new(0, 0, 30), {
		robe = rgb(245, 245, 255), pants = rgb(60, 80, 150), hair = rgb(235, 238, 245), hat = c(PALETTE.roof), staff = c(PALETTE.crystal), aura = c(PALETTE.crystal),
	}, "Nói chuyện")
	npc("NPC_Champion", "Đấu Sĩ Kha", v3(L.Champion), ac, {
		robe = rgb(40, 60, 130), pants = rgb(30, 30, 45), hair = rgb(200, 60, 50), cape = rgb(230, 235, 255), sword = rgb(140, 220, 255), aura = rgb(255, 200, 90),
	}, "Thách đấu")

	-- ================= LINH THÚ =================
	-- Model có thuộc tính Orbit* thì client/Ambient.luau cho bay vòng tròn nhấp nhô; Hop = nhún nhảy tại chỗ.
	local spirits = folder("Spirits")
	local function setOrbit(m, center, y, radius, speed)
		m:SetAttribute("OrbitCenterX", center.X)
		m:SetAttribute("OrbitCenterY", y)
		m:SetAttribute("OrbitCenterZ", center.Z)
		m:SetAttribute("OrbitRadius", radius)
		m:SetAttribute("OrbitSpeed", speed)
		m:SetAttribute("OrbitPhase", rnd() * math.pi * 2)
	end
	local function flyingSpirit(center, radius, height, speed, bodyCol, eyeCol, s)
		local m = model("SkyOrb", spirits)
		local o = center + Vector3.new(radius, height, 0)
		local body = ball(m, "Body", o, 2.4 * s, bodyCol)
		body.CanCollide = false
		local face = ball(m, "Face", o + Vector3.new(0, -0.05, -0.55) * s, 1.9 * s, rgb(30, 34, 60))
		face.CanCollide = false
		for _, ex in ipairs({ -0.38, 0.38 }) do
			part(m, {
				Name = "Eye", Size = Vector3.new(0.34, 0.5, 0.2) * s, CFrame = CFrame.new(o + Vector3.new(ex, 0.05, -1.45) * s),
				Color = eyeCol, Material = Enum.Material.Neon, CanCollide = false,
			})
		end
		for _, sx in ipairs({ -1, 1 }) do
			part(m, {
				Name = "Wing", Size = Vector3.new(1.8, 0.15, 0.9) * s,
				CFrame = CFrame.new(o + Vector3.new(sx * 1.6, 0.5, 0.2) * s) * CFrame.Angles(0, 0, rad(sx * 25)),
				Color = rgb(255, 255, 255), CanCollide = false,
			})
			part(m, {
				Name = "WingTip", Size = Vector3.new(0.8, 0.18, 0.5) * s,
				CFrame = CFrame.new(o + Vector3.new(sx * 2.5, 0.95, 0.2) * s) * CFrame.Angles(0, 0, rad(sx * 35)),
				Color = c(PALETTE.gold), Material = Enum.Material.SmoothPlastic, CanCollide = false,
			})
		end
		local gem = part(m, {
			Name = "Gem", Size = Vector3.new(0.5, 0.5, 0.5) * s, CFrame = CFrame.new(o + Vector3.new(0, 1.25, -0.3) * s) * CFrame.Angles(0, rad(45), rad(45)),
			Color = c(PALETTE.gold), Material = Enum.Material.Neon, CanCollide = false,
		})
		light(gem, eyeCol, 10, 1)
		sparkles(body, eyeCol, 5, 0.25)
		m.PrimaryPart = body
		setOrbit(m, center, center.Y + height, radius, speed)
		return m
	end
	flyingSpirit(Vector3.new(0, 0, 0), 20, 16, 0.25, rgb(250, 250, 255), rgb(90, 220, 255), 1.2)
	flyingSpirit(Vector3.new(0, 0, -150), 30, 22, -0.18, rgb(250, 250, 255), rgb(120, 255, 200), 1.4)
	flyingSpirit(Vector3.new(60, 0, -60), 45, 26, 0.12, rgb(230, 240, 255), rgb(255, 160, 220), 1)

	-- thú nhỏ màu xanh (tai dài, mắt to)
	local function critter(pos, yaw, col, s)
		local m = model("Fluffkit", spirits)
		local cf = CFrame.new(pos) * CFrame.Angles(0, yaw, 0)
		local function bp(n, size, off, color, mat, shape)
			return part(m, {
				Name = n, Size = size * s, CFrame = cf * CFrame.new(off * s), Color = color,
				Material = mat or Enum.Material.SmoothPlastic, Shape = shape or Enum.PartType.Block, CanCollide = false,
			})
		end
		local body = bp("Body", Vector3.new(2.4, 2.4, 2.4), Vector3.new(0, 1.2, 0), col, nil, Enum.PartType.Ball)
		bp("Belly", Vector3.new(1.7, 1.7, 1.7), Vector3.new(0, 1.0, -0.55), rgb(230, 245, 255), nil, Enum.PartType.Ball)
		bp("Head", Vector3.new(2.2, 2.2, 2.2), Vector3.new(0, 2.9, -0.2), col, nil, Enum.PartType.Ball)
		for _, sx in ipairs({ -1, 1 }) do
			part(m, {
				Class = "WedgePart", Name = "Ear", Size = Vector3.new(0.3, 1.8, 1.1) * s,
				CFrame = cf * CFrame.new(Vector3.new(sx * 0.75, 4.3, 0) * s) * CFrame.Angles(0, rad(90), rad(sx * -20)),
				Color = col, Material = Enum.Material.SmoothPlastic, CanCollide = false,
			})
			bp("EarGem", Vector3.new(0.3, 0.3, 0.3), Vector3.new(sx * 0.8, 3.95, -0.25), c(PALETTE.gold), Enum.Material.Neon)
			bp("Eye", Vector3.new(0.45, 0.6, 0.2), Vector3.new(sx * 0.42, 3.0, -1.22), rgb(70, 40, 120))
			bp("EyeShine", Vector3.new(0.16, 0.18, 0.1), Vector3.new(sx * 0.42 + 0.08, 3.15, -1.32), rgb(255, 255, 255), Enum.Material.Neon)
			bp("Cheek", Vector3.new(0.4, 0.2, 0.1), Vector3.new(sx * 0.72, 2.65, -1.0), rgb(255, 170, 200))
			bp("Paw", Vector3.new(0.7, 0.5, 0.9), Vector3.new(sx * 0.6, 0.25, -0.6), rgb(230, 245, 255))
		end
		local tail = bp("Tail", Vector3.new(1.2, 1.2, 1.2), Vector3.new(0, 1.6, 1.3), rgb(200, 235, 255), Enum.Material.Neon, Enum.PartType.Ball)
		light(tail, c(PALETTE.crystal), 8, 0.8)
		m.PrimaryPart = body
		m:SetAttribute("Hop", true)
		return m
	end
	critter(v3(L.Elder) + Vector3.new(-3.5, 0, 1.5), rad(160), rgb(110, 170, 255), 0.9)
	critter(Vector3.new(-30, 0, 6), rad(60), rgb(150, 200, 255), 0.8)
	critter(Vector3.new(-6, 0, -126), rad(10), rgb(120, 180, 255), 0.8)

	-- chim trắng lượn trên cao
	for k = 1, 5 do
		local m = model("Bird", spirits)
		local center = Vector3.new(rr(-80, 80), 0, rr(-200, 20))
		local o = center + Vector3.new(30, 45 + k * 4, 0)
		local b = part(m, { Name = "BirdBody", Size = Vector3.new(0.8, 0.6, 1.8), CFrame = CFrame.new(o), Color = rgb(255, 255, 255), CanCollide = false })
		for _, sx in ipairs({ -1, 1 }) do
			part(m, { Name = "BirdWing", Size = Vector3.new(2.4, 0.15, 0.9), CFrame = CFrame.new(o + Vector3.new(sx * 1.4, 0.2, 0)) * CFrame.Angles(0, 0, rad(sx * 18)), Color = rgb(245, 248, 255), CanCollide = false })
		end
		m.PrimaryPart = b
		setOrbit(m, center, o.Y, rr(25, 50), rr(0.15, 0.3) * (k % 2 == 0 and 1 or -1))
	end

	-- ================= HẠT SÁNG LƠ LỬNG =================
	local motes = folder("Motes")
	for _, spot in ipairs({ { 0, 0, 0, 70 }, { 0, 0, -150, 60 }, { 0, 0, -75, 30 }, { L.Lake[1], 0, L.Lake[3], 60 } }) do
		local area = part(motes, {
			Name = "MoteArea", Size = Vector3.new(spot[4], 1, spot[4]), CFrame = CFrame.new(spot[1], 2, spot[3]),
			Transparency = 1, CanCollide = false, CanQuery = false, CanTouch = false,
		})
		local e = sparkles(area, rgb(170, 235, 255), 14, 0.3, 10)
		e.Lifetime = R.NumberRange.new(5, 8)
		e.Speed = R.NumberRange.new(0.5, 1.5)
		e.EmissionDirection = Enum.NormalId.Top
		local petals = Instance.new("ParticleEmitter")
		petals.Name = "Petals"
		petals.Rate = 3
		petals.Lifetime = R.NumberRange.new(6, 9)
		petals.Speed = R.NumberRange.new(1, 2)
		petals.SpreadAngle = R.Vector2.new(40, 40)
		petals.Rotation = R.NumberRange.new(0, 360)
		petals.RotSpeed = R.NumberRange.new(-60, 60)
		petals.Size = R.NumberSequence.new(0.25)
		petals.Color = R.ColorSequence.new(rgb(220, 235, 255))
		petals.Acceleration = Vector3.new(0.8, -0.4, 0)
		petals.EmissionDirection = Enum.NormalId.Top
		petals.Parent = area
	end

	world.Parent = parent
	if lighting then
		WorldBuilder.applyLighting(lighting, R)
	end
	return world
end

--- Ánh sáng nắng trưa, trời xanh, màu rực (theo ảnh mẫu).
function WorldBuilder.applyLighting(lighting, R)
	local Instance = R.Instance
	local rgb = R.Color3.fromRGB
	lighting.ClockTime = 14.2
	lighting.GeographicLatitude = 30
	lighting.Brightness = 3
	lighting.Ambient = rgb(90, 100, 128)
	lighting.OutdoorAmbient = rgb(128, 142, 170)
	lighting.ColorShift_Top = rgb(255, 245, 225)
	lighting.ColorShift_Bottom = rgb(120, 130, 150)
	lighting.EnvironmentDiffuseScale = 1
	lighting.EnvironmentSpecularScale = 0.35
	lighting.ExposureCompensation = -0.25
	lighting.GlobalShadows = true
	for _, n in ipairs({ "CL_Atmosphere", "CL_Bloom", "CL_Color", "CL_SunRays", "CL_Sky" }) do
		local old = lighting:FindFirstChild(n)
		if old then
			old:Destroy()
		end
	end
	local atm = Instance.new("Atmosphere")
	atm.Name = "CL_Atmosphere"
	atm.Density = 0.25
	atm.Offset = 0.15
	atm.Color = rgb(190, 222, 255)
	atm.Decay = rgb(110, 165, 235)
	atm.Glare = 0.2
	atm.Haze = 0.6
	atm.Parent = lighting
	local bloom = Instance.new("BloomEffect")
	bloom.Name = "CL_Bloom"
	bloom.Intensity = 0.7
	bloom.Size = 28
	bloom.Threshold = 1.6
	bloom.Parent = lighting
	local cc = Instance.new("ColorCorrectionEffect")
	cc.Name = "CL_Color"
	cc.Saturation = 0.25
	cc.Contrast = 0.16
	cc.Brightness = 0.02
	cc.TintColor = rgb(245, 250, 255)
	cc.Parent = lighting
	local rays = Instance.new("SunRaysEffect")
	rays.Name = "CL_SunRays"
	rays.Intensity = 0.09
	rays.Spread = 0.6
	rays.Parent = lighting
end

--[[
	Địa hình Terrain: cỏ có ngọn (lay theo gió), hồ nước thật, đồi xanh, mây động.
	Chỉ chạy trong Roblox (máy chủ lúc chạy, hoặc lệnh trong Studio). Xóa mặt cỏ/hồ giả lập
	sau khi tạo xong.
]]
function WorldBuilder.buildTerrain(world, terrain)
	if terrain:GetAttribute("CL_TerrainBuilt") then
		return
	end
	local L = WorldBuilder.Layout
	local M = Enum.Material
	terrain.Decoration = true
	terrain.GrassLength = 0.55
	terrain:SetMaterialColor(M.Grass, Color3.fromRGB(92, 168, 62))
	terrain:SetMaterialColor(M.LeafyGrass, Color3.fromRGB(80, 156, 58))
	terrain:SetMaterialColor(M.Pavement, Color3.fromRGB(214, 210, 198))
	terrain:SetMaterialColor(M.Rock, Color3.fromRGB(196, 200, 214))
	terrain:SetMaterialColor(M.Sand, Color3.fromRGB(236, 228, 196))
	terrain.WaterColor = Color3.fromRGB(70, 190, 255)
	terrain.WaterTransparency = 0.55
	terrain.WaterReflectance = 0.6
	terrain.WaterWaveSize = 0.12
	terrain.WaterWaveSpeed = 8

	-- FillBlock có mặt trên ở T thì bề mặt cỏ hiện ở T + 2, nên lấp tới -2 để mặt đất nằm ở y = 0
	terrain:FillBlock(CFrame.new(0, -8, -150), Vector3.new(1200, 12, 1200), M.Grass)
	local seed = 99
	local function rnd()
		seed = (seed * 1103515245 + 12345) % 2147483648
		return seed / 2147483648
	end
	for _ = 1, 40 do
		local a = rnd() * math.pi * 2
		local r = 260 + rnd() * 220
		local size = 40 + rnd() * 60
		terrain:FillBall(Vector3.new(math.sin(a) * r, -size * 0.55, math.cos(a) * r - 120), size, rnd() < 0.8 and M.Grass or M.LeafyGrass)
	end
	-- nền đá (không mọc cỏ) dưới quảng trường, đường đi và đấu trường để cỏ không trùm lên
	terrain:FillCylinder(CFrame.new(0, -3, 0), 2, 32, M.Pavement)
	terrain:FillCylinder(CFrame.new(L.Spawn[1], -3, L.Spawn[3]), 2, 7, M.Pavement)
	terrain:FillBlock(CFrame.new(0, -3, -72), Vector3.new(14, 2, 90), M.Pavement)
	terrain:FillCylinder(CFrame.new(L.ArenaCenter[1], -3, L.ArenaCenter[3]), 2, 50, M.Pavement)
	terrain:FillBlock(CFrame.new(58, -3, -20) * CFrame.Angles(0, math.rad(-18), 0), Vector3.new(62, 2, 8), M.Pavement)
	local lc = Vector3.new(L.Lake[1], 0, L.Lake[3])
	terrain:FillCylinder(CFrame.new(lc + Vector3.new(0, -8, 0)), 4, 37, M.Sand)
	terrain:FillCylinder(CFrame.new(lc + Vector3.new(0, -1, 0)), 8, 33, M.Air)
	terrain:FillCylinder(CFrame.new(lc + Vector3.new(0, -4.5, 0)), 5, 33, M.Water)

	-- FillCylinder làm ô voxel lớp trên cùng đầy 100% (mặt đất nhô lên y = 2). San phẳng lại:
	-- ô ở lớp -4..0 mà phía trên là không khí thì đặt độ đầy 0.5 để mặt đất nằm đúng y = 0.
	local region = Region3.new(Vector3.new(-600, -4, -752), Vector3.new(600, 4, 452)):ExpandToGrid(4)
	local mats, occs = terrain:ReadVoxels(region, 4)
	for x = 1, #mats do
		local mx, ox = mats[x], occs[x]
		for z = 1, #mx[1] do
			local m = mx[1][z]
			if m ~= M.Air and m ~= M.Water and mx[2][z] == M.Air then
				ox[1][z] = 0.5
			end
		end
	end
	terrain:WriteVoxels(region, 4, mats, occs)

	for _, name in ipairs({ "Grass", "LakeFallback" }) do
		local p = world.Ground:FindFirstChild(name)
		if p then
			p:Destroy()
		end
	end

	-- vách đá sau thác: thay khối đá giả bằng địa hình đá thật, đỉnh phủ cỏ
	local cliffX = lc.X + 40
	terrain:FillBlock(CFrame.new(cliffX + 14, 21, lc.Z), Vector3.new(30, 46, 76), M.Rock)
	terrain:FillBlock(CFrame.new(cliffX + 14, 45, lc.Z), Vector3.new(30, 4, 76), M.Grass)
	for _, k in ipairs({ -2, -1, 1, 2 }) do
		terrain:FillBall(Vector3.new(cliffX + 4, 8 + math.abs(k) * 4, lc.Z + k * 18), 9 + (k % 2) * 3, M.Rock)
		terrain:FillBall(Vector3.new(cliffX + 30, 44, lc.Z + k * 16), 12, M.Grass)
	end
	-- chừa mặt vách phẳng ngay sau dòng thác
	terrain:FillBlock(CFrame.new(cliffX - 1, 24, lc.Z), Vector3.new(4, 44, 16), M.Air)
	-- nối hồ tới chân thác
	terrain:FillBlock(CFrame.new(cliffX - 10, -8, lc.Z), Vector3.new(24, 4, 22), M.Sand)
	terrain:FillBlock(CFrame.new(cliffX - 10, -1, lc.Z), Vector3.new(24, 8, 22), M.Air)
	terrain:FillBlock(CFrame.new(cliffX - 10, -4.5, lc.Z), Vector3.new(24, 5, 22), M.Water)
	local lakeFolder = world:FindFirstChild("Lake")
	if lakeFolder then
		for _, p in ipairs(lakeFolder:GetChildren()) do
			if p.Name == "Cliff" or p.Name == "CliffTop" or p.Name == "CliffStep" then
				p:Destroy()
			end
		end
	end
	terrain:SetAttribute("CL_TerrainBuilt", true)

	if not terrain:FindFirstChildOfClass("Clouds") then
		local clouds = Instance.new("Clouds")
		clouds.Cover = 0.6
		clouds.Density = 0.7
		clouds.Color = Color3.fromRGB(255, 255, 255)
		clouds.Parent = terrain
	end
end

return WorldBuilder
