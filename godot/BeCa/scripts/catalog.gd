extends RefCounted
## Du lieu cua game: cac loai ca, vat trang tri va khung canh.
## Moi gia tri gameplay/do hoa nam o day de de chinh (data-driven).


## Danh sach loai ca. Kich thuoc tinh bang don vi the gioi (be ca rong 12).
## h/w: chieu cao/do day than so voi chieu dai; tail/spread: duoi; dorsal/anal: vay lung/vay hau mon.
static func fish_list() -> Array:
	return [
		{
			"id": "ca_vang", "name": "Cá Vàng", "desc": "Đuôi voan bồng bềnh",
			"size": 0.75, "h": 0.55, "w": 0.34, "tail": 0.75, "spread": 0.9, "fork": 0.35,
			"dorsal": 0.32, "dorsal_u": [0.42, 0.75], "anal": 0.18, "long_fins": true,
			"top": Color(1.0, 0.42, 0.05), "belly": Color(1.0, 0.78, 0.35),
			"fin": Color(1.0, 0.5, 0.12), "fin_tip": Color(1.0, 0.85, 0.6), "fin_alpha": 0.7,
			"sheen": Color(1.0, 0.8, 0.4), "speed": 0.7, "school": 1, "zone": [0.25, 0.85],
		},
		{
			"id": "ca_neon", "name": "Cá Neon", "desc": "Đi theo đàn, sọc xanh phát sáng",
			"size": 0.32, "h": 0.28, "w": 0.16, "tail": 0.3, "spread": 0.35, "fork": 0.6,
			"dorsal": 0.1, "dorsal_u": [0.45, 0.6], "anal": 0.07, "long_fins": false,
			"top": Color(0.35, 0.3, 0.3), "belly": Color(0.85, 0.85, 0.9),
			"rear": Color(1.0, 0.08, 0.1), "rear_amount": 1.0, "rear_u": 0.55,
			"glow": 1.3, "glow_color": Color(0.1, 0.75, 1.0), "glow_y": 0.06, "glow_w": 0.025,
			"fin": Color(0.8, 0.85, 0.9), "fin_tip": Color(0.9, 0.9, 1.0), "fin_alpha": 0.35,
			"sheen": Color(0.4, 0.8, 1.0), "speed": 1.2, "school": 8, "zone": [0.3, 0.7],
		},
		{
			"id": "ca_mui_do", "name": "Cá Mũi Đỏ", "desc": "Đầu đỏ rực, đuôi sọc đen trắng",
			"size": 0.36, "h": 0.24, "w": 0.13, "tail": 0.32, "spread": 0.4, "fork": 0.7,
			"dorsal": 0.12, "dorsal_u": [0.42, 0.58], "anal": 0.06, "long_fins": false,
			"top": Color(0.78, 0.8, 0.76), "belly": Color(0.95, 0.95, 0.92),
			"front": Color(0.9, 0.08, 0.06), "front_amount": 1.0, "front_u": 0.84,
			"fin": Color(0.95, 0.95, 0.95), "fin_tip": Color(0.05, 0.05, 0.05), "fin_alpha": 0.6,
			"sheen": Color(0.7, 0.9, 0.8), "metal": 0.55, "speed": 1.1, "school": 10, "zone": [0.25, 0.6],
		},
		{
			"id": "ca_tam_giac", "name": "Cá Tam Giác", "desc": "Hồng cam, mảng đen hình nêm",
			"size": 0.4, "h": 0.36, "w": 0.13, "tail": 0.32, "spread": 0.45, "fork": 0.65,
			"dorsal": 0.14, "dorsal_u": [0.4, 0.58], "anal": 0.1, "long_fins": false,
			"top": Color(0.9, 0.55, 0.42), "belly": Color(1.0, 0.78, 0.66),
			"rear": Color(0.05, 0.04, 0.05), "rear_amount": 0.95, "rear_u": 0.55,
			"fin": Color(1.0, 0.6, 0.45), "fin_tip": Color(1.0, 0.75, 0.6), "fin_alpha": 0.55,
			"sheen": Color(1.0, 0.75, 0.6), "metal": 0.4, "speed": 1.0, "school": 8, "zone": [0.35, 0.8],
		},
		{
			"id": "ca_than_tien", "name": "Cá Thần Tiên", "desc": "Thân cao, vây dài như cánh buồm",
			"size": 0.8, "h": 0.95, "w": 0.14, "tail": 0.5, "spread": 0.8, "fork": 0.5,
			"dorsal": 0.85, "dorsal_u": [0.3, 0.7], "anal": 0.85, "long_fins": true,
			"top": Color(0.82, 0.82, 0.78), "belly": Color(0.95, 0.95, 0.92),
			"stripe": Color(0.08, 0.08, 0.1), "stripes": 3.0, "stripe_w": 0.16, "stripe_u": [0.3, 0.95],
			"fin": Color(0.75, 0.75, 0.72), "fin_tip": Color(0.25, 0.25, 0.28), "fin_alpha": 0.55,
			"sheen": Color(0.8, 0.9, 1.0), "metal": 0.5, "speed": 0.55, "school": 1, "zone": [0.3, 0.8],
		},
		{
			"id": "ca_than_tien_vang", "name": "Cá Thần Tiên Vàng", "desc": "Vàng chanh, sọc đen kiêu sa",
			"size": 0.85, "h": 0.95, "w": 0.14, "tail": 0.5, "spread": 0.8, "fork": 0.5,
			"dorsal": 0.85, "dorsal_u": [0.3, 0.7], "anal": 0.85, "long_fins": true,
			"top": Color(1.0, 0.82, 0.15), "belly": Color(1.0, 0.95, 0.6),
			"stripe": Color(0.04, 0.04, 0.05), "stripes": 3.0, "stripe_w": 0.2, "stripe_u": [0.3, 0.95],
			"fin": Color(1.0, 0.85, 0.3), "fin_tip": Color(0.05, 0.05, 0.05), "fin_alpha": 0.65,
			"sheen": Color(1.0, 0.95, 0.6), "metal": 0.45, "speed": 0.55, "school": 1, "zone": [0.35, 0.85],
		},
		{
			"id": "ca_he", "name": "Cá Hề", "desc": "Cam rực, ba sọc trắng viền đen",
			"size": 0.5, "h": 0.42, "w": 0.24, "tail": 0.3, "spread": 0.45, "fork": 0.0,
			"dorsal": 0.2, "dorsal_u": [0.3, 0.75], "anal": 0.12, "long_fins": false,
			"top": Color(1.0, 0.38, 0.02), "belly": Color(1.0, 0.5, 0.1),
			"stripe": Color(1.0, 1.0, 1.0), "stripe_edge": Color(0.02, 0.02, 0.02), "stripes": 3.0,
			"stripe_w": 0.22, "stripe_edge_w": 0.07, "stripe_u": [0.15, 0.95], "stripe_wave": 0.25,
			"fin": Color(1.0, 0.45, 0.05), "fin_tip": Color(0.05, 0.05, 0.05), "fin_alpha": 0.85,
			"sheen": Color(1.0, 0.7, 0.4), "speed": 0.8, "school": 1, "zone": [0.08, 0.5],
		},
		{
			"id": "ca_betta", "name": "Cá Betta", "desc": "Đuôi lụa xanh tím rực rỡ",
			"size": 0.6, "h": 0.32, "w": 0.18, "tail": 1.0, "spread": 1.3, "fork": 0.0,
			"dorsal": 0.5, "dorsal_u": [0.25, 0.6], "anal": 0.55, "long_fins": true,
			"top": Color(0.12, 0.15, 0.65), "belly": Color(0.35, 0.1, 0.5),
			"fin": Color(0.15, 0.2, 0.85), "fin_tip": Color(0.95, 0.15, 0.35), "fin_alpha": 0.85,
			"fin_glow": 0.6, "glow_color": Color(0.3, 0.3, 1.0),
			"sheen": Color(0.4, 0.5, 1.0), "metal": 0.55, "speed": 0.5, "school": 1, "zone": [0.5, 0.95],
		},
		{
			"id": "ca_koi", "name": "Cá Koi", "desc": "Trắng đốm đỏ, bơi chậm rãi",
			"size": 1.25, "h": 0.3, "w": 0.24, "tail": 0.35, "spread": 0.55, "fork": 0.3,
			"dorsal": 0.12, "dorsal_u": [0.35, 0.7], "anal": 0.08, "long_fins": false,
			"top": Color(0.97, 0.95, 0.92), "belly": Color(1.0, 1.0, 0.98),
			"spots": 1.0, "spot": Color(0.9, 0.12, 0.05), "spot_scale": 5.0,
			"fin": Color(0.98, 0.9, 0.85), "fin_tip": Color(1.0, 0.55, 0.45), "fin_alpha": 0.6,
			"sheen": Color(1.0, 0.95, 0.85), "metal": 0.3, "speed": 0.45, "school": 1, "zone": [0.55, 0.95],
		},
		{
			"id": "ca_dia", "name": "Cá Đĩa", "desc": "Tròn như chiếc đĩa, vân sóng ngọc",
			"size": 0.75, "h": 0.95, "w": 0.13, "tail": 0.22, "spread": 0.4, "fork": 0.0,
			"dorsal": 0.12, "dorsal_u": [0.15, 0.8], "anal": 0.12, "long_fins": false,
			"top": Color(0.95, 0.4, 0.1), "belly": Color(1.0, 0.6, 0.2),
			"stripe": Color(0.1, 0.8, 0.85), "stripes": 7.0, "stripe_w": 0.35, "stripe_u": [0.1, 0.9],
			"stripe_wave": 0.9,
			"fin": Color(0.95, 0.45, 0.15), "fin_tip": Color(0.2, 0.85, 0.9), "fin_alpha": 0.7,
			"sheen": Color(0.4, 1.0, 0.95), "speed": 0.45, "school": 1, "zone": [0.3, 0.75],
		},
		{
			"id": "ca_bay_mau", "name": "Cá Bảy Màu", "desc": "Nhỏ xinh, đuôi cầu vồng",
			"size": 0.3, "h": 0.26, "w": 0.15, "tail": 0.6, "spread": 0.75, "fork": 0.0,
			"dorsal": 0.15, "dorsal_u": [0.35, 0.55], "anal": 0.05, "long_fins": true,
			"top": Color(0.55, 0.65, 0.6), "belly": Color(0.9, 0.9, 0.85),
			"fin": Color(1.0, 0.2, 0.55), "fin_tip": Color(0.2, 0.6, 1.0), "fin_alpha": 0.9,
			"fin_glow": 0.5, "glow_color": Color(1.0, 0.3, 0.8),
			"sheen": Color(0.6, 1.0, 0.7), "speed": 1.0, "school": 5, "zone": [0.4, 0.95],
		},
		{
			"id": "ca_map_bac", "name": "Cá Mập Bạc", "desc": "Thon dài ánh bạc, viền vây đen",
			"size": 1.1, "h": 0.22, "w": 0.16, "tail": 0.4, "spread": 0.7, "fork": 0.9,
			"dorsal": 0.2, "dorsal_u": [0.45, 0.62], "anal": 0.08, "long_fins": false,
			"top": Color(0.62, 0.66, 0.7), "belly": Color(0.95, 0.96, 0.98),
			"fin": Color(0.85, 0.85, 0.75), "fin_tip": Color(0.02, 0.02, 0.02), "fin_alpha": 0.85,
			"sheen": Color(0.8, 0.9, 1.0), "metal": 0.85, "speed": 1.1, "school": 1, "zone": [0.2, 0.85],
		},
		{
			"id": "ca_rong", "name": "Cá Rồng Vàng", "desc": "Huyền thoại may mắn, vảy kim loại",
			"size": 1.5, "h": 0.25, "w": 0.15, "tail": 0.38, "spread": 0.6, "fork": 0.0,
			"dorsal": 0.12, "dorsal_u": [0.12, 0.28], "anal": 0.14, "long_fins": true,
			"top": Color(0.75, 0.55, 0.15), "belly": Color(1.0, 0.85, 0.4),
			"fin": Color(0.95, 0.7, 0.25), "fin_tip": Color(1.0, 0.45, 0.1), "fin_alpha": 0.8,
			"fin_glow": 0.4, "glow_color": Color(1.0, 0.7, 0.2),
			"sheen": Color(1.0, 0.85, 0.35), "sheen_amt": 0.9, "metal": 0.9, "speed": 0.6, "school": 1,
			"zone": [0.55, 0.95],
		},
	]


## Vat trang tri. cat: cay | da | trang_tri
static func decor_list() -> Array:
	return [
		{"id": "tham", "cat": "cay", "name": "Thảm Monte Carlo", "desc": "Lá tròn li ti phủ kín nền"},
		{"id": "co", "cat": "cay", "name": "Ngưu Mao Chiên", "desc": "Cỏ sợi mảnh mọc thành bụi"},
		{"id": "rotala_do", "cat": "cay", "name": "Rotala Đỏ", "desc": "Bụi thân dài, ngọn đỏ hồng"},
		{"id": "rotala_xanh", "cat": "cay", "name": "Rotala Xanh", "desc": "Bụi xanh non cao tới mặt nước"},
		{"id": "ludwigia", "cat": "cay", "name": "Ludwigia", "desc": "Lá bầu dục chuyển đỏ cam"},
		{"id": "rong", "cat": "cay", "name": "Rong Hẹ", "desc": "Dải lá dài đung đưa"},
		{"id": "ray", "cat": "cay", "name": "Ráy Anubias", "desc": "Lá dày bóng xanh thẫm"},
		{"id": "crypto", "cat": "cay", "name": "Cryptocoryne", "desc": "Hoa thị lá màu đồng"},
		{"id": "reu", "cat": "cay", "name": "Rêu Java", "desc": "Đụn rêu mềm mịn"},
		{"id": "duong_xi", "cat": "cay", "name": "Dương Xỉ", "desc": "Lá rộng trên đá"},
		{"id": "cay_do", "cat": "cay", "name": "Cây Lá Đỏ", "desc": "Thân mảnh, lá đỏ hồng"},
		{"id": "bonsai", "cat": "cay", "name": "Bonsai Trên Đá", "desc": "Cây cổ thụ mini, tán như mây"},
		{"id": "nui_thac", "cat": "da", "name": "Núi Thác Nước", "desc": "Vách đá đen, thác chảy trắng xoá"},
		{"id": "soi_den", "cat": "da", "name": "Sỏi Đen", "desc": "Sỏi và đá đen rải nền"},
		{"id": "da_nui", "cat": "da", "name": "Đá Núi Đen", "desc": "Cụm đá lởm chởm phủ rêu"},
		{"id": "bui_reu", "cat": "cay", "name": "Đồi Rêu", "desc": "Đá phủ rêu xanh mướt"},
		{"id": "seiryu", "cat": "da", "name": "Bố Cục Đá Seiryu", "desc": "Đá xám vân trắng kiểu Iwagumi"},
		{"id": "lua", "cat": "da", "name": "Lũa Rễ Cây", "desc": "Nhánh lũa mảnh phủ rêu"},
		{"id": "da_lon", "cat": "da", "name": "Tảng Đá Rêu", "desc": "Chồng đá lớn phủ rêu"},
		{"id": "da", "cat": "da", "name": "Đá Cuội", "desc": "Cụm đá nhỏ nhẵn"},
		{"id": "lua_goc", "cat": "da", "name": "Gốc Lũa", "desc": "Gốc lũa nằm ngang"},
		{"id": "cot_da", "cat": "da", "name": "Phế Tích Cột Đá", "desc": "Tàn tích cổ đại"},
		{"id": "rong_than", "cat": "trang_tri", "name": "Tượng Rồng", "desc": "Rồng đá quấn cột, mắt phát sáng"},
		{"id": "thanh_nhat", "cat": "trang_tri", "name": "Thành Cổ Nhật", "desc": "Thành 4 tầng mái cong"},
		{"id": "tau_dam", "cat": "trang_tri", "name": "Tàu Đắm", "desc": "Thuyền buồm cổ chìm nghiêng"},
		{"id": "torii", "cat": "trang_tri", "name": "Cổng Torii", "desc": "Cổng đỏ thần đạo"},
		{"id": "den_da", "cat": "trang_tri", "name": "Đèn Đá", "desc": "Đèn lồng đá toả ánh vàng"},
		{"id": "hai_quy", "cat": "trang_tri", "name": "Hải Quỳ", "desc": "Xúc tu tím, đầu phát sáng"},
		{"id": "san_ho", "cat": "trang_tri", "name": "San Hô Cành", "desc": "Cành hồng, ngọn sáng đêm"},
		{"id": "lau_dai", "cat": "trang_tri", "name": "Lâu Đài", "desc": "Tháp nhọn, cửa sổ sáng đèn"},
		{"id": "ruong", "cat": "trang_tri", "name": "Rương Báu", "desc": "Vàng lấp lánh, sủi bọt"},
		{"id": "tho_lan", "cat": "trang_tri", "name": "Thợ Lặn", "desc": "Mũ lặn đồng thả bọt khí"},
		{"id": "sui_khi", "cat": "trang_tri", "name": "Đá Sủi Bọt", "desc": "Cột bong bóng không ngừng"},
		{"id": "nam", "cat": "trang_tri", "name": "Nấm Phát Sáng", "desc": "Toả sáng huyền ảo khi đêm"},
	]


## Khung canh: mau anh sang, nuoc, nen va hieu ung.
static func theme_list() -> Array:
	return [
		{
			"name": "LED Xanh Đêm", "cab": "led",
			"sun": Color(0.88, 0.93, 1.0), "sun_e": 2.6, "sun_rot": Vector3(-78, 10, 0),
			"fog": Color(0.02, 0.06, 0.2), "fog_d": 0.009,
			"amb": Color(0.32, 0.4, 0.65), "amb_e": 0.38,
			"bg_top": Color(0.06, 0.16, 0.42), "bg_bot": Color(0.01, 0.02, 0.07), "far": 1.0,
			"water": Color(0.14, 0.3, 0.55),
			"caustic": Color(0.7, 0.85, 1.0), "caustic_s": 0.6,
			"ray": Color(0.6, 0.78, 1.0), "ray_s": 0.1, "glow": 0.85, "night": 0.2, "lamp": 0.6,
			"sand_z": -10.0, "sand_a": Color(0.55, 0.56, 0.6), "sand_b": Color(0.33, 0.34, 0.38),
		},
		{
			"name": "Thủy Sinh Tự Nhiên",
			"sun": Color(1.0, 0.98, 0.94), "sun_e": 2.1, "sun_rot": Vector3(-76, 15, 0),
			"fog": Color(0.2, 0.38, 0.42), "fog_d": 0.005,
			"amb": Color(0.5, 0.62, 0.66), "amb_e": 0.32,
			"bg_top": Color(0.72, 0.86, 0.9), "bg_bot": Color(0.26, 0.42, 0.48), "far": 0.0,
			"water": Color(0.35, 0.6, 0.65),
			"caustic": Color(0.9, 1.0, 0.95), "caustic_s": 1.0,
			"ray": Color(0.9, 1.0, 1.0), "ray_s": 0.05, "glow": 0.3, "night": 0.0, "lamp": 0.0,
		},
		{
			"name": "Thủy Sinh Chiều Tà",
			"sun": Color(1.0, 0.82, 0.6), "sun_e": 2.0, "sun_rot": Vector3(-58, 40, 0),
			"fog": Color(0.35, 0.32, 0.26), "fog_d": 0.006,
			"amb": Color(0.6, 0.55, 0.5), "amb_e": 0.5,
			"bg_top": Color(0.85, 0.72, 0.55), "bg_bot": Color(0.3, 0.28, 0.22), "far": 0.0,
			"water": Color(0.6, 0.6, 0.5),
			"caustic": Color(1.0, 0.9, 0.7), "caustic_s": 0.9,
			"ray": Color(1.0, 0.85, 0.6), "ray_s": 0.08, "glow": 0.45, "night": 0.0, "lamp": 0.1,
		},
		{
			"name": "Thủy Sinh Ánh Trăng",
			"sun": Color(0.5, 0.65, 1.0), "sun_e": 0.8, "sun_rot": Vector3(-75, -20, 0),
			"fog": Color(0.04, 0.09, 0.2), "fog_d": 0.03,
			"amb": Color(0.15, 0.25, 0.42), "amb_e": 0.35,
			"bg_top": Color(0.14, 0.28, 0.55), "bg_bot": Color(0.02, 0.05, 0.12), "far": 0.0,
			"water": Color(0.1, 0.2, 0.4),
			"caustic": Color(0.5, 0.7, 1.0), "caustic_s": 0.5,
			"ray": Color(0.5, 0.7, 1.0), "ray_s": 0.15, "glow": 1.0, "night": 1.0, "lamp": 0.6,
		},
		{
			"name": "Ngày Nhiệt Đới",
			"sun": Color(1.0, 0.96, 0.86), "sun_e": 2.0, "sun_rot": Vector3(-68, 25, 0),
			"fog": Color(0.08, 0.5, 0.7), "fog_d": 0.025,
			"amb": Color(0.35, 0.62, 0.78), "amb_e": 0.7,
			"bg_top": Color(0.3, 0.8, 1.0), "bg_bot": Color(0.02, 0.2, 0.38),
			"water": Color(0.15, 0.55, 0.7),
			"caustic": Color(0.75, 0.95, 1.0), "caustic_s": 1.0,
			"ray": Color(0.6, 0.92, 1.0), "ray_s": 0.3, "glow": 0.6, "night": 0.0, "lamp": 0.0,
		},
		{
			"name": "Hoàng Hôn",
			"sun": Color(1.0, 0.62, 0.35), "sun_e": 1.6, "sun_rot": Vector3(-38, 60, 0),
			"fog": Color(0.35, 0.2, 0.4), "fog_d": 0.028,
			"amb": Color(0.6, 0.4, 0.55), "amb_e": 0.55,
			"bg_top": Color(1.0, 0.55, 0.35), "bg_bot": Color(0.15, 0.04, 0.25),
			"water": Color(0.55, 0.3, 0.45),
			"caustic": Color(1.0, 0.75, 0.5), "caustic_s": 0.8,
			"ray": Color(1.0, 0.7, 0.45), "ray_s": 0.4, "glow": 0.8, "night": 0.3, "lamp": 0.3,
		},
		{
			"name": "Đêm Huyền Ảo",
			"sun": Color(0.45, 0.55, 1.0), "sun_e": 0.45, "sun_rot": Vector3(-75, -20, 0),
			"fog": Color(0.02, 0.05, 0.16), "fog_d": 0.04,
			"amb": Color(0.15, 0.2, 0.45), "amb_e": 0.35,
			"bg_top": Color(0.05, 0.14, 0.38), "bg_bot": Color(0.0, 0.01, 0.05),
			"water": Color(0.05, 0.12, 0.35),
			"caustic": Color(0.35, 0.55, 1.0), "caustic_s": 0.45,
			"ray": Color(0.4, 0.55, 1.0), "ray_s": 0.18, "glow": 1.3, "night": 1.0, "lamp": 1.0,
		},
		{
			"name": "Hồ Ngọc Bích",
			"sun": Color(0.9, 1.0, 0.92), "sun_e": 1.8, "sun_rot": Vector3(-62, -30, 0),
			"fog": Color(0.1, 0.55, 0.45), "fog_d": 0.03,
			"amb": Color(0.4, 0.75, 0.62), "amb_e": 0.7,
			"bg_top": Color(0.55, 1.0, 0.85), "bg_bot": Color(0.02, 0.22, 0.18),
			"water": Color(0.2, 0.65, 0.55),
			"caustic": Color(0.85, 1.0, 0.85), "caustic_s": 1.1,
			"ray": Color(0.75, 1.0, 0.85), "ray_s": 0.35, "glow": 0.6, "night": 0.0, "lamp": 0.0,
		},
		{
			"name": "Vực Sâu Phát Quang",
			"sun": Color(0.6, 0.3, 1.0), "sun_e": 0.25, "sun_rot": Vector3(-80, 0, 0),
			"fog": Color(0.05, 0.0, 0.1), "fog_d": 0.05,
			"amb": Color(0.2, 0.1, 0.35), "amb_e": 0.3,
			"bg_top": Color(0.15, 0.03, 0.3), "bg_bot": Color(0.0, 0.0, 0.02),
			"water": Color(0.15, 0.05, 0.3),
			"caustic": Color(0.7, 0.3, 1.0), "caustic_s": 0.3,
			"ray": Color(0.7, 0.35, 1.0), "ray_s": 0.15, "glow": 1.6, "night": 1.0, "lamp": 1.0,
		},
	]


## Be ca mac dinh: be phong canh LED xanh (rong, thac nuoc, thanh co, tau dam).
static func starter_tank() -> Dictionary:
	return dragon_tank()


## Cac mau be dung san (tab Khung canh).
static func preset_list() -> Array:
	return [
		{"name": "Rồng & Thác Nước", "desc": "LED xanh, thành cổ, tàu đắm", "tank": dragon_tank()},
		{"name": "Thủy Sinh Tự Nhiên", "desc": "Thảm cây, lũa, đá Seiryu", "tank": nature_tank()},
	]


static func dragon_tank() -> Dictionary:
	return {
		"v": 7,
		"theme": 0,
		"fish": _repeat("ca_koi", 3) + _repeat("ca_vang", 6) + _repeat("ca_than_tien_vang", 4) + _repeat("ca_than_tien", 2)
			+ _repeat("ca_neon", 32) + _repeat("ca_mui_do", 14),
		"decor": [
			{"t": "nui_thac", "x": -7.2, "z": -1.7, "r": 0.1, "s": 1.45, "seed": 51},
			{"t": "thanh_nhat", "x": -3.3, "z": -2.0, "r": 0.0, "s": 1.05, "seed": 52},
			{"t": "rong_than", "x": 1.3, "z": -1.4, "r": 0.0, "s": 1.05, "seed": 54},
			{"t": "tau_dam", "x": 5.8, "z": -0.3, "r": -0.25, "s": 1.25, "seed": 55},
			{"t": "bonsai", "x": -1.6, "z": -0.6, "r": 0.0, "s": 1.0, "seed": 53},
			{"t": "torii", "x": -4.4, "z": 1.0, "r": 0.1, "s": 0.8, "seed": 56},
			{"t": "den_da", "x": -2.9, "z": 1.2, "r": 0.0, "s": 0.85, "seed": 57},
			{"t": "bui_reu", "x": -5.6, "z": 1.7, "r": 0.0, "s": 1.40, "seed": 80},
			{"t": "bui_reu", "x": -1.2, "z": 1.5, "r": 1.0, "s": 1.54, "seed": 81},
			{"t": "bui_reu", "x": 1.0, "z": 1.9, "r": 2.0, "s": 1.26, "seed": 82},
			{"t": "bui_reu", "x": 3.4, "z": 1.6, "r": 0.5, "s": 1.40, "seed": 83},
			{"t": "bui_reu", "x": 7.6, "z": 1.8, "r": 1.5, "s": 1.40, "seed": 84},
			{"t": "bui_reu", "x": -0.2, "z": -0.2, "r": 0.3, "s": 1.26, "seed": 85},
			{"t": "bui_reu", "x": -5.0, "z": -0.3, "r": 0.7, "s": 1.2, "seed": 94},
			{"t": "bui_reu", "x": 3.9, "z": -1.2, "r": 1.7, "s": 1.3, "seed": 95},
			{"t": "bui_reu", "x": -2.2, "z": 0.3, "r": 2.7, "s": 1.0, "seed": 96},
			{"t": "rotala_xanh", "x": -2.0, "z": -2.5, "r": 0.0, "s": 0.75, "seed": 97},
			{"t": "da_nui", "x": -8.8, "z": 1.6, "r": 0.0, "s": 0.9, "seed": 58},
			{"t": "da_nui", "x": 0.0, "z": 2.4, "r": 1.0, "s": 0.6, "seed": 59},
			{"t": "da_nui", "x": 4.9, "z": 2.2, "r": 2.0, "s": 0.7, "seed": 60},
			{"t": "da_nui", "x": 9.0, "z": 0.6, "r": 2.5, "s": 0.8, "seed": 86},
			{"t": "da_nui", "x": 2.6, "z": 0.4, "r": 0.4, "s": 0.7, "seed": 87},
			{"t": "san_ho", "x": 8.3, "z": 1.1, "r": 0.0, "s": 0.8, "seed": 61},
			{"t": "san_ho", "x": 3.0, "z": 1.1, "r": 0.0, "s": 0.55, "seed": 62},
			{"t": "san_ho", "x": -6.1, "z": 1.0, "r": 0.0, "s": 0.5, "seed": 88},
			{"t": "san_ho", "x": 6.9, "z": 1.9, "r": 0.0, "s": 0.45, "seed": 89},
			{"t": "sui_khi", "x": 8.6, "z": -2.4, "r": 0.0, "s": 1.0, "seed": 63},
			{"t": "rotala_xanh", "x": 8.4, "z": -1.9, "r": 0.0, "s": 0.85, "seed": 64},
			{"t": "rotala_xanh", "x": 9.3, "z": -0.9, "r": 0.0, "s": 0.7, "seed": 90},
			{"t": "rotala_do", "x": -9.2, "z": -2.3, "r": 0.0, "s": 0.8, "seed": 65},
			{"t": "rotala_xanh", "x": -0.9, "z": -2.4, "r": 0.0, "s": 0.8, "seed": 91},
			{"t": "rotala_do", "x": 3.4, "z": -2.4, "r": 0.0, "s": 0.75, "seed": 92},
			{"t": "rong", "x": 9.4, "z": -2.0, "r": 0.0, "s": 0.9, "seed": 66},
			{"t": "crypto", "x": -9.0, "z": 0.4, "r": 0.0, "s": 1.0, "seed": 67},
			{"t": "ray", "x": 2.2, "z": 2.2, "r": 0.0, "s": 1.0, "seed": 68},
			{"t": "ray", "x": -3.8, "z": 2.1, "r": 0.0, "s": 0.9, "seed": 93},
			{"t": "soi_den", "x": -8.0, "z": 2.4, "r": 0.0, "s": 1.0, "seed": 100},
			{"t": "soi_den", "x": -6.3, "z": 2.6, "r": 0.7, "s": 1.0, "seed": 101},
			{"t": "soi_den", "x": -3.2, "z": 2.5, "r": 1.4, "s": 1.0, "seed": 102},
			{"t": "soi_den", "x": -1.6, "z": 2.6, "r": 2.1, "s": 1.0, "seed": 103},
			{"t": "soi_den", "x": 1.6, "z": 2.7, "r": 2.8, "s": 1.0, "seed": 104},
			{"t": "soi_den", "x": 3.9, "z": 2.6, "r": 3.5, "s": 1.0, "seed": 105},
			{"t": "soi_den", "x": 6.0, "z": 2.0, "r": 4.2, "s": 1.0, "seed": 106},
			{"t": "soi_den", "x": 8.7, "z": 2.5, "r": 4.9, "s": 1.0, "seed": 107},
			{"t": "soi_den", "x": -0.6, "z": 0.9, "r": 5.6, "s": 1.0, "seed": 108},
			{"t": "soi_den", "x": 4.6, "z": 1.1, "r": 6.3, "s": 1.0, "seed": 109},
			{"t": "soi_den", "x": -4.2, "z": -0.4, "r": 7.0, "s": 1.0, "seed": 110},
			{"t": "co", "x": -7.2, "z": 2.3, "r": 0.0, "s": 0.8, "seed": 72},
			{"t": "co", "x": 6.2, "z": 2.4, "r": 0.0, "s": 0.7, "seed": 73},
		],
	}


## Bo cuc thuy sinh kieu Nature Aquarium.
static func nature_tank() -> Dictionary:
	return {
		"v": 7,
		"theme": 1,
		"fish": _repeat("ca_neon", 24) + _repeat("ca_mui_do", 12) + _repeat("ca_tam_giac", 10) + [
			{"s": "ca_than_tien"}, {"s": "ca_than_tien"},
		],
		"decor": [
			{"t": "rotala_do", "x": -7.4, "z": -2.2, "r": 0.0, "s": 1.0, "seed": 21},
			{"t": "rotala_xanh", "x": -5.3, "z": -2.3, "r": 0.0, "s": 1.0, "seed": 22},
			{"t": "ludwigia", "x": -3.2, "z": -2.35, "r": 0.0, "s": 0.9, "seed": 23},
			{"t": "rotala_xanh", "x": 3.8, "z": -2.3, "r": 0.0, "s": 1.0, "seed": 24},
			{"t": "rotala_do", "x": 5.9, "z": -2.2, "r": 0.0, "s": 1.0, "seed": 25},
			{"t": "rotala_xanh", "x": 8.0, "z": -2.1, "r": 0.0, "s": 1.05, "seed": 26},
			{"t": "rong", "x": -8.5, "z": -1.0, "r": 0.0, "s": 1.0, "seed": 27},
			{"t": "rong", "x": 8.6, "z": -0.6, "r": 1.0, "s": 0.9, "seed": 28},
			{"t": "lua", "x": 2.2, "z": -0.9, "r": 0.6, "s": 1.25, "seed": 29},
			{"t": "seiryu", "x": -2.7, "z": -0.6, "r": 0.3, "s": 1.2, "seed": 30},
			{"t": "seiryu", "x": 5.8, "z": 0.1, "r": 2.2, "s": 0.7, "seed": 31},
			{"t": "ray", "x": 3.7, "z": -0.3, "r": 0.0, "s": 1.0, "seed": 32},
			{"t": "crypto", "x": -6.2, "z": 0.4, "r": 0.0, "s": 1.0, "seed": 33},
			{"t": "crypto", "x": 7.4, "z": -0.8, "r": 0.0, "s": 0.9, "seed": 34},
			{"t": "reu", "x": 0.6, "z": 0.4, "r": 0.0, "s": 1.0, "seed": 35},
			{"t": "tham", "x": -5.4, "z": 1.7, "r": 0.0, "s": 1.0, "seed": 36},
			{"t": "tham", "x": -1.0, "z": 1.8, "r": 0.0, "s": 1.1, "seed": 37},
			{"t": "tham", "x": 3.5, "z": 1.6, "r": 0.0, "s": 1.0, "seed": 38},
			{"t": "tham", "x": -1.6, "z": 0.6, "r": 0.0, "s": 0.9, "seed": 39},
			{"t": "tham", "x": 2.6, "z": 0.5, "r": 0.0, "s": 0.8, "seed": 40},
			{"t": "co", "x": 7.4, "z": 1.5, "r": 0.0, "s": 1.0, "seed": 41},
			{"t": "co", "x": -8.0, "z": 1.7, "r": 0.0, "s": 0.9, "seed": 42},
			{"t": "da", "x": 0.6, "z": 2.0, "r": 0.0, "s": 0.8, "seed": 43},
		],
	}


static func _repeat(id: String, n: int) -> Array:
	var a: Array = []
	for i in n:
		a.append({"s": id})
	return a
