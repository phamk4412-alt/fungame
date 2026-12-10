--!nocheck
-- Kiểm thử luật đấu bài (chạy bằng Lune, không cần Roblox Studio):
--   lune run tests/duel.spec.luau
local process = require("@lune/process")

local CardData = require("../src/shared/CardData")
local Config = require("../src/shared/Config")
local Engine = require("../src/shared/DuelEngine")
local DuelAI = require("../src/server/DuelAI")

local passed, failed = 0, 0
local function test(name, fn)
	local ok, err = pcall(fn)
	if ok then
		passed += 1
		print("  ✓ " .. name)
	else
		failed += 1
		print("  ✗ " .. name .. "\n      " .. tostring(err))
	end
end
local function eq(a, b, msg)
	if a ~= b then
		error((msg or "") .. " expected " .. tostring(b) .. ", got " .. tostring(a), 2)
	end
end
local function truthy(v, msg)
	if not v then
		error(msg or "expected truthy", 2)
	end
end

-- RNG cố định (LCG) để kết quả lặp lại được mỗi lần chạy
local function seededRng(seed)
	local s = seed
	return function(n)
		s = (s * 1103515245 + 12345) % 2147483648
		return (s % n) + 1
	end
end

local function newDuel(deckA, deckB, seed, first)
	return Engine.new({
		cards = CardData,
		config = Config.Duel,
		rng = seededRng(seed or 7),
		players = {
			{ id = "A", name = "An", deck = deckA or Config.StarterDeck },
			{ id = "B", name = "Bình", deck = deckB or Config.StarterDeck },
		},
		first = first or 1,
	})
end

-- Đặt lá bài cardId vào tay người chơi p (lấy từ deck), trả về uid
local function giveCard(state, p, cardId)
	local pl = state.players[p]
	for i, uid in ipairs(pl.deck) do
		if state.cards[uid].cardId == cardId then
			table.remove(pl.deck, i)
			table.insert(pl.hand, uid)
			return uid
		end
	end
	for i, uid in ipairs(pl.hand) do
		if state.cards[uid].cardId == cardId then
			return uid
		end
	end
	error("không tìm thấy " .. cardId)
end

local function place(state, p, cardId, slot, position)
	local uid = giveCard(state, p, cardId)
	local pl = state.players[p]
	for i, u in ipairs(pl.hand) do
		if u == uid then
			table.remove(pl.hand, i)
		end
	end
	pl.monsters[slot] = { uid = uid, position = position or "ATK", attacked = false, positionChanged = false, summonedTurn = 0, atkBonus = 0 }
	return uid
end

print("CardData")
test("có đúng 10 thẻ, đủ thuộc tính GDD 6.4", function()
	eq(#CardData.List, 10)
	for _, c in ipairs(CardData.List) do
		for _, k in ipairs({ "CardId", "Name", "Description", "Type", "Rarity", "Element", "ATK", "DEF", "Level", "ArtworkId" }) do
			truthy(c[k] ~= nil, c.CardId .. " thiếu " .. k)
		end
		truthy(CardData.Rarities[c.Rarity], "độ hiếm lạ " .. c.Rarity)
		truthy(CardData.Elements[c.Element], "hệ lạ " .. c.Element)
	end
end)
test("bộ bài khởi đầu hợp lệ 20 lá", function()
	truthy(Engine.validateDeck(Config.StarterDeck, CardData, Config.Duel))
	for _, o in pairs(Config.Opponents) do
		local ok, err = Engine.validateDeck(o.Deck, CardData, Config.Duel)
		truthy(ok, err)
	end
end)
test("deck sai bị từ chối", function()
	local d = table.clone(Config.StarterDeck)
	table.remove(d)
	eq((Engine.validateDeck(d, CardData, Config.Duel)), false)
	d = table.clone(Config.StarterDeck)
	d[20] = "C001" -- thành 4 lá C001
	eq((Engine.validateDeck(d, CardData, Config.Duel)), false)
	eq((Engine.validateDeck(Config.StarterDeck, CardData, Config.Duel, { C001 = 1 })), false)
end)

print("Bắt đầu trận")
test("mỗi bên 8000 LP, 5 lá trên tay, người đi trước không rút", function()
	local s = newDuel()
	eq(s.players[1].lp, 8000)
	eq(#s.players[1].hand, 5)
	eq(#s.players[2].hand, 5)
	eq(#s.players[1].deck, 15)
	eq(s.phase, "Main1")
	eq(s.active, 1)
end)
test("lượt sau rút 1 lá", function()
	local s = newDuel()
	truthy(Engine.apply(s, 1, { type = "EndTurn" }))
	eq(s.active, 2)
	eq(#s.players[2].hand, 6)
end)
test("không được thao tác khi chưa tới lượt", function()
	local s = newDuel()
	local ok = Engine.apply(s, 2, { type = "EndTurn" })
	eq(ok, false)
end)
test("người đi trước không tấn công ở lượt 1", function()
	local s = newDuel()
	eq((Engine.apply(s, 1, { type = "ToBattle" })), false)
end)

print("Triệu hồi")
test("mỗi lượt chỉ triệu hồi 1 quái vật", function()
	local s = newDuel()
	local a = giveCard(s, 1, "C001")
	local b = giveCard(s, 1, "C003")
	truthy(Engine.apply(s, 1, { type = "Summon", uid = a, position = "ATK" }))
	local ok, err = Engine.apply(s, 1, { type = "Summon", uid = b, position = "ATK" })
	eq(ok, false)
	truthy(err:find("1 quái vật"))
end)
test("cấp 6 cần hiến tế", function()
	local s = newDuel()
	local drake = giveCard(s, 1, "C006")
	eq((Engine.apply(s, 1, { type = "Summon", uid = drake, position = "ATK" })), false)
	place(s, 1, "C001", 1)
	truthy(Engine.apply(s, 1, { type = "Summon", uid = drake, position = "ATK", tribute = 1 }))
	eq(s.cards[s.players[1].monsters[1].uid].cardId, "C006")
	eq(#s.players[1].grave, 1)
end)
test("Thủy Linh Sứ hồi 500 LP khi triệu hồi", function()
	local s = newDuel()
	local u = giveCard(s, 1, "C004")
	truthy(Engine.apply(s, 1, { type = "Summon", uid = u, position = "DEF" }))
	eq(s.players[1].lp, 8500)
end)
test("không triệu hồi lá không có trên tay", function()
	local s = newDuel()
	local uid = s.players[2].hand[1]
	eq((Engine.apply(s, 1, { type = "Summon", uid = uid, position = "ATK" })), false)
end)

print("Chiến đấu")
local function battleReady()
	local s = newDuel()
	truthy(Engine.apply(s, 1, { type = "EndTurn" }))
	return s -- lượt 2, người chơi 2 đang đi
end
test("tấn công trực tiếp trừ LP bằng ATK", function()
	local s = battleReady()
	place(s, 2, "C005", 1)
	truthy(Engine.apply(s, 2, { type = "ToBattle" }))
	truthy(Engine.apply(s, 2, { type = "Attack", slot = 1 }))
	eq(s.players[1].lp, 8000 - 1800)
end)
test("Công vs Công: bên yếu bị tiêu diệt, mất phần chênh lệch", function()
	local s = battleReady()
	place(s, 2, "C005", 1) -- 1800
	place(s, 1, "C003", 1) -- 1600
	truthy(Engine.apply(s, 2, { type = "ToBattle" }))
	truthy(Engine.apply(s, 2, { type = "Attack", slot = 1, target = 1 }))
	eq(s.players[1].monsters[1], false)
	eq(s.players[1].lp, 8000 - 200)
end)
test("viewFor gửi hiệu ứng tấn công/tiêu diệt/sát thương theo góc nhìn", function()
	local s = battleReady()
	place(s, 2, "C005", 1)
	place(s, 1, "C003", 2)
	truthy(Engine.apply(s, 2, { type = "ToBattle" }))
	truthy(Engine.apply(s, 2, { type = "Attack", slot = 1, target = 2 }))
	local v2, v1 = Engine.viewFor(s, 2), Engine.viewFor(s, 1)
	local kinds = {}
	for _, f in ipairs(v2.fx) do
		table.insert(kinds, f.t)
	end
	eq(table.concat(kinds, ","), "attack,destroy,damage")
	eq(v2.fx[1].mine, true)
	eq(v2.fx[1].target, 2)
	eq(v1.fx[1].mine, false)
	eq(v1.fx[2].mine, true)
	eq(v1.fx[3].amount, 200)
	assert(v2.fx[2].seq > v2.fx[1].seq, "seq tăng dần")
end)
test("không thể tấn công trực tiếp khi đối thủ còn quái vật", function()
	local s = battleReady()
	place(s, 2, "C005", 1)
	place(s, 1, "C002", 1, "DEF")
	truthy(Engine.apply(s, 2, { type = "ToBattle" }))
	eq((Engine.apply(s, 2, { type = "Attack", slot = 1 })), false)
end)
test("đánh vào thế Thủ cao hơn: người tấn công mất LP, không ai chết", function()
	local s = battleReady()
	place(s, 2, "C003", 1) -- 1600
	place(s, 1, "C002", 1, "DEF") -- DEF 1800
	truthy(Engine.apply(s, 2, { type = "ToBattle" }))
	truthy(Engine.apply(s, 2, { type = "Attack", slot = 1, target = 1 }))
	eq(s.players[2].lp, 7800)
	truthy(s.players[1].monsters[1])
	truthy(s.players[2].monsters[1])
end)
test("mỗi quái vật chỉ tấn công 1 lần mỗi lượt", function()
	local s = battleReady()
	place(s, 2, "C001", 1)
	truthy(Engine.apply(s, 2, { type = "ToBattle" }))
	truthy(Engine.apply(s, 2, { type = "Attack", slot = 1 }))
	eq((Engine.apply(s, 2, { type = "Attack", slot = 1 })), false)
end)
test("Long Vương gây thêm 500 khi tiêu diệt quái vật", function()
	local s = battleReady()
	place(s, 2, "C006", 1) -- 2600
	place(s, 1, "C002", 1, "DEF") -- DEF 1800
	truthy(Engine.apply(s, 2, { type = "ToBattle" }))
	truthy(Engine.apply(s, 2, { type = "Attack", slot = 1, target = 1 }))
	eq(s.players[1].lp, 7500)
end)
test("Lưới Gai chặn đòn và kết thúc Pha Chiến Đấu (chỉ từ lượt sau khi úp)", function()
	local s = newDuel()
	local trap = giveCard(s, 1, "C009")
	truthy(Engine.apply(s, 1, { type = "SetTrap", uid = trap }))
	truthy(Engine.apply(s, 1, { type = "EndTurn" }))
	place(s, 2, "C005", 1)
	truthy(Engine.apply(s, 2, { type = "ToBattle" }))
	truthy(Engine.apply(s, 2, { type = "Attack", slot = 1 }))
	eq(s.players[1].lp, 8000)
	eq(s.phase, "Main2")
	eq(s.players[1].spells[1], false)
end)

print("Phép và trang bị")
test("Mảnh Tinh Thạch rút 2 lá", function()
	local s = newDuel()
	local u = giveCard(s, 1, "C007")
	local before = #s.players[1].hand
	truthy(Engine.apply(s, 1, { type = "Activate", uid = u }))
	eq(#s.players[1].hand, before - 1 + 2)
end)
test("Lôi Phạt chỉ diệt được ATK ≤ 1800", function()
	local s = newDuel()
	place(s, 2, "C006", 1) -- 2600
	place(s, 2, "C003", 2) -- 1600
	local u = giveCard(s, 1, "C008")
	eq((Engine.apply(s, 1, { type = "Activate", uid = u, target = 1 })), false)
	truthy(Engine.apply(s, 1, { type = "Activate", uid = u, target = 2 }))
	eq(s.players[2].monsters[2], false)
end)
test("Kiếm Tinh Thạch +700 ATK", function()
	local s = newDuel()
	place(s, 1, "C001", 1)
	local u = giveCard(s, 1, "C010")
	truthy(Engine.apply(s, 1, { type = "Activate", uid = u, target = 1 }))
	eq(Engine.effectiveAtk(s, s.players[1].monsters[1]), 1900)
end)

print("Kết thúc trận")
test("LP về 0 thì thua", function()
	local s = battleReady()
	s.players[1].lp = 1000
	place(s, 2, "C001", 1)
	truthy(Engine.apply(s, 2, { type = "ToBattle" }))
	truthy(Engine.apply(s, 2, { type = "Attack", slot = 1 }))
	eq(s.winner, 2)
	eq(s.winReason, "LP")
	eq((Engine.apply(s, 1, { type = "EndTurn" })), false)
end)
test("hết bài để rút thì thua", function()
	local s = newDuel()
	s.players[2].deck = {}
	truthy(Engine.apply(s, 1, { type = "EndTurn" }))
	eq(s.winner, 1)
	eq(s.winReason, "DECK_OUT")
end)
test("đầu hàng", function()
	local s = newDuel()
	truthy(Engine.apply(s, 2, { type = "Surrender" }))
	eq(s.winner, 1)
end)

print("Che bài đối thủ")
test("view không lộ tay bài và bẫy úp của đối thủ", function()
	local s = newDuel()
	local trap = giveCard(s, 1, "C009")
	truthy(Engine.apply(s, 1, { type = "SetTrap", uid = trap }))
	local v = Engine.viewFor(s, 2)
	eq(v.opp.hand, nil)
	eq(v.opp.handCount, #s.players[1].hand)
	eq(v.opp.spells[1].hidden, true)
	eq(v.opp.spells[1].id, nil)
	eq(#v.me.hand, 5)
end)

print("Máy tự đánh")
test("2 máy đánh với nhau 30 trận đều kết thúc hợp lệ", function()
	local wins = { 0, 0 }
	for seed = 1, 30 do
		local s = newDuel(Config.Opponents.Arena.Deck, Config.StarterDeck, seed, (seed % 2) + 1)
		local steps = 0
		while not s.winner do
			steps += 1
			assert(steps < 2000, "trận không kết thúc")
			local p = s.active
			local action = DuelAI.choose(Engine, s, p)
			local ok, err = Engine.apply(s, p, action)
			assert(ok, "máy làm sai luật: " .. tostring(action.type) .. " — " .. tostring(err))
		end
		wins[s.winner] += 1
	end
	print("      (Đấu Sĩ Kha thắng " .. wins[1] .. ", bộ khởi đầu thắng " .. wins[2] .. ")")
end)

print(("\n%d đạt, %d lỗi"):format(passed, failed))
if failed > 0 then
	process.exit(1)
end
