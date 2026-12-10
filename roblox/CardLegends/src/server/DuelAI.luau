--!nocheck
--[[
	DuelAI — đối thủ máy đơn giản cho bản chơi thử.
	Mỗi lần gọi trả về MỘT thao tác; máy chủ gửi thao tác đó qua Engine.apply như người thật,
	nên máy cũng phải tuân thủ đúng luật (không có đường tắt).

	Engine được truyền vào để module này chạy được cả trong Roblox lẫn Lune.
]]

local DuelAI = {}

local function monsters(state, p)
	local out = {}
	for slot, m in ipairs(state.players[p].monsters) do
		if m then
			table.insert(out, { slot = slot, mon = m })
		end
	end
	return out
end

local function hasFree(zone)
	for _, v in ipairs(zone) do
		if not v then
			return true
		end
	end
	return false
end

local function card(state, uid)
	return state.cardDb.get(state.cards[uid].cardId)
end

local function strongestEnemyAtk(Engine, state, q)
	local best = 0
	for _, e in ipairs(monsters(state, q)) do
		if e.mon.position == "ATK" then
			best = math.max(best, Engine.effectiveAtk(state, e.mon))
		end
	end
	return best
end

local function mainPhase(Engine, state, p)
	local pl = state.players[p]
	local q = Engine.other(p)
	local cfg = state.config

	-- 1) Phép rút bài
	for _, uid in ipairs(pl.hand) do
		local d = card(state, uid)
		if d.EffectId == "DRAW" and #pl.deck >= (d.EffectValue or 0) + 2 then
			return { type = "Activate", uid = uid }
		end
	end

	-- 2) Phép tiêu diệt: nhắm quái vật mạnh nhất đủ điều kiện
	for _, uid in ipairs(pl.hand) do
		local d = card(state, uid)
		if d.EffectId == "DESTROY_TARGET_MAX_ATK" then
			local bestSlot, bestAtk = nil, -1
			for _, e in ipairs(monsters(state, q)) do
				local a = Engine.effectiveAtk(state, e.mon)
				if a <= d.EffectValue and a > bestAtk then
					bestSlot, bestAtk = e.slot, a
				end
			end
			if bestSlot and bestAtk >= 1200 then
				return { type = "Activate", uid = uid, target = bestSlot }
			end
		end
	end

	-- 3) Triệu hồi
	if not pl.normalSummoned then
		local mine = monsters(state, p)
		local weakest = nil
		for _, e in ipairs(mine) do
			if not weakest or Engine.effectiveAtk(state, e.mon) < Engine.effectiveAtk(state, weakest.mon) then
				weakest = e
			end
		end
		local bestUid, bestAtk, bestTribute = nil, -1, nil
		for _, uid in ipairs(pl.hand) do
			local d = card(state, uid)
			if d.Type == "Monster" then
				if d.Level >= cfg.TributeLevel then
					if weakest and d.ATK > Engine.effectiveAtk(state, weakest.mon) + 600 and d.ATK > bestAtk then
						bestUid, bestAtk, bestTribute = uid, d.ATK, weakest.slot
					end
				elseif hasFree(pl.monsters) and d.ATK > bestAtk then
					bestUid, bestAtk, bestTribute = uid, d.ATK, nil
				end
			end
		end
		if bestUid then
			local d = card(state, bestUid)
			local pos = "ATK"
			if strongestEnemyAtk(Engine, state, q) > d.ATK and d.DEF >= d.ATK then
				pos = "DEF"
			end
			return { type = "Summon", uid = bestUid, position = pos, tribute = bestTribute }
		end
	end

	-- 4) Trang bị cho quái vật thế Công mạnh nhất
	for _, uid in ipairs(pl.hand) do
		local d = card(state, uid)
		if d.EffectId == "EQUIP_ATK" then
			local best = nil
			for _, e in ipairs(monsters(state, p)) do
				if e.mon.position == "ATK" and (not best or Engine.effectiveAtk(state, e.mon) > Engine.effectiveAtk(state, best.mon)) then
					best = e
				end
			end
			if best then
				return { type = "Activate", uid = uid, target = best.slot }
			end
		end
	end

	-- 5) Úp bẫy
	for _, uid in ipairs(pl.hand) do
		if card(state, uid).Type == "Trap" and hasFree(pl.spells) then
			return { type = "SetTrap", uid = uid }
		end
	end

	-- 6) Đánh
	if state.phase == "Main1" and state.turn > 1 then
		for _, e in ipairs(monsters(state, p)) do
			if e.mon.position == "ATK" and not e.mon.attacked then
				return { type = "ToBattle" }
			end
		end
	end

	return { type = "EndTurn" }
end

local function battlePhase(Engine, state, p)
	local q = Engine.other(p)
	local enemies = monsters(state, q)
	for _, e in ipairs(monsters(state, p)) do
		local m = e.mon
		if m.position == "ATK" and not m.attacked then
			local A = Engine.effectiveAtk(state, m)
			if #enemies == 0 then
				return { type = "Attack", slot = e.slot }
			end
			local bestSlot, bestVal = nil, -1
			for _, t in ipairs(enemies) do
				local v
				if t.mon.position == "ATK" then
					v = Engine.effectiveAtk(state, t.mon)
				else
					v = card(state, t.mon.uid).DEF
				end
				if v < A and v > bestVal then
					bestSlot, bestVal = t.slot, v
				end
			end
			if bestSlot then
				return { type = "Attack", slot = e.slot, target = bestSlot }
			end
		end
	end
	return { type = "ToMain2" }
end

--- Chọn thao tác tiếp theo cho người chơi máy ở ghế p.
function DuelAI.choose(Engine, state, p)
	if state.phase == "Battle" then
		return battlePhase(Engine, state, p)
	end
	return mainPhase(Engine, state, p)
end

return DuelAI
