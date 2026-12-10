--!nocheck
--[[
	CardData — 10 thẻ bài gốc của bản chơi thử Card Legends (Alpha 0.1).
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
		Description = "Cần hiến tế 1 quái vật để triệu hồi. Khi tiêu diệt quái vật đối thủ trong chiến đấu: gây 500 sát thương cho đối thủ.",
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
