--!nocheck
--[[
	DataService — lưu/tải hồ sơ người chơi bằng DataStoreService.

	- Tải có thử lại (retry + chờ tăng dần). Nếu vẫn lỗi, người chơi được chơi với hồ sơ tạm
	  và hồ sơ đó KHÔNG được lưu, để không ghi đè mất dữ liệu thật.
	- Tự lưu định kỳ (Config.Data.AutosaveInterval), lưu khi rời game, lưu tất cả khi server tắt.
	- Mọi thay đổi vàng/kinh nghiệm/thẻ chỉ diễn ra ở đây, trên máy chủ.

	Trong Studio: phải bật "Enable Studio Access to API Services" (Game Settings > Security)
	và place phải được publish; nếu không, game chạy ở chế độ không lưu và báo trong Output.
]]

local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local DataService = {}

local Config, CardData, Engine, Remotes
local store = nil
local profiles = {} -- [Player] = { data = {...}, canSave = bool, dirty = bool }
local rng = Random.new()

local function deepCopy(t)
	if type(t) ~= "table" then
		return t
	end
	local c = {}
	for k, v in pairs(t) do
		c[k] = deepCopy(v)
	end
	return c
end

--- Hồ sơ mặc định cho người chơi mới (GDD mục 8).
function DataService.defaultProfile()
	local collection = {}
	for _, id in ipairs(Config.StarterDeck) do
		collection[id] = (collection[id] or 0) + 1
	end
	return {
		Version = Config.Data.SchemaVersion,
		PlayerLevel = 1,
		Experience = 0,
		Gold = Config.Progress.StarterGold,
		Gems = 0,
		CardCollection = collection,
		Decks = { Main = table.clone(Config.StarterDeck) },
		EquippedDeck = "Main",
		QuestProgress = {},
		UnlockedZones = { "OriginVillage" },
		Statistics = { Duels = 0, Wins = 0, Losses = 0, PacksOpened = 0 },
	}
end

--[[
	Phiên bản 2 (deck 40 lá): người chơi cũ có deck 20 lá không còn hợp lệ.
	Bù cho đủ số thẻ của bộ khởi đầu mới (không lấy bớt thẻ nào) và nếu deck đang dùng
	không hợp lệ thì thay bằng bộ khởi đầu 40 lá.
]]
local function migrateDecks(data)
	data.CardCollection = type(data.CardCollection) == "table" and data.CardCollection or {}
	local need = {}
	for _, id in ipairs(Config.StarterDeck) do
		need[id] = (need[id] or 0) + 1
	end
	for id, n in pairs(need) do
		if (data.CardCollection[id] or 0) < n then
			data.CardCollection[id] = n
		end
	end
	data.Decks = type(data.Decks) == "table" and data.Decks or {}
	data.EquippedDeck = type(data.EquippedDeck) == "string" and data.EquippedDeck or "Main"
	local deck = data.Decks[data.EquippedDeck]
	if not Engine.validateDeck(deck, CardData, Config.Duel, data.CardCollection) then
		data.Decks[data.EquippedDeck] = table.clone(Config.StarterDeck)
	end
end

-- Bổ sung các trường còn thiếu khi cấu trúc dữ liệu thay đổi giữa các phiên bản
local function reconcile(data, template)
	for k, v in pairs(template) do
		if data[k] == nil then
			data[k] = deepCopy(v)
		elseif type(v) == "table" and type(data[k]) == "table" and k ~= "Decks" and k ~= "CardCollection" then
			reconcile(data[k], v)
		end
	end
	data.Version = Config.Data.SchemaVersion
	return data
end

local function keyFor(player)
	return "Player_" .. player.UserId
end

local function withRetries(times, fn)
	local lastErr
	for attempt = 1, times do
		local ok, result = pcall(fn)
		if ok then
			return true, result
		end
		lastErr = result
		warn(("[CardLegends] DataStore lỗi (lần %d/%d): %s"):format(attempt, times, tostring(result)))
		if attempt < times then
			task.wait(math.min(2 ^ attempt, 8))
		end
	end
	return false, lastErr
end

local function pushProfile(player)
	local p = profiles[player]
	if not p then
		return
	end
	local d = p.data
	Remotes.ProfileUpdate:FireClient(player, {
		PlayerLevel = d.PlayerLevel,
		Experience = d.Experience,
		ExpToNext = Config.Progress.ExpPerLevel * d.PlayerLevel,
		Gold = d.Gold,
		Gems = d.Gems,
		CardCollection = d.CardCollection,
		Deck = d.Decks[d.EquippedDeck],
		QuestProgress = d.QuestProgress,
		Statistics = d.Statistics,
		Saving = p.canSave,
	})
	local ls = player:FindFirstChild("leaderstats")
	if ls then
		ls.Gold.Value = d.Gold
		ls.Level.Value = d.PlayerLevel
		ls.Wins.Value = d.Statistics.Wins
	end
end
DataService.push = pushProfile

local function makeLeaderstats(player)
	local ls = Instance.new("Folder")
	ls.Name = "leaderstats"
	for _, n in ipairs({ "Level", "Gold", "Wins" }) do
		local v = Instance.new("IntValue")
		v.Name = n
		v.Parent = ls
	end
	ls.Parent = player
end

local function load(player)
	local data, canSave
	if store then
		local ok, result = withRetries(Config.Data.LoadRetries, function()
			return store:GetAsync(keyFor(player))
		end)
		if ok then
			data = result or DataService.defaultProfile()
			canSave = true
		else
			data = DataService.defaultProfile()
			canSave = false
			Remotes.Notify:FireClient(player, "Không tải được dữ liệu. Phiên này sẽ KHÔNG được lưu.", "error")
		end
	else
		data = DataService.defaultProfile()
		canSave = false
	end
	if not player.Parent then
		return -- người chơi đã rời trong lúc tải
	end
	if (tonumber(data.Version) or 0) < 2 then
		migrateDecks(data)
	end
	profiles[player] = { data = reconcile(data, DataService.defaultProfile()), canSave = canSave, dirty = false }
	makeLeaderstats(player)
	pushProfile(player)
end

--- Lưu hồ sơ của một người chơi. Trả về true nếu lưu được.
function DataService.save(player)
	local p = profiles[player]
	if not p or not p.canSave or not store then
		return false
	end
	local snapshot = deepCopy(p.data)
	local ok = withRetries(Config.Data.SaveRetries, function()
		store:UpdateAsync(keyFor(player), function()
			return snapshot
		end)
	end)
	if ok then
		p.dirty = false
	end
	return ok
end

function DataService.get(player)
	local p = profiles[player]
	return p and p.data
end

function DataService.isLoaded(player)
	return profiles[player] ~= nil
end

local function markDirty(player)
	local p = profiles[player]
	if p then
		p.dirty = true
	end
end

function DataService.addGold(player, amount)
	local d = DataService.get(player)
	if not d then
		return
	end
	d.Gold = math.max(0, d.Gold + amount)
	markDirty(player)
end

--- Cộng kinh nghiệm, tự lên cấp. Trả về số cấp vừa lên.
function DataService.addExp(player, amount)
	local d = DataService.get(player)
	if not d then
		return 0
	end
	d.Experience += amount
	local ups = 0
	while d.Experience >= Config.Progress.ExpPerLevel * d.PlayerLevel do
		d.Experience -= Config.Progress.ExpPerLevel * d.PlayerLevel
		d.PlayerLevel += 1
		d.Gold += Config.Progress.LevelUpGold
		ups += 1
	end
	markDirty(player)
	return ups
end

function DataService.addCard(player, cardId)
	local d = DataService.get(player)
	if not d or not CardData.get(cardId) then
		return
	end
	d.CardCollection[cardId] = (d.CardCollection[cardId] or 0) + 1
	markDirty(player)
end

--- Rút ngẫu nhiên một thẻ theo trọng số độ hiếm (Config: CardData.Rarities[*].Weight).
function DataService.rollCard()
	local total = 0
	for _, c in ipairs(CardData.List) do
		total += CardData.Rarities[c.Rarity].Weight
	end
	local r = rng:NextNumber() * total
	for _, c in ipairs(CardData.List) do
		r -= CardData.Rarities[c.Rarity].Weight
		if r <= 0 then
			return c.CardId
		end
	end
	return CardData.List[1].CardId
end

function DataService.equippedDeck(player)
	local d = DataService.get(player)
	return d and d.Decks[d.EquippedDeck]
end

function DataService.setDeck(player, deck)
	local d = DataService.get(player)
	if not d then
		return false, "Dữ liệu chưa tải xong."
	end
	local ok, err = Engine.validateDeck(deck, CardData, Config.Duel, d.CardCollection)
	if not ok then
		return false, err
	end
	local clean = {}
	for i, id in ipairs(deck) do
		clean[i] = id
	end
	d.Decks[d.EquippedDeck] = clean
	markDirty(player)
	pushProfile(player)
	return true
end

function DataService.openPack(player)
	local d = DataService.get(player)
	if not d then
		return false, "Dữ liệu chưa tải xong."
	end
	if d.Gold < Config.Pack.Price then
		return false, "Cần " .. Config.Pack.Price .. " vàng để mở gói."
	end
	d.Gold -= Config.Pack.Price
	local got = {}
	for i = 1, Config.Pack.Size do
		got[i] = DataService.rollCard()
		DataService.addCard(player, got[i])
	end
	d.Statistics.PacksOpened += 1
	markDirty(player)
	pushProfile(player)
	return true, got
end

--[[
	Trao thưởng sau trận. rewards = { Gold, Exp, Cards }.
	Trả về bảng tóm tắt để client hiển thị.
]]
function DataService.grantDuelResult(player, won, rewards)
	local d = DataService.get(player)
	if not d then
		return nil
	end
	d.Statistics.Duels += 1
	if won then
		d.Statistics.Wins += 1
	else
		d.Statistics.Losses += 1
	end
	DataService.addGold(player, rewards.Gold)
	local ups = DataService.addExp(player, rewards.Exp)
	local cards = {}
	for i = 1, rewards.Cards or 0 do
		cards[i] = DataService.rollCard()
		DataService.addCard(player, cards[i])
	end
	pushProfile(player)
	return { Gold = rewards.Gold, Exp = rewards.Exp, Cards = cards, LevelUps = ups, Level = d.PlayerLevel }
end

function DataService.init(deps)
	Config, CardData, Engine, Remotes = deps.Config, deps.CardData, deps.Engine, deps.Remotes

	local ok, result = pcall(function()
		return DataStoreService:GetDataStore(Config.Data.StoreName)
	end)
	if ok then
		store = result
		-- Studio chưa bật API Services thì GetAsync báo lỗi ngay: thử 1 lần để khỏi chờ retry lâu
		if RunService:IsStudio() then
			local probeOk, probeErr = pcall(function()
				return store:GetAsync("__probe")
			end)
			if not probeOk then
				store = nil
				warn("[CardLegends] DataStore chưa dùng được trong Studio (" .. tostring(probeErr) .. ").")
				warn("[CardLegends] Publish place và bật Game Settings > Security > Enable Studio Access to API Services để lưu.")
			end
		end
	else
		warn("[CardLegends] DataStore không dùng được (" .. tostring(result) .. "). Chạy ở chế độ KHÔNG LƯU.")
		if RunService:IsStudio() then
			warn("[CardLegends] Bật Game Settings > Security > Enable Studio Access to API Services để lưu trong Studio.")
		end
	end

	Players.PlayerAdded:Connect(function(player)
		load(player)
	end)
	for _, player in ipairs(Players:GetPlayers()) do
		task.spawn(load, player)
	end

	Players.PlayerRemoving:Connect(function(player)
		DataService.save(player)
		profiles[player] = nil
	end)

	-- Tự lưu định kỳ
	task.spawn(function()
		while true do
			task.wait(Config.Data.AutosaveInterval)
			for player, p in pairs(profiles) do
				if p.dirty then
					task.spawn(DataService.save, player)
				end
			end
		end
	end)

	-- Server tắt: lưu tất cả song song rồi mới cho tắt
	game:BindToClose(function()
		local pending = 0
		for player in pairs(profiles) do
			pending += 1
			task.spawn(function()
				DataService.save(player)
				pending -= 1
			end)
		end
		local t = os.clock()
		while pending > 0 and os.clock() - t < 25 do
			task.wait(0.1)
		end
	end)
end

return DataService
