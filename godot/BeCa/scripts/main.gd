extends Node3D
## Be Ca Mo Uoc: xay be ca 3D, tha ca, trang tri, doi khung canh,
## roi dung chinh be ca do lam hinh nen dong cho Windows (qua Lively Wallpaper).
##
## Chay voi tham so "-- --hinh-nen" thi vao che do hinh nen: an giao dien,
## camera troi nhe, 30 FPS, tu nap lai be ca moi khi ban luu o ban choi.

const Catalog = preload("res://scripts/catalog.gd")
const FishMesh = preload("res://scripts/fish_mesh.gd")
const DecorBuilder = preload("res://scripts/decor_scenes.gd")
const MeshBuilder = preload("res://scripts/mesh_builder.gd")
const FishScript = preload("res://scripts/fish.gd")
const FISH_BODY = preload("res://shaders/fish_body.gdshader")
const FISH_FIN = preload("res://shaders/fish_fin.gdshader")
const SAND_SHADER = preload("res://shaders/sand.gdshader")
const WATER_SHADER = preload("res://shaders/water_surface.gdshader")
const RAY_SHADER = preload("res://shaders/godray.gdshader")
const BG_SHADER = preload("res://shaders/background.gdshader")

const SAVE_PATH := "user://be_ca.json"
## Ban luu cu hon (be mau kieu hoat hinh) se duoc thay bang be thuy sinh mau moi.
const SAVE_VERSION := 7
const TANK_W := 20.0
const TANK_D := 6.0
const TANK_H := 7.0
const WATER_Y := 6.4
const MAX_FISH := 90
const MAX_DECOR := 60

var fish_defs := {}
var decor_defs := {}
var themes: Array = []
var theme_idx := 0
var decor_builder: DecorBuilder
var fish_mesh_cache := {}
var fish_mats: Array = []
var scene_mats: Array = []
var ray_mats: Array = []
var sand_mats: Array = []
var cab_wood: Node3D
var cab_led: Node3D

var noise := FastNoiseLite.new()
var rng := RandomNumberGenerator.new()

var env: Environment
var sun: DirectionalLight3D
var led_mat: StandardMaterial3D
var water_mat: ShaderMaterial
var bg_mat: ShaderMaterial
var cam: Camera3D
var cam_attr: CameraAttributesPractical
var fish_root: Node3D
var decor_root: Node3D
var food_root: Node3D
var marker: MeshInstance3D
var food_mesh: SphereMesh

var fishes: Array = []
var decors: Array = []
var foods: Array = []
var school_points := {}
var school_timer := 0.0

# camera
var cam_target := Vector3(0, 3.3, 0)
var yaw := 0.0
var pitch := 0.12
var dist := 18.0
var cur_yaw := 0.0
var cur_pitch := 0.12
var cur_dist := 18.0
var cur_fov := 50.0
var dragging := false
var auto_drift := false
var drift_t := 0.0

# che do
var wallpaper_mode := false
var preview_mode := false
var tool_cat := "ca"
var selected := ""
var save_mtime := 0
var reload_t := 0.0
var dirty_t := -1.0
var confirm_key := ""
var confirm_t := 0.0
var last_mouse := Vector2.ZERO

# giao dien
var ui_layer: CanvasLayer
var ui_root: Control
var item_box: HBoxContainer
var hint_label: Label
var count_label: Label
var toast_label: Label
var toast_t := 0.0
var tab_group := ButtonGroup.new()
var item_group := ButtonGroup.new()
var ui_theme: Theme


func _ready() -> void:
	rng.randomize()
	noise.seed = 4242
	noise.frequency = 0.22
	noise.fractal_octaves = 3
	wallpaper_mode = _has_arg("--hinh-nen") or _has_arg("--wallpaper")
	for f in Catalog.fish_list():
		fish_defs[f["id"]] = f
	for d in Catalog.decor_list():
		decor_defs[d["id"]] = d
	themes = Catalog.theme_list()
	decor_builder = DecorBuilder.new()
	decor_builder.water_top = WATER_Y - 0.45

	get_window().title = "Bể Cá Mơ Ước"
	_build_environment()
	_build_tank()
	_build_effects()
	fish_root = Node3D.new()
	add_child(fish_root)
	decor_root = Node3D.new()
	add_child(decor_root)
	food_root = Node3D.new()
	add_child(food_root)
	food_mesh = SphereMesh.new()
	food_mesh.radius = 0.035
	food_mesh.height = 0.07
	food_mesh.radial_segments = 6
	food_mesh.rings = 3
	var fm := StandardMaterial3D.new()
	fm.albedo_color = Color(0.8, 0.45, 0.15)
	fm.emission_enabled = true
	fm.emission = Color(0.6, 0.3, 0.05)
	fm.emission_energy_multiplier = 0.4
	food_mesh.material = fm
	_build_camera()

	if wallpaper_mode:
		Engine.max_fps = 30
		preview_mode = true
	else:
		_build_ui()
	_load_or_default()
	if FileAccess.file_exists(SAVE_PATH):
		save_mtime = FileAccess.get_modified_time(SAVE_PATH)


func _has_arg(a: String) -> bool:
	var all := OS.get_cmdline_args()
	all.append_array(OS.get_cmdline_user_args())
	for s in all:
		if s == a or s == a.trim_prefix("--"):
			return true
	return false


# =================================================================== the gioi

func _build_environment() -> void:
	var we := WorldEnvironment.new()
	env = Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.008, 0.012, 0.025)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 0.95
	env.glow_enabled = true
	env.glow_intensity = 0.7
	env.glow_bloom = 0.06
	env.glow_hdr_threshold = 0.95
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_SCREEN
	env.fog_enabled = true
	env.fog_density = 0.025
	env.fog_aerial_perspective = 0.2
	env.ssao_enabled = true
	env.ssao_intensity = 2.2
	env.ssao_radius = 0.6
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.15
	env.adjustment_contrast = 1.05
	we.environment = env
	add_child(we)
	sun = DirectionalLight3D.new()
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 45.0
	sun.light_angular_distance = 1.5
	sun.shadow_blur = 1.5
	add_child(sun)


## Do cao mat cat tai (x, z): cao dan ve phia sau, gon song nhe.
func sand_height(x: float, z: float) -> float:
	var back := clampf((-z + TANK_D * 0.5) / TANK_D, 0.0, 1.0)
	return 0.45 + back * back * 0.95 + noise.get_noise_2d(x, z) * 0.22


func swim_min() -> Vector3:
	return Vector3(-TANK_W * 0.5 + 0.5, 0.7, -TANK_D * 0.5 + 0.45)


func swim_max() -> Vector3:
	return Vector3(TANK_W * 0.5 - 0.5, WATER_Y - 0.35, TANK_D * 0.5 - 0.45)


func _mat(params: Dictionary, shader: Shader) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = shader
	for k in params:
		m.set_shader_parameter(k, params[k])
	scene_mats.append(m)
	return m


func _box(size: Vector3, pos: Vector3, mat: Material, parent: Node3D = null) -> MeshInstance3D:
	var b := BoxMesh.new()
	b.size = size
	var mi := MeshInstance3D.new()
	mi.mesh = b
	mi.material_override = mat
	mi.position = pos
	(parent if parent != null else self).add_child(mi)
	return mi


func _build_tank() -> void:
	var hw := TANK_W * 0.5 - 0.02
	var hd := TANK_D * 0.5 - 0.02
	# ---- mat cat ----
	var nx := 150
	var nz := 48
	var mb := MeshBuilder.new()
	var ids := []
	for i in nx + 1:
		var row := []
		for j in nz + 1:
			var x := lerpf(-hw, hw, float(i) / nx)
			var z := lerpf(-hd, hd, float(j) / nz)
			var y := sand_height(x, z)
			var e := 0.05
			var n := Vector3(sand_height(x - e, z) - sand_height(x + e, z), 2.0 * e, sand_height(x, z - e) - sand_height(x, z + e)).normalized()
			row.append(mb.add_vertex(Vector3(x, y, z), n, Vector2(float(i) / nx, float(j) / nz)))
		ids.append(row)
	for i in nx:
		for j in nz:
			mb.add_quad(ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1])
	var sand_mi := MeshInstance3D.new()
	sand_mi.mesh = mb.commit()
	sand_mi.material_override = _mat({"front_sand_z": 2.25}, SAND_SHADER)
	sand_mats.append(sand_mi.material_override)
	add_child(sand_mi)
	# vach cat nhin qua kinh (truoc, trai, phai)
	var sk := MeshBuilder.new()
	var edges := [
		[Vector3(-hw, 0, hd), Vector3(hw, 0, hd), Vector3(0, 0, 1)],
		[Vector3(-hw, 0, -hd), Vector3(-hw, 0, hd), Vector3(-1, 0, 0)],
		[Vector3(hw, 0, hd), Vector3(hw, 0, -hd), Vector3(1, 0, 0)],
	]
	for ed in edges:
		var a: Vector3 = ed[0]
		var b: Vector3 = ed[1]
		var n: Vector3 = ed[2]
		var steps := 64
		var prev_b := -1
		var prev_t := -1
		for s in steps + 1:
			var p := a.lerp(b, float(s) / steps)
			var top := sand_height(p.x, p.z)
			var ib := sk.add_vertex(Vector3(p.x, 0.0, p.z), n, Vector2(float(s) / steps, 0))
			var it := sk.add_vertex(Vector3(p.x, top, p.z), n, Vector2(float(s) / steps, 1))
			if prev_b >= 0:
				sk.add_quad(prev_b, ib, it, prev_t)
			prev_b = ib
			prev_t = it
	var skirt := MeshInstance3D.new()
	skirt.mesh = sk.commit()
	skirt.material_override = _mat({"side_dark": 1.0, "front_sand_z": 2.25}, SAND_SHADER)
	sand_mats.append(skirt.material_override)
	add_child(skirt)

	# ---- nen sau be ----
	var q := QuadMesh.new()
	q.size = Vector2(TANK_W, TANK_H + 0.4)
	bg_mat = _mat({}, BG_SHADER)
	var bg := MeshInstance3D.new()
	bg.mesh = q
	bg.material_override = bg_mat
	bg.position = Vector3(0, TANK_H * 0.5 - 0.1, -TANK_D * 0.5 + 0.01)
	bg.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(bg)

	# ---- mat nuoc ----
	var pm := PlaneMesh.new()
	pm.size = Vector2(TANK_W - 0.04, TANK_D - 0.04)
	pm.subdivide_width = 100
	pm.subdivide_depth = 30
	water_mat = _mat({}, WATER_SHADER)
	var water := MeshInstance3D.new()
	water.mesh = pm
	water.material_override = water_mat
	water.position = Vector3(0, WATER_Y, 0)
	water.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(water)

	# ---- kinh ----
	var glass := StandardMaterial3D.new()
	glass.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	glass.albedo_color = Color(0.85, 0.97, 1.0, 0.025)
	glass.roughness = 0.02
	glass.metallic_specular = 1.0
	glass.cull_mode = BaseMaterial3D.CULL_DISABLED
	var gl_front := _box(Vector3(TANK_W, TANK_H, 0.03), Vector3(0, TANK_H * 0.5, TANK_D * 0.5 + 0.02), glass)
	gl_front.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for sx in [-1.0, 1.0]:
		var g := _box(Vector3(0.03, TANK_H, TANK_D), Vector3(sx * (TANK_W * 0.5 + 0.02), TANK_H * 0.5, 0), glass)
		g.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	# ---- be kinh tran khong vien (kieu be thuy sinh), canh kinh xanh nhat ----
	var edge := StandardMaterial3D.new()
	edge.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	edge.albedo_color = Color(0.5, 0.8, 0.72, 0.22)
	edge.roughness = 0.05
	edge.metallic_specular = 1.0
	var t := 0.05
	var W := TANK_W + 0.06
	var D := TANK_D + 0.06
	for yy in [0.0, TANK_H]:
		_box(Vector3(W, t, t), Vector3(0, yy, D * 0.5), edge)
		_box(Vector3(W, t, t), Vector3(0, yy, -D * 0.5), edge)
		_box(Vector3(t, t, D), Vector3(-W * 0.5, yy, 0), edge)
		_box(Vector3(t, t, D), Vector3(W * 0.5, yy, 0), edge)
	for cx in [-W * 0.5, W * 0.5]:
		for cz in [-D * 0.5, D * 0.5]:
			_box(Vector3(t, TANK_H, t), Vector3(cx, TANK_H * 0.5, cz), edge)
	# ---- kieu tu go + den treo (be thuy sinh) ----
	cab_wood = Node3D.new()
	add_child(cab_wood)
	# den LED thuy sinh treo phia tren
	var alu := StandardMaterial3D.new()
	alu.albedo_color = Color(0.7, 0.72, 0.75)
	alu.metallic = 0.9
	alu.roughness = 0.3
	_box(Vector3(TANK_W - 0.4, 0.12, 1.4), Vector3(0, TANK_H + 1.3, 0.2), alu, cab_wood)
	led_mat = StandardMaterial3D.new()
	led_mat.albedo_color = Color(0.9, 0.97, 1.0)
	led_mat.emission_enabled = true
	led_mat.emission = Color(0.9, 0.97, 1.0)
	led_mat.emission_energy_multiplier = 4.0
	_box(Vector3(TANK_W - 0.6, 0.02, 1.2), Vector3(0, TANK_H + 1.23, 0.2), led_mat, cab_wood)
	var cable := StandardMaterial3D.new()
	cable.albedo_color = Color(0.1, 0.1, 0.1)
	for cx2 in [-TANK_W * 0.4, TANK_W * 0.4]:
		_box(Vector3(0.015, 6.0, 0.015), Vector3(cx2, TANK_H + 4.3, 0.2), cable, cab_wood)
	# tham lot day va tu go soi
	var mat_pad := StandardMaterial3D.new()
	mat_pad.albedo_color = Color(0.05, 0.05, 0.05)
	_box(Vector3(TANK_W + 0.1, 0.04, TANK_D + 0.1), Vector3(0, -0.03, 0), mat_pad)
	var wood := StandardMaterial3D.new()
	wood.albedo_color = Color(0.32, 0.22, 0.14)
	wood.roughness = 0.55
	_box(Vector3(W + 0.6, 3.0, D + 0.6), Vector3(0, -1.55, 0), wood, cab_wood)
	_build_led_cabinet(W, D)
	var room := StandardMaterial3D.new()
	room.albedo_color = Color(0.06, 0.065, 0.07)
	room.roughness = 0.9
	_box(Vector3(60, 0.1, 40), Vector3(0, -3.1, 0), room)
	_box(Vector3(60, 30, 0.1), Vector3(0, 10, -9), room)


## Tu da marble den vien LED xanh, chu neon va man hinh thong so nuoc (kieu be "gaming").
func _build_led_cabinet(W: float, D: float) -> void:
	cab_led = Node3D.new()
	add_child(cab_led)
	var marble := ShaderMaterial.new()
	marble.shader = preload("res://shaders/decor.gdshader")
	for kv in [["albedo", Color(0.06, 0.06, 0.08)], ["albedo2", Color(0.015, 0.015, 0.025)], ["noise_scale", 0.7],
			["veins", 0.3], ["vein_color", Color(0.28, 0.28, 0.36)], ["roughness_v", 0.12], ["caustic_strength", 0.0]]:
		marble.set_shader_parameter(kv[0], kv[1])
	var cw := W + 0.6
	var cd := D + 0.6
	var front_z := cd * 0.5
	_box(Vector3(cw, 3.0, cd), Vector3(0, -1.55, 0), marble, cab_led)
	var neon := StandardMaterial3D.new()
	neon.albedo_color = Color(0.0, 0.0, 0.0)
	neon.emission_enabled = true
	neon.emission = Color(0.2, 0.45, 1.0)
	neon.emission_energy_multiplier = 4.0
	# day LED vien tu va nap be
	_box(Vector3(cw, 0.035, 0.04), Vector3(0, -0.1, front_z + 0.02), neon, cab_led)
	_box(Vector3(cw, 0.035, 0.04), Vector3(0, -3.0, front_z + 0.02), neon, cab_led)
	for k in 5:
		var x := lerpf(-cw * 0.5 + 0.02, cw * 0.5 - 0.02, float(k) / 4.0)
		_box(Vector3(0.025, 2.85, 0.03), Vector3(x, -1.55, front_z + 0.015), neon, cab_led)
	var lid := StandardMaterial3D.new()
	lid.albedo_color = Color(0.03, 0.03, 0.04)
	lid.roughness = 0.3
	_box(Vector3(W + 0.1, 0.1, 0.35), Vector3(0, TANK_H + 0.05, D * 0.5 - 0.15), lid, cab_led)
	_box(Vector3(W + 0.1, 0.1, 0.35), Vector3(0, TANK_H + 0.05, -D * 0.5 + 0.15), lid, cab_led)
	_box(Vector3(W - 0.2, 0.02, 0.06), Vector3(0, TANK_H - 0.01, D * 0.5 - 0.2), neon, cab_led)
	_box(Vector3(W - 0.2, 0.02, 0.06), Vector3(0, TANK_H - 0.01, -D * 0.5 + 0.2), neon, cab_led)
	# chu neon
	var script_font := SystemFont.new()
	script_font.font_names = PackedStringArray(["Segoe Script", "Brush Script MT", "Segoe UI"])
	script_font.font_italic = true
	var title := Label3D.new()
	title.text = "Bể Cá Mơ Ước"
	title.font = script_font
	title.font_size = 120
	title.pixel_size = 0.0045
	title.modulate = Color(0.55, 0.8, 2.4)
	title.outline_modulate = Color(0.1, 0.3, 1.0, 0.7)
	title.outline_size = 16
	title.shaded = false
	title.position = Vector3(0, -1.45, front_z + 0.03)
	cab_led.add_child(title)
	var sub := Label3D.new()
	sub.text = "Mơ lớn  ·  Nuôi cá"
	sub.font = script_font
	sub.font_size = 64
	sub.pixel_size = 0.0045
	sub.modulate = Color(0.45, 0.7, 2.0)
	sub.outline_size = 10
	sub.outline_modulate = Color(0.1, 0.3, 1.0, 0.6)
	sub.shaded = false
	sub.position = Vector3(0, -2.05, front_z + 0.03)
	cab_led.add_child(sub)
	# man hinh thong so nuoc
	var screen := StandardMaterial3D.new()
	screen.albedo_color = Color(0.01, 0.02, 0.05)
	screen.roughness = 0.05
	_box(Vector3(1.5, 1.4, 0.04), Vector3(cw * 0.5 - 1.25, -1.55, front_z + 0.02), screen, cab_led)
	var info := Label3D.new()
	info.text = "26.5 °C\n7.2 pH\n0.0 ppm"
	info.font_size = 64
	info.pixel_size = 0.0045
	info.line_spacing = 8
	info.modulate = Color(0.5, 0.85, 2.2)
	info.shaded = false
	info.position = Vector3(cw * 0.5 - 1.25, -1.55, front_z + 0.05)
	cab_led.add_child(info)
	var glow := OmniLight3D.new()
	glow.light_color = Color(0.25, 0.45, 1.0)
	glow.light_energy = 2.0
	glow.omni_range = 6.0
	glow.position = Vector3(0, -2.0, front_z + 1.5)
	cab_led.add_child(glow)
	# ke tren be: den LED duoi ke, chau cay va day leo rủ xuong
	var shelf_mat := StandardMaterial3D.new()
	shelf_mat.albedo_color = Color(0.05, 0.05, 0.06)
	shelf_mat.roughness = 0.35
	var shelf_y := TANK_H + 1.9
	_box(Vector3(cw, 0.12, 1.3), Vector3(0, shelf_y, -0.4), shelf_mat, cab_led)
	_box(Vector3(cw - 0.2, 0.02, 0.05), Vector3(0, shelf_y - 0.07, 0.2), neon, cab_led)
	var pot_mat := StandardMaterial3D.new()
	pot_mat.albedo_color = Color(0.12, 0.12, 0.13)
	pot_mat.roughness = 0.5
	var seed_i := 900
	for px in [-8.2, -2.6, 3.4, 8.6]:
		var pot := CylinderMesh.new()
		pot.top_radius = 0.32
		pot.bottom_radius = 0.24
		pot.height = 0.5
		var pmi := MeshInstance3D.new()
		pmi.mesh = pot
		pmi.material_override = pot_mat
		pmi.position = Vector3(px, shelf_y + 0.31, -0.4)
		cab_led.add_child(pmi)
		var plant := decor_builder.build("crypto", seed_i)
		plant.position = Vector3(px, shelf_y + 0.5, -0.4)
		plant.scale = Vector3.ONE * 1.5
		cab_led.add_child(plant)
		seed_i += 1
	for vx in [-9.6, -5.4, -0.6, 6.0, 9.7]:
		var vine := decor_builder.build("rong", seed_i)
		vine.position = Vector3(vx, shelf_y - 0.02, 0.15)
		vine.rotation = Vector3(PI, rng.randf() * TAU, 0)
		vine.scale = Vector3(0.45, 0.32, 0.45)
		cab_led.add_child(vine)
		seed_i += 1
	cab_led.visible = false


func _build_effects() -> void:
	# tia sang chieu xuyen nuoc
	for i in 13:
		var q := QuadMesh.new()
		q.size = Vector2(rng.randf_range(0.8, 1.6), 7.5)
		var m := ShaderMaterial.new()
		m.shader = RAY_SHADER
		m.set_shader_parameter("offset", rng.randf() * 20.0)
		ray_mats.append(m)
		var mi := MeshInstance3D.new()
		mi.mesh = q
		mi.material_override = m
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.position = Vector3(-8.7 + i * 1.45 + rng.randf_range(-0.3, 0.3), WATER_Y - 3.5, rng.randf_range(-2.0, 1.0))
		mi.rotation = Vector3(0, rng.randf_range(-0.25, 0.25), rng.randf_range(0.15, 0.3))
		add_child(mi)
	# hat li ti lo lung trong nuoc
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 1.0])
	g.colors = PackedColorArray([Color(1, 1, 1, 0.9), Color(1, 1, 1, 0)])
	var tex := GradientTexture2D.new()
	tex.gradient = g
	tex.fill = GradientTexture2D.FILL_RADIAL
	tex.fill_from = Vector2(0.5, 0.5)
	tex.fill_to = Vector2(1.0, 0.5)
	tex.width = 32
	tex.height = 32
	var dm := StandardMaterial3D.new()
	dm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	dm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	dm.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	dm.albedo_texture = tex
	dm.albedo_color = Color(0.8, 0.95, 1.0, 0.35)
	var dq := QuadMesh.new()
	dq.size = Vector2(0.035, 0.035)
	dq.material = dm
	var p := GPUParticles3D.new()
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(TANK_W * 0.5 - 0.2, (WATER_Y - 0.6) * 0.5, TANK_D * 0.5 - 0.2)
	pm.gravity = Vector3(0, -0.02, 0)
	pm.initial_velocity_min = 0.0
	pm.initial_velocity_max = 0.05
	pm.spread = 180.0
	pm.turbulence_enabled = true
	pm.turbulence_noise_strength = 0.4
	pm.turbulence_influence_min = 0.01
	pm.turbulence_influence_max = 0.03
	pm.scale_min = 0.6
	pm.scale_max = 1.8
	p.process_material = pm
	p.draw_pass_1 = dq
	p.amount = 550
	p.lifetime = 14.0
	p.preprocess = 14.0
	p.position = Vector3(0, (WATER_Y + 0.6) * 0.5, 0)
	p.visibility_aabb = AABB(Vector3(-11, -4, -4), Vector3(22, 8, 8))
	add_child(p)
	# vong danh dau cho dat vat
	var tm := TorusMesh.new()
	tm.inner_radius = 0.42
	tm.outer_radius = 0.5
	var mm := StandardMaterial3D.new()
	mm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mm.albedo_color = Color(0.3, 1.0, 0.9, 0.7)
	mm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mm.no_depth_test = true
	marker = MeshInstance3D.new()
	marker.mesh = tm
	marker.material_override = mm
	marker.visible = false
	marker.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(marker)


func _build_camera() -> void:
	cam = Camera3D.new()
	cam.fov = 50.0
	cam.near = 0.05
	cam.far = 120.0
	add_child(cam)
	cam.current = true
	# lam mo hau canh nhe nhu chup may anh
	cam_attr = CameraAttributesPractical.new()
	cam_attr.dof_blur_far_enabled = true
	cam_attr.dof_blur_far_transition = 4.0
	cam_attr.dof_blur_amount = 0.05
	cam.attributes = cam_attr
	_update_camera(1.0)


# =================================================================== khung canh

func apply_theme(i: int) -> void:
	theme_idx = clampi(i, 0, themes.size() - 1)
	var t: Dictionary = themes[theme_idx]
	sun.light_color = t["sun"]
	sun.light_energy = t["sun_e"]
	sun.rotation_degrees = t["sun_rot"]
	env.fog_light_color = t["fog"]
	env.fog_density = t["fog_d"]
	env.ambient_light_color = t["amb"]
	env.ambient_light_energy = t["amb_e"]
	env.glow_intensity = t["glow"]
	bg_mat.set_shader_parameter("top_color", t["bg_top"])
	bg_mat.set_shader_parameter("bottom_color", t["bg_bot"])
	bg_mat.set_shader_parameter("far_hills", t.get("far", 1.0))
	water_mat.set_shader_parameter("water_color", t["water"])
	for m in ray_mats:
		m.set_shader_parameter("ray_color", t["ray"])
		m.set_shader_parameter("strength", t["ray_s"])
	var sun_c: Color = t["sun"]
	led_mat.emission = sun_c.lerp(Color.WHITE, 0.5)
	var led_style: bool = t.get("cab", "go") == "led"
	cab_led.visible = led_style
	cab_wood.visible = not led_style
	for m in sand_mats:
		m.set_shader_parameter("front_sand_z", t.get("sand_z", 2.25))
		m.set_shader_parameter("sand_a", t.get("sand_a", Color(0.72, 0.66, 0.56)))
		m.set_shader_parameter("sand_b", t.get("sand_b", Color(0.48, 0.43, 0.36)))
	_apply_theme_params()


## Day mau caustic va do "dem" vao moi material (goi lai khi co vat/ca moi).
func _apply_theme_params() -> void:
	var t: Dictionary = themes[theme_idx]
	var all: Array = scene_mats + fish_mats + decor_builder.mats.values()
	for m in all:
		m.set_shader_parameter("caustic_color", t["caustic"])
		m.set_shader_parameter("caustic_strength", t["caustic_s"])
		m.set_shader_parameter("night", t["night"])
	var lamp: float = t["lamp"]
	for l in get_tree().get_nodes_in_group("night_lamp"):
		var base: float = l.get_meta("base_energy", 1.0)
		l.light_energy = base * (0.15 + lamp * 1.2)


# =================================================================== ca

func _fish_mesh(id: String) -> ArrayMesh:
	if fish_mesh_cache.has(id):
		return fish_mesh_cache[id]
	var sp: Dictionary = fish_defs[id]
	var mesh := FishMesh.build(sp)
	var body := ShaderMaterial.new()
	body.shader = FISH_BODY
	body.set_shader_parameter("top_color", sp.get("top", Color.ORANGE))
	body.set_shader_parameter("belly_color", sp.get("belly", Color.WHITE))
	body.set_shader_parameter("body_h", sp.get("h", 0.4))
	body.set_shader_parameter("rear_color", sp.get("rear", Color.RED))
	body.set_shader_parameter("rear_amount", sp.get("rear_amount", 0.0))
	body.set_shader_parameter("rear_u", sp.get("rear_u", 0.45))
	body.set_shader_parameter("front_color", sp.get("front", Color.RED))
	body.set_shader_parameter("front_amount", sp.get("front_amount", 0.0))
	body.set_shader_parameter("front_u", sp.get("front_u", 0.85))
	body.set_shader_parameter("stripe_color", sp.get("stripe", Color.WHITE))
	body.set_shader_parameter("stripe_edge", sp.get("stripe_edge", Color.BLACK))
	body.set_shader_parameter("stripe_count", sp.get("stripes", 0.0))
	body.set_shader_parameter("stripe_width", sp.get("stripe_w", 0.25))
	body.set_shader_parameter("stripe_edge_w", sp.get("stripe_edge_w", 0.0))
	var su: Array = sp.get("stripe_u", [0.25, 0.95])
	body.set_shader_parameter("stripe_u0", su[0])
	body.set_shader_parameter("stripe_u1", su[1])
	body.set_shader_parameter("stripe_wave", sp.get("stripe_wave", 0.0))
	body.set_shader_parameter("spots", sp.get("spots", 0.0))
	body.set_shader_parameter("spot_color", sp.get("spot", Color.RED))
	body.set_shader_parameter("spot_scale", sp.get("spot_scale", 6.0))
	body.set_shader_parameter("seed", float(fish_mesh_cache.size()) * 3.7)
	body.set_shader_parameter("glow", sp.get("glow", 0.0))
	body.set_shader_parameter("glow_color", sp.get("glow_color", Color.BLACK))
	body.set_shader_parameter("glow_y", sp.get("glow_y", 0.08))
	body.set_shader_parameter("glow_w", sp.get("glow_w", 0.03))
	body.set_shader_parameter("sheen_color", sp.get("sheen", Color.WHITE))
	body.set_shader_parameter("sheen", sp.get("sheen_amt", 0.35))
	body.set_shader_parameter("metal", sp.get("metal", 0.25))
	body.set_shader_parameter("eye_r", 0.06 if float(sp.get("size", 0.6)) < 0.45 else 0.045)
	var fin := ShaderMaterial.new()
	fin.shader = FISH_FIN
	fin.set_shader_parameter("fin_color", sp.get("fin", Color.ORANGE))
	fin.set_shader_parameter("fin_tip", sp.get("fin_tip", Color.WHITE))
	fin.set_shader_parameter("fin_alpha", sp.get("fin_alpha", 0.7))
	fin.set_shader_parameter("flutter", 0.1 if sp.get("long_fins", false) else 0.05)
	fin.set_shader_parameter("glow_color", sp.get("glow_color", Color.BLACK))
	fin.set_shader_parameter("fin_glow", sp.get("fin_glow", 0.0))
	mesh.surface_set_material(0, body)
	mesh.surface_set_material(1, fin)
	fish_mats.append(body)
	fish_mats.append(fin)
	fish_mesh_cache[id] = mesh
	_apply_theme_params()
	return mesh


## Tha mot con ca. pos = null thi tha ngau nhien.
func spawn_fish(id: String, pos = null) -> bool:
	if not fish_defs.has(id):
		return false
	if fishes.size() >= MAX_FISH:
		toast("Bể đã đủ %d con cá rồi!" % MAX_FISH)
		return false
	var f: FishScript = FishScript.new()
	fish_root.add_child(f)
	var lo := swim_min()
	var hi := swim_max()
	var p: Vector3
	if pos == null:
		p = Vector3(rng.randf_range(lo.x, hi.x), rng.randf_range(lo.y + 1.0, hi.y), rng.randf_range(lo.z, hi.z))
	else:
		p = pos
		p += Vector3(rng.randf_range(-0.3, 0.3), rng.randf_range(-0.2, 0.2), rng.randf_range(-0.3, 0.3))
	p = p.clamp(lo, hi)
	f.global_position = p
	f.setup(fish_defs[id], _fish_mesh(id), self, rng)
	fishes.append(f)
	_mark_dirty()
	return true


func school_point(id: String) -> Vector3:
	if not school_points.has(id):
		_new_school_point(id)
	return school_points[id]


func _new_school_point(id: String) -> void:
	var lo := swim_min()
	var hi := swim_max()
	var zone: Array = fish_defs[id].get("zone", [0.3, 0.7])
	school_points[id] = Vector3(rng.randf_range(lo.x + 1.0, hi.x - 1.0), lerpf(lo.y, hi.y, rng.randf_range(float(zone[0]), float(zone[1]))), rng.randf_range(lo.z + 0.6, hi.z - 0.6))


func remove_fish(f: Node3D) -> void:
	fishes.erase(f)
	f.queue_free()
	_mark_dirty()


# =================================================================== thuc an

func drop_food(x: float, z: float) -> void:
	for i in 8:
		var mi := MeshInstance3D.new()
		mi.mesh = food_mesh
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		food_root.add_child(mi)
		mi.global_position = Vector3(clampf(x + rng.randf_range(-0.5, 0.5), -5.6, 5.6), WATER_Y - 0.05, clampf(z + rng.randf_range(-0.4, 0.4), -2.6, 2.6))
		mi.set_meta("age", 0.0)
		mi.set_meta("ph", rng.randf() * TAU)
		mi.set_meta("vy", rng.randf_range(0.22, 0.4))
		foods.append(mi)


func nearest_food(p: Vector3) -> Node3D:
	var best: Node3D = null
	var bd := 7.0
	for f in foods:
		var d: float = p.distance_to(f.global_position)
		if d < bd:
			bd = d
			best = f
	return best


func eat_food(f: Node3D) -> void:
	if foods.has(f):
		foods.erase(f)
		f.queue_free()


func _update_food(delta: float) -> void:
	for i in range(foods.size() - 1, -1, -1):
		var f: Node3D = foods[i]
		var age: float = f.get_meta("age") + delta
		f.set_meta("age", age)
		var p := f.global_position
		var floor_y := sand_height(p.x, p.z) + 0.03
		if p.y > floor_y:
			var ph: float = f.get_meta("ph")
			p.y = maxf(p.y - float(f.get_meta("vy")) * delta, floor_y)
			p.x += sin(age * 2.0 + ph) * 0.08 * delta
			f.global_position = p
		if age > 35.0:
			foods.remove_at(i)
			f.queue_free()


# =================================================================== trang tri

func place_decor(id: String, x: float, z: float, r: float, s: float, seed_v: int, mark := true) -> void:
	if decors.size() >= MAX_DECOR:
		toast("Bể đã quá nhiều đồ trang trí rồi!")
		return
	# ham do cao nen theo toa do cuc bo cua vat (de cay/tham bam theo mat nen)
	var cy := sand_height(x, z) - 0.05
	var bas := Basis(Vector3.UP, r).scaled(Vector3.ONE * s)
	var ground := func(lx: float, lz: float) -> float:
		var w: Vector3 = bas * Vector3(lx, 0.0, lz)
		return (sand_height(x + w.x, z + w.z) - 0.03 - cy) / s
	var node := decor_builder.build(id, seed_v, ground)
	decor_root.add_child(node)
	node.position = Vector3(x, cy, z)
	node.rotation.y = r
	node.scale = Vector3.ONE * s
	decors.append({"node": node, "data": {"t": id, "x": snappedf(x, 0.01), "z": snappedf(z, 0.01), "r": snappedf(r, 0.01), "s": s, "seed": seed_v}})
	_apply_theme_params()
	if mark:
		_mark_dirty()


func _nearest_decor(p: Vector3, max_d: float) -> int:
	var best := -1
	var bd := max_d
	for i in decors.size():
		var n: Node3D = decors[i]["node"]
		var d := Vector2(n.position.x - p.x, n.position.z - p.z).length()
		if d < bd:
			bd = d
			best = i
	return best


func remove_decor(i: int) -> void:
	var n: Node3D = decors[i]["node"]
	decors.remove_at(i)
	n.queue_free()
	_mark_dirty()


func clear_all(fish := true, decor := true) -> void:
	if fish:
		for f in fishes:
			f.queue_free()
		fishes.clear()
	if decor:
		for e in decors:
			e["node"].queue_free()
		decors.clear()
	for f in foods:
		f.queue_free()
	foods.clear()


# =================================================================== luu / nap

func _mark_dirty() -> void:
	if not wallpaper_mode:
		dirty_t = 0.6
	_update_counts()


func save_state() -> void:
	var d := {"v": SAVE_VERSION, "theme": theme_idx, "fish": [], "decor": []}
	for f in fishes:
		d["fish"].append({"s": f.species["id"]})
	for e in decors:
		d["decor"].append(e["data"])
	var fa := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if fa == null:
		return
	fa.store_string(JSON.stringify(d, "\t"))
	fa.close()
	save_mtime = FileAccess.get_modified_time(SAVE_PATH)


func _load_or_default() -> void:
	var data: Dictionary = {}
	if FileAccess.file_exists(SAVE_PATH):
		var parsed = JSON.parse_string(FileAccess.get_file_as_string(SAVE_PATH))
		if parsed is Dictionary and int(parsed.get("v", 1)) >= SAVE_VERSION:
			data = parsed
	var fresh := data.is_empty()
	if fresh:
		data = Catalog.starter_tank()
	_load_data(data)
	if fresh and not wallpaper_mode:
		save_state()


func _load_data(data: Dictionary) -> void:
	clear_all()
	apply_theme(int(data.get("theme", 0)))
	for e in data.get("decor", []):
		if e is Dictionary and decor_defs.has(e.get("t", "")):
			place_decor(String(e["t"]), float(e.get("x", 0)), float(e.get("z", 0)), float(e.get("r", 0)), float(e.get("s", 1)), int(e.get("seed", 1)), false)
	for f in data.get("fish", []):
		if f is Dictionary:
			spawn_fish(String(f.get("s", "")))
	dirty_t = -1.0
	_update_counts()
	if ui_root != null:
		_show_category(tool_cat)


# =================================================================== vong lap

func _process(delta: float) -> void:
	_update_camera(delta)
	_update_food(delta)
	school_timer -= delta
	if school_timer <= 0.0:
		school_timer = rng.randf_range(4.0, 8.0)
		for id in school_points.keys():
			_new_school_point(id)
	if dirty_t >= 0.0:
		dirty_t -= delta
		if dirty_t < 0.0:
			save_state()
	if confirm_t > 0.0:
		confirm_t -= delta
		if confirm_t <= 0.0:
			confirm_key = ""
	if toast_label != null and toast_t > 0.0:
		toast_t -= delta
		toast_label.modulate.a = clampf(toast_t, 0.0, 1.0)
	# hinh nen: tu nap lai khi ban luu be ca o cua so choi
	if wallpaper_mode:
		reload_t -= delta
		if reload_t <= 0.0:
			reload_t = 3.0
			if FileAccess.file_exists(SAVE_PATH):
				var mt := FileAccess.get_modified_time(SAVE_PATH)
				if mt != save_mtime:
					save_mtime = mt
					_load_or_default()
		# thinh thoang tu rac thuc an cho ca boi nhon nhip
		if rng.randf() < delta / 90.0:
			drop_food(rng.randf_range(-TANK_W * 0.4, TANK_W * 0.4), rng.randf_range(-1.5, 1.5))
	_update_marker()


func _update_camera(delta: float) -> void:
	var ty := yaw
	var tp := pitch
	var td := dist
	var tf := 50.0
	if preview_mode or auto_drift:
		drift_t += delta
	if preview_mode:
		ty = 0.07 * sin(drift_t * 0.05)
		tp = 0.01 + 0.015 * sin(drift_t * 0.031)
		td = 15.6 + 0.3 * sin(drift_t * 0.043)
		tf = 50.0
	elif auto_drift:
		ty = yaw + 0.35 * sin(drift_t * 0.06)
		tp = pitch + 0.06 * sin(drift_t * 0.04)
	var k := clampf(delta * 4.0, 0.0, 1.0)
	cur_yaw = lerpf(cur_yaw, ty, k)
	cur_pitch = lerpf(cur_pitch, tp, k)
	cur_dist = lerpf(cur_dist, td, k)
	cur_fov = lerpf(cur_fov, tf, k)
	cam.fov = cur_fov
	if cam_attr != null:
		cam_attr.dof_blur_far_distance = cur_dist + 1.8
	cam.position = cam_target + Vector3(sin(cur_yaw) * cos(cur_pitch), sin(cur_pitch), cos(cur_yaw) * cos(cur_pitch)) * cur_dist
	cam.look_at(cam_target, Vector3.UP)


# =================================================================== chuot / phim

## Tim diem tren mat cat duoi con tro chuot (do theo tia).
func ray_to_sand(mpos: Vector2):
	var o := cam.project_ray_origin(mpos)
	var d := cam.project_ray_normal(mpos)
	var hw := TANK_W * 0.5 - 0.05
	var hd := TANK_D * 0.5 - 0.05
	var t := 0.0
	while t < 45.0:
		var p := o + d * t
		if absf(p.x) <= hw and absf(p.z) <= hd and p.y <= sand_height(p.x, p.z) and p.y > -0.5:
			return p
		t += 0.03
	return null


## Diem giua be ma tia chuot di qua (de tha ca).
func ray_to_mid(mpos: Vector2) -> Vector3:
	var o := cam.project_ray_origin(mpos)
	var d := cam.project_ray_normal(mpos)
	var fwd := -cam.global_basis.z
	var denom := d.dot(fwd)
	var t := 10.0
	if absf(denom) > 0.001:
		t = (cam_target - o).dot(fwd) / denom
	return (o + d * t).clamp(swim_min(), swim_max())


func _fish_under(mpos: Vector2):
	var o := cam.project_ray_origin(mpos)
	var d := cam.project_ray_normal(mpos)
	var best = null
	var bd := 9999.0
	for f in fishes:
		var v: Vector3 = f.global_position - o
		var along := v.dot(d)
		if along < 0.0:
			continue
		var off := (v - d * along).length()
		var lim: float = 0.25 + f.size * 0.35
		if off < lim and along < bd:
			bd = along
			best = f
	return best


func _is_decor_tool() -> bool:
	return tool_cat == "cay" or tool_cat == "da" or tool_cat == "trang_tri"


func _update_marker() -> void:
	if marker == null:
		return
	var want := false
	if not preview_mode and (_is_decor_tool() and selected != "") or tool_cat == "an" or tool_cat == "xoa":
		var hit = ray_to_sand(last_mouse)
		if hit != null:
			want = true
			var hp: Vector3 = hit
			marker.global_position = hp + Vector3(0, 0.05, 0)
			var mm: StandardMaterial3D = marker.material_override
			if tool_cat == "xoa":
				mm.albedo_color = Color(1.0, 0.3, 0.3, 0.7)
			elif tool_cat == "an":
				mm.albedo_color = Color(1.0, 0.8, 0.3, 0.7)
			else:
				mm.albedo_color = Color(0.3, 1.0, 0.9, 0.7)
	marker.visible = want and not preview_mode


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		last_mouse = event.position
		if dragging and not preview_mode:
			yaw = clampf(yaw - event.relative.x * 0.005, -1.25, 1.25)
			pitch = clampf(pitch + event.relative.y * 0.004, -0.25, 1.2)
	elif event is InputEventMouseButton:
		last_mouse = event.position
		if event.button_index == MOUSE_BUTTON_RIGHT:
			dragging = event.pressed
		elif event.button_index == MOUSE_BUTTON_WHEEL_UP and event.pressed and not preview_mode:
			dist = clampf(dist * 0.9, 5.0, 32.0)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN and event.pressed and not preview_mode:
			dist = clampf(dist * 1.1, 5.0, 32.0)
		elif event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			_click(event.position, event.shift_pressed)
	elif event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_ESCAPE:
				if preview_mode and not wallpaper_mode:
					set_preview(false)
			KEY_F:
				drop_food(rng.randf_range(-TANK_W * 0.4, TANK_W * 0.4), rng.randf_range(-1.5, 1.5))
			KEY_P:
				if not wallpaper_mode:
					set_preview(not preview_mode)
			KEY_K:
				if not wallpaper_mode:
					take_screenshot()
			KEY_L:
				if not wallpaper_mode:
					make_lively_package()
			KEY_H:
				if ui_layer != null and not preview_mode:
					ui_layer.visible = not ui_layer.visible
			KEY_F11:
				var w := get_window()
				w.mode = Window.MODE_WINDOWED if w.mode == Window.MODE_FULLSCREEN else Window.MODE_FULLSCREEN
			KEY_R:
				var hit = ray_to_sand(last_mouse)
				if hit != null:
					var i := _nearest_decor(hit, 1.5)
					if i >= 0:
						var n: Node3D = decors[i]["node"]
						n.rotation.y += PI / 6.0
						decors[i]["data"]["r"] = snappedf(n.rotation.y, 0.01)
						_mark_dirty()


func _click(mpos: Vector2, shift: bool) -> void:
	if wallpaper_mode or preview_mode:
		_drop_food_at(mpos)
		return
	if shift or tool_cat == "xoa":
		_remove_at(mpos)
		return
	match tool_cat:
		"ca":
			if selected != "":
				spawn_fish(selected, ray_to_mid(mpos))
		"an":
			_drop_food_at(mpos)
		"cay", "da", "trang_tri":
			if selected == "":
				toast("Chọn một món ở thanh dưới trước nhé")
				return
			var h2 = ray_to_sand(mpos)
			if h2 == null:
				return
			var hp: Vector3 = h2
			var x := clampf(hp.x, -5.3, 5.3)
			var z := clampf(hp.z, -2.4, 2.4)
			place_decor(selected, x, z, rng.randf() * TAU, rng.randf_range(0.85, 1.15), rng.randi_range(1, 99999))


func _drop_food_at(mpos: Vector2) -> void:
	var h = ray_to_sand(mpos)
	var p: Vector3
	if h != null:
		p = h
	else:
		p = ray_to_mid(mpos)
	drop_food(p.x, p.z)


func _remove_at(mpos: Vector2) -> void:
	var f = _fish_under(mpos)
	if f != null:
		remove_fish(f)
		toast("Đã vớt một con %s" % f.species["name"])
		return
	var h = ray_to_sand(mpos)
	if h != null:
		var i := _nearest_decor(h, 1.3)
		if i >= 0:
			var nm: String = decor_defs[decors[i]["data"]["t"]]["name"]
			remove_decor(i)
			toast("Đã dọn %s" % nm)


func set_preview(on: bool) -> void:
	preview_mode = on
	if ui_layer != null:
		ui_layer.visible = not on
	if on and not wallpaper_mode:
		toast("Chế độ hình nền xem thử: bấm Esc để quay lại")


# =================================================================== giao dien

func _style(bg: Color, border: Color, radius: int = 10, pad: int = 10) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.border_color = border
	s.set_border_width_all(1)
	s.set_corner_radius_all(radius)
	s.content_margin_left = pad
	s.content_margin_right = pad
	s.content_margin_top = pad * 0.6
	s.content_margin_bottom = pad * 0.6
	return s


func _build_ui() -> void:
	ui_theme = Theme.new()
	var font := SystemFont.new()
	font.font_names = PackedStringArray(["Segoe UI", "Arial", "Noto Sans", "DejaVu Sans", "sans-serif"])
	ui_theme.default_font = font
	ui_theme.default_font_size = 15
	ui_theme.set_stylebox("normal", "Button", _style(Color(0.05, 0.16, 0.24, 0.85), Color(0.2, 0.55, 0.7, 0.6)))
	ui_theme.set_stylebox("hover", "Button", _style(Color(0.08, 0.26, 0.38, 0.92), Color(0.35, 0.85, 1.0, 0.9)))
	ui_theme.set_stylebox("pressed", "Button", _style(Color(0.1, 0.42, 0.55, 0.95), Color(0.5, 1.0, 0.95, 1.0)))
	ui_theme.set_stylebox("hover_pressed", "Button", _style(Color(0.12, 0.48, 0.6, 0.95), Color(0.6, 1.0, 1.0, 1.0)))
	ui_theme.set_stylebox("focus", "Button", StyleBoxEmpty.new())
	ui_theme.set_color("font_color", "Button", Color(0.85, 0.95, 1.0))
	ui_theme.set_color("font_pressed_color", "Button", Color(1, 1, 1))
	ui_theme.set_color("font_hover_color", "Button", Color(1, 1, 1))
	ui_theme.set_color("font_hover_pressed_color", "Button", Color(1, 1, 1))
	ui_theme.set_stylebox("panel", "PanelContainer", _style(Color(0.01, 0.05, 0.09, 0.72), Color(0.2, 0.5, 0.65, 0.5), 14, 12))
	ui_theme.set_color("font_color", "Label", Color(0.85, 0.95, 1.0))

	ui_layer = CanvasLayer.new()
	add_child(ui_layer)
	ui_root = Control.new()
	ui_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	ui_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui_root.theme = ui_theme
	ui_layer.add_child(ui_root)

	# --- thanh tren ---
	var top := PanelContainer.new()
	top.set_anchors_preset(Control.PRESET_TOP_WIDE)
	top.offset_left = 10
	top.offset_right = -10
	top.offset_top = 10
	ui_root.add_child(top)
	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 8)
	top.add_child(hb)
	var title := Label.new()
	title.text = "BỂ CÁ MƠ ƯỚC"
	title.add_theme_font_size_override("font_size", 22)
	title.add_theme_color_override("font_color", Color(0.45, 1.0, 0.95))
	title.add_theme_color_override("font_shadow_color", Color(0.0, 0.4, 0.6, 0.8))
	title.add_theme_constant_override("shadow_offset_y", 2)
	hb.add_child(title)
	var sep := Control.new()
	sep.custom_minimum_size = Vector2(12, 0)
	hb.add_child(sep)
	var tabs := [["ca", "Cá"], ["cay", "Cây thủy sinh"], ["da", "Đá & Lũa"], ["trang_tri", "Trang trí"], ["canh", "Khung cảnh"], ["an", "Cho ăn"], ["xoa", "Dọn bớt"]]
	for tb in tabs:
		var b := Button.new()
		b.text = tb[1]
		b.toggle_mode = true
		b.button_group = tab_group
		b.button_pressed = tb[0] == tool_cat
		var cat: String = tb[0]
		b.pressed.connect(func(): _show_category(cat))
		hb.add_child(b)
	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hb.add_child(spacer)
	var b_prev := Button.new()
	b_prev.text = "Xem như hình nền"
	b_prev.pressed.connect(func(): set_preview(true))
	hb.add_child(b_prev)
	var b_shot := Button.new()
	b_shot.text = "Chụp ảnh"
	b_shot.pressed.connect(take_screenshot)
	hb.add_child(b_shot)
	var b_live := Button.new()
	b_live.text = "Tạo gói hình nền"
	b_live.add_theme_color_override("font_color", Color(1.0, 0.9, 0.5))
	b_live.pressed.connect(make_lively_package)
	hb.add_child(b_live)

	# --- thanh duoi ---
	var bottom := PanelContainer.new()
	bottom.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	bottom.offset_left = 10
	bottom.offset_right = -10
	bottom.offset_bottom = -10
	bottom.offset_top = -138
	ui_root.add_child(bottom)
	var vb := VBoxContainer.new()
	bottom.add_child(vb)
	var info := HBoxContainer.new()
	vb.add_child(info)
	hint_label = Label.new()
	hint_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hint_label.add_theme_color_override("font_color", Color(0.65, 0.85, 0.95))
	info.add_child(hint_label)
	count_label = Label.new()
	count_label.add_theme_color_override("font_color", Color(0.5, 1.0, 0.9))
	info.add_child(count_label)
	var sc := ScrollContainer.new()
	sc.custom_minimum_size = Vector2(0, 80)
	sc.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	vb.add_child(sc)
	item_box = HBoxContainer.new()
	item_box.add_theme_constant_override("separation", 8)
	sc.add_child(item_box)

	# --- thong bao ---
	toast_label = Label.new()
	toast_label.set_anchors_preset(Control.PRESET_CENTER_TOP)
	toast_label.offset_top = 80
	toast_label.offset_left = -400
	toast_label.offset_right = 400
	toast_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast_label.add_theme_font_size_override("font_size", 19)
	toast_label.add_theme_color_override("font_color", Color(1.0, 0.95, 0.7))
	toast_label.add_theme_color_override("font_outline_color", Color(0, 0.1, 0.2))
	toast_label.add_theme_constant_override("outline_size", 6)
	toast_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui_root.add_child(toast_label)

	_show_category(tool_cat)
	toast("Chào mừng tới Bể Cá Mơ Ước! Chọn cá và đồ trang trí ở thanh dưới.")


func _card(title_t: String, sub: String, accent: Color, toggle: bool, cb: Callable) -> Button:
	var b := Button.new()
	b.text = title_t + ("\n" + sub if sub != "" else "")
	b.custom_minimum_size = Vector2(168, 66)
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.clip_text = true
	if toggle:
		b.toggle_mode = true
		b.button_group = item_group
	var st := _style(Color(0.04, 0.13, 0.2, 0.9), accent.darkened(0.3), 10, 10)
	st.border_width_left = 6
	st.border_color = accent
	b.add_theme_stylebox_override("normal", st)
	b.pressed.connect(cb)
	item_box.add_child(b)
	return b


func _show_category(cat: String) -> void:
	tool_cat = cat
	if item_box == null:
		return
	for c in item_box.get_children():
		c.queue_free()
	item_group = ButtonGroup.new()
	match cat:
		"ca":
			hint_label.text = "Bấm thẻ để thả cá (cá đàn thả cả đàn). Bấm vào bể để thả thêm loài đang chọn. Chuột phải kéo: xoay | Lăn: phóng to"
			for id in fish_defs:
				var sp: Dictionary = fish_defs[id]
				var fid: String = id
				var b := _card(sp["name"], sp["desc"], sp.get("top", Color.WHITE), true, _on_fish_card.bind(fid))
				b.button_pressed = selected == fid
		"cay", "da", "trang_tri":
			hint_label.text = "Chọn một món rồi bấm lên nền cát để đặt. R: xoay món gần chuột | Shift + bấm: dọn"
			var accent := {"cay": Color(0.4, 1.0, 0.4), "da": Color(0.75, 0.7, 0.6), "trang_tri": Color(1.0, 0.8, 0.3)}
			if not decor_defs.has(selected) or decor_defs[selected]["cat"] != cat:
				selected = ""
			for id in decor_defs:
				var d: Dictionary = decor_defs[id]
				if d["cat"] != cat:
					continue
				var did: String = id
				var b := _card(d["name"], d["desc"], accent[cat], true, func(): selected = did)
				b.button_pressed = selected == did
		"canh":
			hint_label.text = "Mẫu bể dựng sẵn (bấm 2 lần) và ánh sáng, màu nước của bể"
			var presets := Catalog.preset_list()
			for i in presets.size():
				var pr: Dictionary = presets[i]
				_card("Mẫu: " + String(pr["name"]), pr["desc"], Color(1.0, 0.85, 0.4), false, _on_preset_card.bind(i))
			for i in themes.size():
				var t: Dictionary = themes[i]
				var ti: int = i
				var b := _card(t["name"], "Khung cảnh", t["bg_top"], true, _on_theme_card.bind(ti))
				b.button_pressed = i == theme_idx
			var bd := _card("Camera tự trôi", "Bật / tắt", Color(0.6, 0.8, 1.0), false, _on_drift_card)
			bd.toggle_mode = true
			bd.button_pressed = auto_drift
		"an":
			hint_label.text = "Bấm vào bể để rắc thức ăn, cá sẽ bơi tới đớp (phím F: rắc ngẫu nhiên)"
			_card("Rắc thức ăn", "Ở chỗ ngẫu nhiên", Color(1.0, 0.7, 0.3), false, func(): drop_food(rng.randf_range(-TANK_W * 0.4, TANK_W * 0.4), rng.randf_range(-1.5, 1.5)))
		"xoa":
			hint_label.text = "Bấm vào con cá hoặc món đồ trong bể để dọn đi"
			_card("Vớt con cá mới nhất", "", Color(1.0, 0.5, 0.4), false, _on_clear_card.bind("last"))
			_card("Vớt hết cá", "Bấm 2 lần để chắc chắn", Color(1.0, 0.3, 0.3), false, _on_clear_card.bind("fish"))
			_card("Dọn hết trang trí", "Bấm 2 lần để chắc chắn", Color(1.0, 0.3, 0.3), false, _on_clear_card.bind("decor"))
			_card("Về bể mẫu", "Bấm 2 lần để chắc chắn", Color(0.5, 0.8, 1.0), false, _on_clear_card.bind("reset"))
	_update_counts()


func _on_fish_card(fid: String) -> void:
	selected = fid
	var sp: Dictionary = fish_defs[fid]
	var n: int = int(sp.get("school", 1))
	for k in n:
		spawn_fish(fid)
	var count_txt := ("%d con " % n) if n > 1 else ""
	toast("Đã thả %s%s" % [count_txt, sp["name"]])


func _on_preset_card(pi: int) -> void:
	if _confirm("preset%d" % pi):
		var pr: Dictionary = Catalog.preset_list()[pi]
		_load_data(pr["tank"])
		save_state()
		toast("Đã dựng bể mẫu: " + String(pr["name"]))


func _on_theme_card(ti: int) -> void:
	apply_theme(ti)
	_mark_dirty()


func _on_drift_card() -> void:
	auto_drift = not auto_drift
	toast("Camera tự trôi: " + ("bật" if auto_drift else "tắt"))


func _on_clear_card(what: String) -> void:
	match what:
		"last":
			if not fishes.is_empty():
				remove_fish(fishes[fishes.size() - 1])
		"fish":
			if _confirm("fish"):
				clear_all(true, false)
				_mark_dirty()
		"decor":
			if _confirm("decor"):
				clear_all(false, true)
				_mark_dirty()
		"reset":
			if _confirm("reset"):
				_load_data(Catalog.starter_tank())
				save_state()


func _confirm(key: String) -> bool:
	if confirm_key == key and confirm_t > 0.0:
		confirm_key = ""
		return true
	confirm_key = key
	confirm_t = 2.5
	toast("Bấm lần nữa để xác nhận")
	return false


func _update_counts() -> void:
	if count_label != null:
		count_label.text = "Cá: %d/%d   Đồ trang trí: %d/%d" % [fishes.size(), MAX_FISH, decors.size(), MAX_DECOR]


func toast(msg: String) -> void:
	if toast_label == null:
		print(msg)
		return
	toast_label.text = msg
	toast_t = 3.5
	toast_label.modulate.a = 1.0


## Chup man hinh be ca (khong co giao dien).
func _grab_image() -> Image:
	var was := ui_layer != null and ui_layer.visible
	if ui_layer != null:
		ui_layer.visible = false
	marker.visible = false
	await get_tree().process_frame
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	if ui_layer != null:
		ui_layer.visible = was
	return img


func take_screenshot() -> void:
	var img: Image = await _grab_image()
	var dir := OS.get_system_dir(OS.SYSTEM_DIR_PICTURES)
	if dir == "":
		dir = OS.get_user_data_dir()
	var stamp := Time.get_datetime_string_from_system().replace(":", "-").replace("T", "_")
	var path := dir.path_join("BeCa_%s.png" % stamp)
	if img.save_png(path) == OK:
		toast("Đã lưu ảnh: " + path)
	else:
		toast("Không lưu được ảnh")


# =================================================================== goi hinh nen Lively

## Tao file zip de keo tha vao Lively Wallpaper.
## - Ban xuat (exe): zip chua exe nay.
## - Chay tu Godot: zip chua Godot + thu muc du an, chay bang "--path game".
func make_lively_package() -> void:
	toast("Đang đóng gói hình nền, chờ vài giây...")
	var img: Image = await _grab_image()
	await get_tree().process_frame
	var exe := OS.get_executable_path()
	var exported := OS.has_feature("template")
	var out_dir := OS.get_system_dir(OS.SYSTEM_DIR_DESKTOP)
	if out_dir == "" or not DirAccess.dir_exists_absolute(out_dir):
		out_dir = OS.get_user_data_dir()
	var zip_path := out_dir.path_join("BeCa-HinhNen-Lively.zip")
	var zp := ZIPPacker.new()
	if zp.open(zip_path) != OK:
		toast("Không tạo được file zip ở " + zip_path)
		return
	var thumb := img.duplicate() as Image
	thumb.resize(640, int(640.0 * img.get_height() / maxf(img.get_width(), 1.0)), Image.INTERPOLATE_BILINEAR)
	_zip_bytes(zp, "thumbnail.png", thumb.save_png_to_buffer())
	_zip_bytes(zp, "BeCa.exe", FileAccess.get_file_as_bytes(exe))
	var args := "-- --hinh-nen"
	if not exported:
		_zip_dir(zp, ProjectSettings.globalize_path("res://"), "game")
		args = "--path game -- --hinh-nen"
	var info := {
		"AppVersion": "1.0.0.0",
		"Title": "Bể Cá Mơ Ước",
		"Thumbnail": "thumbnail.png",
		"Preview": null,
		"Desc": "Bể cá 3D do bạn tự xây, cá bơi thật trên màn hình nền.",
		"Author": "fungame",
		"License": null,
		"Contact": null,
		"Type": 0,
		"FileName": "BeCa.exe",
		"Arguments": args,
		"IsAbsolutePath": false,
	}
	_zip_bytes(zp, "LivelyInfo.json", JSON.stringify(info, "  ").to_utf8_buffer())
	zp.close()
	save_state()
	toast("Xong! Kéo file %s vào cửa sổ Lively Wallpaper" % zip_path)
	OS.shell_show_in_file_manager(zip_path)


func _zip_bytes(zp: ZIPPacker, entry_name: String, data: PackedByteArray) -> void:
	zp.start_file(entry_name)
	zp.write_file(data)
	zp.close_file()


func _zip_dir(zp: ZIPPacker, abs_dir: String, rel: String) -> void:
	var da := DirAccess.open(abs_dir)
	if da == null:
		return
	da.include_hidden = true
	for f in da.get_files():
		if f.ends_with(".zip") or f.ends_with(".exe"):
			continue
		_zip_bytes(zp, rel + "/" + f, FileAccess.get_file_as_bytes(abs_dir.path_join(f)))
	for sub in da.get_directories():
		if sub == "build" or sub == "editor" or sub == "shader_cache" or sub == ".git":
			continue
		_zip_dir(zp, abs_dir.path_join(sub), rel + "/" + sub)
