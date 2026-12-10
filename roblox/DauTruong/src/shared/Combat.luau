--[[
	Combat: các phép tính thuần (không đụng tới Instance) để kiểm thử được bằng Luau thường.
	Hình học làm trên mặt phẳng XZ (bỏ qua độ cao), nhận số thay vì Vector3.
]]

local Combat = {}

-- ===== Hồi chiêu =====

--- Chiêu ở ô `slot` đã hồi xong chưa.
function Combat.ready(cds: { [any]: number }, slot: any, now: number): boolean
	return (cds[slot] or 0) <= now
end

--- Bắt đầu hồi chiêu `dur` giây.
function Combat.start(cds: { [any]: number }, slot: any, dur: number, now: number)
	cds[slot] = now + dur
end

--- Số giây hồi chiêu còn lại (>= 0).
function Combat.remaining(cds: { [any]: number }, slot: any, now: number): number
	return math.max(0, (cds[slot] or 0) - now)
end

-- ===== Sát thương =====

export type DamageFlags = {
	mult: number?, -- hệ số của người đánh (buff, bot...)
	marked: boolean?, -- nạn nhân bị đánh dấu
	blocking: boolean?, -- nạn nhân đang đỡ
}

--- Sát thương cuối cùng (làm tròn) sau khi nhân mọi hệ số.
function Combat.damage(base: number, flags: DamageFlags, cfg: any): number
	local d = base * (flags.mult or 1)
	if flags.marked then
		d *= cfg.MARK_DAMAGE_MULT
	end
	if flags.blocking then
		d *= cfg.BLOCK_DAMAGE_MULT
	end
	return math.max(0, math.floor(d + 0.5))
end

--- Khiên hấp thụ trước. Trả về (khiên còn lại, sát thương lọt qua).
function Combat.absorb(shield: number, dmg: number): (number, number)
	if shield <= 0 then
		return 0, dmg
	end
	if shield >= dmg then
		return shield - dmg, 0
	end
	return 0, dmg - shield
end

--- Nhát thứ mấy trong combo (1..n) dựa vào lần đánh trước.
function Combat.nextCombo(prev: number, lastTime: number, now: number, reset: number, n: number): number
	if now - lastTime > reset then
		return 1
	end
	return prev % n + 1
end

-- ===== Hình học XZ =====

--- Điểm (px,pz) có nằm trong hình tròn tâm (cx,cz) bán kính r.
function Combat.inCircle(px: number, pz: number, cx: number, cz: number, r: number): boolean
	local dx, dz = px - cx, pz - cz
	return dx * dx + dz * dz <= r * r
end

--- Bình phương khoảng cách từ điểm P tới đoạn AB.
function Combat.segDist2(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number
	local abx, abz = bx - ax, bz - az
	local len2 = abx * abx + abz * abz
	local t = 0
	if len2 > 0 then
		t = math.clamp(((px - ax) * abx + (pz - az) * abz) / len2, 0, 1)
	end
	local qx, qz = ax + abx * t - px, az + abz * t - pz
	return qx * qx + qz * qz
end

--- Điểm P có nằm trong hình quạt gốc O, hướng (dx,dz) đã chuẩn hoá, tầm range, góc mở coneDeg.
function Combat.inCone(px: number, pz: number, ox: number, oz: number, dx: number, dz: number, range: number, coneDeg: number): boolean
	local vx, vz = px - ox, pz - oz
	local dist = math.sqrt(vx * vx + vz * vz)
	if dist > range then
		return false
	end
	if dist < 1.5 then
		return true -- dính sát người thì luôn trúng
	end
	local cos = (vx * dx + vz * dz) / dist
	return cos >= math.cos(math.rad(coneDeg / 2))
end

--- Xoay hướng (dx,dz) một góc deg độ quanh trục Y.
function Combat.rotate(dx: number, dz: number, deg: number): (number, number)
	local a = math.rad(deg)
	local c, s = math.cos(a), math.sin(a)
	return dx * c - dz * s, dx * s + dz * c
end

--- Vận tốc ban đầu để nhảy từ (0,0) tới điểm cách `horiz` ngang và `dy` dọc trong `t` giây, trọng lực g.
--- Trả về (vận tốc ngang, vận tốc dọc).
function Combat.leapVelocity(horiz: number, dy: number, t: number, g: number): (number, number)
	return horiz / t, (dy + 0.5 * g * t * t) / t
end

--- Xếp hạng bảng điểm: nhiều hạ gục trước, ít bị hạ trước, rồi theo tên.
function Combat.rank(rows: { { name: string, kills: number, deaths: number } })
	table.sort(rows, function(a, b)
		if a.kills ~= b.kills then
			return a.kills > b.kills
		end
		if a.deaths ~= b.deaths then
			return a.deaths < b.deaths
		end
		return a.name < b.name
	end)
	return rows
end

return Combat
