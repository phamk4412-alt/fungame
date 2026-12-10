--!nocheck
--[[
	DuelFx — các hiệu ứng hình ảnh/âm thanh dùng cho bàn đấu 3D (chỉ chạy ở client).

	Mỗi hàm tự dọn những gì nó tạo ra. Không có hàm nào đổi trạng thái trận đấu:
	hiệu ứng chỉ minh hoạ những sự kiện máy chủ đã quyết định (view.fx).
]]

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local SoundService = game:GetService("SoundService")
local TweenService = game:GetService("TweenService")
local Debris = game:GetService("Debris")

local Fx = {}

-- Âm thanh lấy từ Creator Store (miễn phí, công khai). Đổi ID ở đây nếu muốn tiếng khác.
Fx.Sounds = {
	summon = { id = 93989620006639, vol = 0.7 }, -- Magic Spell Cast
	charge = { id = 93424230108648, vol = 0.5 }, -- charge up power
	spell = { id = 80984744087391, vol = 0.7 }, -- Magic Spell
	whoosh = { id = 123796710194563, vol = 0.6 },
	impact = { id = 91288569991875, vol = 0.8 }, -- Ground Slam Explosion
	explode = { id = 138533090376585, vol = 0.7 }, -- Explosion Blast Impact Boom
	shatter = { id = 139826391278483, vol = 0.6 },
	thunder = { id = 118195482769396, vol = 0.7 },
	block = { id = 137927717315258, vol = 0.8 },
	heal = { id = 132624504008840, vol = 0.6 },
	card = { id = 3456145589, vol = 0.8 }, -- card_flip (Freesound, f4ngy)
	win = { id = 9067124098, vol = 0.7 }, -- victory fanfare (zapsplat)
}

function Fx.sound(name, pitch, volume)
	local s = Fx.Sounds[name]
	if not s then
		return
	end
	local snd = Instance.new("Sound")
	snd.SoundId = "rbxassetid://" .. s.id
	snd.Volume = volume or s.vol
	snd.PlaybackSpeed = pitch or 1
	snd.Parent = SoundService
	snd:Play()
	Debris:AddItem(snd, 8)
	return snd
end

local function part(props)
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	for k, v in pairs(props) do
		p[k] = v
	end
	return p
end
Fx.part = part

local function tween(obj, t, goal, style, dir)
	local tw = TweenService:Create(obj, TweenInfo.new(t, style or Enum.EasingStyle.Quad, dir or Enum.EasingDirection.Out), goal)
	tw:Play()
	return tw
end
Fx.tween = tween

--- Chạy fn(a) mỗi khung hình với a từ 0 tới 1 trong t giây, rồi gọi done.
function Fx.over(t, fn, done)
	local start = os.clock()
	local conn
	conn = RunService.RenderStepped:Connect(function()
		local a = math.clamp((os.clock() - start) / t, 0, 1)
		local ok, err = pcall(fn, a)
		if not ok then
			warn("[CardLegends] hiệu ứng lỗi: " .. tostring(err))
			a = 1
		end
		if a >= 1 then
			conn:Disconnect()
			if done then
				done()
			end
		end
	end)
	return conn
end

local SPARK = "rbxasset://textures/particles/sparkles_main.dds"
local FIRE = "rbxasset://textures/particles/fire_main.dds"
local SMOKE = "rbxasset://textures/particles/smoke_main.dds"

--- Tung hạt sáng tại pos. opts: speed, size, life, texture, spread, accel, color2
function Fx.burst(parent, pos, color, count, opts)
	opts = opts or {}
	local a = part({ Size = Vector3.new(0.2, 0.2, 0.2), CFrame = CFrame.new(pos), Transparency = 1, Parent = parent })
	local pe = Instance.new("ParticleEmitter")
	pe.Texture = opts.texture or SPARK
	pe.Rate = 0
	pe.Lifetime = opts.life or NumberRange.new(0.5, 1.1)
	pe.Speed = opts.speed or NumberRange.new(8, 18)
	pe.SpreadAngle = opts.spread or Vector2.new(180, 180)
	pe.Drag = opts.drag or 4
	pe.Acceleration = opts.accel or Vector3.zero
	local s = opts.size or 0.8
	pe.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, s), NumberSequenceKeypoint.new(1, 0) })
	pe.LightEmission = opts.emission or 1
	pe.Rotation = NumberRange.new(0, 360)
	pe.RotSpeed = NumberRange.new(-120, 120)
	pe.Color = ColorSequence.new(color, opts.color2 or Color3.new(1, 1, 1))
	pe.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, opts.alpha or 0), NumberSequenceKeypoint.new(1, 1) })
	pe.Parent = a
	pe:Emit(count or 40)
	Debris:AddItem(a, 3)
	return a
end

--- Quả cầu sáng nở to rồi tắt, kèm đèn chớp.
function Fx.flare(parent, pos, color, size, t)
	t = t or 0.45
	local ball = part({
		Shape = Enum.PartType.Ball, Size = Vector3.one * (size * 0.2), CFrame = CFrame.new(pos),
		Material = Enum.Material.Neon, Color = color, Transparency = 0, Parent = parent,
	})
	local core = part({
		Shape = Enum.PartType.Ball, Size = Vector3.one * (size * 0.1), CFrame = CFrame.new(pos),
		Material = Enum.Material.Neon, Color = Color3.new(1, 1, 1), Transparency = 0, Parent = parent,
	})
	local light = Instance.new("PointLight")
	light.Color = color
	light.Range = size * 3
	light.Brightness = 8
	light.Shadows = false
	light.Parent = core
	tween(ball, t, { Size = Vector3.one * size, Transparency = 1 })
	tween(core, t * 0.8, { Size = Vector3.one * (size * 0.6), Transparency = 1 })
	tween(light, t, { Brightness = 0 })
	Debris:AddItem(ball, t + 0.1)
	Debris:AddItem(core, t + 0.1)
end

--- Vòng sóng lan trên mặt phẳng cf (gồm nhiều đoạn sáng xếp tròn).
function Fx.shockwave(parent, cf, color, radius, t, thickness)
	t = t or 0.5
	local n = 28
	local segs = {}
	for i = 1, n do
		local ang = (i / n) * math.pi * 2
		local s = part({
			Size = Vector3.new(thickness or 0.35, 0.25, 1.4), Material = Enum.Material.Neon, Color = color,
			CFrame = cf * CFrame.Angles(0, ang, 0) * CFrame.new(0, 0, -0.5), Parent = parent,
		})
		segs[i] = { p = s, ang = ang }
	end
	local arc = 2 * math.pi / n
	Fx.over(t, function(a)
		local e = 1 - (1 - a) ^ 2
		local r = 0.5 + (radius - 0.5) * e
		for _, s in ipairs(segs) do
			s.p.Size = Vector3.new(thickness or 0.35, 0.25, math.max(0.2, r * arc * 1.05))
			s.p.CFrame = cf * CFrame.Angles(0, s.ang, 0) * CFrame.new(r, 0, 0)
			s.p.Transparency = a
		end
	end, function()
		for _, s in ipairs(segs) do
			s.p:Destroy()
		end
	end)
end

--- Cột sáng bắn lên trời (triệu hồi / kích hoạt).
function Fx.pillar(parent, cf, color, height, width, t)
	t = t or 0.9
	height = height or 40
	width = width or 5
	local outer = part({
		Shape = Enum.PartType.Cylinder, Size = Vector3.new(0.5, width, width),
		CFrame = cf * CFrame.new(0, 0.25, 0) * CFrame.Angles(0, 0, math.rad(90)),
		Material = Enum.Material.Neon, Color = color, Transparency = 0.25, Parent = parent,
	})
	local inner = part({
		Shape = Enum.PartType.Cylinder, Size = Vector3.new(0.5, width * 0.4, width * 0.4),
		CFrame = cf * CFrame.new(0, 0.25, 0) * CFrame.Angles(0, 0, math.rad(90)),
		Material = Enum.Material.Neon, Color = Color3.new(1, 1, 1), Transparency = 0.05, Parent = parent,
	})
	-- vươn lên nhanh, rồi co lại thành sợi mảnh và tắt
	Fx.over(t, function(a)
		local up = math.min(1, a / 0.25)
		local h = height * (1 - (1 - up) ^ 3)
		local thin = a < 0.45 and 1 or math.max(0.05, 1 - (a - 0.45) / 0.55)
		outer.Size = Vector3.new(h, width * thin, width * thin)
		outer.CFrame = cf * CFrame.new(0, h / 2, 0) * CFrame.Angles(0, 0, math.rad(90))
		outer.Transparency = 0.25 + 0.75 * math.max(0, (a - 0.45) / 0.55)
		inner.Size = Vector3.new(h, width * 0.4 * thin, width * 0.4 * thin)
		inner.CFrame = outer.CFrame
		inner.Transparency = 0.05 + 0.95 * math.max(0, (a - 0.4) / 0.6)
	end, function()
		outer:Destroy()
		inner:Destroy()
	end)
	-- hạt bốc lên dọc cột
	local emitter = part({ Size = Vector3.new(width, 0.2, width), CFrame = cf * CFrame.new(0, 1, 0), Transparency = 1, Parent = parent })
	local pe = Instance.new("ParticleEmitter")
	pe.Texture = SPARK
	pe.Rate = 120
	pe.Lifetime = NumberRange.new(0.6, 1.2)
	pe.Speed = NumberRange.new(14, 30)
	pe.SpreadAngle = Vector2.new(8, 8)
	pe.EmissionDirection = Enum.NormalId.Top
	pe.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.6), NumberSequenceKeypoint.new(1, 0) })
	pe.LightEmission = 1
	pe.Color = ColorSequence.new(color, Color3.new(1, 1, 1))
	pe.Parent = emitter
	task.delay(t * 0.5, function()
		pe.Enabled = false
	end)
	Debris:AddItem(emitter, t + 1.5)
end

--- Vòng ma pháp vẽ bằng GUI trên một tấm phẳng, xoay và mờ dần.
function Fx.magicCircle(parent, cf, color, radius, t, spin)
	t = t or 1.4
	local d = radius * 2
	local plate = part({ Size = Vector3.new(d, 0.05, d), CFrame = cf, Transparency = 1, Parent = parent })
	local sg = Instance.new("SurfaceGui")
	sg.Face = Enum.NormalId.Top
	sg.CanvasSize = Vector2.new(512, 512)
	sg.LightInfluence = 0
	sg.Brightness = 3
	sg.AlwaysOnTop = false
	sg.Parent = plate
	local root = Instance.new("CanvasGroup")
	root.Size = UDim2.fromScale(1, 1)
	root.BackgroundTransparency = 1
	root.GroupTransparency = 1
	root.Parent = sg
	local function ring(scale, th)
		local f = Instance.new("Frame")
		f.AnchorPoint = Vector2.new(0.5, 0.5)
		f.Position = UDim2.fromScale(0.5, 0.5)
		f.Size = UDim2.fromScale(scale, scale)
		f.BackgroundTransparency = 1
		local c = Instance.new("UICorner")
		c.CornerRadius = UDim.new(0.5, 0)
		c.Parent = f
		local s = Instance.new("UIStroke")
		s.Color = color
		s.Thickness = th
		s.Parent = f
		f.Parent = root
		return f
	end
	local function square(scale, rot, th)
		local f = Instance.new("Frame")
		f.AnchorPoint = Vector2.new(0.5, 0.5)
		f.Position = UDim2.fromScale(0.5, 0.5)
		f.Size = UDim2.fromScale(scale, scale)
		f.Rotation = rot
		f.BackgroundTransparency = 1
		local s = Instance.new("UIStroke")
		s.Color = color
		s.Thickness = th
		s.Parent = f
		f.Parent = root
	end
	ring(0.98, 6)
	ring(0.86, 3)
	ring(0.42, 4)
	square(0.6, 0, 3)
	square(0.6, 45, 3)
	local runes = { "✦", "◈", "✧", "❖", "✶", "◇", "✺", "⬡" }
	for i = 1, 16 do
		local ang = (i / 16) * math.pi * 2
		local l = Instance.new("TextLabel")
		l.AnchorPoint = Vector2.new(0.5, 0.5)
		l.Position = UDim2.fromScale(0.5 + math.cos(ang) * 0.46, 0.5 + math.sin(ang) * 0.46)
		l.Size = UDim2.fromOffset(40, 40)
		l.Rotation = math.deg(ang) + 90
		l.BackgroundTransparency = 1
		l.Text = runes[(i - 1) % #runes + 1]
		l.TextColor3 = color
		l.TextScaled = true
		l.Font = Enum.Font.GothamBlack
		l.Parent = root
	end
	local light = Instance.new("PointLight")
	light.Color = color
	light.Range = radius * 2
	light.Brightness = 3
	light.Parent = plate
	spin = spin or 220
	Fx.over(t, function(a)
		local fadeIn = math.min(1, a / 0.15)
		local fadeOut = a > 0.7 and (a - 0.7) / 0.3 or 0
		root.GroupTransparency = 1 - fadeIn + fadeOut
		local grow = 0.6 + 0.4 * (1 - (1 - math.min(1, a / 0.25)) ^ 3)
		plate.Size = Vector3.new(d * grow, 0.05, d * grow)
		plate.CFrame = cf * CFrame.Angles(0, math.rad(spin * a), 0)
		light.Brightness = 3 * (1 - fadeOut)
	end, function()
		plate:Destroy()
	end)
end

--- Đạn năng lượng bay từ from tới to theo đường cong, gọi onHit khi tới.
function Fx.projectile(parent, from, to, color, t, onHit, size)
	size = size or 1.8
	local ball = part({
		Shape = Enum.PartType.Ball, Size = Vector3.one * size, CFrame = CFrame.new(from),
		Material = Enum.Material.Neon, Color = color, Parent = parent,
	})
	local core = part({
		Shape = Enum.PartType.Ball, Size = Vector3.one * size * 0.55, CFrame = CFrame.new(from),
		Material = Enum.Material.Neon, Color = Color3.new(1, 1, 1), Parent = parent,
	})
	local a0 = Instance.new("Attachment")
	a0.Position = Vector3.new(0, size * 0.45, 0)
	a0.Parent = ball
	local a1 = Instance.new("Attachment")
	a1.Position = Vector3.new(0, -size * 0.45, 0)
	a1.Parent = ball
	local trail = Instance.new("Trail")
	trail.Attachment0 = a0
	trail.Attachment1 = a1
	trail.Lifetime = 0.35
	trail.LightEmission = 1
	trail.FaceCamera = true
	trail.Color = ColorSequence.new(Color3.new(1, 1, 1), color)
	trail.Transparency = NumberSequence.new(0, 1)
	trail.WidthScale = NumberSequence.new(1, 0)
	trail.Parent = ball
	local pe = Instance.new("ParticleEmitter")
	pe.Texture = SPARK
	pe.Rate = 90
	pe.Lifetime = NumberRange.new(0.25, 0.5)
	pe.Speed = NumberRange.new(1, 4)
	pe.SpreadAngle = Vector2.new(180, 180)
	pe.Size = NumberSequence.new(size * 0.4, 0)
	pe.LightEmission = 1
	pe.Color = ColorSequence.new(color)
	pe.Parent = ball
	local light = Instance.new("PointLight")
	light.Color = color
	light.Range = 14
	light.Brightness = 4
	light.Parent = ball
	local arc = math.min(8, (to - from).Magnitude * 0.2)
	Fx.over(t, function(a)
		local e = a * a * (3 - 2 * a) * 0.35 + a * 0.65
		local p = from:Lerp(to, e) + Vector3.new(0, math.sin(a * math.pi) * arc, 0)
		ball.CFrame = CFrame.new(p)
		core.CFrame = ball.CFrame
	end, function()
		pe.Enabled = false
		ball.Transparency = 1
		core:Destroy()
		Debris:AddItem(ball, 0.5)
		if onHit then
			onHit(to)
		end
	end)
end

--- Tia sét gấp khúc từ from tới to, chớp tắt vài lần.
function Fx.lightning(parent, from, to, color, t)
	t = t or 0.45
	local segs = {}
	local function build()
		for _, s in ipairs(segs) do
			s:Destroy()
		end
		table.clear(segs)
		local n = 9
		local prev = from
		for i = 1, n do
			local base = from:Lerp(to, i / n)
			local jitter = i < n and Vector3.new(math.random() - 0.5, math.random() * 0.4 - 0.2, math.random() - 0.5) * 5 or Vector3.zero
			local nxt = base + jitter
			local len = (nxt - prev).Magnitude
			local s = part({
				Size = Vector3.new(0.45, 0.45, len), CFrame = CFrame.lookAt((prev + nxt) / 2, nxt),
				Material = Enum.Material.Neon, Color = i % 2 == 0 and Color3.new(1, 1, 1) or color, Parent = parent,
			})
			table.insert(segs, s)
			prev = nxt
		end
	end
	build()
	local light = part({ Size = Vector3.one * 0.2, CFrame = CFrame.new(to + Vector3.new(0, 3, 0)), Transparency = 1, Parent = parent })
	local pl = Instance.new("PointLight")
	pl.Color = color
	pl.Range = 40
	pl.Brightness = 10
	pl.Parent = light
	local last = 0
	Fx.over(t, function(a)
		if a - last > 0.12 then
			last = a
			build()
		end
		for _, s in ipairs(segs) do
			s.Transparency = a
		end
		pl.Brightness = 10 * (1 - a)
	end, function()
		for _, s in ipairs(segs) do
			s:Destroy()
		end
		light:Destroy()
	end)
end

--- Vỡ vụn: mảnh sáng bắn tung có trọng lực, xoay và mờ dần.
function Fx.shatter(parent, pos, color, n, power)
	n = n or 22
	power = power or 22
	local shards = {}
	for i = 1, n do
		local sz = 0.4 + math.random() * 1.1
		local p = part({
			Size = Vector3.new(sz, sz * 0.25, sz * 1.6), CFrame = CFrame.new(pos + Vector3.new(math.random() - 0.5, math.random() * 3, math.random() - 0.5) * 2),
			Material = i % 3 == 0 and Enum.Material.Neon or Enum.Material.Glass, Color = i % 3 == 0 and color or color:Lerp(Color3.new(1, 1, 1), 0.4),
			Transparency = 0.1, Parent = parent,
		})
		local dir = Vector3.new(math.random() - 0.5, math.random() * 0.9 + 0.3, math.random() - 0.5).Unit
		shards[i] = {
			p = p, v = dir * power * (0.5 + math.random() * 0.7),
			r = Vector3.new(math.random() - 0.5, math.random() - 0.5, math.random() - 0.5) * 14,
		}
	end
	local lastA = 0
	local t = 1.1
	Fx.over(t, function(a)
		local dt = (a - lastA) * t
		lastA = a
		for _, s in ipairs(shards) do
			s.v += Vector3.new(0, -60 * dt, 0)
			s.p.CFrame = (s.p.CFrame + s.v * dt) * CFrame.Angles(s.r.X * dt, s.r.Y * dt, s.r.Z * dt)
			s.p.Transparency = math.max(0.1, a)
		end
	end, function()
		for _, s in ipairs(shards) do
			s.p:Destroy()
		end
	end)
end

--- Lửa + khói bùng lên tại pos.
function Fx.blaze(parent, pos, color, t)
	local a = part({ Size = Vector3.new(4, 0.2, 4), CFrame = CFrame.new(pos), Transparency = 1, Parent = parent })
	local fire = Instance.new("ParticleEmitter")
	fire.Texture = FIRE
	fire.Rate = 70
	fire.Lifetime = NumberRange.new(0.4, 0.8)
	fire.Speed = NumberRange.new(6, 12)
	fire.SpreadAngle = Vector2.new(25, 25)
	fire.EmissionDirection = Enum.NormalId.Top
	fire.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 2.5), NumberSequenceKeypoint.new(1, 0.4) })
	fire.LightEmission = 1
	fire.Color = ColorSequence.new(color, Color3.fromRGB(255, 240, 200))
	fire.Transparency = NumberSequence.new(0.1, 1)
	fire.Parent = a
	local smoke = Instance.new("ParticleEmitter")
	smoke.Texture = SMOKE
	smoke.Rate = 20
	smoke.Lifetime = NumberRange.new(1, 1.8)
	smoke.Speed = NumberRange.new(3, 6)
	smoke.EmissionDirection = Enum.NormalId.Top
	smoke.Size = NumberSequence.new(2, 5)
	smoke.Color = ColorSequence.new(Color3.fromRGB(40, 36, 44))
	smoke.Transparency = NumberSequence.new(0.5, 1)
	smoke.Parent = a
	task.delay(t or 0.6, function()
		fire.Enabled = false
		smoke.Enabled = false
	end)
	Debris:AddItem(a, (t or 0.6) + 2)
end

--- Chữ số bay lên (sát thương đỏ, hồi máu xanh, buff vàng).
function Fx.floatText(parent, pos, text, color, scale)
	scale = scale or 1
	local anchor = part({ Size = Vector3.one * 0.2, CFrame = CFrame.new(pos), Transparency = 1, Parent = parent })
	local bb = Instance.new("BillboardGui")
	bb.Size = UDim2.fromOffset(260 * scale, 90 * scale)
	bb.AlwaysOnTop = true
	bb.LightInfluence = 0
	bb.MaxDistance = 400
	bb.Parent = anchor
	local l = Instance.new("TextLabel")
	l.AnchorPoint = Vector2.new(0.5, 0.5)
	l.Position = UDim2.fromScale(0.5, 0.5)
	l.Size = UDim2.fromScale(0.3, 0.3)
	l.BackgroundTransparency = 1
	l.Text = text
	l.TextScaled = true
	l.Font = Enum.Font.GothamBlack
	l.TextColor3 = color
	l.Parent = bb
	local st = Instance.new("UIStroke")
	st.Color = Color3.fromRGB(20, 10, 10)
	st.Thickness = 4 * scale
	st.Parent = l
	local grad = Instance.new("UIGradient")
	grad.Color = ColorSequence.new(Color3.new(1, 1, 1), Color3.fromRGB(210, 210, 210))
	grad.Rotation = 90
	grad.Parent = l
	local start = pos
	Fx.over(1.5, function(a)
		local pop = a < 0.15 and (a / 0.15) * 1.25 or (a < 0.25 and 1.25 - (a - 0.15) / 0.1 * 0.25 or 1)
		l.Size = UDim2.fromScale(pop, pop)
		anchor.CFrame = CFrame.new(start + Vector3.new(0, a * 7, 0))
		local fade = a > 0.7 and (a - 0.7) / 0.3 or 0
		l.TextTransparency = fade
		st.Transparency = fade
	end, function()
		anchor:Destroy()
	end)
end

-- ===== Hiệu ứng màn hình =====
local function overlay()
	local pg = Players.LocalPlayer:FindFirstChildOfClass("PlayerGui")
	if not pg then
		return nil
	end
	local g = pg:FindFirstChild("CardLegendsFx")
	if not g then
		g = Instance.new("ScreenGui")
		g.Name = "CardLegendsFx"
		g.IgnoreGuiInset = true
		g.ResetOnSpawn = false
		g.DisplayOrder = 50
		g.Parent = pg
	end
	return g
end

--- Chớp toàn màn hình.
function Fx.flash(color, alpha, t)
	local g = overlay()
	if not g then
		return
	end
	local f = Instance.new("Frame")
	f.Size = UDim2.fromScale(1, 1)
	f.BackgroundColor3 = color
	f.BackgroundTransparency = 1 - (alpha or 0.5)
	f.BorderSizePixel = 0
	f.Active = false
	f.Parent = g
	tween(f, t or 0.35, { BackgroundTransparency = 1 })
	Debris:AddItem(f, (t or 0.35) + 0.1)
end

--- Dải chữ lớn quét ngang giữa màn hình (đổi lượt, chiến thắng, tên thẻ kích hoạt).
function Fx.banner(text, color, sub, hold)
	local g = overlay()
	if not g then
		return
	end
	hold = hold or 0.9
	local band = Instance.new("Frame")
	band.AnchorPoint = Vector2.new(0.5, 0.5)
	band.Position = UDim2.fromScale(0.5, 0.42)
	band.Size = UDim2.new(1, 0, 0, 0)
	band.BackgroundColor3 = Color3.fromRGB(10, 10, 14)
	band.BackgroundTransparency = 0.25
	band.BorderSizePixel = 0
	band.Parent = g
	local grad = Instance.new("UIGradient")
	grad.Transparency = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.2, 0), NumberSequenceKeypoint.new(0.8, 0), NumberSequenceKeypoint.new(1, 1),
	})
	grad.Parent = band
	for _, y in ipairs({ 0, 1 }) do
		local line = Instance.new("Frame")
		line.AnchorPoint = Vector2.new(0.5, y)
		line.Position = UDim2.fromScale(0.5, y)
		line.Size = UDim2.new(1, 0, 0, 3)
		line.BackgroundColor3 = color
		line.BorderSizePixel = 0
		line.Parent = band
		local lg = grad:Clone()
		lg.Parent = line
	end
	local l = Instance.new("TextLabel")
	l.AnchorPoint = Vector2.new(0.5, 0.5)
	l.Position = UDim2.new(0.5, 0, 0.45, 0)
	l.Size = UDim2.new(0.8, 0, 0.6, 0)
	l.BackgroundTransparency = 1
	l.Text = text
	l.TextScaled = true
	l.Font = Enum.Font.Merriweather
	l.TextColor3 = color
	l.Parent = band
	local st = Instance.new("UIStroke")
	st.Thickness = 3
	st.Color = Color3.fromRGB(0, 0, 0)
	st.Parent = l
	if sub then
		local s = Instance.new("TextLabel")
		s.AnchorPoint = Vector2.new(0.5, 0)
		s.Position = UDim2.new(0.5, 0, 0.76, 0)
		s.Size = UDim2.new(0.6, 0, 0.18, 0)
		s.BackgroundTransparency = 1
		s.Text = sub
		s.TextScaled = true
		s.Font = Enum.Font.GothamMedium
		s.TextColor3 = Color3.fromRGB(235, 230, 215)
		s.Parent = band
	end
	l.Position = UDim2.new(0.2, 0, 0.45, 0)
	tween(band, 0.18, { Size = UDim2.new(1, 0, 0, 120) }, Enum.EasingStyle.Back)
	tween(l, 0.35, { Position = UDim2.new(0.5, 0, 0.45, 0) }, Enum.EasingStyle.Quint)
	task.delay(0.35 + hold, function()
		tween(l, 0.25, { Position = UDim2.new(0.8, 0, 0.45, 0), TextTransparency = 1 }, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
		tween(band, 0.3, { Size = UDim2.new(1, 0, 0, 0), BackgroundTransparency = 1 })
		Debris:AddItem(band, 0.4)
	end)
end

--- Lá bài lớn hiện lên trong không gian 3D tại cf, xoay một vòng rồi vỡ thành ánh sáng.
--- makeGui(size) trả về GuiObject mặt bài (CardView.create).
function Fx.cardReveal(parent, cf, faceCamera, makeGui, color, t, toPos)
	t = t or 1.1
	local w, h = 5, 7
	local card = part({ Size = Vector3.new(w, h, 0.05), CFrame = cf, Transparency = 1, Parent = parent })
	for _, face in ipairs({ Enum.NormalId.Front, Enum.NormalId.Back }) do
		local sg = Instance.new("SurfaceGui")
		sg.Face = face
		sg.CanvasSize = Vector2.new(250, 350)
		sg.LightInfluence = 0
		sg.Brightness = 1.6
		sg.Parent = card
		local gui = makeGui(Vector2.new(250, 350))
		gui.Position = UDim2.fromOffset(0, 0)
		gui.Parent = sg
	end
	local glow = part({
		Size = Vector3.new(w + 0.8, h + 0.8, 0.02), CFrame = cf, Material = Enum.Material.Neon,
		Color = color, Transparency = 0.4, Parent = parent,
	})
	local light = Instance.new("PointLight")
	light.Color = color
	light.Range = 18
	light.Brightness = 4
	light.Parent = card
	local base = cf.Position
	local goal = toPos or (base + Vector3.new(0, 7, 0))
	Fx.over(t, function(a)
		local rise = 1 - (1 - math.min(1, a / 0.35)) ^ 3
		local p = base:Lerp(goal, rise)
		local spin = (1 - rise) * math.pi * 2
		local look = faceCamera()
		local c = CFrame.lookAt(p, Vector3.new(look.X, p.Y + (look.Y - p.Y) * 0.4, look.Z)) * CFrame.Angles(0, spin, 0)
		local s = 0.3 + 0.7 * rise
		card.Size = Vector3.new(w * s, h * s, 0.05)
		card.CFrame = c
		glow.Size = Vector3.new((w + 0.8) * s, (h + 0.8) * s, 0.02)
		glow.CFrame = c * CFrame.new(0, 0, 0.06)
		glow.Transparency = 0.4 + 0.5 * math.abs(math.sin(a * math.pi * 4))
	end, function()
		Fx.burst(parent, card.Position, color, 70, { speed = NumberRange.new(10, 26), size = 1 })
		Fx.flare(parent, card.Position, color, 9, 0.35)
		card:Destroy()
		glow:Destroy()
	end)
end

return Fx
