--[[
	HeroData: 6 nhân vật của biệt đội, mỗi người 3 chiêu.
	Trên Roblox phím W dùng để chạy, nên chiêu thứ hai đổi sang phím E (Q / E / R).

	Mỗi chiêu:
	  key, name, desc  — hiện trên giao diện
	  cd               — hồi chiêu (giây)
	  ai               — bot dùng chiêu khi mục tiêu trong khoảng cách này
	  các số còn lại   — sát thương (dmg), bán kính (r), tầm (range), thời gian (t)... đọc trong server/Skills.luau
]]

local HeroData = {}

HeroData.list = {
	{
		id = "khenh",
		name = "P.D.Khénh",
		role = "Chỉ huy",
		color = Color3.fromRGB(255, 42, 58),
		weapon = "sword",
		skills = {
			{ key = "Q", name = "Huyết Kỳ Hiệu Lệnh", desc = "Trận đồ huyết kỳ bừng sáng: gây sát thương quanh mình, hồi máu và tăng 30% sát thương, 20% tốc độ.",
				cd = 11, ai = 12, dmg = 16, r = 13, heal = 25, t = 6 },
			{ key = "E", name = "Trảm Nguyệt", desc = "Nhát chém trăng lưỡi liềm bay thẳng, xuyên qua mọi kẻ địch trên đường.",
				cd = 6, ai = 50, dmg = 34, range = 65, speed = 95, width = 3.5 },
			{ key = "R", name = "Quân Lệnh Tuyệt Đối", desc = "Huy hiệu biệt đội hiện giữa trời, sấm đỏ giáng xuống rồi cột sáng phán quyết làm choáng.",
				cd = 24, ai = 35, range = 40, r = 11, bolt = 18, boltR = 6, dmg = 48, stun = 1.1 },
		},
	},
	{
		id = "hoang",
		name = "Hoàng",
		role = "Đột kích",
		color = Color3.fromRGB(255, 106, 26),
		weapon = "fists",
		skills = {
			{ key = "Q", name = "Xung Kích", desc = "Lao thẳng về phía trước để lại tàn ảnh lửa, húc nổ và hất văng kẻ đầu tiên trúng.",
				cd = 7, ai = 24, dmg = 30, dist = 26, t = 0.32, knock = 65 },
			{ key = "E", name = "Chấn Địa", desc = "Bật cao rồi giáng xuống điểm ngắm, mặt đất nứt toác, choáng mọi kẻ xung quanh.",
				cd = 9, ai = 22, range = 24, dmg = 34, r = 13, stun = 0.9, t = 0.65 },
			{ key = "R", name = "Hỏa Long Quyển", desc = "Gọi lốc xoáy lửa hút kẻ địch vào giữa, thiêu liên tục rồi bùng nổ.",
				cd = 26, ai = 28, range = 32, r = 15, t = 3.2, tick = 9, dmg = 30 },
		},
	},
	{
		id = "nam",
		name = "N.Q.Nam",
		role = "Chiến đấu · Trinh sát",
		color = Color3.fromRGB(255, 48, 72),
		weapon = "daggers",
		skills = {
			{ key = "Q", name = "Ảnh Bộ", desc = "Tan vào khói, hiện ra sau lưng kẻ địch gần nhất phía trước và chém chữ thập.",
				cd = 8, ai = 34, range = 36, dmg = 30, blink = 20 },
			{ key = "E", name = "Liên Hoàn Trảm", desc = "Lướt tới chém sáu nhát liên tiếp vào mọi kẻ trên đường.",
				cd = 8, ai = 18, dist = 22, t = 0.45, hits = 6, dmg = 7, r = 6 },
			{ key = "R", name = "Huyết Ảnh Phi Phong", desc = "Áo choàng hoá trăm lưỡi dao đỏ xoáy quanh người rồi trút xuống điểm ngắm.",
				cd = 25, ai = 12, r = 11, t = 2.4, tick = 7, range = 25, rainR = 9, dmg = 44 },
		},
	},
	{
		id = "khai",
		name = "T.Q.Khải",
		role = "Hậu cần · Hỗ trợ",
		color = Color3.fromRGB(255, 192, 74),
		weapon = "pack",
		skills = {
			{ key = "Q", name = "Tiếp Tế Khẩn Cấp", desc = "Thùng tiếp tế thả dù xuống, mở vòng hồi máu cho người đứng trong vòng.",
				cd = 14, ai = 20, r = 12, ticks = 8, heal = 9 },
			{ key = "E", name = "Khiên Hậu Cần", desc = "Dựng mái vòm lục giác chặn tới 75 sát thương trong 4.5 giây.",
				cd = 12, ai = 25, shield = 75, t = 4.5 },
			{ key = "R", name = "Không Kích Yểm Trợ", desc = "Laser chỉ điểm khoá vùng, bảy quả tên lửa trút xuống từ trời.",
				cd = 25, ai = 40, range = 48, r = 16, missiles = 7, dmg = 22, blastR = 6.5 },
		},
	},
	{
		id = "nhan",
		name = "L.H.Nhân",
		role = "Trinh sát · Tác chiến",
		color = Color3.fromRGB(70, 224, 255),
		weapon = "rifle",
		skills = {
			{ key = "Q", name = "Quét Trinh Sát", desc = "Sóng radar lan rộng: kẻ địch bị đánh dấu, lộ vị trí xuyên tường, mất ẩn thân và nhận thêm 20% sát thương.",
				cd = 10, ai = 50, r = 55, t = 6 },
			{ key = "E", name = "Phát Bắn Xuyên Giáp", desc = "Đứng tụ lực rồi bắn một tia xuyên thủng cả hàng địch.",
				cd = 8, ai = 70, charge = 0.45, range = 95, width = 3.5, dmg = 55 },
			{ key = "R", name = "Drone Tác Chiến", desc = "Thả drone bay theo xả đạn vào kẻ gần nhất, cuối cùng lao xuống tự huỷ.",
				cd = 26, ai = 40, t = 5, rate = 0.3, range = 45, shot = 6, dmg = 40, r = 9 },
		},
	},
	{
		id = "ken",
		name = "Ken",
		role = "Trinh sát · Tác chiến",
		color = Color3.fromRGB(176, 76, 255),
		weapon = "kunai",
		skills = {
			{ key = "Q", name = "Ẩn Thân", desc = "Hoà vào bóng tối gần như vô hình, chạy nhanh hơn, đòn đầu tiên gây thêm 50% sát thương.",
				cd = 12, ai = 30, t = 4.5 },
			{ key = "E", name = "Phi Dao Bóng Tối", desc = "Phóng năm phi dao hình quạt, mỗi dao trúng một kẻ.",
				cd = 6, ai = 40, count = 5, spread = 40, range = 58, speed = 115, dmg = 14 },
			{ key = "R", name = "Nhất Kích Tất Sát", desc = "Thời gian ngừng lại quanh mục tiêu, bảy vết chém đóng băng giữa không trung rồi cùng lúc vỡ tung.",
				cd = 28, ai = 26, range = 30, freeze = 1.3, dmg = 85 },
		},
	},
}

HeroData.byId = {}
for i, hero in HeroData.list do
	hero.index = i
	HeroData.byId[hero.id] = hero
end

HeroData.DEFAULT = "khenh"

--- Trả về nhân vật theo id, hoặc nhân vật mặc định nếu id sai.
function HeroData.get(id: string?)
	return (id and HeroData.byId[id]) or HeroData.byId[HeroData.DEFAULT]
end

return HeroData
