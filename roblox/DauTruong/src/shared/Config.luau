--[[
	Config: mọi con số chung của trận đấu (máu, tốc độ, thời gian vòng, bot...).
	Chỉnh ở đây để cân bằng game, không cần sửa code khác.
]]

local Config = {
	MAX_HP = 200, -- máu tối đa của mọi nhân vật
	WALK_SPEED = 18, -- tốc độ chạy gốc
	JUMP_HEIGHT = 7.2,

	ROUND_TIME = 180, -- giây mỗi vòng đấu
	INTERMISSION = 12, -- giây nghỉ giữa hai vòng (không mất máu)
	RESPAWN_TIME = 4, -- giây chờ hồi sinh
	SPAWN_SHIELD = 2.5, -- giây khiên bất tử sau khi hồi sinh
	KILL_CREDIT_TIME = 10, -- trong vòng bao nhiêu giây sau đòn cuối thì được tính hạ gục

	-- Đánh thường (chuột trái / nút ĐÁNH), combo 3 nhát
	BASIC = {
		damage = { 8, 9, 14 },
		interval = 0.38, -- giây giữa hai nhát
		comboReset = 1.0, -- quá lâu không đánh thì combo về nhát 1
		range = 7.5,
		coneDeg = 80, -- góc quạt phía trước
		knock = 38, -- lực hất của nhát thứ 3
	},

	BLOCK_DAMAGE_MULT = 0.35, -- đang đỡ (F) chỉ nhận 35% sát thương
	BLOCK_SPEED_MULT = 0.45,
	MARK_DAMAGE_MULT = 1.2, -- bị Quét Trinh Sát đánh dấu nhận thêm 20%
	RALLY_DAMAGE_MULT = 1.3, -- Huyết Kỳ Hiệu Lệnh: +30% sát thương
	RALLY_SPEED_MULT = 1.2,
	STEALTH_DAMAGE_MULT = 1.5, -- đòn đầu tiên khi đang ẩn thân
	STEALTH_SPEED_MULT = 1.3,
	SLOW_MULT = 0.55,

	-- Bot luyện tập: tự thêm bot cho đủ người, bot đánh yếu hơn người thật
	BOTS_ENABLED = true,
	FILL_TO = 4, -- tổng số đấu thủ (người + bot) muốn có trong trận
	MAX_BOTS = 3,
	BOT_DAMAGE_MULT = 0.7,
	BOT_THINK = 0.2, -- giây giữa hai lần bot suy nghĩ
	BOT_SKILL_CHANCE = 0.22, -- xác suất dùng chiêu mỗi lần suy nghĩ khi đủ tầm

	ARENA_RADIUS = 80,
}

return Config
