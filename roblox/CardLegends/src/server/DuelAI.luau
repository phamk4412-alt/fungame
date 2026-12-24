--!nocheck
--[[
	DuelAI — đối thủ máy.
	Mỗi lần gọi trả về MỘT thao tác; máy chủ gửi thao tác đó qua Engine.apply như người thật,
	nên máy cũng phải tuân thủ đúng luật (không có đường tắt).

	Engine được truyền vào để module này chạy được cả trong Roblox lẫn Lune.
	Máy không nhìn bài úp của người chơi: quái vật úp được đoán là DEF 1500.
]]

local DuelAI = {}

local GUESS_SET_DEF = 1500 -- máy đoán DEF của quái vật úp

local function monsters(state, p)
	local out = {}
	for slot, m in ipairs(state.players[p].monsters) do
		if m then
			table.insert(out, { slot = slot, mon = m })
		end
	end
	return out
end

local function freeCount(zone)
	local n = 0
	for _, v in ipairs(zone) do
		if not v then
			n += 1
		end
	end
	return n
end

local function card(state, uid)
	return state.cardDb.get(state.cards[uid].cardId)
end

--- ATK lớn nhất của quái vật thế Công ngửa của người chơi q.
local function strongestEnemyAtk(Engine, state, q)
	local best = 0
	for _, e in ipairs(monsters(state, q)) do
		if e.mon.position == "ATK" and not e.mon.faceDown then
			best = math.max(best, Engine.effectiveAtk(state, e.mon))
		end
	end
	return best
end

local function strongestMine(Engine, state, p)
	local best = 0
	for _, e in ipairs(monsters(state, p)) do
		if not e.mon.faceDown then
			best = math.max(best, Engine.effectiveAtk(state, e.mon))
		end
	end
	return best
end

--- Giá trị "lá chắn" máy nhìn thấy của một quái vật đối thủ (ATK nếu thế Công, DEF nếu thế Thủ).
local function guardValue(Engine, state, mon)
	if mon.faceDown then
		return GUESS_SET_DEF
	end
	if mon.position == "ATK" then
		return Engine.effectiveAtk(state, mon)
	end
	return Engine.effectiveDef(state, mon)
end

local function handOf(state, pl, pred)
	for _, uid in ipairs(pl.hand) do
		local d = card(state, uid)
		if pred(d, uid) then
			return uid, d
		end
	end
	return nil
end

--- Phương án triệu hồi tốt nhất: { uid, tributes, score } hoặc nil.
local function bestSummon(Engine, state, p)
	local pl = state.players[p]
	local mine = monsters(state, p)
	-- vật tế: yếu nhất trước (quái vật úp tính theo ATK gốc vì là bài của máy)
	table.sort(mine, function(a, b)
		return Engine.effectiveAtk(state, a.mon) < Engine.effectiveAtk(state, b.mon)
	end)
	local best = nil
	for _, uid in ipairs(pl.hand) do
		local d = card(state, uid)
		if d.Type == "Monster" then
			local need = Engine.tributesFor(state.config, d.Level)
			local option = nil
			if need == 0 then
				if freeCount(pl.monsters) > 0 then
					option = { uid = uid, tributes = {}, score = d.ATK + (d.EffectId and 150 or 0) }
				end
			elseif #mine >= need then
				local trib, lost = {}, 0
				for i = 1, need do
					table.insert(trib, mine[i].slot)
					lost = math.max(lost, Engine.effectiveAtk(state, mine[i].mon))
				end
				if d.ATK > lost + 500 then
					option = { uid = uid, tributes = trib, score = d.ATK + 400 }
				end
			end
			if option and (not best or option.score > best.score) then
				best = option
			end
		end
	end
	return best
end

local function mainPhase(Engine, state, p)
	local pl = state.players[p]
	local q = Engine.other(p)
	local opp = state.players[q]
	local enemies = monsters(state, q)
	local mineList = monsters(state, p)

	-- 1) Phép không cần điều kiện: rút bài, đốt LP, hồi LP khi yếu
	local uid = handOf(state, pl, function(d)
		return (d.EffectId == "DRAW" and #pl.deck >= (d.EffectValue or 0) + 3)
			or d.EffectId == "BURN"
			or (d.EffectId == "HEAL" and pl.lp <= 5000)
	end)
	if uid then
		return { type = "Activate", uid = uid }
	end

	-- 2) Đại Hồng Thủy khi đối thủ áp đảo trên sân
	uid = handOf(state, pl, function(d)
		return d.EffectId == "DESTROY_ALL_MONSTERS"
	end)
	if uid and #enemies >= #mineList + 2 or (uid and #enemies > 0 and strongestEnemyAtk(Engine, state, q) > strongestMine(Engine, state, p) + 500 and #enemies >= #mineList) then
		return { type = "Activate", uid = uid }
	end

	-- 3) Phép tiêu diệt quái vật: nhắm con mạnh nhất đủ điều kiện (chỉ con đã ngửa)
	local uidK, dK = handOf(state, pl, function(d)
		return d.EffectId == "DESTROY_TARGET_MAX_ATK"
	end)
	if uidK then
		local bestSlot, bestAtk = nil, -1
		for _, e in ipairs(enemies) do
			if not e.mon.faceDown then
				local a = Engine.effectiveAtk(state, e.mon)
				if a <= dK.EffectValue and a > bestAtk then
					bestSlot, bestAtk = e.slot, a
				end
			end
		end
		if bestSlot and bestAtk >= 1200 then
			return { type = "Activate", uid = uidK, target = bestSlot }
		end
	end

	-- 4) Phá Phép/Bẫy của đối thủ
	local uidS = handOf(state, pl, function(d)
		return d.EffectId == "DESTROY_TARGET_ST"
	end)
	if uidS then
		for i, s in ipairs(opp.spells) do
			if s then
				return { type = "Activate", uid = uidS, target = i }
			end
		end
	end

	-- 5) Gọi hồn quái vật mạnh trong Mộ
	local uidR = handOf(state, pl, function(d)
		return d.EffectId == "REVIVE_BEST"
	end)
	if uidR and freeCount(pl.monsters) > 0 then
		local bestAtk = 0
		for _, g in ipairs(pl.grave) do
			local gd = card(state, g)
			if gd.Type == "Monster" then
				bestAtk = math.max(bestAtk, gd.ATK)
			end
		end
		if bestAtk >= 1800 then
			return { type = "Activate", uid = uidR }
		end
	end

	-- 6) Lật quái vật úp khi có lợi
	for _, e in ipairs(mineList) do
		local m = e.mon
		if m.faceDown and not m.positionChanged then
			local d = card(state, m.uid)
			if (d.EffectId == "FLIP_DESTROY" and #enemies > 0) or (d.ATK > strongestEnemyAtk(Engine, state, q) and d.ATK >= 1500) then
				return { type = "ChangePosition", slot = e.slot }
			end
		end
	end

	-- 7) Triệu hồi
	if not pl.normalSummoned then
		local opt = bestSummon(Engine, state, p)
		if opt then
			local d = card(state, opt.uid)
			local pos = "ATK"
			local threat = strongestEnemyAtk(Engine, state, q)
			if d.EffectId == "FLIP_DESTROY" or (d.ATK < threat and d.DEF > d.ATK) or d.ATK < 1000 then
				pos = "SET"
			end
			return { type = "Summon", uid = opt.uid, position = pos, tributes = opt.tributes }
		end
	end

	-- 8) Quái vật thế Thủ đủ mạnh thì chuyển sang thế Công (Pha Chính 1)
	if state.phase == "Main1" then
		for _, e in ipairs(mineList) do
			local m = e.mon
			if not m.faceDown and m.position == "DEF" and not m.positionChanged and Engine.effectiveAtk(state, m) > strongestEnemyAtk(Engine, state, q) then
				return { type = "ChangePosition", slot = e.slot }
			end
		end
	end

	-- 9) Phép Duy trì và Trang bị
	if #mineList > 0 then
		local uidA = handOf(state, pl, function(d)
			return d.EffectId == "AURA_ATK"
		end)
		if uidA and freeCount(pl.spells) > 0 then
			return { type = "Activate", uid = uidA }
		end
		local uidE = handOf(state, pl, function(d)
			return d.EffectId == "EQUIP_ATK" or d.EffectId == "EQUIP_ATK_DEF"
		end)
		if uidE then
			local best = nil
			for _, e in ipairs(mineList) do
				if not e.mon.faceDown and e.mon.position == "ATK" and (not best or Engine.effectiveAtk(state, e.mon) > Engine.effectiveAtk(state, best.mon)) then
					best = e
				end
			end
			if best then
				return { type = "Activate", uid = uidE, target = best.slot }
			end
		end
	end

	-- 10) Úp bẫy
	if freeCount(pl.spells) > 0 then
		local uidT = handOf(state, pl, function(d)
			return d.Type == "Trap"
		end)
		if uidT then
			return { type = "SetTrap", uid = uidT }
		end
	end

	-- 11) Đánh
	if state.phase == "Main1" and state.turn > 1 then
		for _, e in ipairs(mineList) do
			if e.mon.position == "ATK" and not e.mon.faceDown and not e.mon.attacked then
				return { type = "ToBattle" }
			end
		end
	end

	-- 12) Pha Chính 2: quái vật yếu hơn đối thủ thì về thế Thủ
	if state.phase == "Main2" then
		local threat = strongestEnemyAtk(Engine, state, q)
		for _, e in ipairs(mineList) do
			local m = e.mon
			if not m.faceDown and m.position == "ATK" and not m.positionChanged and not m.attacked
				and Engine.effectiveAtk(state, m) < threat and Engine.effectiveDef(state, m) > Engine.effectiveAtk(state, m) then
				return { type = "ChangePosition", slot = e.slot }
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
		if m.position == "ATK" and not m.faceDown and (m.attacks or 0) < Engine.maxAttacks(state, m) then
			local A = Engine.effectiveAtk(state, m)
			if #enemies == 0 then
				return { type = "Attack", slot = e.slot }
			end
			local bestSlot, bestVal = nil, -1
			for _, t in ipairs(enemies) do
				local v = guardValue(Engine, state, t.mon)
				local need = t.mon.faceDown and v + 300 or v
				if need < A and v > bestVal then
					bestSlot, bestVal = t.slot, v
				end
			end
			if bestSlot then
				return { type = "Attack", slot = e.slot, target = bestSlot }
			end
			if Engine.canDirect(state, p, m) then
				return { type = "Attack", slot = e.slot }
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
