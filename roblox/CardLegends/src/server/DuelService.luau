--!nocheck
--[[
	DuelService — điều phối các trận đấu bài trên máy chủ.

	- Client chỉ gửi "ý định" (DuelAction). Máy chủ kiểm tra kiểu dữ liệu, giới hạn tần suất,
	  rồi đưa cho DuelEngine.apply quyết định. Kết quả gửi lại bằng DuelUpdate (đã che bài).
	- Đối thủ máy (DuelAI) cũng đi qua Engine.apply.
	- Hết giờ lượt: tự kết thúc lượt. Rời game giữa trận: xử thua.
	- Hết trận: trao thưởng qua DataService.
]]

local Players = game:GetService("Players")

local DuelService = {}

local Config, CardData, Engine, DuelAI, DataService, Remotes
local duels = {} -- [duel] = true
local playerDuel = {} -- [Player] = duel
local lastAction = {} -- [Player] = os.clock() của thao tác gần nhất
local rng = Random.new()

local MIN_ACTION_GAP = 0.15 -- giây; chặn spam thao tác

local function seatOf(duel, player)
	for i, seat in ipairs(duel.seats) do
		if seat.player == player then
			return i
		end
	end
	return nil
end

local function freeze(player, frozen)
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	if hum then
		hum.WalkSpeed = frozen and 0 or 16
		hum.JumpPower = frozen and 0 or 50
	end
end

local function resetTimer(duel)
	local seat = duel.seats[duel.state.active]
	if seat.player then
		duel.deadline = workspace:GetServerTimeNow() + Config.Duel.TurnTimeLimit
	else
		duel.deadline = nil
	end
end

local finish

local function broadcast(duel)
	for i, seat in ipairs(duel.seats) do
		if seat.player and seat.player.Parent then
			local view = Engine.viewFor(duel.state, i)
			view.mode = duel.mode
			view.turnEndsAt = duel.deadline
			Remotes.DuelUpdate:FireClient(seat.player, view)
		end
	end
end

local scheduleAI

local function afterAction(duel, turnBefore)
	if duel.state.turn ~= turnBefore then
		resetTimer(duel)
	end
	broadcast(duel)
	if duel.state.winner then
		finish(duel)
	else
		scheduleAI(duel)
	end
end

function scheduleAI(duel)
	local seat = duel.seats[duel.state.active]
	if not seat.ai or duel.aiPending or duel.state.winner then
		return
	end
	duel.aiPending = true
	task.delay(Config.Duel.AIActionDelay, function()
		duel.aiPending = false
		if not duels[duel] or duel.state.winner then
			return
		end
		local p = duel.state.active
		if not duel.seats[p].ai then
			return
		end
		local turnBefore = duel.state.turn
		local action = DuelAI.choose(Engine, duel.state, p)
		local ok, err = Engine.apply(duel.state, p, action)
		if not ok then
			warn("[CardLegends] Máy làm thao tác sai (" .. tostring(action.type) .. "): " .. tostring(err))
			Engine.apply(duel.state, p, { type = "EndTurn" })
		end
		afterAction(duel, turnBefore)
	end)
end

function finish(duel)
	if duel.finished then
		return
	end
	duel.finished = true
	duels[duel] = nil
	local winner = duel.state.winner
	for i, seat in ipairs(duel.seats) do
		local player = seat.player
		if player then
			playerDuel[player] = nil
			if player.Parent then
				local won = i == winner
				local rewards
				if duel.mode == "PvP" then
					rewards = won and Config.PvPRewards.Win or Config.PvPRewards.Loss
				else
					local r = Config.Opponents[duel.opponentKey].Rewards
					rewards = won and r.Win or r.Loss
				end
				local summary = DataService.grantDuelResult(player, won, rewards)
				-- Nhiệm vụ đầu tiên: thắng 1 trận ở Đấu Trường (máy hoặc người)
				local d = DataService.get(player)
				if won and d and d.QuestProgress.FirstWin == "active" and duel.opponentKey ~= "Tutorial" then
					d.QuestProgress.FirstWin = "done"
					DataService.push(player)
					Remotes.Notify:FireClient(player, "Nhiệm vụ hoàn thành! Quay lại gặp Trưởng Làng Lam để nhận thưởng.", "quest")
				end
				Remotes.DuelEnd:FireClient(player, { won = won, reason = duel.state.winReason, rewards = summary })
				freeze(player, false)
			end
		end
	end
end

local function newDuel(mode, seats, opponentKey)
	local players = {}
	for i, seat in ipairs(seats) do
		players[i] = { id = seat.player and seat.player.UserId or "AI", name = seat.name, deck = seat.deck }
	end
	local duel = {
		mode = mode,
		opponentKey = opponentKey,
		seats = seats,
		state = Engine.new({
			cards = CardData,
			config = Config.Duel,
			rng = function(n)
				return rng:NextInteger(1, n)
			end,
			players = players,
		}),
	}
	duels[duel] = true
	for _, seat in ipairs(seats) do
		if seat.player then
			playerDuel[seat.player] = duel
			freeze(seat.player, true)
		end
	end
	resetTimer(duel)
	broadcast(duel)
	scheduleAI(duel)
	return duel
end

function DuelService.isDueling(player)
	return playerDuel[player] ~= nil
end

local function canStart(player)
	if playerDuel[player] then
		return false, "Bạn đang trong một trận đấu."
	end
	local deck = DataService.equippedDeck(player)
	if not deck then
		return false, "Dữ liệu chưa tải xong, thử lại sau giây lát."
	end
	local ok, err = Engine.validateDeck(deck, CardData, Config.Duel, DataService.get(player).CardCollection)
	if not ok then
		return false, "Deck chưa hợp lệ: " .. err
	end
	return true
end

--- Bắt đầu trận với máy. opponentKey là khóa trong Config.Opponents.
function DuelService.startAI(player, opponentKey)
	local ok, err = canStart(player)
	if not ok then
		Remotes.Notify:FireClient(player, err, "error")
		return false
	end
	local opp = Config.Opponents[opponentKey]
	return newDuel("AI", {
		{ player = player, name = player.DisplayName, deck = table.clone(DataService.equippedDeck(player)) },
		{ ai = true, name = opp.Name, deck = table.clone(opp.Deck) },
	}, opponentKey)
end

--- Bắt đầu trận giữa hai người chơi thật.
function DuelService.startPvP(a, b)
	for _, pl in ipairs({ a, b }) do
		local ok, err = canStart(pl)
		if not ok then
			Remotes.Notify:FireClient(pl, err, "error")
			return false
		end
	end
	return newDuel("PvP", {
		{ player = a, name = a.DisplayName, deck = table.clone(DataService.equippedDeck(a)) },
		{ player = b, name = b.DisplayName, deck = table.clone(DataService.equippedDeck(b)) },
	}, nil)
end

-- Chỉ chấp nhận đúng các trường đã biết, đúng kiểu (không tin dữ liệu từ client)
local ALLOWED = {
	Summon = true, Activate = true, SetTrap = true, ChangePosition = true,
	ToBattle = true, Attack = true, ToMain2 = true, EndTurn = true, Surrender = true,
}
local function sanitize(raw)
	if type(raw) ~= "table" or type(raw.type) ~= "string" or not ALLOWED[raw.type] then
		return nil
	end
	local a = { type = raw.type }
	local function int(v)
		if type(v) == "number" and v == v and v % 1 == 0 and v >= 0 and v < 100000 then
			return v
		end
		return nil
	end
	a.uid = int(raw.uid)
	a.slot = int(raw.slot)
	a.target = int(raw.target)
	a.tribute = int(raw.tribute)
	if type(raw.tributes) == "table" then
		a.tributes = {}
		for i = 1, 2 do
			local t = int(raw.tributes[i])
			if t then
				table.insert(a.tributes, t)
			end
		end
	end
	if raw.position == "ATK" or raw.position == "DEF" or raw.position == "SET" then
		a.position = raw.position
	end
	return a
end

local function onAction(player, raw)
	local duel = playerDuel[player]
	if not duel then
		return
	end
	local now = os.clock()
	if lastAction[player] and now - lastAction[player] < MIN_ACTION_GAP then
		return
	end
	lastAction[player] = now
	local action = sanitize(raw)
	if not action then
		return
	end
	local seat = seatOf(duel, player)
	local turnBefore = duel.state.turn
	local ok, err = Engine.apply(duel.state, seat, action)
	if not ok then
		Remotes.Notify:FireClient(player, err, "error")
		return
	end
	afterAction(duel, turnBefore)
end

function DuelService.init(deps)
	Config, CardData, Engine, DuelAI, DataService, Remotes =
		deps.Config, deps.CardData, deps.Engine, deps.DuelAI, deps.DataService, deps.Remotes

	Remotes.DuelAction.OnServerEvent:Connect(onAction)

	Players.PlayerRemoving:Connect(function(player)
		lastAction[player] = nil
		local duel = playerDuel[player]
		if duel and not duel.finished then
			Engine.forfeit(duel.state, seatOf(duel, player), "LEFT")
			broadcast(duel)
			finish(duel)
		end
		playerDuel[player] = nil
	end)

	-- Đồng hồ lượt
	task.spawn(function()
		while true do
			task.wait(1)
			local now = workspace:GetServerTimeNow()
			for duel in pairs(duels) do
				if duel.deadline and now > duel.deadline and not duel.state.winner then
					local p = duel.state.active
					local turnBefore = duel.state.turn
					local seat = duel.seats[p]
					if seat.player then
						Remotes.Notify:FireClient(seat.player, "Hết giờ! Lượt của bạn tự kết thúc.", "error")
					end
					if not Engine.apply(duel.state, p, { type = "EndTurn" }) then
						duel.deadline = nil
					end
					afterAction(duel, turnBefore)
				end
			end
		end
	end)
end

return DuelService
