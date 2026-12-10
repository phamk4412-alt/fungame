--[[
	Fighters: danh sách đấu thủ (người chơi và bot) và mọi thao tác chiến đấu trên server:
	sát thương, hồi máu, trạng thái (choáng, chậm, khiên, ẩn thân, đánh dấu...), di chuyển,
	tìm kẻ địch theo hình tròn / đường thẳng / hình quạt, đạn bay.
	Server quyết định mọi kết quả; client chỉ vẽ hiệu ứng (sự kiện "Fx").
]]

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Combat = require(Shared:WaitForChild("Combat"))
local HeroData = require(Shared:WaitForChild("HeroData"))
local Motion = require(Shared:WaitForChild("Motion"))

export type Fighter = {
	model: Model,
	hum: Humanoid,
	root: BasePart,
	hero: any,
	player: Player?,
	name: string,
	key: string,
	cds: { [any]: number },
	status: { [string]: any },
	shield: number,
	blocking: boolean,
	busyUntil: number,
	lastHit: any,
	lastHitTime: number,
	combo: number,
	comboTime: number,
	spawnTime: number,
	dead: boolean,
	origTransparency: { [Instance]: number }?,
}

local F = {}
F.list = {} :: { [Model]: Fighter }
F.peaceful = false -- giờ nghỉ: không ai mất máu
F.arena = nil :: any
F.onKill = nil :: ((killer: Fighter?, victim: Fighter) -> ())?

local remotes: { Fx: RemoteEvent, Self: RemoteEvent }

--- Gắn các RemoteEvent dùng để báo client.
function F.init(r)
	remotes = r
end

local function now()
	return os.clock()
end

--- Phát hiệu ứng cho mọi client.
function F.fx(name: string, data: { [string]: any })
	remotes.Fx:FireAllClients(name, data)
end

--- Gửi lệnh riêng cho client sở hữu đấu thủ (nếu là người chơi).
function F.toClient(f: Fighter, name: string, ...)
	if f.player then
		remotes.Self:FireClient(f.player, name, ...)
	end
end

-- ===== Tạo / tra cứu =====

function F.new(model: Model, heroId: string, player: Player?, name: string, key: string): Fighter
	local hum = model:FindFirstChildOfClass("Humanoid") :: Humanoid
	local root = model:FindFirstChild("HumanoidRootPart") :: BasePart
	local f: Fighter = {
		model = model,
		hum = hum,
		root = root,
		hero = HeroData.get(heroId),
		player = player,
		name = name,
		key = key,
		cds = {},
		status = {},
		shield = 0,
		blocking = false,
		busyUntil = 0,
		lastHit = nil,
		lastHitTime = 0,
		combo = 0,
		comboTime = 0,
		spawnTime = now(),
		dead = false,
	}
	hum.MaxHealth = Config.MAX_HP
	hum.Health = Config.MAX_HP
	hum.UseJumpPower = false
	hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None -- dùng bảng tên riêng (Weapons)
	hum.HealthDisplayType = Enum.HumanoidHealthDisplayType.AlwaysOff
	F.list[model] = f
	model:SetAttribute("Hero", f.hero.id)

	hum.Died:Connect(function()
		F.onDied(f)
	end)
	model.AncestryChanged:Connect(function(_, parent)
		if parent == nil and F.list[model] == f then
			F.list[model] = nil
		end
	end)
	F.updateMovement(f)
	return f
end

function F.byPlayer(player: Player): Fighter?
	local char = player.Character
	return char and F.list[char] or nil
end

function F.alive(f: Fighter?): boolean
	return f ~= nil and not f.dead and f.hum.Health > 0 and f.model.Parent ~= nil
end

--- Mọi đấu thủ còn sống trừ `src` (chế độ hỗn chiến: ai cũng là địch).
function F.enemies(src: Fighter?): { Fighter }
	local out = {}
	for _, f in F.list do
		if f ~= src and F.alive(f) then
			table.insert(out, f)
		end
	end
	return out
end

-- ===== Trạng thái =====

function F.has(f: Fighter, kind: string): boolean
	return f.status[kind] ~= nil
end

--- Thêm hoặc gia hạn trạng thái `kind` trong `dur` giây. `onEnd` chạy khi hết (giữ onEnd cũ nếu gia hạn).
function F.addStatus(f: Fighter, kind: string, dur: number, onEnd: (() -> ())?)
	local prev = f.status[kind]
	local token = {}
	f.status[kind] = { token = token, onEnd = onEnd or (prev and prev.onEnd) }
	F.updateMovement(f)
	task.delay(dur, function()
		local cur = f.status[kind]
		if cur and cur.token == token then
			F.clearStatus(f, kind)
		end
	end)
end

function F.clearStatus(f: Fighter, kind: string)
	local cur = f.status[kind]
	if not cur then
		return
	end
	f.status[kind] = nil
	if cur.onEnd then
		task.spawn(cur.onEnd)
	end
	F.updateMovement(f)
end

function F.updateMovement(f: Fighter)
	if not f.hum.Parent then
		return
	end
	local speed = Config.WALK_SPEED
	if F.has(f, "rally") then
		speed *= Config.RALLY_SPEED_MULT
	end
	if F.has(f, "stealth") then
		speed *= Config.STEALTH_SPEED_MULT
	end
	if F.has(f, "slow") then
		speed *= Config.SLOW_MULT
	end
	if f.blocking then
		speed *= Config.BLOCK_SPEED_MULT
	end
	local stunned = F.has(f, "stun")
	if stunned or F.has(f, "root") then
		speed = 0
	end
	f.hum.WalkSpeed = speed
	f.hum.JumpHeight = (stunned or F.has(f, "root")) and 0 or Config.JUMP_HEIGHT
end

function F.stun(f: Fighter, dur: number)
	if not F.alive(f) then
		return
	end
	F.setBlock(f, false)
	F.addStatus(f, "stun", dur)
	F.fx("stun", { model = f.model, t = dur })
end

function F.setBlock(f: Fighter, on: boolean)
	if on and (F.has(f, "stun") or not F.alive(f)) then
		on = false
	end
	if f.blocking == on then
		return
	end
	f.blocking = on
	F.updateMovement(f)
	F.fx("block", { model = f.model, on = on, color = f.hero.color })
end

--- Đánh dấu (Quét Trinh Sát): viền sáng xuyên tường, nhận thêm sát thương, mất ẩn thân.
function F.mark(f: Fighter, dur: number, color: Color3)
	F.clearStatus(f, "stealth")
	if F.has(f, "marked") then
		F.addStatus(f, "marked", dur)
		return
	end
	local hl = Instance.new("Highlight")
	hl.Name = "DanhDau"
	hl.FillColor = color
	hl.FillTransparency = 0.6
	hl.OutlineColor = Color3.new(1, 1, 1)
	hl.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop
	hl.Parent = f.model
	F.addStatus(f, "marked", dur, function()
		hl:Destroy()
	end)
end

local function setTransparency(f: Fighter, value: number?)
	if value then
		local saved = {}
		for _, d in f.model:GetDescendants() do
			if (d:IsA("BasePart") and d.Name ~= "HumanoidRootPart") or d:IsA("Decal") then
				saved[d] = (d :: any).Transparency
				;(d :: any).Transparency = math.max((d :: any).Transparency, value)
			end
		end
		f.origTransparency = saved
	elseif f.origTransparency then
		for d, t in f.origTransparency do
			if d.Parent then
				(d :: any).Transparency = t
			end
		end
		f.origTransparency = nil
	end
	local tag = f.model:FindFirstChild("TheTen", true)
	if tag and tag:IsA("BillboardGui") then
		tag.Enabled = value == nil
	end
end

--- Ẩn thân: gần như trong suốt, chạy nhanh, đòn đầu tiên mạnh hơn.
function F.stealth(f: Fighter, dur: number)
	if F.has(f, "marked") then
		return -- đang bị đánh dấu thì không ẩn được
	end
	if not F.has(f, "stealth") then
		setTransparency(f, 0.9)
	end
	F.addStatus(f, "stealth", dur, function()
		if f.model.Parent then
			setTransparency(f, nil)
			F.fx("puff", { pos = f.root.Position, color = f.hero.color })
		end
	end)
end

function F.setShield(f: Fighter, amount: number, dur: number)
	f.shield = amount
	F.fx("shield", { model = f.model, t = dur, color = f.hero.color })
	F.addStatus(f, "shield", dur, function()
		f.shield = 0
		F.fx("shieldEnd", { model = f.model })
	end)
end

-- ===== Máu =====

function F.damage(src: Fighter?, v: Fighter, base: number, opts: { [string]: any }?): number
	if F.peaceful or not F.alive(v) or v == src then
		return 0
	end
	if v.model:FindFirstChildOfClass("ForceField") then
		return 0
	end
	local mult = 1
	if src then
		if F.has(src, "rally") then
			mult *= Config.RALLY_DAMAGE_MULT
		end
		if F.has(src, "stealth") then
			mult *= Config.STEALTH_DAMAGE_MULT
			F.clearStatus(src, "stealth")
		end
		if not src.player then
			mult *= Config.BOT_DAMAGE_MULT
		end
	end
	local dmg = Combat.damage(base, { mult = mult, marked = F.has(v, "marked"), blocking = v.blocking }, Config)
	local absorbed = 0
	if v.shield > 0 then
		local left, through = Combat.absorb(v.shield, dmg)
		absorbed = dmg - through
		v.shield = left
		dmg = through
		F.fx("shieldHit", { model = v.model })
		if left <= 0 then
			F.clearStatus(v, "shield")
		end
	end
	if src then
		v.lastHit = src
		v.lastHitTime = now()
	end
	if dmg > 0 then
		v.hum.Health = math.max(0, v.hum.Health - dmg)
	end
	F.fx("dmg", {
		pos = v.root.Position + Vector3.new(0, 2.5, 0),
		n = dmg,
		absorbed = absorbed,
		blocked = v.blocking,
		color = src and src.hero.color or Color3.new(1, 1, 1),
		big = base >= 40,
		victim = v.model,
		by = src and src.model or nil,
	})
	if opts and F.alive(v) then
		if opts.stun then
			F.stun(v, opts.stun)
		end
		if opts.slow then
			F.addStatus(v, "slow", opts.slow)
		end
		if opts.knock then
			F.knock(v, opts.knock)
		end
	end
	return dmg
end

function F.heal(f: Fighter, amount: number)
	if not F.alive(f) then
		return
	end
	local before = f.hum.Health
	f.hum.Health = math.min(f.hum.MaxHealth, before + amount)
	local got = math.floor(f.hum.Health - before + 0.5)
	if got > 0 then
		F.fx("heal", { pos = f.root.Position + Vector3.new(0, 2.5, 0), n = got })
	end
end

function F.onDied(f: Fighter)
	if f.dead then
		return
	end
	f.dead = true
	for kind in f.status do
		F.clearStatus(f, kind)
	end
	f.blocking = false
	local killer = nil
	if f.lastHit and now() - f.lastHitTime <= Config.KILL_CREDIT_TIME and f.lastHit ~= f then
		killer = f.lastHit
	end
	F.fx("death", { pos = f.root.Position, color = f.hero.color })
	if F.onKill then
		F.onKill(killer, f)
	end
end

-- ===== Di chuyển (người chơi: client tự làm; bot: server làm) =====

function F.dash(f: Fighter, dir: Vector3, dist: number, dur: number)
	if f.player then
		F.toClient(f, "dash", dir, dist, dur)
	else
		Motion.dash(f.root, dir, dist, dur)
	end
end

function F.leap(f: Fighter, target: Vector3, dur: number)
	if f.player then
		F.toClient(f, "leap", target, dur)
	else
		Motion.leap(f.root, target, dur)
	end
end

function F.knock(f: Fighter, vel: Vector3)
	if F.has(f, "stun") and vel.Magnitude < 1 then
		return
	end
	if f.player then
		F.toClient(f, "knock", vel)
	else
		Motion.knock(f.root, vel)
	end
end

function F.face(f: Fighter, point: Vector3)
	if not f.player then
		Motion.face(f.root, point)
	end
end

function F.teleport(f: Fighter, cf: CFrame)
	f.model:PivotTo(cf)
end

-- ===== Tìm mục tiêu =====

--- Điểm trên mặt sàn ngay dưới (hoặc trên) `p`.
function F.groundAt(p: Vector3): Vector3
	local hit = workspace:Raycast(p + Vector3.new(0, 40, 0), Vector3.new(0, -120, 0), F.arena.rayParams)
	if hit then
		return hit.Position
	end
	return Vector3.new(p.X, F.arena.floorY, p.Z)
end

--- Khoảng cách tới vật cản đầu tiên theo hướng `dir` (tối đa `maxD`).
function F.wallDist(origin: Vector3, dir: Vector3, maxD: number): number
	local hit = workspace:Raycast(origin, dir * maxD, F.arena.rayParams)
	return hit and (hit.Position - origin).Magnitude or maxD
end

local function closeY(a: Vector3, b: Vector3, tol: number?): boolean
	return math.abs(a.Y - b.Y) <= (tol or 8)
end

function F.inCircle(src: Fighter?, center: Vector3, r: number): { Fighter }
	local out = {}
	for _, v in F.enemies(src) do
		local p = v.root.Position
		if Combat.inCircle(p.X, p.Z, center.X, center.Z, r + 1) and closeY(p, center, 10) then
			table.insert(out, v)
		end
	end
	return out
end

function F.inLine(src: Fighter?, a: Vector3, b: Vector3, width: number): { Fighter }
	local out = {}
	local r = width / 2 + 1.2
	for _, v in F.enemies(src) do
		local p = v.root.Position
		if Combat.segDist2(p.X, p.Z, a.X, a.Z, b.X, b.Z) <= r * r and closeY(p, a) then
			table.insert(out, v)
		end
	end
	return out
end

function F.inCone(src: Fighter, dir: Vector3, range: number, coneDeg: number): { Fighter }
	local out = {}
	local o = src.root.Position
	for _, v in F.enemies(src) do
		local p = v.root.Position
		if Combat.inCone(p.X, p.Z, o.X, o.Z, dir.X, dir.Z, range + 1, coneDeg) and closeY(p, o, 6) then
			table.insert(out, v)
		end
	end
	return out
end

--- Kẻ địch gần nhất trong tầm (và trong hình quạt nếu có `dir`).
function F.nearest(src: Fighter, range: number, dir: Vector3?, coneDeg: number?): Fighter?
	local best, bestD = nil, math.huge
	local o = src.root.Position
	for _, v in F.enemies(src) do
		local p = v.root.Position
		local ok = if dir then Combat.inCone(p.X, p.Z, o.X, o.Z, dir.X, dir.Z, range, coneDeg or 70) else Combat.inCircle(p.X, p.Z, o.X, o.Z, range)
		if ok and closeY(p, o, 14) then
			local d = (p - o).Magnitude
			if d < bestD then
				best, bestD = v, d
			end
		end
	end
	return best
end

--- Đạn bay thẳng do server mô phỏng. Gọi onHit(v, pos) với mỗi kẻ trúng. Trả về quãng bay thực tế.
function F.projectile(src: Fighter, origin: Vector3, dir: Vector3, o: { speed: number, range: number, radius: number, pierce: boolean, onHit: (Fighter, Vector3) -> () }): number
	local range = F.wallDist(origin, dir, o.range)
	local hit = {}
	local traveled = 0
	local pos = origin
	local conn: RBXScriptConnection
	conn = RunService.Heartbeat:Connect(function(dt)
		local step = math.min(o.speed * dt, range - traveled)
		local nextPos = pos + dir * step
		local r = o.radius + 1.3
		for _, v in F.enemies(src) do
			if not hit[v] then
				local p = v.root.Position
				if Combat.segDist2(p.X, p.Z, pos.X, pos.Z, nextPos.X, nextPos.Z) <= r * r and closeY(p, nextPos, 6) then
					hit[v] = true
					o.onHit(v, nextPos)
					if not o.pierce then
						conn:Disconnect()
						return
					end
				end
			end
		end
		pos = nextPos
		traveled += step
		if traveled >= range - 1e-3 then
			conn:Disconnect()
		end
	end)
	return range
end

return F
