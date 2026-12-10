--[[
	Skills: đánh thường và 18 chiêu (6 nhân vật × Q/E/R), chạy trên server.
	Mỗi chiêu đọc số liệu từ HeroData, gây sát thương qua Fighters, và phát hiệu ứng qua Fighters.fx.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Combat = require(Shared:WaitForChild("Combat"))
local F = require(script.Parent.Fighters)

local Skills = {}

local UP = Vector3.new(0, 1, 0)

local function flat(v: Vector3): Vector3
	return Vector3.new(v.X, 0, v.Z)
end

--- Hướng nằm ngang từ đấu thủ tới điểm ngắm (hoặc hướng đang nhìn).
local function dirTo(f, aim: Vector3): Vector3
	local d = flat(aim - f.root.Position)
	if d.Magnitude < 0.1 then
		d = flat(f.root.CFrame.LookVector)
	end
	if d.Magnitude < 0.01 then
		return Vector3.new(0, 0, -1)
	end
	return d.Unit
end

--- Điểm ngắm trên sàn, kéo về trong tầm `maxR`.
local function aimPoint(f, aim: Vector3, maxR: number): Vector3
	local o = f.root.Position
	local d = flat(aim - o)
	if d.Magnitude > maxR then
		d = d.Unit * maxR
	end
	return F.groundAt(o + d)
end

local function randomIn(center: Vector3, r: number): Vector3
	local a = math.random() * math.pi * 2
	local d = math.sqrt(math.random()) * r
	return F.groundAt(center + Vector3.new(math.cos(a) * d, 0, math.sin(a) * d))
end

local function color(f)
	return f.hero.color
end

-- ===================================================================
-- Đánh thường
-- ===================================================================

function Skills.attack(f, aim: Vector3)
	local t = os.clock()
	if not F.alive(f) or F.has(f, "stun") or f.blocking or t < f.busyUntil then
		return
	end
	local B = Config.BASIC
	if t - f.comboTime < B.interval then
		return
	end
	f.combo = Combat.nextCombo(f.combo, f.comboTime, t, B.comboReset, #B.damage)
	f.comboTime = t
	local dir = dirTo(f, aim)
	F.face(f, f.root.Position + dir)
	F.fx("swing", { model = f.model, combo = f.combo, color = color(f), weapon = f.hero.weapon, dir = dir })
	task.delay(0.08, function()
		if not F.alive(f) then
			return
		end
		local last = f.combo == #B.damage
		for _, v in F.inCone(f, dir, B.range, B.coneDeg) do
			F.damage(f, v, B.damage[f.combo], last and { knock = dir * B.knock + UP * 18 } or nil)
			F.fx("spark", { pos = v.root.Position, color = color(f) })
		end
	end)
end

-- ===================================================================
-- P.D.Khénh — Chỉ huy
-- ===================================================================

local khenh = {}

khenh[1] = function(f, _aim, s) -- Huyết Kỳ Hiệu Lệnh
	local p = F.groundAt(f.root.Position)
	F.fx("rally", { pos = p, r = s.r, color = color(f), model = f.model, t = s.t })
	F.addStatus(f, "rally", s.t)
	F.heal(f, s.heal)
	task.wait(0.15)
	for _, v in F.inCircle(f, p, s.r) do
		F.damage(f, v, s.dmg, { knock = flat(v.root.Position - p).Unit * 30 + UP * 14 })
	end
end

khenh[2] = function(f, aim, s) -- Trảm Nguyệt
	local dir = dirTo(f, aim)
	F.face(f, f.root.Position + dir)
	F.fx("swing", { model = f.model, combo = 3, color = color(f), weapon = f.hero.weapon, dir = dir })
	local origin = f.root.Position + dir * 2
	local range = F.projectile(f, origin, dir, {
		speed = s.speed,
		range = s.range,
		radius = s.width / 2,
		pierce = true,
		onHit = function(v)
			F.damage(f, v, s.dmg, { knock = dir * 30 + UP * 10 })
		end,
	})
	F.fx("proj", { kind = "crescent", origin = origin, dir = dir, speed = s.speed, range = range, color = color(f), size = s.width * 2 })
end

khenh[3] = function(f, aim, s) -- Quân Lệnh Tuyệt Đối
	local p = aimPoint(f, aim, s.range)
	F.fx("zone", { pos = p, r = s.r, t = 1.6, color = color(f) })
	F.fx("emblem", { pos = p + UP * 32, color = color(f), t = 1.8 })
	F.addStatus(f, "root", 0.5)
	task.wait(0.4)
	for _ = 1, 3 do
		local q = randomIn(p, s.r - 2)
		F.fx("lightning", { pos = q, color = color(f) })
		for _, v in F.inCircle(f, q, s.boltR) do
			F.damage(f, v, s.bolt)
		end
		task.wait(0.3)
	end
	F.fx("pillar", { pos = p, r = s.r, color = color(f), t = 0.9 })
	for _, v in F.inCircle(f, p, s.r) do
		F.damage(f, v, s.dmg, { stun = s.stun })
	end
end

-- ===================================================================
-- Hoàng — Đột kích
-- ===================================================================

local hoang = {}

hoang[1] = function(f, aim, s) -- Xung Kích
	local dir = dirTo(f, aim)
	F.face(f, f.root.Position + dir)
	F.dash(f, dir, s.dist, s.t)
	F.fx("dash", { model = f.model, color = color(f), t = s.t, fire = true })
	local t0 = os.clock()
	while os.clock() - t0 < s.t + 0.05 and F.alive(f) do
		local hit = F.inCircle(f, f.root.Position + dir * 1.5, 4.5)
		if #hit > 0 then
			local v = hit[1]
			F.damage(f, v, s.dmg, { knock = dir * s.knock + UP * 32 })
			F.fx("burst", { pos = v.root.Position, r = 7, color = color(f), shake = 0.5 })
			break
		end
		task.wait()
	end
end

hoang[2] = function(f, aim, s) -- Chấn Địa
	local p = aimPoint(f, aim, s.range)
	F.fx("zone", { pos = p, r = s.r, t = s.t, color = color(f) })
	F.leap(f, p, s.t)
	task.wait(s.t)
	if not F.alive(f) then
		return
	end
	local land = F.groundAt(f.root.Position)
	F.fx("quake", { pos = land, r = s.r, color = color(f) })
	for _, v in F.inCircle(f, land, s.r) do
		F.damage(f, v, s.dmg, { stun = s.stun, knock = UP * 28 })
	end
end

hoang[3] = function(f, aim, s) -- Hỏa Long Quyển
	local p = aimPoint(f, aim, s.range)
	F.fx("tornado", { pos = p, r = s.r, t = s.t, color = color(f) })
	local ticks = math.floor(s.t / 0.4)
	for _ = 1, ticks do
		for _, v in F.inCircle(f, p, s.r) do
			F.damage(f, v, s.tick)
			local to = flat(p - v.root.Position)
			if to.Magnitude > 2.5 then
				F.knock(v, to.Unit * math.min(26, to.Magnitude * 2.4) + UP * 10)
			end
		end
		task.wait(0.4)
	end
	F.fx("burst", { pos = p + UP * 3, r = s.r, color = color(f), shake = 1 })
	for _, v in F.inCircle(f, p, s.r) do
		local away = flat(v.root.Position - p)
		away = away.Magnitude > 0.1 and away.Unit or Vector3.new(1, 0, 0)
		F.damage(f, v, s.dmg, { knock = away * 55 + UP * 35 })
	end
end

-- ===================================================================
-- N.Q.Nam — Chiến đấu · Trinh sát
-- ===================================================================

local nam = {}

nam[1] = function(f, aim, s) -- Ảnh Bộ
	local dir = dirTo(f, aim)
	local target = F.nearest(f, s.range, dir, 90) or F.nearest(f, s.range * 0.5)
	F.fx("puff", { pos = f.root.Position, color = color(f) })
	if target then
		local tp = target.root.Position
		local back = flat(target.root.CFrame.LookVector)
		if back.Magnitude < 0.1 then
			back = dir
		end
		local dest = tp - back.Unit * 3.5
		F.teleport(f, CFrame.lookAt(dest, Vector3.new(tp.X, dest.Y, tp.Z)))
		F.fx("puff", { pos = dest, color = color(f) })
		task.wait(0.12)
		F.fx("slashes", { pos = tp, color = color(f), n = 2 })
		F.damage(f, target, s.dmg, { slow = 1.2 })
	else
		local dist = math.max(0, F.wallDist(f.root.Position, dir, s.blink) - 3)
		local dest = f.root.Position + dir * dist
		F.teleport(f, CFrame.lookAt(dest, dest + dir))
		F.fx("puff", { pos = dest, color = color(f) })
	end
end

nam[2] = function(f, aim, s) -- Liên Hoàn Trảm
	local dir = dirTo(f, aim)
	F.dash(f, dir, s.dist, s.t)
	F.fx("dash", { model = f.model, color = color(f), t = s.t })
	local step = s.t / s.hits
	for i = 1, s.hits do
		if not F.alive(f) then
			return
		end
		local c = f.root.Position
		local hits = F.inCircle(f, c, s.r)
		for _, v in hits do
			F.damage(f, v, s.dmg)
		end
		F.fx("slashes", { pos = c + dir * 2, color = color(f), n = 1, seed = i })
		task.wait(step)
	end
end

nam[3] = function(f, aim, s) -- Huyết Ảnh Phi Phong
	F.fx("bladeStorm", { model = f.model, r = s.r, t = s.t, color = color(f) })
	local ticks = math.floor(s.t / 0.25)
	for _ = 1, ticks do
		if not F.alive(f) then
			return
		end
		for _, v in F.inCircle(f, f.root.Position, s.r) do
			F.damage(f, v, s.tick)
		end
		task.wait(0.25)
	end
	local p = aimPoint(f, aim, s.range)
	F.fx("bladeRain", { pos = p, r = s.rainR, color = color(f), from = f.root.Position })
	task.wait(0.35)
	F.fx("burst", { pos = p, r = s.rainR, color = color(f), shake = 0.8 })
	for _, v in F.inCircle(f, p, s.rainR) do
		F.damage(f, v, s.dmg, { slow = 1.5 })
	end
end

-- ===================================================================
-- T.Q.Khải — Hậu cần · Hỗ trợ
-- ===================================================================

local khai = {}

khai[1] = function(f, aim, s) -- Tiếp Tế Khẩn Cấp
	local p = F.groundAt(f.root.Position + dirTo(f, aim) * 4)
	local dur = s.ticks * 0.5
	F.fx("crate", { pos = p, r = s.r, t = dur + 0.9, color = Color3.fromRGB(90, 255, 140) })
	task.wait(0.9)
	for _ = 1, s.ticks do
		if F.alive(f) and (flat(f.root.Position - p)).Magnitude <= s.r then
			F.heal(f, s.heal)
		end
		task.wait(0.5)
	end
end

khai[2] = function(f, _aim, s) -- Khiên Hậu Cần
	F.setShield(f, s.shield, s.t)
end

khai[3] = function(f, aim, s) -- Không Kích Yểm Trợ
	local p = aimPoint(f, aim, s.range)
	F.fx("zone", { pos = p, r = s.r, t = 1.9, color = color(f) })
	F.fx("laser", { model = f.model, to = p, t = 1.3, color = Color3.fromRGB(255, 40, 40) })
	F.addStatus(f, "root", 0.6)
	task.wait(1.3)
	for _ = 1, s.missiles do
		local q = randomIn(p, s.r - 2)
		F.fx("missile", { to = q, t = 0.45, color = color(f) })
		task.delay(0.45, function()
			F.fx("burst", { pos = q, r = s.blastR, color = Color3.fromRGB(255, 140, 40), shake = 0.6 })
			for _, v in F.inCircle(f, q, s.blastR) do
				F.damage(f, v, s.dmg, { knock = UP * 22 })
			end
		end)
		task.wait(0.14)
	end
end

-- ===================================================================
-- L.H.Nhân — Trinh sát · Tác chiến
-- ===================================================================

local nhan = {}

nhan[1] = function(f, _aim, s) -- Quét Trinh Sát
	local p = F.groundAt(f.root.Position)
	F.fx("radar", { pos = p, r = s.r, color = color(f) })
	task.wait(0.3)
	for _, v in F.inCircle(f, p, s.r) do
		F.mark(v, s.t, color(f))
	end
end

nhan[2] = function(f, aim, s) -- Phát Bắn Xuyên Giáp
	F.addStatus(f, "root", s.charge + 0.15)
	F.fx("charge", { model = f.model, color = color(f), t = s.charge })
	local dir = dirTo(f, aim)
	F.face(f, f.root.Position + dir)
	task.wait(s.charge)
	if not F.alive(f) then
		return
	end
	local origin = f.root.Position + UP * 0.8 + dir * 1.5
	local len = F.wallDist(origin, dir, s.range)
	local to = origin + dir * len
	F.fx("beam", { from = origin, to = to, color = color(f), w = 1.4 })
	for _, v in F.inLine(f, origin, to, s.width) do
		F.damage(f, v, s.dmg, { knock = dir * 35 + UP * 10 })
	end
	F.knock(f, -dir * 22 + UP * 6) -- giật lùi
end

nhan[3] = function(f, aim, s) -- Drone Tác Chiến
	F.fx("drone", { model = f.model, color = color(f), t = s.t + 0.6 })
	local shots = math.floor(s.t / s.rate)
	for _ = 1, shots do
		if not F.alive(f) then
			F.fx("droneEnd", { model = f.model })
			return
		end
		local target = F.nearest(f, s.range)
		if target then
			F.fx("droneShot", { model = f.model, to = target.root.Position, color = color(f) })
			F.damage(f, target, s.shot)
		end
		task.wait(s.rate)
	end
	local target = F.nearest(f, s.range)
	local p = target and F.groundAt(target.root.Position) or aimPoint(f, aim, 20)
	F.fx("droneDive", { model = f.model, to = p, t = 0.4, color = color(f) })
	task.wait(0.4)
	F.fx("burst", { pos = p, r = s.r, color = color(f), shake = 0.8 })
	for _, v in F.inCircle(f, p, s.r) do
		F.damage(f, v, s.dmg, { knock = UP * 30 })
	end
end

-- ===================================================================
-- Ken — Trinh sát · Tác chiến
-- ===================================================================

local ken = {}

ken[1] = function(f, _aim, s) -- Ẩn Thân
	F.fx("puff", { pos = f.root.Position, color = color(f), big = true })
	F.stealth(f, s.t)
end

ken[2] = function(f, aim, s) -- Phi Dao Bóng Tối
	local dir = dirTo(f, aim)
	F.face(f, f.root.Position + dir)
	local origin = f.root.Position + dir * 1.5 + UP * 0.6
	for i = 1, s.count do
		local deg = -s.spread / 2 + (i - 1) * s.spread / (s.count - 1)
		local dx, dz = Combat.rotate(dir.X, dir.Z, deg)
		local d = Vector3.new(dx, 0, dz)
		local range = F.projectile(f, origin, d, {
			speed = s.speed,
			range = s.range,
			radius = 1,
			pierce = false,
			onHit = function(v)
				F.damage(f, v, s.dmg)
			end,
		})
		F.fx("proj", { kind = "knife", origin = origin, dir = d, speed = s.speed, range = range, color = color(f), size = 1 })
	end
end

ken[3] = function(f, aim, s) -- Nhất Kích Tất Sát
	local dir = dirTo(f, aim)
	local target = F.nearest(f, s.range, dir, 100) or F.nearest(f, s.range * 0.6)
	local p = target and target.root.Position or aimPoint(f, aim, 12) + UP * 3
	F.fx("freeze", { pos = p, r = 14, t = s.freeze, color = color(f) })
	if target then
		F.stun(target, s.freeze + 0.2)
		local side = flat(p - f.root.Position)
		side = side.Magnitude > 0.1 and side.Unit or dir
		local dest = p - side * 4
		F.teleport(f, CFrame.lookAt(dest, Vector3.new(p.X, dest.Y, p.Z)))
	end
	F.addStatus(f, "root", s.freeze)
	F.fx("slashFreeze", { pos = p, color = color(f), n = 7, t = s.freeze })
	task.wait(s.freeze)
	F.fx("shatter", { pos = p, color = color(f) })
	if target and F.alive(target) then
		F.damage(f, target, s.dmg, { knock = dir * 30 + UP * 25 })
	end
	for _, v in F.inCircle(f, p, 6) do
		if v ~= target then
			F.damage(f, v, math.floor(s.dmg * 0.35))
		end
	end
end

Skills.byHero = { khenh = khenh, hoang = hoang, nam = nam, khai = khai, nhan = nhan, ken = ken }

--- Thử dùng chiêu `slot` (1..3). Kiểm tra hồi chiêu, choáng... rồi chạy chiêu.
function Skills.cast(f, slot: number, aim: Vector3): boolean
	local t = os.clock()
	if not F.alive(f) or F.has(f, "stun") or t < f.busyUntil then
		return false
	end
	local s = f.hero.skills[slot]
	local fn = Skills.byHero[f.hero.id] and Skills.byHero[f.hero.id][slot]
	if not s or not fn or not Combat.ready(f.cds, slot, t) then
		return false
	end
	Combat.start(f.cds, slot, s.cd, t)
	f.busyUntil = t + 0.3
	F.setBlock(f, false)
	F.toClient(f, "cd", slot, s.cd)
	F.fx("cast", { model = f.model, name = s.name, key = s.key, color = color(f), ult = slot == 3 })
	task.spawn(function()
		local ok, err = pcall(fn, f, aim, s)
		if not ok then
			warn("[DauTruong] Lỗi chiêu", f.hero.id, slot, err)
		end
	end)
	return true
end

return Skills
