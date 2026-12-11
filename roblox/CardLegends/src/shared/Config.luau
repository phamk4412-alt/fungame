--!nocheck
--[[
	Config — mọi con số gameplay của bản chơi thử nằm ở đây (dữ liệu, không viết cứng trong code).
	Chỉnh số ở file này rồi chạy lại là đủ, không cần sửa logic.
]]

local Config = {}

-- Luật đấu bài
Config.Duel = {
	StartingLP = 8000, -- GDD 4.2
	DeckSize = 20, -- GDD mục 12: deck 20 lá trong prototype
	MaxCopies = 3, -- tối đa 3 bản của một thẻ trong deck
	StartingHand = 5,
	MonsterSlots = 3,
	SpellSlots = 3,
	HandLimit = 7, -- cuối lượt bỏ bớt bài thừa xuống mộ
	TributeLevel = 5, -- quái vật cấp >= 5 cần hiến tế 1 quái vật
	TurnTimeLimit = 90, -- giây mỗi lượt cho người chơi; hết giờ tự kết thúc lượt
	AIActionDelay = 1.5, -- giây giữa mỗi thao tác của máy (để người chơi kịp nhìn)
}

-- Bộ bài khởi đầu 20 lá (mỗi người chơi mới nhận đúng bộ này)
Config.StarterDeck = {
	"C001", "C001", "C001",
	"C002", "C002", "C002",
	"C003", "C003", "C003",
	"C004", "C004",
	"C005", "C005",
	"C006",
	"C007", "C007",
	"C008",
	"C009", "C009",
	"C010",
}

-- Đối thủ máy
Config.Opponents = {
	Tutorial = {
		Name = "Trưởng Làng Lam",
		Deck = {
			"C001", "C001", "C001", "C002", "C002", "C002", "C003", "C003", "C003", "C004",
			"C004", "C004", "C005", "C005", "C007", "C007", "C009", "C009", "C009", "C010",
		},
		Rewards = { Win = { Gold = 60, Exp = 40, Cards = 0 }, Loss = { Gold = 15, Exp = 15, Cards = 0 } },
	},
	Arena = {
		Name = "Đấu Sĩ Kha",
		Deck = {
			"C001", "C001", "C002", "C002", "C003", "C003", "C003", "C004", "C004", "C005",
			"C005", "C005", "C006", "C007", "C007", "C008", "C009", "C009", "C010", "C001",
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
	Size = 3,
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
	SchemaVersion = 1,
}

return Config
