--!nocheck
--[[
	Config — mọi con số gameplay của bản chơi thử nằm ở đây (dữ liệu, không viết cứng trong code).
	Chỉnh số ở file này rồi chạy lại là đủ, không cần sửa logic.
]]

local Config = {}

-- Luật đấu bài
Config.Duel = {
	StartingLP = 8000, -- GDD 4.2
	DeckSize = 40, -- số lá tối thiểu của deck (bản đấu bài đầy đủ)
	DeckMax = 60, -- tối đa 60 lá
	MaxCopies = 3, -- tối đa 3 bản của một thẻ (thẻ có Limit thì theo Limit)
	StartingHand = 5,
	MonsterSlots = 5,
	SpellSlots = 5,
	HandLimit = 6, -- cuối lượt bỏ bớt bài thừa xuống mộ
	TributeLevel = 5, -- quái vật cấp >= 5 cần hiến tế 1 quái vật
	Tribute2Level = 7, -- quái vật cấp >= 7 cần hiến tế 2 quái vật
	TurnTimeLimit = 120, -- giây mỗi lượt cho người chơi; hết giờ tự kết thúc lượt
	AIActionDelay = 1.5, -- giây giữa mỗi thao tác của máy (để người chơi kịp nhìn)
}

--- Số vật tế cần để triệu hồi thường một quái vật cấp level.
function Config.tributesFor(level)
	if level >= Config.Duel.Tribute2Level then
		return 2
	elseif level >= Config.Duel.TributeLevel then
		return 1
	end
	return 0
end

-- Bộ bài khởi đầu 40 lá (người chơi mới nhận đúng bộ này; người chơi cũ được bù cho đủ)
Config.StarterDeck = {
	"C001", "C001", "C002", "C002", "C003", "C003", "C003", "C004", "C004", "C005",
	"C005", "C013", "C013", "C014", "C019", "C019", "C012", "C012", "C024", "C024",
	"C016", "C006", "C026", "C033", "C007", "C007", "C008", "C010", "C035", "C035",
	"C036", "C038", "C040", "C009", "C009", "C042", "C042", "C043", "C045", "C045",
}

-- Đối thủ máy
Config.Opponents = {
	Tutorial = {
		Name = "Trưởng Làng Lam",
		Deck = {
			"C001", "C001", "C001", "C002", "C002", "C002", "C003", "C003", "C003", "C004",
			"C004", "C004", "C011", "C011", "C011", "C013", "C013", "C014", "C014", "C018",
			"C018", "C019", "C019", "C025", "C025", "C020", "C020", "C007", "C007", "C035",
			"C035", "C035", "C036", "C036", "C036", "C009", "C009", "C009", "C045", "C045",
		},
		Rewards = { Win = { Gold = 60, Exp = 40, Cards = 0 }, Loss = { Gold = 15, Exp = 15, Cards = 0 } },
	},
	Arena = {
		Name = "Đấu Sĩ Kha",
		Deck = {
			"C003", "C003", "C005", "C005", "C012", "C012", "C013", "C013", "C015", "C015",
			"C017", "C019", "C019", "C021", "C021", "C023", "C023", "C024", "C024", "C016",
			"C026", "C027", "C027", "C028", "C031", "C006", "C032", "C034", "C008", "C037",
			"C039", "C038", "C010", "C040", "C007", "C043", "C043", "C044", "C044", "C042",
		},
		Rewards = { Win = { Gold = 120, Exp = 70, Cards = 1 }, Loss = { Gold = 25, Exp = 20, Cards = 0 } },
	},
}

Config.PvPRewards = { Win = { Gold = 80, Exp = 50, Cards = 1 }, Loss = { Gold = 20, Exp = 20, Cards = 0 } }

-- Tiến trình người chơi
Config.Progress = {
	StarterGold = 200,
	ExpPerLevel = 100, -- cần ExpPerLevel * cấp hiện tại để lên cấp tiếp theo
	LevelUpGold = 50, -- thưởng vàng mỗi lần lên cấp
}

-- Gói thẻ (mua bằng vàng kiếm được trong game; không bán bằng tiền thật)
Config.Pack = {
	Price = 100,
	Size = 5,
}

-- Nhiệm vụ đầu tiên của Trưởng Làng
Config.Quests = {
	FirstWin = { Title = "Chiến thắng đầu tiên", Goal = "Thắng 1 trận tại Đấu Trường", RewardGold = 200, RewardExp = 50 },
}

-- Lưu dữ liệu
Config.Data = {
	StoreName = "CardLegends_Profiles_v1",
	AutosaveInterval = 60, -- giây
	LoadRetries = 4,
	SaveRetries = 3,
	SchemaVersion = 2, -- 2: deck 40 lá, 45 thẻ
}

return Config
