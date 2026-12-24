--!nocheck
--[[
	CardData — 45 thẻ bài gốc của Card Legends.
	Mọi thẻ, tên và hiệu ứng ở đây là nội dung tự sáng tác.

	Mỗi thẻ có đúng các thuộc tính trong GDD mục 6.4:
	CardId, Name, Description, Type, Rarity, Element, ATK, DEF, Level, ArtworkId, EffectId
	EffectValue là con số của hiệu ứng (để chỉnh cân bằng mà không sửa code).

	Module này không require gì cả, nên chạy được cả trong Roblox lẫn trong Lune (kiểm thử).
]]

local CardData = {}

CardData.Types = { Monster = "Monster", Spell = "Spell", Trap = "Trap", Equipment = "Equipment" }

CardData.Rarities = {
	Common = { Name = "Phổ biến", Color = { 190, 190, 190 }, Weight = 60 },
	Rare = { Name = "Hiếm", Color = { 80, 160, 255 }, Weight = 28 },
	Epic = { Name = "Sử thi", Color = { 180, 90, 255 }, Weight = 10 },
	Legendary = { Name = "Huyền thoại", Color = { 255, 185, 40 }, Weight = 2 },
}

CardData.Elements = {
	Fire = { Name = "Hỏa", Icon = "🔥", Color = { 230, 90, 50 } },
	Water = { Name = "Thủy", Icon = "💧", Color = { 60, 140, 230 } },
	Earth = { Name = "Thổ", Icon = "🏔", Color = { 140, 110, 70 } },
	Wind = { Name = "Phong", Icon = "🌪", Color = { 90, 200, 150 } },
	Light = { Name = "Quang", Icon = "✨", Color = { 240, 220, 120 } },
	Dark = { Name = "Ám", Icon = "🌑", Color = { 110, 70, 150 } },
	Neutral = { Name = "Vô hệ", Icon = "◆", Color = { 150, 150, 165 } },
}

CardData.TypeNames = { Monster = "Quái vật", Spell = "Phép", Trap = "Bẫy", Equipment = "Trang bị" }

local list = {
	{
		CardId = "C001", Name = "Tiểu Hỏa Linh", Type = "Monster", Rarity = "Common", Element = "Fire",
		ATK = 1200, DEF = 600, Level = 2, ArtworkId = "", EffectId = nil,
		Description = "Đốm lửa tinh nghịch sinh ra từ mảnh Tinh Thạch Hỏa vỡ vụn.",
	},
	{
		CardId = "C002", Name = "Rùa Đá Rêu", Type = "Monster", Rarity = "Common", Element = "Earth",
		ATK = 500, DEF = 1800, Level = 3, ArtworkId = "", EffectId = nil,
		Description = "Mai đá phủ rêu trăm năm. Hợp để đứng thế Thủ chặn đòn.",
	},
	{
		CardId = "C003", Name = "Sói Gió Lốc", Type = "Monster", Rarity = "Rare", Element = "Wind",
		ATK = 1600, DEF = 1000, Level = 4, ArtworkId = "", EffectId = nil,
		Description = "Chạy nhanh hơn cả tiếng hú của chính nó.",
	},
	{
		CardId = "C004", Name = "Thủy Linh Sứ", Type = "Monster", Rarity = "Rare", Element = "Water",
		ATK = 1400, DEF = 1400, Level = 4, ArtworkId = "", EffectId = "HEAL_ON_SUMMON", EffectValue = 500,
		Description = "Khi được triệu hồi: bạn hồi 500 LP.",
	},
	{
		CardId = "C005", Name = "Hiệp Sĩ Bình Minh", Type = "Monster", Rarity = "Epic", Element = "Light",
		ATK = 1800, DEF = 1200, Level = 4, ArtworkId = "", EffectId = nil,
		Description = "Thanh kiếm của anh sáng lên mỗi khi mặt trời mọc.",
	},
	{
		CardId = "C006", Name = "Long Vương Hắc Diệm", Type = "Monster", Rarity = "Legendary", Element = "Dark",
		ATK = 2600, DEF = 2000, Level = 6, ArtworkId = "", EffectId = "BURN_ON_BATTLE_KILL", EffectValue = 500,
		Description = "Cần hiến tế 1. Khi tiêu diệt quái vật đối thủ trong chiến đấu: gây 500 sát thương cho đối thủ.",
	},
	{
		CardId = "C007", Name = "Mảnh Tinh Thạch", Type = "Spell", Rarity = "Rare", Element = "Neutral",
		ATK = 0, DEF = 0, Level = 0, ArtworkId = "", EffectId = "DRAW", EffectValue = 2,
		Description = "Rút 2 lá bài.",
	},
	{
		CardId = "C008", Name = "Lôi Phạt", Type = "Spell", Rarity = "Epic", Element = "Light",
		ATK = 0, DEF = 0, Level = 0, ArtworkId = "", EffectId = "DESTROY_TARGET_MAX_ATK", EffectValue = 1800,
		Description = "Chọn 1 quái vật của đối thủ có ATK từ 1800 trở xuống: tiêu diệt nó.",
	},
	{
		CardId = "C009", Name = "Lưới Gai", Type = "Trap", Rarity = "Common", Element = "Earth",
		ATK = 0, DEF = 0, Level = 0, ArtworkId = "", EffectId = "NEGATE_ATTACK_END_BATTLE",
		Description = "Úp xuống sân. Từ lượt sau, khi đối thủ tấn công: tự bật lên, chặn đòn đó và kết thúc Pha Chiến Đấu của đối thủ.",
	},
	{
		CardId = "C010", Name = "Kiếm Tinh Thạch", Type = "Equipment", Rarity = "Rare", Element = "Neutral",
		ATK = 0, DEF = 0, Level = 0, ArtworkId = "", EffectId = "EQUIP_ATK", EffectValue = 700,
		Description = "Chọn 1 quái vật của bạn: nó được +700 ATK cho đến khi rời sân.",
	},
	-- ===== Thẻ mở rộng (bản đấu bài đầy đủ) =====
	-- Base = model 3D dùng lại (ReplicatedStorage.CardLegendsModels[Base]), Tint = màu nhuộm model.
	-- Quái vật thường cấp 1-4
	{
		CardId = "C011", Name = "Chim Lửa Non", Type = "Monster", Rarity = "Common", Element = "Fire",
		ATK = 1300, DEF = 700, Level = 3, Base = "C001", Tint = { 255, 150, 60 },
		Description = "Lông vũ vẫn còn tàn than đỏ, bay tới đâu cỏ cháy tới đó.",
	},
	{
		CardId = "C012", Name = "Pháp Sư Tro Tàn", Type = "Monster", Rarity = "Rare", Element = "Fire",
		ATK = 1500, DEF = 1200, Level = 4, Base = "C004", Tint = { 255, 90, 60 }, EffectId = "BURN_ON_SUMMON", EffectValue = 500,
		Description = "Khi được triệu hồi: gây 500 sát thương cho đối thủ.",
	},
	{
		CardId = "C013", Name = "Sói Băng Bạc", Type = "Monster", Rarity = "Common", Element = "Water",
		ATK = 1800, DEF = 1000, Level = 4, Base = "C003", Tint = { 150, 220, 255 },
		Description = "Tiếng hú của nó làm mặt hồ đóng băng trong một đêm.",
	},
	{
		CardId = "C014", Name = "Rùa Thép Trấn Thành", Type = "Monster", Rarity = "Common", Element = "Earth",
		ATK = 600, DEF = 2100, Level = 4, Base = "C002", Tint = { 170, 180, 195 },
		Description = "Mai thép khắc bùa trấn, đứng yên như núi trước cổng thành.",
	},
	{
		CardId = "C015", Name = "Bóng Ma Giếng Cổ", Type = "Monster", Rarity = "Rare", Element = "Dark",
		ATK = 1300, DEF = 600, Level = 3, Base = "C004", Tint = { 170, 110, 255 }, EffectId = "DIRECT_ATTACK",
		Description = "Đánh thẳng: có thể tấn công trực tiếp vào LP đối thủ dù đối thủ có quái vật.",
	},
	{
		CardId = "C016", Name = "Bù Nhìn Canh Ruộng", Type = "Monster", Rarity = "Rare", Element = "Earth",
		ATK = 400, DEF = 1600, Level = 2, Base = "C005", Tint = { 220, 190, 110 }, EffectId = "FLIP_DESTROY",
		Description = "LẬT: khi lá này được lật ngửa, tiêu diệt quái vật có ATK cao nhất của đối thủ.",
	},
	{
		CardId = "C017", Name = "Thợ Rèn Bánh Răng", Type = "Monster", Rarity = "Rare", Element = "Neutral",
		ATK = 1400, DEF = 1400, Level = 4, Base = "C005", Tint = { 190, 200, 215 }, EffectId = "DESTROY_ST_ON_SUMMON", EffectValue = 1,
		Description = "Khi được triệu hồi: tiêu diệt 1 lá Phép/Bẫy trên sân đối thủ.",
	},
	{
		CardId = "C018", Name = "Đom Đóm Báo Mộng", Type = "Monster", Rarity = "Common", Element = "Light",
		ATK = 300, DEF = 300, Level = 1, Base = "C001", Tint = { 230, 255, 120 }, EffectId = "DRAW_ON_BATTLE_DEATH", EffectValue = 1,
		Description = "Khi bị tiêu diệt trong chiến đấu: bạn rút 1 lá.",
	},
	{
		CardId = "C019", Name = "Võ Sĩ Đầu Trâu", Type = "Monster", Rarity = "Common", Element = "Earth",
		ATK = 1900, DEF = 600, Level = 4, Base = "C005", Tint = { 190, 120, 70 },
		Description = "Lao lên trước, nghĩ sau.",
	},
	{
		CardId = "C020", Name = "Mèo Đen Đêm Rằm", Type = "Monster", Rarity = "Common", Element = "Dark",
		ATK = 800, DEF = 500, Level = 2, Base = "C003", Tint = { 120, 80, 170 }, EffectId = "BURN_ON_BATTLE_DEATH", EffectValue = 600,
		Description = "Khi bị tiêu diệt trong chiến đấu: gây 600 sát thương cho đối thủ.",
	},
	{
		CardId = "C021", Name = "Lính Máy Song Kích", Type = "Monster", Rarity = "Rare", Element = "Neutral",
		ATK = 1000, DEF = 1000, Level = 3, Base = "C005", Tint = { 130, 170, 230 }, EffectId = "DOUBLE_ATTACK",
		Description = "Song kích: có thể tấn công 2 lần mỗi Pha Chiến Đấu.",
	},
	{
		CardId = "C022", Name = "Thầy Lang Núi", Type = "Monster", Rarity = "Rare", Element = "Earth",
		ATK = 1200, DEF = 1800, Level = 4, Base = "C004", Tint = { 140, 220, 120 }, EffectId = "RECOVER_ON_SUMMON",
		Description = "Khi được triệu hồi: lấy quái vật có ATK cao nhất trong Mộ của bạn lên tay.",
	},
	{
		CardId = "C023", Name = "Ninja Bóng Tre", Type = "Monster", Rarity = "Epic", Element = "Wind",
		ATK = 1600, DEF = 900, Level = 4, Base = "C005", Tint = { 60, 120, 80 }, EffectId = "DIRECT_ATTACK",
		Description = "Đánh thẳng: có thể tấn công trực tiếp vào LP đối thủ dù đối thủ có quái vật.",
	},
	{
		CardId = "C024", Name = "Kiếm Khách Lang Thang", Type = "Monster", Rarity = "Rare", Element = "Wind",
		ATK = 1700, DEF = 1200, Level = 4, Base = "C005", Tint = { 110, 230, 200 }, EffectId = "PIERCE",
		Description = "Xuyên giáp: đánh quái vật thế Thủ có DEF thấp hơn ATK của lá này thì đối thủ vẫn mất phần chênh lệch.",
	},
	{
		CardId = "C025", Name = "Nai Rừng Phát Sáng", Type = "Monster", Rarity = "Rare", Element = "Light",
		ATK = 1100, DEF = 1300, Level = 3, Base = "C003", Tint = { 255, 230, 140 }, EffectId = "DRAW_ON_SUMMON", EffectValue = 1,
		Description = "Khi được triệu hồi: bạn rút 1 lá.",
	},
	-- Cấp 5-6: hiến tế 1
	{
		CardId = "C026", Name = "Kỳ Lân Lửa", Type = "Monster", Rarity = "Epic", Element = "Fire",
		ATK = 2300, DEF = 1500, Level = 5, Base = "C003", Tint = { 255, 110, 40 }, EffectId = "BURN_ON_SUMMON", EffectValue = 500,
		Description = "Cần hiến tế 1. Khi được triệu hồi: gây 500 sát thương cho đối thủ.",
	},
	{
		CardId = "C027", Name = "Tướng Quân Giáp Vàng", Type = "Monster", Rarity = "Epic", Element = "Light",
		ATK = 2400, DEF = 2000, Level = 6, Base = "C005", Tint = { 255, 210, 90 }, EffectId = "PIERCE",
		Description = "Cần hiến tế 1. Xuyên giáp.",
	},
	{
		CardId = "C028", Name = "Cá Sấu Đầm Lầy", Type = "Monster", Rarity = "Epic", Element = "Water",
		ATK = 2100, DEF = 1800, Level = 5, Base = "C006", Tint = { 90, 170, 130 }, EffectId = "DESTROY_MONSTER_ON_SUMMON", EffectValue = 1500,
		Description = "Cần hiến tế 1. Khi được triệu hồi: tiêu diệt quái vật mạnh nhất của đối thủ có ATK từ 1500 trở xuống.",
	},
	{
		CardId = "C029", Name = "Phù Thủy Rừng Già", Type = "Monster", Rarity = "Epic", Element = "Wind",
		ATK = 2200, DEF = 2100, Level = 6, Base = "C004", Tint = { 120, 255, 150 }, EffectId = "DRAW_ON_SUMMON", EffectValue = 1,
		Description = "Cần hiến tế 1. Khi được triệu hồi: bạn rút 1 lá.",
	},
	{
		CardId = "C030", Name = "Người Khổng Lồ Đá", Type = "Monster", Rarity = "Rare", Element = "Earth",
		ATK = 2500, DEF = 1200, Level = 6, Base = "C002", Tint = { 160, 140, 120 },
		Description = "Cần hiến tế 1. Được tạc từ cả một quả đồi.",
	},
	{
		CardId = "C031", Name = "Quạ Thần Bóng Tối", Type = "Monster", Rarity = "Epic", Element = "Dark",
		ATK = 2000, DEF = 1000, Level = 5, Base = "C006", Tint = { 110, 60, 160 }, EffectId = "BURN_ON_BATTLE_DEATH", EffectValue = 800,
		Description = "Cần hiến tế 1. Khi bị tiêu diệt trong chiến đấu: gây 800 sát thương cho đối thủ.",
	},
	-- Cấp 7-8: hiến tế 2
	{
		CardId = "C032", Name = "Thanh Long Biển Sâu", Type = "Monster", Rarity = "Legendary", Element = "Water",
		ATK = 2900, DEF = 2800, Level = 8, Base = "C006", Tint = { 70, 160, 255 }, EffectId = "DESTROY_MONSTER_ON_SUMMON",
		Description = "Cần hiến tế 2. Khi được triệu hồi: tiêu diệt quái vật có ATK cao nhất của đối thủ.",
	},
	{
		CardId = "C033", Name = "Đại Thụ Cổ Thần", Type = "Monster", Rarity = "Legendary", Element = "Wind",
		ATK = 2600, DEF = 3000, Level = 7, Base = "C002", Tint = { 120, 230, 110 }, EffectId = "HEAL_ON_SUMMON", EffectValue = 2000,
		Description = "Cần hiến tế 2. Khi được triệu hồi: bạn hồi 2000 LP.",
	},
	{
		CardId = "C034", Name = "Thánh Long Bình Minh", Type = "Monster", Rarity = "Legendary", Element = "Light",
		ATK = 3000, DEF = 2500, Level = 8, Base = "C006", Tint = { 255, 240, 190 }, EffectId = "DESTROY_ALL_ST_ON_SUMMON",
		Description = "Cần hiến tế 2. Khi được triệu hồi: tiêu diệt toàn bộ Phép/Bẫy trên sân đối thủ.",
	},
	-- Phép
	{
		CardId = "C035", Name = "Mưa Sao Băng", Type = "Spell", Rarity = "Common", Element = "Fire",
		ATK = 0, DEF = 0, Level = 0, Base = "C007", Tint = { 255, 130, 60 }, EffectId = "BURN", EffectValue = 800,
		Description = "Gây 800 sát thương cho đối thủ.",
	},
	{
		CardId = "C036", Name = "Suối Hồi Sinh", Type = "Spell", Rarity = "Common", Element = "Water",
		ATK = 0, DEF = 0, Level = 0, Base = "C007", Tint = { 90, 200, 255 }, EffectId = "HEAL", EffectValue = 1500,
		Description = "Bạn hồi 1500 LP.",
	},
	{
		CardId = "C037", Name = "Đại Hồng Thủy", Type = "Spell", Rarity = "Legendary", Element = "Water",
		ATK = 0, DEF = 0, Level = 0, Base = "C007", Tint = { 40, 120, 255 }, EffectId = "DESTROY_ALL_MONSTERS", Limit = 1,
		Description = "Tiêu diệt toàn bộ quái vật trên sân (cả hai bên). Chỉ được 1 bản trong deck.",
	},
	{
		CardId = "C038", Name = "Gió Lốc Quét Sân", Type = "Spell", Rarity = "Rare", Element = "Wind",
		ATK = 0, DEF = 0, Level = 0, Base = "C007", Tint = { 120, 255, 200 }, EffectId = "DESTROY_TARGET_ST",
		Description = "Chọn 1 lá Phép/Bẫy trên sân đối thủ: tiêu diệt nó.",
	},
	{
		CardId = "C039", Name = "Gọi Hồn Anh Linh", Type = "Spell", Rarity = "Epic", Element = "Dark",
		ATK = 0, DEF = 0, Level = 0, Base = "C007", Tint = { 170, 90, 255 }, EffectId = "REVIVE_BEST", Limit = 1,
		Description = "Triệu hồi đặc biệt quái vật có ATK cao nhất trong Mộ của bạn ở thế Công. Chỉ được 1 bản trong deck.",
	},
	{
		CardId = "C040", Name = "Tiếng Trống Trận", Type = "Spell", Rarity = "Epic", Element = "Fire",
		ATK = 0, DEF = 0, Level = 0, Base = "C008", Tint = { 255, 170, 80 }, EffectId = "AURA_ATK", EffectValue = 300, Continuous = true,
		Description = "DUY TRÌ: nằm lại trên sân. Mọi quái vật thế ngửa của bạn +300 ATK.",
	},
	{
		CardId = "C041", Name = "Giáp Linh Quy", Type = "Equipment", Rarity = "Rare", Element = "Water",
		ATK = 0, DEF = 0, Level = 0, Base = "C010", Tint = { 120, 200, 255 }, EffectId = "EQUIP_ATK_DEF", EffectValue = 300, EffectValue2 = 800,
		Description = "Chọn 1 quái vật của bạn: nó được +300 ATK và +800 DEF cho đến khi rời sân.",
	},
	-- Bẫy
	{
		CardId = "C042", Name = "Hố Chông Tre", Type = "Trap", Rarity = "Rare", Element = "Earth",
		ATK = 0, DEF = 0, Level = 0, Base = "C009", Tint = { 170, 210, 90 }, EffectId = "TRAP_DESTROY_SUMMONED", EffectValue = 1500,
		Description = "Úp xuống sân. Từ lượt sau, khi đối thủ triệu hồi quái vật có ATK từ 1500 trở lên: tự bật, tiêu diệt quái vật đó.",
	},
	{
		CardId = "C043", Name = "Lưới Thép Phản Kích", Type = "Trap", Rarity = "Epic", Element = "Neutral",
		ATK = 0, DEF = 0, Level = 0, Base = "C009", Tint = { 200, 210, 230 }, EffectId = "TRAP_DESTROY_ATTACKER",
		Description = "Úp xuống sân. Từ lượt sau, khi quái vật đối thủ tấn công: tự bật, tiêu diệt quái vật đang tấn công.",
	},
	{
		CardId = "C044", Name = "Gương Hồ Hoàn Trả", Type = "Trap", Rarity = "Epic", Element = "Water",
		ATK = 0, DEF = 0, Level = 0, Base = "C009", Tint = { 120, 220, 255 }, EffectId = "TRAP_REFLECT_HALF",
		Description = "Úp xuống sân. Từ lượt sau, khi quái vật đối thủ tấn công: tự bật, chặn đòn đó và gây cho đối thủ sát thương bằng một nửa ATK của nó.",
	},
	{
		CardId = "C045", Name = "Núi Lửa Phun Trào", Type = "Trap", Rarity = "Rare", Element = "Fire",
		ATK = 0, DEF = 0, Level = 0, Base = "C009", Tint = { 255, 90, 40 }, EffectId = "TRAP_BURN_ON_ATTACK", EffectValue = 1000,
		Description = "Úp xuống sân. Từ lượt sau, khi quái vật đối thủ tấn công: tự bật, gây 1000 sát thương cho đối thủ (đòn tấn công vẫn tiếp tục).",
	},
}

CardData.List = list
CardData.ById = {}
for _, card in ipairs(list) do
	CardData.ById[card.CardId] = card
end

--- Trả về định nghĩa thẻ theo CardId, hoặc nil nếu không tồn tại.
function CardData.get(cardId)
	return CardData.ById[cardId]
end

return CardData
