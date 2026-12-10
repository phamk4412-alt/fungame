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
	  Summon         { uid, position = "ATK"|"DEF", tribute = slot? }
	  Activate       { uid, target = slot? }      -- Phép / Trang bị
	  SetTrap        { uid }
	  ChangePosition { slot }
	  ToBattle       {}
	  Attack         { slot, target = slot? }     -- target nil = tấn công trực tiếp
	  ToMain2        {}
	  EndTurn        {}
	  Surrender      {}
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

--- ATK hiện tại của một quái vật trên sân (đã cộng trang bị).
function Engine.effectiveAtk(state, mon)
	local d = def(state, mon.uid)
	return math.max(0, d.ATK + (mon.atkBonus or 0))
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
	if amount <= 0 then
		return
	end
	local pl = state.players[p]
	pl.lp = math.max(0, pl.lp - amount)
	log(state, pl.name .. " mất " .. amount .. " LP (còn " .. pl.lp .. ").", "damage", { t = "damage", p = p, amount = amount, lp = pl.lp })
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

local function destroyMonster(state, p, slot)
	local pl = state.players[p]
	local mon = pl.monsters[slot]
	if mon == EMPTY then
		return
	end
	pl.monsters[slot] = EMPTY
	toGrave(state, mon.uid)
	log(state, def(state, mon.uid).Name .. " của " .. pl.name .. " bị tiêu diệt.", "destroy", { t = "destroy", p = p, slot = slot, id = state.cards[mon.uid].cardId })
end

local function onBattleKill(state, killerOwner, killerUid)
	local d = def(state, killerUid)
	if d.EffectId == "BURN_ON_BATTLE_KILL" then
		log(state, d.Name .. " phun lửa đen!", "effect", { t = "burn", p = killerOwner, id = d.CardId })
		damage(state, other(killerOwner), d.EffectValue or 0)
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
	-- Standby Phase: chưa có thẻ nào có hiệu ứng đầu lượt ở bản này; giữ pha để mở rộng sau.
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

local handlers = {}

function handlers.Summon(state, p, a)
	if not isMain(state) then
		return false, "Chỉ triệu hồi được trong Pha Chính."
	end
	local pl = state.players[p]
	if pl.normalSummoned then
		return false, "Mỗi lượt chỉ được triệu hồi 1 quái vật."
	end
	local hi = findInHand(pl, a.uid)
	if not hi then
		return false, "Lá bài không có trên tay."
	end
	local d = def(state, a.uid)
	if d.Type ~= "Monster" then
		return false, "Đây không phải quái vật."
	end
	if a.position ~= "ATK" and a.position ~= "DEF" then
		return false, "Thế không hợp lệ."
	end
	local needTribute = d.Level >= state.config.TributeLevel
	if needTribute then
		local t = a.tribute
		if type(t) ~= "number" or pl.monsters[t] == nil or pl.monsters[t] == EMPTY then
			return false, d.Name .. " cần hiến tế 1 quái vật của bạn."
		end
		local victim = pl.monsters[t]
		pl.monsters[t] = EMPTY
		toGrave(state, victim.uid)
		log(state, pl.name .. " hiến tế " .. def(state, victim.uid).Name .. ".", "tribute", { t = "tribute", p = p, slot = t, id = state.cards[victim.uid].cardId })
	end
	local slot = freeSlot(pl.monsters)
	if not slot then
		return false, "Khu vực quái vật đã đầy."
	end
	table.remove(pl.hand, hi)
	pl.monsters[slot] = {
		uid = a.uid,
		position = a.position,
		attacked = false,
		positionChanged = true, -- vừa triệu hồi thì không đổi thế được trong lượt này
		summonedTurn = state.turn,
		atkBonus = 0,
	}
	pl.normalSummoned = true
	log(state, pl.name .. " triệu hồi " .. d.Name .. (a.position == "ATK" and " ở thế Công." or " ở thế Thủ."), "summon", { t = "summon", p = p, slot = slot, id = d.CardId, rare = d.Rarity })
	if d.EffectId == "HEAL_ON_SUMMON" then
		pl.lp += d.EffectValue or 0
		log(state, d.Name .. ": " .. pl.name .. " hồi " .. (d.EffectValue or 0) .. " LP (còn " .. pl.lp .. ").", "effect", { t = "heal", p = p, slot = slot, amount = d.EffectValue or 0, lp = pl.lp })
	end
	return true
end

function handlers.Activate(state, p, a)
	if not isMain(state) then
		return false, "Chỉ kích hoạt được trong Pha Chính."
	end
	local pl = state.players[p]
	local hi = findInHand(pl, a.uid)
	if not hi then
		return false, "Lá bài không có trên tay."
	end
	local d = def(state, a.uid)
	if d.Type ~= "Spell" and d.Type ~= "Equipment" then
		return false, "Chỉ thẻ Phép hoặc Trang bị mới kích hoạt từ tay."
	end
	local eff = d.EffectId
	if eff == "DRAW" then
		if #pl.deck < d.EffectValue then
			return false, "Deck không còn đủ bài để rút."
		end
		table.remove(pl.hand, hi)
		toGrave(state, a.uid)
		log(state, pl.name .. " kích hoạt " .. d.Name .. ".", "spell", { t = "spell", p = p, id = d.CardId })
		draw(state, p, d.EffectValue)
	elseif eff == "DESTROY_TARGET_MAX_ATK" then
		local opp = state.players[other(p)]
		local t = a.target
		local mon = type(t) == "number" and opp.monsters[t] or nil
		if not mon or mon == EMPTY then
			return false, "Hãy chọn 1 quái vật của đối thủ."
		end
		if Engine.effectiveAtk(state, mon) > d.EffectValue then
			return false, "Chỉ chọn được quái vật có ATK từ " .. d.EffectValue .. " trở xuống."
		end
		table.remove(pl.hand, hi)
		toGrave(state, a.uid)
		log(state, pl.name .. " kích hoạt " .. d.Name .. ".", "spell", { t = "spell", p = p, id = d.CardId, targetSide = other(p), target = t })
		destroyMonster(state, other(p), t)
	elseif eff == "EQUIP_ATK" then
		local t = a.target
		local mon = type(t) == "number" and pl.monsters[t] or nil
		if not mon or mon == EMPTY then
			return false, "Hãy chọn 1 quái vật của bạn để trang bị."
		end
		table.remove(pl.hand, hi)
		toGrave(state, a.uid)
		mon.atkBonus = (mon.atkBonus or 0) + d.EffectValue
		log(state, pl.name .. " trang bị " .. d.Name .. " cho " .. def(state, mon.uid).Name .. " (+" .. d.EffectValue .. " ATK).", "spell", { t = "equip", p = p, id = d.CardId, target = t, amount = d.EffectValue })
	else
		return false, "Thẻ này chưa có hiệu ứng."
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
	mon.position = mon.position == "ATK" and "DEF" or "ATK"
	mon.positionChanged = true
	log(state, def(state, mon.uid).Name .. " chuyển sang thế " .. (mon.position == "ATK" and "Công." or "Thủ."), "position")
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

local function triggerTrap(state, defender)
	local pl = state.players[defender]
	for i, s in ipairs(pl.spells) do
		if s ~= EMPTY and s.setTurn < state.turn then
			local d = def(state, s.uid)
			if d.EffectId == "NEGATE_ATTACK_END_BATTLE" then
				pl.spells[i] = EMPTY
				toGrave(state, s.uid)
				log(state, "Bẫy " .. d.Name .. " của " .. pl.name .. " bật lên! Đòn tấn công bị chặn.", "trap", { t = "trap", p = defender, slot = i, id = d.CardId })
				return true
			end
		end
	end
	return false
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
	if mon.position ~= "ATK" then
		return false, "Quái vật ở thế Thủ không tấn công được."
	end
	if mon.attacked then
		return false, "Quái vật này đã tấn công lượt này."
	end
	local target = nil
	if a.target == nil then
		if countMonsters(opp) > 0 then
			return false, "Đối thủ còn quái vật, chưa thể tấn công trực tiếp."
		end
	else
		target = type(a.target) == "number" and opp.monsters[a.target] or nil
		if not target or target == EMPTY then
			return false, "Mục tiêu không hợp lệ."
		end
	end

	mon.attacked = true
	local an = def(state, mon.uid).Name
	log(state, an .. " tấn công " .. (target and def(state, target.uid).Name or "trực tiếp") .. "!", "attack", { t = "attack", p = p, slot = a.slot, target = target and a.target or nil, id = state.cards[mon.uid].cardId })

	if triggerTrap(state, q) then
		state.phase = "Main2"
		log(state, "Pha Chiến Đấu của " .. pl.name .. " kết thúc.", "phase")
		return true
	end

	local A = Engine.effectiveAtk(state, mon)
	if not target then
		damage(state, q, A)
	elseif target.position == "ATK" then
		local T = Engine.effectiveAtk(state, target)
		if A > T then
			destroyMonster(state, q, a.target)
			damage(state, q, A - T)
			onBattleKill(state, p, mon.uid)
		elseif A < T then
			destroyMonster(state, p, a.slot)
			damage(state, p, T - A)
			onBattleKill(state, q, target.uid)
		else
			destroyMonster(state, q, a.target)
			destroyMonster(state, p, a.slot)
			log(state, "Hai bên ngang sức, cả hai cùng bị tiêu diệt.", "info")
		end
	else
		local D = def(state, target.uid).DEF
		if A > D then
			destroyMonster(state, q, a.target)
			onBattleKill(state, p, mon.uid)
		elseif A < D then
			damage(state, p, D - A)
			log(state, "Thế Thủ quá vững, " .. an .. " bị dội lại.", "info", { t = "block", p = q, slot = a.target })
		else
			log(state, "Đòn đánh bị chặn đứng, không ai bị tiêu diệt.", "info", { t = "block", p = q, slot = a.target })
		end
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
	local inst = state.cards[mon.uid]
	local d = def(state, mon.uid)
	return {
		uid = mon.uid,
		id = inst.cardId,
		position = mon.position,
		atk = Engine.effectiveAtk(state, mon),
		def = d.DEF,
		atkBonus = mon.atkBonus or 0,
		attacked = mon.attacked,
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
		monsters = {},
		spells = {},
		normalSummoned = pl.normalSummoned,
	}
	for i, m in ipairs(pl.monsters) do
		v.monsters[i] = monsterView(state, m, isOwner)
	end
	for i, s in ipairs(pl.spells) do
		if s == EMPTY then
			v.spells[i] = EMPTY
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
	bẫy úp của đối thủ bị che. Đây là thứ duy nhất được gửi xuống client.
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

--- Kiểm tra một deck có hợp lệ với luật hiện tại không.
function Engine.validateDeck(deck, cardDb, cfg, collection)
	if type(deck) ~= "table" then
		return false, "Deck không hợp lệ."
	end
	if #deck ~= cfg.DeckSize then
		return false, "Deck phải có đúng " .. cfg.DeckSize .. " lá (đang có " .. #deck .. ")."
	end
	local counts = {}
	for _, id in ipairs(deck) do
		if type(id) ~= "string" or not cardDb.get(id) then
			return false, "Deck có thẻ không tồn tại."
		end
		counts[id] = (counts[id] or 0) + 1
		if counts[id] > cfg.MaxCopies then
			return false, "Mỗi thẻ tối đa " .. cfg.MaxCopies .. " bản."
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
