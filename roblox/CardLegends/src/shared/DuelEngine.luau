--!nocheck
--[[
	DuelEngine — luật đấu bài 1v1 theo lượt của Card Legends.

	Module thuần logic: không dùng dịch vụ Roblox nào, không require module khác.
	Dữ liệu thẻ, cấu hình và hàm ngẫu nhiên được truyền vào (dependency injection),
	nên chạy y hệt trong máy chủ Roblox và trong bộ kiểm thử Lune.

	Chỉ MÁY CHỦ gọi Engine.apply. Client chỉ nhận bản "view" đã che bài của đối thủ.

	Các pha mỗi lượt: Draw -> Standby -> Main1 -> Battle -> Main2 -> End
	(Draw và Standby tự chạy khi bắt đầu lượt.)

	Thao tác hợp lệ (action.type):
	  Summon         { uid, position = "ATK"|"SET", tributes = {slot, slot}? }
	                 ("SET" = úp thế Thủ mặt xuống; "DEF" cũ được hiểu là "SET")
	  Activate       { uid, target = slot? }      -- Phép / Trang bị (từ tay)
	  SetTrap        { uid }
	  ChangePosition { slot }                     -- quái vật úp: lật ngửa sang thế Công
	  ToBattle       {}
	  Attack         { slot, target = slot? }     -- target nil = tấn công trực tiếp
	  ToMain2        {}
	  EndTurn        {}
	  Surrender      {}

	Quái vật trên sân: { uid, position = "ATK"|"DEF", faceDown, attacks, positionChanged,
	summonedTurn, atkBonus, defBonus }.
	Ô phép/bẫy: { uid, setTurn, faceUp? } — Bẫy úp, hoặc Phép Duy trì đã ngửa.
]]

local Engine = {}

local EMPTY = false -- ô trống trên sân (dùng false thay nil để mảng không bị thủng khi gửi qua mạng)

local function other(p)
	return p == 1 and 2 or 1
end

--[[
	Ghi nhật ký. fx (tuỳ chọn) là dữ liệu cho hiệu ứng hình ảnh phía client, ví dụ
	{ t = "attack", p = 1, slot = 2, target = 1 }. p là người chơi tuyệt đối (1/2);
	viewFor đổi thành mine = true/false theo người xem.
]]
local function log(state, text, kind, fx)
	table.insert(state.log, { text = text, kind = kind or "info", turn = state.turn })
	state.eventSeq = (state.eventSeq or 0) + 1
	table.insert(state.events, { text = text, kind = kind or "info", fx = fx, seq = state.eventSeq })
	if #state.log > 60 then
		table.remove(state.log, 1)
	end
end

local function def(state, uid)
	local inst = state.cards[uid]
	return inst and state.cardDb.get(inst.cardId)
end

local function shuffle(list, rng)
	for i = #list, 2, -1 do
		local j = rng(i)
		list[i], list[j] = list[j], list[i]
	end
end

local function findInHand(pl, uid)
	for i, u in ipairs(pl.hand) do
		if u == uid then
			return i
		end
	end
	return nil
end

local function freeSlot(zone)
	for i, v in ipairs(zone) do
		if v == EMPTY then
			return i
		end
	end
	return nil
end

local function countMonsters(pl)
	local n = 0
	for _, m in ipairs(pl.monsters) do
		if m ~= EMPTY then
			n += 1
		end
	end
	return n
end

local function makeZone(n)
	local z = {}
	for i = 1, n do
		z[i] = EMPTY
	end
	return z
end

--- Số vật tế cần cho quái vật cấp level theo cấu hình.
function Engine.tributesFor(cfg, level)
	if level >= (cfg.Tribute2Level or math.huge) then
		return 2
	elseif level >= cfg.TributeLevel then
		return 1
	end
	return 0
end

--- Tổng ATK cộng thêm từ thẻ Phép Duy trì đang ngửa của người chơi p.
local function auraFor(state, p)
	local n = 0
	for _, s in ipairs(state.players[p].spells) do
		if s ~= EMPTY and s.faceUp then
			local d = def(state, s.uid)
			if d.EffectId == "AURA_ATK" then
				n += d.EffectValue or 0
			end
		end
	end
	return n
end

local function ownerOf(state, mon)
	return state.cards[mon.uid].owner
end

--- ATK hiện tại của một quái vật trên sân (đã cộng trang bị và Phép Duy trì).
function Engine.effectiveAtk(state, mon)
	local d = def(state, mon.uid)
	local aura = mon.faceDown and 0 or auraFor(state, ownerOf(state, mon))
	return math.max(0, d.ATK + (mon.atkBonus or 0) + aura)
end

--- DEF hiện tại (đã cộng trang bị).
function Engine.effectiveDef(state, mon)
	local d = def(state, mon.uid)
	return math.max(0, d.DEF + (mon.defBonus or 0))
end

local function setWinner(state, p, reason)
	if state.winner then
		return
	end
	state.winner = p
	state.winReason = reason
	state.phase = "Over"
	local name = state.players[p].name
	state.events = state.events or {}
	if reason == "LP" then
		log(state, name .. " chiến thắng! LP đối thủ về 0.", "win", { t = "win", p = p })
	elseif reason == "DECK_OUT" then
		log(state, name .. " chiến thắng! Đối thủ hết bài để rút.", "win", { t = "win", p = p })
	elseif reason == "SURRENDER" then
		log(state, name .. " chiến thắng! Đối thủ đầu hàng.", "win", { t = "win", p = p })
	elseif reason == "LEFT" then
		log(state, name .. " chiến thắng! Đối thủ đã rời trận.", "win", { t = "win", p = p })
	else
		log(state, name .. " chiến thắng!", "win", { t = "win", p = p })
	end
end

local function checkLP(state)
	local a, b = state.players[1].lp <= 0, state.players[2].lp <= 0
	if a and b then
		-- cùng về 0: người đang có lượt thắng (hiếm gặp)
		setWinner(state, state.active, "LP")
	elseif a then
		setWinner(state, 2, "LP")
	elseif b then
		setWinner(state, 1, "LP")
	end
end

local function damage(state, p, amount)
	if amount <= 0 or state.winner then
		return
	end
	local pl = state.players[p]
	pl.lp = math.max(0, pl.lp - amount)
	log(state, pl.name .. " mất " .. amount .. " LP (còn " .. pl.lp .. ").", "damage", { t = "damage", p = p, amount = amount, lp = pl.lp })
	checkLP(state)
end

local function heal(state, p, amount, slot)
	local pl = state.players[p]
	pl.lp += amount
	log(state, pl.name .. " hồi " .. amount .. " LP (còn " .. pl.lp .. ").", "effect", { t = "heal", p = p, slot = slot, amount = amount, lp = pl.lp })
end

local function draw(state, p, n)
	local pl = state.players[p]
	for _ = 1, n do
		if #pl.deck == 0 then
			setWinner(state, other(p), "DECK_OUT")
			return false
		end
		table.insert(pl.hand, table.remove(pl.deck))
	end
	return true
end

local function toGrave(state, uid)
	local inst = state.cards[uid]
	table.insert(state.players[inst.owner].grave, uid)
end

local function destroyMonster(state, p, slot, silent)
	local pl = state.players[p]
	local mon = pl.monsters[slot]
	if mon == EMPTY then
		return nil
	end
	pl.monsters[slot] = EMPTY
	toGrave(state, mon.uid)
	if not silent then
		log(state, def(state, mon.uid).Name .. " của " .. pl.name .. " bị tiêu diệt.", "destroy", { t = "destroy", p = p, slot = slot, id = state.cards[mon.uid].cardId })
	end
	return mon
end

local function destroySpell(state, p, slot)
	local pl = state.players[p]
	local s = pl.spells[slot]
	if s == EMPTY then
		return
	end
	pl.spells[slot] = EMPTY
	toGrave(state, s.uid)
	log(state, def(state, s.uid).Name .. " của " .. pl.name .. " bị phá huỷ.", "destroy", { t = "destroyST", p = p, slot = slot, id = state.cards[s.uid].cardId })
end

--- Ô quái vật có ATK cao nhất của người chơi p (lọc theo maxAtk nếu có).
local function strongestSlot(state, p, maxAtk)
	local best, bestAtk = nil, -1
	for i, m in ipairs(state.players[p].monsters) do
		if m ~= EMPTY then
			local a = Engine.effectiveAtk(state, m)
			if (not maxAtk or a <= maxAtk) and a > bestAtk then
				best, bestAtk = i, a
			end
		end
	end
	return best
end

--- Phá tối đa n lá Phép/Bẫy của đối thủ q (ưu tiên bài úp).
local function destroySpells(state, q, n)
	local pl = state.players[q]
	local done = 0
	for pass = 1, 2 do
		for i, s in ipairs(pl.spells) do
			if done >= n then
				return done
			end
			if s ~= EMPTY and ((pass == 1) == not s.faceUp) then
				destroySpell(state, q, i)
				done += 1
			end
		end
	end
	return done
end

local openSummonWindow -- khai báo trước (bẫy khi đối thủ triệu hồi)

--- Hiệu ứng "khi được triệu hồi" (cả triệu hồi thường, lật và đặc biệt).
local function onSummonEffect(state, p, slot)
	local pl = state.players[p]
	local mon = pl.monsters[slot]
	if mon == EMPTY then
		return
	end
	local d = def(state, mon.uid)
	local q = other(p)
	local e = d.EffectId
	if e == "HEAL_ON_SUMMON" then
		heal(state, p, d.EffectValue or 0, slot)
	elseif e == "BURN_ON_SUMMON" then
		log(state, d.Name .. " phóng hỏa cầu!", "effect", { t = "burn", p = p, id = d.CardId, slot = slot })
		damage(state, q, d.EffectValue or 0)
	elseif e == "DRAW_ON_SUMMON" then
		log(state, d.Name .. ": " .. pl.name .. " rút " .. (d.EffectValue or 1) .. " lá.", "effect")
		draw(state, p, d.EffectValue or 1)
	elseif e == "DESTROY_ST_ON_SUMMON" or e == "DESTROY_ALL_ST_ON_SUMMON" then
		local n = e == "DESTROY_ALL_ST_ON_SUMMON" and 99 or (d.EffectValue or 1)
		log(state, d.Name .. " quét sạch Phép/Bẫy!", "effect", { t = "spell", p = p, id = d.CardId })
		if destroySpells(state, q, n) == 0 then
			log(state, "Không có Phép/Bẫy nào để phá.", "info")
		end
	elseif e == "DESTROY_MONSTER_ON_SUMMON" then
		local t = strongestSlot(state, q, d.EffectValue)
		if t then
			log(state, d.Name .. " giáng đòn xuống " .. def(state, state.players[q].monsters[t].uid).Name .. "!", "effect", { t = "spell", p = p, id = d.CardId, targetSide = q, target = t })
			destroyMonster(state, q, t)
		end
	elseif e == "RECOVER_ON_SUMMON" then
		local bestI, bestAtk = nil, -1
		for i, uid in ipairs(pl.grave) do
			local gd = def(state, uid)
			if gd.Type == "Monster" and gd.ATK > bestAtk then
				bestI, bestAtk = i, gd.ATK
			end
		end
		if bestI then
			local uid = table.remove(pl.grave, bestI)
			table.insert(pl.hand, uid)
			log(state, d.Name .. " gọi " .. def(state, uid).Name .. " từ Mộ về tay.", "effect")
		end
	end
end

local function flipEffect(state, p, mon)
	local d = def(state, mon.uid)
	if d.EffectId == "FLIP_DESTROY" and not state.winner then
		local q = other(p)
		local t = strongestSlot(state, q)
		if t then
			log(state, "LẬT! " .. d.Name .. " tiêu diệt " .. def(state, state.players[q].monsters[t].uid).Name .. ".", "effect", { t = "spell", p = p, id = d.CardId, targetSide = q, target = t })
			destroyMonster(state, q, t)
		end
	end
end

--- Đặt quái vật lên ô slot của người chơi p (đã kiểm tra ô trống).
local function putMonster(state, p, slot, uid, position, faceDown)
	state.players[p].monsters[slot] = {
		uid = uid,
		position = position,
		faceDown = faceDown or false,
		attacks = 0,
		attacked = false,
		positionChanged = true, -- vừa lên sân thì không đổi thế được trong lượt này
		summonedTurn = state.turn,
		atkBonus = 0,
		defBonus = 0,
	}
	return state.players[p].monsters[slot]
end

--- Sau khi một quái vật ngửa xuất hiện: hiệu ứng triệu hồi rồi tới bẫy của đối thủ.
local function afterSummon(state, p, slot)
	onSummonEffect(state, p, slot)
	if not state.winner then
		openSummonWindow(state, p, slot)
	end
end

local function onBattleKill(state, killerOwner, killerUid)
	local d = def(state, killerUid)
	if d.EffectId == "BURN_ON_BATTLE_KILL" then
		log(state, d.Name .. " phun lửa đen!", "effect", { t = "burn", p = killerOwner, id = d.CardId })
		damage(state, other(killerOwner), d.EffectValue or 0)
	end
end

local function onBattleDeath(state, owner, uid)
	local d = def(state, uid)
	if state.winner then
		return
	end
	if d.EffectId == "BURN_ON_BATTLE_DEATH" then
		log(state, d.Name .. " nguyền rủa trước khi tan biến!", "effect", { t = "burn", p = owner, id = d.CardId })
		damage(state, other(owner), d.EffectValue or 0)
	elseif d.EffectId == "DRAW_ON_BATTLE_DEATH" then
		log(state, d.Name .. " để lại một giấc mộng: rút 1 lá.", "effect")
		draw(state, owner, d.EffectValue or 1)
	end
end

local function startTurn(state, p)
	state.turn += 1
	state.active = p
	local pl = state.players[p]
	pl.normalSummoned = false
	for _, m in ipairs(pl.monsters) do
		if m ~= EMPTY then
			m.attacked = false
			m.attacks = 0
			m.positionChanged = false
		end
	end
	-- Draw Phase (người đi trước không rút ở lượt đầu tiên của trận)
	state.phase = "Draw"
	if state.turn > 1 then
		if not draw(state, p, 1) then
			return
		end
	end
	state.phase = "Standby"
	state.phase = "Main1"
	log(state, "Lượt " .. state.turn .. ": " .. pl.name .. ".", "turn", { t = "turn", p = p })
end

--[[
	Tạo trận đấu mới.
	opts = {
	  cards = CardData, config = Config.Duel, rng = function(n) -> 1..n,
	  players = { { id, name, deck = {cardId...} }, { ... } },
	  first = 1 | 2 (tùy chọn, mặc định tung đồng xu bằng rng)
	}
]]
function Engine.new(opts)
	local cfg = opts.config
	local state = {
		cardDb = opts.cards,
		config = cfg,
		rng = opts.rng,
		cards = {},
		players = {},
		turn = 0,
		active = 1,
		phase = "Setup",
		winner = nil,
		winReason = nil,
		log = {},
		events = {},
		nextUid = 1,
	}
	for p = 1, 2 do
		local src = opts.players[p]
		local pl = {
			id = src.id,
			name = src.name,
			lp = cfg.StartingLP,
			deck = {},
			hand = {},
			monsters = makeZone(cfg.MonsterSlots),
			spells = makeZone(cfg.SpellSlots),
			grave = {},
			banished = {},
			normalSummoned = false,
		}
		for _, cardId in ipairs(src.deck) do
			assert(opts.cards.get(cardId), "Thẻ không tồn tại: " .. tostring(cardId))
			local uid = state.nextUid
			state.nextUid += 1
			state.cards[uid] = { uid = uid, cardId = cardId, owner = p }
			table.insert(pl.deck, uid)
		end
		shuffle(pl.deck, state.rng)
		state.players[p] = pl
	end
	for p = 1, 2 do
		draw(state, p, cfg.StartingHand)
	end
	local first = opts.first or state.rng(2)
	log(state, state.players[first].name .. " đi trước.", "turn")
	startTurn(state, first)
	return state
end

local function isMain(state)
	return state.phase == "Main1" or state.phase == "Main2"
end

-- ===== Bẫy (tự bật) =====

--- Lấy bẫy sẵn sàng đầu tiên của người chơi q có EffectId nằm trong danh sách ưu tiên.
local function readyTrap(state, q, effects, filter)
	local pl = state.players[q]
	for _, eff in ipairs(effects) do
		for i, s in ipairs(pl.spells) do
			if s ~= EMPTY and not s.faceUp and s.setTurn < state.turn then
				local d = def(state, s.uid)
				if d.Type == "Trap" and d.EffectId == eff and (not filter or filter(d)) then
					return i, d
				end
			end
		end
	end
	return nil
end

local function springTrap(state, q, i, d, text, extra)
	local pl = state.players[q]
	local s = pl.spells[i]
	pl.spells[i] = EMPTY
	toGrave(state, s.uid)
	local fx = { t = "trap", p = q, slot = i, id = d.CardId }
	for k, v in pairs(extra or {}) do
		fx[k] = v
	end
	log(state, "Bẫy " .. d.Name .. " của " .. pl.name .. " bật lên! " .. text, "trap", fx)
end

-- Đối thủ của p vừa thấy p triệu hồi quái vật ở ô slot.
openSummonWindow = function(state, p, slot)
	local q = other(p)
	local mon = state.players[p].monsters[slot]
	if mon == EMPTY then
		return
	end
	local atk = Engine.effectiveAtk(state, mon)
	local i, d = readyTrap(state, q, { "TRAP_DESTROY_SUMMONED" }, function(td)
		return atk >= (td.EffectValue or 0)
	end)
	if i then
		springTrap(state, q, i, d, def(state, mon.uid).Name .. " rơi xuống hố!", { targetSide = p, target = slot })
		destroyMonster(state, p, slot)
	end
end

-- Quái vật ở ô slot của p tấn công. Trả về "end" (kết thúc Pha Chiến Đấu), "stop" (đòn bị chặn) hoặc nil.
local function attackWindow(state, p, slot)
	local q = other(p)
	local mon = state.players[p].monsters[slot]
	local i, d = readyTrap(state, q, { "TRAP_DESTROY_ATTACKER", "TRAP_REFLECT_HALF", "NEGATE_ATTACK_END_BATTLE", "TRAP_BURN_ON_ATTACK" })
	if not i then
		return nil
	end
	local an = def(state, mon.uid).Name
	if d.EffectId == "TRAP_DESTROY_ATTACKER" then
		springTrap(state, q, i, d, an .. " bị lưới thép nghiền nát.", { targetSide = p, target = slot })
		destroyMonster(state, p, slot)
		return "stop"
	elseif d.EffectId == "TRAP_REFLECT_HALF" then
		springTrap(state, q, i, d, "Đòn đánh của " .. an .. " dội ngược lại!")
		damage(state, p, math.floor(Engine.effectiveAtk(state, mon) / 2))
		return "stop"
	elseif d.EffectId == "NEGATE_ATTACK_END_BATTLE" then
		springTrap(state, q, i, d, "Đòn tấn công bị chặn.")
		return "end"
	elseif d.EffectId == "TRAP_BURN_ON_ATTACK" then
		springTrap(state, q, i, d, "Dung nham phun trào!")
		damage(state, p, d.EffectValue or 0)
		return nil
	end
	return nil
end

local handlers = {}

function handlers.Summon(state, p, a)
	if not isMain(state) then
		return false, "Chỉ triệu hồi được trong Pha Chính."
	end
	local pl = state.players[p]
	if pl.normalSummoned then
		return false, "Mỗi lượt chỉ được triệu hồi hoặc úp 1 quái vật."
	end
	local hi = findInHand(pl, a.uid)
	if not hi then
		return false, "Lá bài không có trên tay."
	end
	local d = def(state, a.uid)
	if d.Type ~= "Monster" then
		return false, "Đây không phải quái vật."
	end
	local pos = a.position == "DEF" and "SET" or a.position
	if pos ~= "ATK" and pos ~= "SET" then
		return false, "Thế không hợp lệ."
	end
	local need = Engine.tributesFor(state.config, d.Level)
	local tributes = a.tributes
	if type(tributes) ~= "table" then
		tributes = a.tribute and { a.tribute } or {}
	end
	if #tributes ~= need then
		if need == 0 then
			return false, d.Name .. " không cần hiến tế."
		end
		return false, d.Name .. " cần hiến tế " .. need .. " quái vật của bạn."
	end
	local seen = {}
	for _, t in ipairs(tributes) do
		if type(t) ~= "number" or seen[t] or pl.monsters[t] == nil or pl.monsters[t] == EMPTY then
			return false, "Vật hiến tế không hợp lệ."
		end
		seen[t] = true
	end
	if need == 0 and not freeSlot(pl.monsters) then
		return false, "Khu vực quái vật đã đầy."
	end
	for _, t in ipairs(tributes) do
		local victim = pl.monsters[t]
		pl.monsters[t] = EMPTY
		toGrave(state, victim.uid)
		log(state, pl.name .. " hiến tế " .. def(state, victim.uid).Name .. ".", "tribute", { t = "tribute", p = p, slot = t, id = state.cards[victim.uid].cardId })
	end
	local slot = freeSlot(pl.monsters)
	table.remove(pl.hand, hi)
	pl.normalSummoned = true
	if pos == "SET" then
		putMonster(state, p, slot, a.uid, "DEF", true)
		log(state, pl.name .. " úp 1 quái vật ở thế Thủ.", "set", { t = "setMonster", p = p, slot = slot })
		return true
	end
	putMonster(state, p, slot, a.uid, "ATK", false)
	log(state, pl.name .. " triệu hồi " .. d.Name .. " ở thế Công.", "summon", { t = "summon", p = p, slot = slot, id = d.CardId, rare = d.Rarity, tributes = #tributes })
	afterSummon(state, p, slot)
	return true
end

-- Phép từ tay: mục tiêu cần chọn
local TARGET_NEED = {
	DESTROY_TARGET_MAX_ATK = "oppMonster",
	EQUIP_ATK = "myMonster",
	EQUIP_ATK_DEF = "myMonster",
	DESTROY_TARGET_ST = "oppSpell",
}
Engine.TargetNeed = TARGET_NEED

function handlers.Activate(state, p, a)
	if not isMain(state) then
		return false, "Chỉ kích hoạt được trong Pha Chính."
	end
	local pl = state.players[p]
	local q = other(p)
	local opp = state.players[q]
	local hi = findInHand(pl, a.uid)
	if not hi then
		return false, "Lá bài không có trên tay."
	end
	local d = def(state, a.uid)
	if d.Type ~= "Spell" and d.Type ~= "Equipment" then
		return false, "Chỉ thẻ Phép hoặc Trang bị mới kích hoạt từ tay."
	end
	local eff = d.EffectId
	local spellFx = { t = "spell", p = p, id = d.CardId }

	-- kiểm tra điều kiện trước, chỉ trừ bài khi chắc chắn hợp lệ
	local t = a.target
	if eff == "DRAW" then
		if #pl.deck < d.EffectValue then
			return false, "Deck không còn đủ bài để rút."
		end
	elseif eff == "DESTROY_TARGET_MAX_ATK" then
		local mon = type(t) == "number" and opp.monsters[t] or nil
		if not mon or mon == EMPTY then
			return false, "Hãy chọn 1 quái vật của đối thủ."
		end
		if Engine.effectiveAtk(state, mon) > d.EffectValue then
			return false, "Chỉ chọn được quái vật có ATK từ " .. d.EffectValue .. " trở xuống."
		end
	elseif eff == "EQUIP_ATK" or eff == "EQUIP_ATK_DEF" then
		local mon = type(t) == "number" and pl.monsters[t] or nil
		if not mon or mon == EMPTY then
			return false, "Hãy chọn 1 quái vật của bạn để trang bị."
		end
		if mon.faceDown then
			return false, "Không trang bị được cho quái vật đang úp."
		end
	elseif eff == "DESTROY_TARGET_ST" then
		local s = type(t) == "number" and opp.spells[t] or nil
		if not s or s == EMPTY then
			return false, "Hãy chọn 1 lá Phép/Bẫy của đối thủ."
		end
	elseif eff == "DESTROY_ALL_MONSTERS" then
		if countMonsters(pl) + countMonsters(opp) == 0 then
			return false, "Trên sân không có quái vật nào."
		end
	elseif eff == "REVIVE_BEST" then
		if not freeSlot(pl.monsters) then
			return false, "Khu vực quái vật đã đầy."
		end
		local any = false
		for _, uid in ipairs(pl.grave) do
			if def(state, uid).Type == "Monster" then
				any = true
			end
		end
		if not any then
			return false, "Mộ của bạn không có quái vật."
		end
	elseif eff == "AURA_ATK" then
		if not freeSlot(pl.spells) then
			return false, "Khu vực phép/bẫy đã đầy."
		end
	elseif eff ~= "BURN" and eff ~= "HEAL" then
		return false, "Thẻ này chưa có hiệu ứng."
	end

	table.remove(pl.hand, hi)
	if d.Continuous then
		local slot = freeSlot(pl.spells)
		pl.spells[slot] = { uid = a.uid, setTurn = state.turn, faceUp = true }
		log(state, pl.name .. " kích hoạt " .. d.Name .. " (Duy trì).", "spell", { t = "spell", p = p, id = d.CardId, slot = slot })
		return true
	end
	toGrave(state, a.uid)

	if eff == "DRAW" then
		log(state, pl.name .. " kích hoạt " .. d.Name .. ".", "spell", spellFx)
		draw(state, p, d.EffectValue)
	elseif eff == "DESTROY_TARGET_MAX_ATK" then
		spellFx.targetSide, spellFx.target = q, t
		log(state, pl.name .. " kích hoạt " .. d.Name .. ".", "spell", spellFx)
		destroyMonster(state, q, t)
	elseif eff == "EQUIP_ATK" or eff == "EQUIP_ATK_DEF" then
		local mon = pl.monsters[t]
		mon.atkBonus = (mon.atkBonus or 0) + (d.EffectValue or 0)
		mon.defBonus = (mon.defBonus or 0) + (eff == "EQUIP_ATK_DEF" and (d.EffectValue2 or 0) or 0)
		local extra = eff == "EQUIP_ATK_DEF" and (", +" .. (d.EffectValue2 or 0) .. " DEF") or ""
		log(state, pl.name .. " trang bị " .. d.Name .. " cho " .. def(state, mon.uid).Name .. " (+" .. d.EffectValue .. " ATK" .. extra .. ").", "spell", { t = "equip", p = p, id = d.CardId, target = t, amount = d.EffectValue })
	elseif eff == "BURN" then
		log(state, pl.name .. " kích hoạt " .. d.Name .. ".", "spell", spellFx)
		damage(state, q, d.EffectValue or 0)
	elseif eff == "HEAL" then
		log(state, pl.name .. " kích hoạt " .. d.Name .. ".", "spell", spellFx)
		heal(state, p, d.EffectValue or 0)
	elseif eff == "DESTROY_TARGET_ST" then
		log(state, pl.name .. " kích hoạt " .. d.Name .. ".", "spell", spellFx)
		destroySpell(state, q, t)
	elseif eff == "DESTROY_ALL_MONSTERS" then
		log(state, pl.name .. " kích hoạt " .. d.Name .. "! Sóng thần nhấn chìm cả sân.", "spell", spellFx)
		for _, side in ipairs({ q, p }) do
			for i = 1, #state.players[side].monsters do
				destroyMonster(state, side, i)
			end
		end
	elseif eff == "REVIVE_BEST" then
		local bestI, bestAtk = nil, -1
		for i, uid in ipairs(pl.grave) do
			local gd = def(state, uid)
			if gd.Type == "Monster" and gd.ATK > bestAtk then
				bestI, bestAtk = i, gd.ATK
			end
		end
		local uid = table.remove(pl.grave, bestI)
		local slot = freeSlot(pl.monsters)
		putMonster(state, p, slot, uid, "ATK", false)
		local md = def(state, uid)
		log(state, pl.name .. " kích hoạt " .. d.Name .. ".", "spell", spellFx)
		log(state, md.Name .. " trở về từ Mộ!", "summon", { t = "summon", p = p, slot = slot, id = md.CardId, rare = md.Rarity, special = true })
		afterSummon(state, p, slot)
	end
	return true
end

function handlers.SetTrap(state, p, a)
	if not isMain(state) then
		return false, "Chỉ úp bẫy được trong Pha Chính."
	end
	local pl = state.players[p]
	local hi = findInHand(pl, a.uid)
	if not hi then
		return false, "Lá bài không có trên tay."
	end
	if def(state, a.uid).Type ~= "Trap" then
		return false, "Đây không phải thẻ Bẫy."
	end
	local slot = freeSlot(pl.spells)
	if not slot then
		return false, "Khu vực phép/bẫy đã đầy."
	end
	table.remove(pl.hand, hi)
	pl.spells[slot] = { uid = a.uid, setTurn = state.turn }
	log(state, pl.name .. " úp 1 lá bài xuống sân.", "set", { t = "set", p = p, slot = slot })
	return true
end

function handlers.ChangePosition(state, p, a)
	if not isMain(state) then
		return false, "Chỉ đổi thế được trong Pha Chính."
	end
	local pl = state.players[p]
	local mon = type(a.slot) == "number" and pl.monsters[a.slot] or nil
	if not mon or mon == EMPTY then
		return false, "Ô này không có quái vật."
	end
	if mon.positionChanged then
		return false, "Quái vật này không thể đổi thế trong lượt này."
	end
	if mon.attacked then
		return false, "Quái vật đã tấn công thì không đổi thế được."
	end
	mon.positionChanged = true
	local d = def(state, mon.uid)
	if mon.faceDown then
		-- Triệu hồi lật: ngửa ra ở thế Công
		mon.faceDown = false
		mon.position = "ATK"
		log(state, pl.name .. " lật " .. d.Name .. " lên!", "summon", { t = "summon", p = p, slot = a.slot, id = d.CardId, rare = d.Rarity, flip = true })
		flipEffect(state, p, mon)
		if not state.winner then
			afterSummon(state, p, a.slot)
		end
		return true
	end
	mon.position = mon.position == "ATK" and "DEF" or "ATK"
	log(state, d.Name .. " chuyển sang thế " .. (mon.position == "ATK" and "Công." or "Thủ."), "position")
	return true
end

function handlers.ToBattle(state, p)
	if state.phase ~= "Main1" then
		return false, "Chỉ vào Pha Chiến Đấu từ Pha Chính 1."
	end
	if state.turn == 1 then
		return false, "Người đi trước không được tấn công ở lượt đầu tiên."
	end
	state.phase = "Battle"
	log(state, state.players[p].name .. " vào Pha Chiến Đấu.", "phase")
	return true
end

--- Số lần một quái vật được tấn công mỗi lượt.
function Engine.maxAttacks(state, mon)
	return def(state, mon.uid).EffectId == "DOUBLE_ATTACK" and 2 or 1
end

--- Quái vật này có được tấn công thẳng vào LP không.
function Engine.canDirect(state, p, mon)
	return countMonsters(state.players[other(p)]) == 0 or def(state, mon.uid).EffectId == "DIRECT_ATTACK"
end

function handlers.Attack(state, p, a)
	if state.phase ~= "Battle" then
		return false, "Chỉ tấn công trong Pha Chiến Đấu."
	end
	local pl = state.players[p]
	local q = other(p)
	local opp = state.players[q]
	local mon = type(a.slot) == "number" and pl.monsters[a.slot] or nil
	if not mon or mon == EMPTY then
		return false, "Hãy chọn quái vật tấn công."
	end
	if mon.position ~= "ATK" or mon.faceDown then
		return false, "Quái vật ở thế Thủ không tấn công được."
	end
	if (mon.attacks or 0) >= Engine.maxAttacks(state, mon) then
		return false, "Quái vật này đã tấn công lượt này."
	end
	local target = nil
	if a.target == nil then
		if not Engine.canDirect(state, p, mon) then
			return false, "Đối thủ còn quái vật, chưa thể tấn công trực tiếp."
		end
	else
		target = type(a.target) == "number" and opp.monsters[a.target] or nil
		if not target or target == EMPTY then
			return false, "Mục tiêu không hợp lệ."
		end
	end

	mon.attacks = (mon.attacks or 0) + 1
	mon.attacked = mon.attacks >= Engine.maxAttacks(state, mon)
	local an = def(state, mon.uid).Name
	local tn = target and (target.faceDown and "lá bài úp" or def(state, target.uid).Name) or "trực tiếp"
	log(state, an .. " tấn công " .. tn .. "!", "attack", { t = "attack", p = p, slot = a.slot, target = target and a.target or nil, id = state.cards[mon.uid].cardId })

	local trap = attackWindow(state, p, a.slot)
	if state.winner then
		return true
	end
	if trap == "end" then
		state.phase = "Main2"
		log(state, "Pha Chiến Đấu của " .. pl.name .. " kết thúc.", "phase")
		return true
	elseif trap == "stop" or pl.monsters[a.slot] ~= mon then
		return true
	end

	local A = Engine.effectiveAtk(state, mon)
	if not target then
		damage(state, q, A)
		return true
	end
	-- Lật quái vật úp bị tấn công
	local flipped = false
	if target.faceDown then
		target.faceDown = false
		flipped = true
		local td = def(state, target.uid)
		log(state, "Lá bài úp lật lên: " .. td.Name .. " (DEF " .. Engine.effectiveDef(state, target) .. ").", "summon", { t = "reveal", p = q, slot = a.target, id = td.CardId })
	end
	local deadA, deadT = false, false
	if target.position == "ATK" then
		local T = Engine.effectiveAtk(state, target)
		if A > T then
			deadT = true
			destroyMonster(state, q, a.target)
			damage(state, q, A - T)
		elseif A < T then
			deadA = true
			destroyMonster(state, p, a.slot)
			damage(state, p, T - A)
		else
			deadA, deadT = A > 0, A > 0
			if deadT then
				destroyMonster(state, q, a.target)
				destroyMonster(state, p, a.slot)
				log(state, "Hai bên ngang sức, cả hai cùng bị tiêu diệt.", "info")
			end
		end
	else
		local D = Engine.effectiveDef(state, target)
		if A > D then
			deadT = true
			destroyMonster(state, q, a.target)
			if def(state, mon.uid).EffectId == "PIERCE" then
				log(state, an .. " xuyên giáp!", "effect")
				damage(state, q, A - D)
			end
		elseif A < D then
			damage(state, p, D - A)
			log(state, "Thế Thủ quá vững, " .. an .. " bị dội lại.", "info", { t = "block", p = q, slot = a.target })
		else
			log(state, "Đòn đánh bị chặn đứng, không ai bị tiêu diệt.", "info", { t = "block", p = q, slot = a.target })
		end
	end
	if state.winner then
		return true
	end
	if deadT then
		onBattleDeath(state, q, target.uid)
	end
	if deadA then
		onBattleDeath(state, p, mon.uid)
	end
	if deadT and not deadA then
		onBattleKill(state, p, mon.uid)
	elseif deadA and not deadT then
		onBattleKill(state, q, target.uid)
	end
	if flipped then
		flipEffect(state, q, target)
	end
	return true
end

function handlers.ToMain2(state, p)
	if state.phase ~= "Battle" then
		return false, "Không ở Pha Chiến Đấu."
	end
	state.phase = "Main2"
	log(state, state.players[p].name .. " vào Pha Chính 2.", "phase")
	return true
end

function handlers.EndTurn(state, p)
	if state.phase ~= "Main1" and state.phase ~= "Battle" and state.phase ~= "Main2" then
		return false, "Không thể kết thúc lượt lúc này."
	end
	state.phase = "End"
	local pl = state.players[p]
	while #pl.hand > state.config.HandLimit do
		local uid = table.remove(pl.hand)
		toGrave(state, uid)
		log(state, pl.name .. " bỏ " .. def(state, uid).Name .. " vì quá " .. state.config.HandLimit .. " lá trên tay.", "discard")
	end
	startTurn(state, other(p))
	return true
end

--[[
	Áp dụng một thao tác của người chơi p. Trả về ok, lỗi (chuỗi tiếng Việt).
	Mọi kiểm tra luật đều nằm ở đây: client không thể tự quyết kết quả.
]]
function Engine.apply(state, p, action)
	state.events = {}
	if state.winner then
		return false, "Trận đấu đã kết thúc."
	end
	if p ~= 1 and p ~= 2 then
		return false, "Người chơi không hợp lệ."
	end
	if type(action) ~= "table" or type(action.type) ~= "string" then
		return false, "Thao tác không hợp lệ."
	end
	if action.type == "Surrender" then
		log(state, state.players[p].name .. " đầu hàng.", "info")
		setWinner(state, other(p), "SURRENDER")
		return true
	end
	if state.active ~= p then
		return false, "Chưa đến lượt của bạn."
	end
	local h = handlers[action.type]
	if not h then
		return false, "Thao tác không tồn tại."
	end
	local ok, err = h(state, p, action)
	if ok then
		checkLP(state)
	end
	return ok, err
end

--- Kết thúc trận vì một người rời game (máy chủ gọi).
function Engine.forfeit(state, p, reason)
	setWinner(state, other(p), reason or "LEFT")
end

local function monsterView(state, mon, isOwner)
	if mon == EMPTY then
		return EMPTY
	end
	if mon.faceDown and not isOwner then
		-- quái vật úp của đối thủ: không gửi lá gì, uid riêng để không lộ thứ tự deck
		return { uid = -1, hidden = true, faceDown = true, position = "DEF", attacked = false }
	end
	local inst = state.cards[mon.uid]
	local d = def(state, mon.uid)
	return {
		uid = mon.uid,
		id = inst.cardId,
		position = mon.position,
		faceDown = mon.faceDown or nil,
		atk = Engine.effectiveAtk(state, mon),
		def = Engine.effectiveDef(state, mon),
		atkBonus = Engine.effectiveAtk(state, mon) - d.ATK,
		attacked = mon.attacked,
		attacksLeft = Engine.maxAttacks(state, mon) - (mon.attacks or 0),
		canDirect = isOwner and Engine.canDirect(state, inst.owner, mon) or nil,
		canChangePosition = isOwner and not mon.positionChanged and not mon.attacked or false,
	}
end

local function sideView(state, p, isOwner)
	local pl = state.players[p]
	local v = {
		name = pl.name,
		lp = pl.lp,
		deckCount = #pl.deck,
		handCount = #pl.hand,
		graveCount = #pl.grave,
		graveTop = #pl.grave > 0 and state.cards[pl.grave[#pl.grave]].cardId or nil,
		grave = {},
		monsters = {},
		spells = {},
		normalSummoned = pl.normalSummoned,
	}
	for i, uid in ipairs(pl.grave) do
		v.grave[i] = state.cards[uid].cardId -- Mộ là thông tin công khai
	end
	for i, m in ipairs(pl.monsters) do
		v.monsters[i] = monsterView(state, m, isOwner)
	end
	for i, s in ipairs(pl.spells) do
		if s == EMPTY then
			v.spells[i] = EMPTY
		elseif s.faceUp then
			v.spells[i] = { uid = s.uid, id = state.cards[s.uid].cardId, faceUp = true }
		elseif isOwner then
			v.spells[i] = { uid = s.uid, id = state.cards[s.uid].cardId, ready = s.setTurn < state.turn }
		else
			v.spells[i] = { hidden = true } -- bài úp của đối thủ: không gửi thông tin
		end
	end
	if isOwner then
		v.hand = {}
		for i, uid in ipairs(pl.hand) do
			v.hand[i] = { uid = uid, id = state.cards[uid].cardId }
		end
	end
	return v
end

--- Các hiệu ứng của thao tác vừa rồi, đổi p tuyệt đối thành mine theo người xem.
local function fxFor(state, viewer)
	local list = {}
	for _, e in ipairs(state.events or {}) do
		if e.fx then
			local f = {}
			for k, v in pairs(e.fx) do
				if k ~= "p" and k ~= "targetSide" then
					f[k] = v
				end
			end
			f.seq = e.seq
			f.mine = e.fx.p == viewer
			if e.fx.targetSide then
				f.targetMine = e.fx.targetSide == viewer
			end
			table.insert(list, f)
		end
	end
	return list
end

--[[
	Bản nhìn của người chơi p: thấy tay bài của mình, chỉ thấy SỐ lá trên tay đối thủ,
	bẫy úp và quái vật úp của đối thủ bị che. Đây là thứ duy nhất được gửi xuống client.
]]
function Engine.viewFor(state, p)
	local logTail = {}
	for i = math.max(1, #state.log - 7), #state.log do
		table.insert(logTail, state.log[i].text)
	end
	return {
		you = p,
		turn = state.turn,
		yourTurn = state.active == p and not state.winner,
		phase = state.phase,
		firstTurn = state.turn == 1,
		winner = state.winner and (state.winner == p and "you" or "opp") or nil,
		winReason = state.winReason,
		me = sideView(state, p, true),
		opp = sideView(state, other(p), false),
		log = logTail,
		fx = fxFor(state, p),
	}
end

--- Số bản tối đa của một thẻ trong deck.
function Engine.maxCopies(card, cfg)
	return card.Limit or cfg.MaxCopies
end

--- Kiểm tra một deck có hợp lệ với luật hiện tại không.
function Engine.validateDeck(deck, cardDb, cfg, collection)
	if type(deck) ~= "table" then
		return false, "Deck không hợp lệ."
	end
	local maxSize = cfg.DeckMax or cfg.DeckSize
	if #deck < cfg.DeckSize or #deck > maxSize then
		if maxSize == cfg.DeckSize then
			return false, "Deck phải có đúng " .. cfg.DeckSize .. " lá (đang có " .. #deck .. ")."
		end
		return false, "Deck phải có từ " .. cfg.DeckSize .. " đến " .. maxSize .. " lá (đang có " .. #deck .. ")."
	end
	local counts = {}
	for _, id in ipairs(deck) do
		if type(id) ~= "string" or not cardDb.get(id) then
			return false, "Deck có thẻ không tồn tại."
		end
		counts[id] = (counts[id] or 0) + 1
		local card = cardDb.get(id)
		local max = Engine.maxCopies(card, cfg)
		if counts[id] > max then
			return false, card.Name .. " chỉ được tối đa " .. max .. " bản."
		end
	end
	if collection then
		for id, n in pairs(counts) do
			if (collection[id] or 0) < n then
				return false, "Bạn không sở hữu đủ " .. n .. " lá " .. cardDb.get(id).Name .. "."
			end
		end
	end
	return true
end

Engine.EMPTY = EMPTY
Engine.other = other

return Engine
