extends RefCounted
## Dung cac vat trang tri bang thu tuc (khong can file model ngoai).
## Moi vat la mot Node3D, goc toa do nam tren mat cat.

const MeshBuilder = preload("res://scripts/mesh_builder.gd")
const DECOR_SHADER = preload("res://shaders/decor.gdshader")
const PLANT_SHADER = preload("res://shaders/plant.gdshader")
const FOLIAGE_SHADER = preload("res://shaders/foliage.gdshader")

## Cac material da tao (de doi khung canh thi cap nhat mau caustic/dem).
var mats := {}
var water_top := 6.4
var _bubble_mat: StandardMaterial3D
var _bubble_mesh: QuadMesh
## Ham do cao mat nen theo toa do cuc bo cua vat (lx, lz) -> do cao cuc bo.
var ground: Callable
var _leaf_cache := {}


# ------------------------------------------------------------------ material

func decor_mat(key: String, params: Dictionary) -> ShaderMaterial:
	if mats.has(key):
		return mats[key]
	var m := ShaderMaterial.new()
	m.shader = DECOR_SHADER
	for k in params:
		m.set_shader_parameter(k, params[k])
	mats[key] = m
	return m


func plant_mat(key: String, params: Dictionary) -> ShaderMaterial:
	if mats.has(key):
		return mats[key]
	var m := ShaderMaterial.new()
	m.shader = PLANT_SHADER
	for k in params:
		m.set_shader_parameter(k, params[k])
	mats[key] = m
	return m


func foliage_mat(key: String, params: Dictionary) -> ShaderMaterial:
	if mats.has(key):
		return mats[key]
	var m := ShaderMaterial.new()
	m.shader = FOLIAGE_SHADER
	for k in params:
		m.set_shader_parameter(k, params[k])
	mats[key] = m
	return m


func seiryu_mat() -> ShaderMaterial:
	return decor_mat("seiryu", {"albedo": Color(0.3, 0.31, 0.32), "albedo2": Color(0.12, 0.13, 0.14), "noise_scale": 1.8, "veins": 0.28, "vein_color": Color(0.55, 0.56, 0.55), "moss": 0.2, "roughness_v": 0.8})


func stone_mat() -> ShaderMaterial:
	return decor_mat("stone", {"albedo": Color(0.6, 0.58, 0.55), "albedo2": Color(0.3, 0.29, 0.28), "noise_scale": 2.2, "moss": 0.55, "roughness_v": 0.9})


# ------------------------------------------------------------------ helper

static func basis_y(dir: Vector3) -> Basis:
	var y := dir.normalized()
	var ref := Vector3.RIGHT if absf(y.x) < 0.9 else Vector3.FORWARD
	var x := ref.cross(y).normalized()
	var z := x.cross(y).normalized()
	return Basis(x, y, z)


func part(parent: Node3D, mesh: Mesh, mat: Material, pos: Vector3, rot: Vector3 = Vector3.ZERO, scl: Vector3 = Vector3.ONE) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.position = pos
	mi.rotation = rot
	mi.scale = scl
	parent.add_child(mi)
	return mi


## Hinh tru noi tu diem a den diem b.
func limb(parent: Node3D, a: Vector3, b: Vector3, r0: float, r1: float, mat: Material, sides: int = 10) -> MeshInstance3D:
	var cm := CylinderMesh.new()
	var ln := a.distance_to(b)
	cm.height = ln
	cm.bottom_radius = r0
	cm.top_radius = r1
	cm.radial_segments = sides
	cm.rings = 1
	var mi := MeshInstance3D.new()
	mi.mesh = cm
	mi.material_override = mat
	parent.add_child(mi)
	mi.transform = Transform3D(basis_y(b - a), (a + b) * 0.5)
	return mi


## Hon da: hinh cau bi bop meo bang nhieu.
func rock_mesh(rng: RandomNumberGenerator, radius: float, squash: float, taper: float = 0.0) -> ArrayMesh:
	var sm := SphereMesh.new()
	sm.radius = radius
	sm.height = radius * 2.0
	sm.radial_segments = 32
	sm.rings = 20
	var arr := sm.get_mesh_arrays()
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var uv: PackedVector2Array = arr[Mesh.ARRAY_TEX_UV]
	var idx: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
	var noise := FastNoiseLite.new()
	noise.seed = rng.randi()
	noise.frequency = 1.2 / radius
	noise.fractal_octaves = 4
	var ridge := FastNoiseLite.new()
	ridge.seed = rng.randi()
	ridge.frequency = 2.2 / radius
	ridge.fractal_type = FastNoiseLite.FRACTAL_RIDGED
	ridge.fractal_octaves = 3
	var off := Vector3(rng.randf() * 50.0, rng.randf() * 50.0, rng.randf() * 50.0)
	for i in v.size():
		var p := v[i]
		var d := p.normalized()
		var n := noise.get_noise_3dv(p + off)
		var rd := ridge.get_noise_3dv(p + off)
		var r := radius * (1.0 + n * 0.42 - rd * 0.12)
		r += sin(p.y / radius * 9.0 + n * 3.0) * radius * 0.025
		p = d * r
		p.y *= squash
		# thu nhon dau da (da Seiryu dung)
		if taper > 0.0 and p.y > 0.0:
			var tf := 1.0 - taper * clampf(p.y / (radius * squash), 0.0, 1.0)
			p.x *= tf
			p.z *= tf
		if p.y < -radius * 0.25:
			p.y = -radius * 0.25 + (p.y + radius * 0.25) * 0.2
		v[i] = p
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in idx:
		st.set_uv(uv[i])
		st.add_vertex(v[i])
	st.index()
	st.generate_normals()
	return st.commit()


## Gom nhieu la/dai rong vao mot mesh. Moi la: [vi tri goc, huong (Basis), dai, rong, cong, gon song].
## UV.y = do cao / h_norm (cho shader lay de dung dua), UV.x = ngang la.
func blades_mesh(blades: Array, h_norm: float, segs: int = 8) -> ArrayMesh:
	var mb := MeshBuilder.new()
	for b in blades:
		var origin: Vector3 = b[0]
		var bas: Basis = b[1]
		var length: float = b[2]
		var width: float = b[3]
		var curl: float = b[4]
		var wavy: float = b[5]
		var prev_l := -1
		var prev_r := -1
		for s in segs + 1:
			var f := float(s) / segs
			var local := Vector3(curl * f * f * length, f * length, 0.0)
			var wv := width * (1.0 - pow(f, 2.2)) * (0.75 + 0.25 * sin(PI * minf(f * 1.6, 1.0)))
			wv *= 1.0 + wavy * sin(f * 22.0 + origin.x * 7.0)
			wv = maxf(wv, width * 0.04)
			var side := Vector3(0.0, 0.0, 1.0) * wv * 0.5
			var pl := origin + bas * (local - side)
			var pr := origin + bas * (local + side)
			var nrm := (bas * Vector3(1.0, -curl * f, 0.0)).normalized()
			var il := mb.add_vertex(pl, nrm, Vector2(0.0, clampf(pl.y / h_norm, 0.0, 1.0)))
			var ir := mb.add_vertex(pr, nrm, Vector2(1.0, clampf(pr.y / h_norm, 0.0, 1.0)))
			if prev_l >= 0:
				mb.add_quad(prev_l, prev_r, ir, il)
			prev_l = il
			prev_r = ir
	return mb.commit()


func bubble_emitter(parent: Node3D, pos: Vector3, amount: int, radius: float, size: float = 0.07) -> GPUParticles3D:
	if _bubble_mat == null:
		var g := Gradient.new()
		g.offsets = PackedFloat32Array([0.0, 0.62, 0.8, 0.92, 1.0])
		g.colors = PackedColorArray([Color(1, 1, 1, 0.08), Color(1, 1, 1, 0.18), Color(1, 1, 1, 0.95), Color(1, 1, 1, 0.5), Color(1, 1, 1, 0.0)])
		var tex := GradientTexture2D.new()
		tex.gradient = g
		tex.fill = GradientTexture2D.FILL_RADIAL
		tex.fill_from = Vector2(0.5, 0.5)
		tex.fill_to = Vector2(1.0, 0.5)
		tex.width = 64
		tex.height = 64
		_bubble_mat = StandardMaterial3D.new()
		_bubble_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_bubble_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		_bubble_mat.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
		_bubble_mat.albedo_texture = tex
		_bubble_mat.albedo_color = Color(0.85, 0.97, 1.0, 0.9)
		_bubble_mat.vertex_color_use_as_albedo = true
		_bubble_mesh = QuadMesh.new()
		_bubble_mesh.size = Vector2(0.09, 0.09)
		_bubble_mesh.material = _bubble_mat
	var p := GPUParticles3D.new()
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_SPHERE
	pm.emission_sphere_radius = radius
	pm.direction = Vector3(0, 1, 0)
	pm.spread = 5.0
	pm.initial_velocity_min = 0.9
	pm.initial_velocity_max = 1.3
	pm.gravity = Vector3(0, 0.55, 0)
	# lac lu nhe sang hai ben khi noi len (khong dung turbulence vi no lam bong bong di lung tung)
	pm.tangential_accel_min = -0.15
	pm.tangential_accel_max = 0.15
	pm.scale_min = size * 8.0
	pm.scale_max = size * 18.0
	p.process_material = pm
	p.draw_pass_1 = _bubble_mesh
	p.amount = amount
	p.position = pos
	parent.add_child(p)
	# thoi gian song sao cho bong bong vua cham mat nuoc
	var rise := maxf(water_top - (parent.position.y + pos.y), 0.5)
	var v := 1.1
	var g2 := 0.55
	p.lifetime = (-v + sqrt(v * v + 2.0 * g2 * rise)) / g2
	p.preprocess = p.lifetime
	p.visibility_aabb = AABB(Vector3(-2, -1, -2), Vector3(4, 10, 4))
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return p


func glow_light(parent: Node3D, pos: Vector3, color: Color, energy: float, rng_range: float) -> OmniLight3D:
	var l := OmniLight3D.new()
	l.light_color = color
	l.light_energy = energy
	l.omni_range = rng_range
	l.position = pos
	l.shadow_enabled = false
	l.set_meta("base_energy", energy)
	l.add_to_group("night_lamp")
	parent.add_child(l)
	return l


# ------------------------------------------------------------------ build

## Tao vat trang tri theo id. seed giu cho hinh dang giong nhau moi lan mo lai.
func build(id: String, seed_v: int, ground_fn: Callable = Callable()) -> Node3D:
	ground = ground_fn
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_v * 7919 + 17
	var root := Node3D.new()
	root.name = id
	match id:
		"rong": _rong(root, rng)
		"co": _co(root, rng)
		"cay_do": _cay_do(root, rng)
		"duong_xi": _duong_xi(root, rng)
		"hai_quy": _hai_quy(root, rng)
		"san_ho": _san_ho(root, rng)
		"da": _da(root, rng)
		"da_lon": _da_lon(root, rng)
		"lua": _lua(root, rng)
		"cot_da": _cot_da(root, rng)
		"lau_dai": _lau_dai(root, rng)
		"ruong": _ruong(root, rng)
		"tho_lan": _tho_lan(root, rng)
		"sui_khi": _sui_khi(root, rng)
		"nam": _nam(root, rng)
		"tham": _tham(root, rng)
		"rotala_do": _stems(root, rng, "rotala_do")
		"rotala_xanh": _stems(root, rng, "rotala_xanh")
		"ludwigia": _stems(root, rng, "ludwigia")
		"ray": _ray(root, rng)
		"crypto": _crypto(root, rng)
		"reu": _reu(root, rng)
		"seiryu": _seiryu(root, rng)
		"lua_goc": _lua_goc(root, rng)
		_:
			# vat lon kieu phong canh nam o lop con (decor_scenes.gd)
			if has_method("_" + id):
				call("_" + id, root, rng)
			else:
				_da(root, rng)
	return root


func _rong(root: Node3D, rng: RandomNumberGenerator) -> void:
	# Rong he (Vallisneria): dai la manh dai toi mat nuoc
	var blades := []
	var hmax := 5.0
	for i in rng.randi_range(26, 34):
		var o := Vector3(rng.randf_range(-0.45, 0.45), 0.0, rng.randf_range(-0.3, 0.3))
		o.y = _gh(o.x, o.z)
		var b := Basis(Vector3.UP, rng.randf() * TAU).rotated(Vector3.RIGHT, rng.randf_range(-0.1, 0.1))
		blades.append([o, b, rng.randf_range(2.4, hmax), rng.randf_range(0.05, 0.09), rng.randf_range(-0.5, 0.5), 0.03])
	var mat := plant_mat("rong_he", {"base_color": Color(0.1, 0.26, 0.05), "tip_color": Color(0.42, 0.68, 0.2), "sway_amp": 0.5, "sway_speed": 0.55, "stiffness": 1.3, "veins": 0.6})
	part(root, blades_mesh(blades, hmax, 16), mat, Vector3.ZERO)


func _cay_do(root: Node3D, rng: RandomNumberGenerator) -> void:
	var stems := []
	var leaves := []
	var hmax := 2.3
	for i in rng.randi_range(5, 8):
		var o := Vector3(rng.randf_range(-0.3, 0.3), 0.0, rng.randf_range(-0.3, 0.3))
		var tilt := rng.randf_range(-0.12, 0.12)
		var sb := Basis(Vector3.UP, rng.randf() * TAU).rotated(Vector3.RIGHT, tilt)
		var h := rng.randf_range(1.2, hmax)
		stems.append([o, sb, h, 0.035, 0.0, 0.0])
		var y := 0.25
		var k := 0
		while y < h - 0.05:
			for side_i in 2:
				var ang: float = float(k) * 1.3 + PI * float(side_i)
				var lb: Basis = Basis(Vector3.UP, ang) * Basis(Vector3.FORWARD, -1.0)
				var leaf_len: float = 0.32 * (1.0 - y / h * 0.5)
				leaves.append([o + sb * Vector3(0, y, 0), lb, leaf_len, leaf_len * 0.42, 0.06, 0.0])
			y += 0.16
			k += 1
	var stem_mat := plant_mat("cay_do_than", {"base_color": Color(0.3, 0.12, 0.08), "tip_color": Color(0.6, 0.25, 0.15), "sway_amp": 0.18, "sway_speed": 0.9, "stiffness": 1.4, "veins": 0.0})
	var leaf_mat := plant_mat("cay_do_la", {"base_color": Color(0.45, 0.25, 0.08), "tip_color": Color(1.0, 0.18, 0.3), "sway_amp": 0.18, "sway_speed": 0.9, "stiffness": 1.4})
	part(root, blades_mesh(stems, hmax, 8), stem_mat, Vector3.ZERO)
	part(root, blades_mesh(leaves, hmax, 3), leaf_mat, Vector3.ZERO)


func _duong_xi(root: Node3D, rng: RandomNumberGenerator) -> void:
	var blades := []
	var n := rng.randi_range(9, 13)
	for i in n:
		var a := TAU * float(i) / n + rng.randf_range(-0.2, 0.2)
		var b := Basis(Vector3.UP, a) * Basis(Vector3.FORWARD, -rng.randf_range(0.25, 0.75))
		blades.append([Vector3(rng.randf_range(-0.1, 0.1), 0.05, rng.randf_range(-0.1, 0.1)), b, rng.randf_range(0.8, 1.4), rng.randf_range(0.2, 0.28), rng.randf_range(0.1, 0.35), 0.05])
	var mat := plant_mat("duong_xi", {"base_color": Color(0.02, 0.12, 0.04), "tip_color": Color(0.18, 0.48, 0.14), "sway_amp": 0.12, "sway_speed": 0.8, "stiffness": 1.6, "veins": 1.5})
	part(root, blades_mesh(blades, 1.3, 8), mat, Vector3.ZERO)
	part(root, rock_mesh(rng, 0.25, 0.6), stone_mat(), Vector3(0, 0.02, 0))


func _hai_quy(root: Node3D, rng: RandomNumberGenerator) -> void:
	var body := decor_mat("hai_quy_than", {"albedo": Color(0.55, 0.15, 0.45), "albedo2": Color(0.35, 0.08, 0.3), "roughness_v": 0.5, "noise_scale": 6.0})
	limb(root, Vector3(0, 0, 0), Vector3(0, 0.42, 0), 0.32, 0.27, body, 16)
	var blades := []
	for ring in 3:
		var rr: float = 0.25 - float(ring) * 0.08
		var cnt: int = 22 - int(ring) * 5
		for i in cnt:
			var a: float = TAU * float(i) / float(cnt) + float(ring) * 0.3
			var b := Basis(Vector3.UP, -a) * Basis(Vector3.FORWARD, -(0.5 - float(ring) * 0.15))
			blades.append([Vector3(cos(a) * rr, 0.4, sin(a) * rr), b, rng.randf_range(0.45, 0.8), 0.05, 0.25, 0.0])
	var mat := plant_mat("hai_quy", {"base_color": Color(0.55, 0.12, 0.5), "tip_color": Color(1.0, 0.55, 0.9), "sway_amp": 0.15, "sway_speed": 1.3, "stiffness": 1.1, "glow_color": Color(1.0, 0.35, 0.85), "glow": 0.5, "night_glow": 2.5, "veins": 0.0})
	part(root, blades_mesh(blades, 1.2, 6), mat, Vector3.ZERO)
	glow_light(root, Vector3(0, 0.9, 0), Color(1.0, 0.4, 0.9), 0.8, 2.5)


func _branch(root: Node3D, rng: RandomNumberGenerator, a: Vector3, dir: Vector3, length_v: float, r: float, depth: int, mat: Material, tip_mat: Material) -> void:
	var b := a + dir * length_v
	limb(root, a, b, r, r * 0.72, mat, 8)
	if depth <= 0 or r < 0.025:
		if tip_mat != null:
			var s := SphereMesh.new()
			s.radius = r * 1.1
			s.height = r * 2.2
			s.radial_segments = 8
			s.rings = 4
			part(root, s, tip_mat, b)
		return
	var n := rng.randi_range(2, 3)
	for i in n:
		var nd := (dir + Vector3(rng.randf_range(-0.8, 0.8), rng.randf_range(0.1, 0.6), rng.randf_range(-0.8, 0.8))).normalized()
		_branch(root, rng, b, nd, length_v * rng.randf_range(0.65, 0.85), r * 0.72, depth - 1, mat, tip_mat)


func _san_ho(root: Node3D, rng: RandomNumberGenerator) -> void:
	var hue := rng.randf()
	var palettes := [
		[Color(1.0, 0.45, 0.55), Color(0.8, 0.25, 0.4), Color(1.0, 0.75, 0.85)],
		[Color(1.0, 0.6, 0.2), Color(0.85, 0.35, 0.1), Color(1.0, 0.9, 0.5)],
		[Color(0.6, 0.4, 1.0), Color(0.35, 0.2, 0.75), Color(0.75, 0.9, 1.0)],
	]
	var pidx: int = int(hue * palettes.size()) % palettes.size()
	var pal: Array = palettes[pidx]
	var mat := decor_mat("san_ho_%d" % pidx, {"albedo": pal[0], "albedo2": pal[1], "roughness_v": 0.65, "noise_scale": 8.0})
	var tip := decor_mat("san_ho_ngon_%d" % pidx, {"albedo": pal[2], "albedo2": pal[2], "emission_color": pal[2], "emission_energy": 0.3, "night_emission": 3.0, "roughness_v": 0.4})
	for i in rng.randi_range(2, 3):
		var d := Vector3(rng.randf_range(-0.4, 0.4), 1.0, rng.randf_range(-0.4, 0.4)).normalized()
		_branch(root, rng, Vector3(rng.randf_range(-0.2, 0.2), 0, rng.randf_range(-0.2, 0.2)), d, rng.randf_range(0.45, 0.6), 0.11, 4, mat, tip)
	glow_light(root, Vector3(0, 1.0, 0), pal[2], 0.6, 2.5)


func _rock_color(rng: RandomNumberGenerator) -> ShaderMaterial:
	var kinds := [
		["da_xam", Color(0.62, 0.6, 0.58), Color(0.32, 0.31, 0.3)],
		["da_nau", Color(0.6, 0.48, 0.36), Color(0.3, 0.22, 0.16)],
		["da_den", Color(0.28, 0.28, 0.3), Color(0.1, 0.1, 0.12)],
		["da_xanh", Color(0.45, 0.55, 0.52), Color(0.2, 0.26, 0.25)],
	]
	var k: Array = kinds[rng.randi() % kinds.size()]
	return decor_mat(k[0], {"albedo": k[1], "albedo2": k[2], "noise_scale": 3.0, "moss": 0.25, "roughness_v": 0.55})


func _da(root: Node3D, rng: RandomNumberGenerator) -> void:
	for i in rng.randi_range(3, 6):
		var r := rng.randf_range(0.14, 0.4)
		var p := Vector3(rng.randf_range(-0.6, 0.6), r * 0.25, rng.randf_range(-0.5, 0.5))
		part(root, rock_mesh(rng, r, rng.randf_range(0.45, 0.75)), _rock_color(rng), p, Vector3(0, rng.randf() * TAU, 0))


func _da_lon(root: Node3D, rng: RandomNumberGenerator) -> void:
	var m := stone_mat()
	part(root, rock_mesh(rng, 1.1, 0.75), m, Vector3(0, 0.25, 0), Vector3(0, rng.randf() * TAU, 0))
	part(root, rock_mesh(rng, 0.75, 0.85), m, Vector3(0.7, 0.25, 0.5), Vector3(0, rng.randf() * TAU, 0))
	part(root, rock_mesh(rng, 0.62, 0.9), m, Vector3(-0.2, 1.05, -0.1), Vector3(0.2, rng.randf() * TAU, 0.1))
	part(root, rock_mesh(rng, 0.4, 0.7), m, Vector3(-0.95, 0.12, 0.45), Vector3(0, rng.randf() * TAU, 0))
	var blades := []
	for i in 14:
		var a := rng.randf() * TAU
		var o := Vector3(cos(a) * 1.15, 0.0, sin(a) * 0.95)
		blades.append([o, Basis(Vector3.UP, rng.randf() * TAU), rng.randf_range(0.2, 0.5), 0.04, 0.1, 0.0])
	var mat := plant_mat("co", {"base_color": Color(0.04, 0.22, 0.05), "tip_color": Color(0.5, 0.95, 0.3), "sway_amp": 0.07, "sway_speed": 1.6, "stiffness": 1.5, "veins": 0.0})
	part(root, blades_mesh(blades, 0.6, 4), mat, Vector3.ZERO)


func _lua_goc(root: Node3D, rng: RandomNumberGenerator) -> void:
	var wood := decor_mat("go_lua", {"albedo": Color(0.45, 0.32, 0.2), "albedo2": Color(0.2, 0.13, 0.08), "noise_scale": 4.0, "stripes": 1.0, "moss": 0.45, "roughness_v": 0.8})
	var a := Vector3(-1.2, 0.05, 0.2)
	var b := Vector3(0.9, 0.45, -0.1)
	limb(root, a, b, 0.22, 0.16, wood, 10)
	limb(root, a, a + Vector3(-0.4, -0.05, 0.35), 0.24, 0.12, wood, 8)
	for i in 4:
		var t := rng.randf_range(0.2, 1.0)
		var s := a.lerp(b, t)
		var d := Vector3(rng.randf_range(-0.6, 0.6), 1.0, rng.randf_range(-0.5, 0.5)).normalized()
		_branch(root, rng, s, d, rng.randf_range(0.6, 1.1), 0.1 * (1.2 - t * 0.5), 2, wood, null)


func _cot_da(root: Node3D, rng: RandomNumberGenerator) -> void:
	var m := decor_mat("da_hoa_cuong", {"albedo": Color(0.88, 0.85, 0.78), "albedo2": Color(0.6, 0.58, 0.52), "noise_scale": 3.5, "moss": 0.55, "roughness_v": 0.6})
	var slab := BoxMesh.new()
	slab.size = Vector3(2.4, 0.22, 1.4)
	part(root, slab, m, Vector3(0, 0.05, 0), Vector3(0, 0, 0.03))
	var hs := [2.4, 1.3, 0.7]
	for i in 3:
		var x: float = -0.8 + float(i) * 0.8
		var h: float = hs[i] * rng.randf_range(0.85, 1.1)
		var col := CylinderMesh.new()
		col.top_radius = 0.22
		col.bottom_radius = 0.25
		col.height = h
		col.radial_segments = 14
		part(root, col, m, Vector3(x, 0.16 + h * 0.5, -0.2), Vector3(rng.randf_range(-0.04, 0.04), 0, rng.randf_range(-0.04, 0.04)))
		var cap := BoxMesh.new()
		cap.size = Vector3(0.62, 0.18, 0.62)
		part(root, cap, m, Vector3(x, 0.2, -0.2))
		if i == 0:
			part(root, cap, m, Vector3(x, 0.25 + h, -0.2))
	var fallen := CylinderMesh.new()
	fallen.top_radius = 0.22
	fallen.bottom_radius = 0.22
	fallen.height = 1.6
	fallen.radial_segments = 14
	part(root, fallen, m, Vector3(0.3, 0.38, 0.45), Vector3(0, 0.3, PI * 0.5))


func _lau_dai(root: Node3D, rng: RandomNumberGenerator) -> void:
	var stone := decor_mat("lau_dai_da", {"albedo": Color(0.78, 0.72, 0.62), "albedo2": Color(0.5, 0.45, 0.4), "noise_scale": 5.0, "moss": 0.4, "roughness_v": 0.85})
	var roof := decor_mat("lau_dai_mai", {"albedo": Color(0.75, 0.12, 0.12), "albedo2": Color(0.45, 0.05, 0.08), "noise_scale": 8.0, "roughness_v": 0.5})
	var win := decor_mat("lau_dai_cua_so", {"albedo": Color(1.0, 0.8, 0.4), "albedo2": Color(1.0, 0.7, 0.3), "emission_color": Color(1.0, 0.65, 0.25), "emission_energy": 0.6, "night_emission": 4.0})
	var dark := decor_mat("lau_dai_toi", {"albedo": Color(0.05, 0.04, 0.04), "albedo2": Color(0.02, 0.02, 0.02)})
	var keep := BoxMesh.new()
	keep.size = Vector3(1.5, 1.5, 1.1)
	part(root, keep, stone, Vector3(0, 0.75, 0))
	var top := BoxMesh.new()
	top.size = Vector3(0.7, 0.9, 0.7)
	part(root, top, stone, Vector3(0, 1.95, -0.05))
	var cone := CylinderMesh.new()
	cone.top_radius = 0.0
	cone.bottom_radius = 0.55
	cone.height = 1.0
	cone.radial_segments = 4
	part(root, cone, roof, Vector3(0, 2.9, -0.05), Vector3(0, PI * 0.25, 0))
	var merlon := BoxMesh.new()
	merlon.size = Vector3(0.16, 0.18, 0.16)
	for i in 5:
		var x: float = -0.6 + float(i) * 0.3
		part(root, merlon, stone, Vector3(x, 1.59, 0.47))
		part(root, merlon, stone, Vector3(x, 1.59, -0.47))
	var corners := [Vector3(-0.85, 0, 0.6), Vector3(0.85, 0, 0.6), Vector3(-0.85, 0, -0.6), Vector3(0.85, 0, -0.6)]
	for i in corners.size():
		var c: Vector3 = corners[i]
		var h := 1.9 + (0.5 if i >= 2 else 0.0) + rng.randf_range(-0.1, 0.1)
		var tw := CylinderMesh.new()
		tw.top_radius = 0.3
		tw.bottom_radius = 0.34
		tw.height = h
		tw.radial_segments = 14
		part(root, tw, stone, c + Vector3(0, h * 0.5, 0))
		var rf := CylinderMesh.new()
		rf.top_radius = 0.0
		rf.bottom_radius = 0.42
		rf.height = 0.85
		rf.radial_segments = 14
		part(root, rf, roof, c + Vector3(0, h + 0.42, 0))
		var w := BoxMesh.new()
		w.size = Vector3(0.1, 0.2, 0.06)
		var dirz := 1.0 if c.z > 0 else -1.0
		part(root, w, win, c + Vector3(0, h * 0.7, 0.31 * dirz))
	var gate := BoxMesh.new()
	gate.size = Vector3(0.45, 0.65, 0.1)
	part(root, gate, dark, Vector3(0, 0.32, 0.53))
	var arch := CylinderMesh.new()
	arch.top_radius = 0.225
	arch.bottom_radius = 0.225
	arch.height = 0.1
	part(root, arch, dark, Vector3(0, 0.65, 0.53), Vector3(PI * 0.5, 0, 0))
	for i in 3:
		var w2 := BoxMesh.new()
		w2.size = Vector3(0.14, 0.24, 0.05)
		part(root, w2, win, Vector3(-0.45 + float(i) * 0.45, 1.15, 0.56))
	glow_light(root, Vector3(0, 1.2, 0.9), Color(1.0, 0.7, 0.35), 0.7, 3.0)


func _ruong(root: Node3D, rng: RandomNumberGenerator) -> void:
	var wood := decor_mat("ruong_go", {"albedo": Color(0.5, 0.28, 0.14), "albedo2": Color(0.28, 0.14, 0.07), "noise_scale": 5.0, "stripes": 0.6, "moss": 0.2})
	var gold := decor_mat("vang", {"albedo": Color(1.0, 0.78, 0.3), "albedo2": Color(0.85, 0.6, 0.15), "metallic_v": 1.0, "roughness_v": 0.25, "emission_color": Color(1.0, 0.7, 0.2), "emission_energy": 0.15, "night_emission": 1.2})
	var body := BoxMesh.new()
	body.size = Vector3(1.0, 0.5, 0.62)
	part(root, body, wood, Vector3(0, 0.25, 0))
	var band := BoxMesh.new()
	band.size = Vector3(0.07, 0.52, 0.64)
	part(root, band, gold, Vector3(-0.35, 0.25, 0))
	part(root, band, gold, Vector3(0.35, 0.25, 0))
	# nap ruong mo he
	var lid := Node3D.new()
	lid.position = Vector3(0, 0.5, -0.31)
	lid.rotation = Vector3(-1.1, 0, 0)
	root.add_child(lid)
	var lm := CylinderMesh.new()
	lm.top_radius = 0.31
	lm.bottom_radius = 0.31
	lm.height = 1.0
	lm.radial_segments = 16
	part(lid, lm, wood, Vector3(0, 0.02, 0.31), Vector3(0, 0, PI * 0.5), Vector3(1, 1, 0.6))
	# dong vang
	var coin := CylinderMesh.new()
	coin.top_radius = 0.06
	coin.bottom_radius = 0.06
	coin.height = 0.015
	coin.radial_segments = 10
	for i in 70:
		var inside: bool = i < 45
		var p: Vector3
		if inside:
			p = Vector3(rng.randf_range(-0.42, 0.42), 0.46 + rng.randf() * 0.12, rng.randf_range(-0.24, 0.24))
		else:
			var a := rng.randf_range(-0.6, 0.6) + PI * 0.5
			var r := rng.randf_range(0.4, 0.95)
			p = Vector3(cos(a) * r, 0.02 + rng.randf() * 0.03, sin(a) * r * 0.8 + 0.1)
		part(root, coin, gold, p, Vector3(rng.randf_range(-0.6, 0.6), rng.randf() * TAU, rng.randf_range(-0.6, 0.6)))
	var gem := SphereMesh.new()
	gem.radius = 0.07
	gem.height = 0.14
	var ruby := decor_mat("hong_ngoc", {"albedo": Color(1.0, 0.1, 0.25), "albedo2": Color(0.7, 0.0, 0.15), "metallic_v": 0.3, "roughness_v": 0.1, "emission_color": Color(1.0, 0.1, 0.3), "emission_energy": 0.6, "night_emission": 2.5})
	var emer := decor_mat("ngoc_luc", {"albedo": Color(0.1, 1.0, 0.45), "albedo2": Color(0.0, 0.6, 0.3), "metallic_v": 0.3, "roughness_v": 0.1, "emission_color": Color(0.1, 1.0, 0.5), "emission_energy": 0.6, "night_emission": 2.5})
	part(root, gem, ruby, Vector3(0.15, 0.6, 0.05))
	part(root, gem, emer, Vector3(-0.2, 0.58, -0.05))
	glow_light(root, Vector3(0, 0.9, 0.2), Color(1.0, 0.75, 0.3), 0.9, 2.2)
	bubble_emitter(root, Vector3(0.0, 0.55, -0.1), 10, 0.15, 0.08)


func _tho_lan(root: Node3D, _rng: RandomNumberGenerator) -> void:
	var brass := decor_mat("dong_thau", {"albedo": Color(0.85, 0.6, 0.3), "albedo2": Color(0.45, 0.35, 0.2), "metallic_v": 0.85, "roughness_v": 0.35, "noise_scale": 4.0, "moss": 0.3})
	var glass := decor_mat("kinh_mu", {"albedo": Color(0.08, 0.15, 0.18), "albedo2": Color(0.05, 0.1, 0.12), "metallic_v": 0.5, "roughness_v": 0.05, "emission_color": Color(0.4, 0.9, 1.0), "emission_energy": 0.15, "night_emission": 1.5})
	var collar := CylinderMesh.new()
	collar.top_radius = 0.42
	collar.bottom_radius = 0.6
	collar.height = 0.35
	collar.radial_segments = 20
	part(root, collar, brass, Vector3(0, 0.17, 0))
	var helm := SphereMesh.new()
	helm.radius = 0.52
	helm.height = 1.04
	part(root, helm, brass, Vector3(0, 0.78, 0))
	var ring := TorusMesh.new()
	ring.inner_radius = 0.16
	ring.outer_radius = 0.22
	var disc := CylinderMesh.new()
	disc.top_radius = 0.17
	disc.bottom_radius = 0.17
	disc.height = 0.04
	var ports := [[Vector3(0, 0.8, 0.5), Vector3(PI * 0.5, 0, 0)], [Vector3(0.5, 0.8, 0), Vector3(0, 0, PI * 0.5)], [Vector3(-0.5, 0.8, 0), Vector3(0, 0, PI * 0.5)]]
	for pt in ports:
		part(root, ring, brass, pt[0], pt[1])
		part(root, disc, glass, pt[0], pt[1])
	var valve := CylinderMesh.new()
	valve.top_radius = 0.06
	valve.bottom_radius = 0.08
	valve.height = 0.2
	part(root, valve, brass, Vector3(0, 1.32, -0.1))
	bubble_emitter(root, Vector3(0, 1.45, -0.1), 14, 0.04, 0.07)


func _sui_khi(root: Node3D, _rng: RandomNumberGenerator) -> void:
	var m := decor_mat("da_sui", {"albedo": Color(0.3, 0.35, 0.5), "albedo2": Color(0.15, 0.18, 0.3), "noise_scale": 12.0, "roughness_v": 0.95})
	var c := CylinderMesh.new()
	c.top_radius = 0.18
	c.bottom_radius = 0.2
	c.height = 0.14
	c.radial_segments = 16
	part(root, c, m, Vector3(0, 0.07, 0))
	bubble_emitter(root, Vector3(0, 0.15, 0), 70, 0.14, 0.09)


func _nam(root: Node3D, rng: RandomNumberGenerator) -> void:
	var cols := [Color(0.2, 1.0, 0.8), Color(0.5, 0.6, 1.0), Color(0.9, 0.4, 1.0)]
	var ci := rng.randi() % cols.size()
	var col: Color = cols[ci]
	var stem := decor_mat("nam_than", {"albedo": Color(0.9, 0.88, 0.8), "albedo2": Color(0.7, 0.68, 0.6), "roughness_v": 0.7, "emission_color": col, "emission_energy": 0.05, "night_emission": 0.3})
	var cap := decor_mat("nam_mu_%d" % ci, {"albedo": col.lerp(Color.WHITE, 0.3), "albedo2": col, "roughness_v": 0.4, "noise_scale": 10.0, "emission_color": col, "emission_energy": 0.35, "night_emission": 3.5})
	for i in rng.randi_range(4, 7):
		var p := Vector3(rng.randf_range(-0.45, 0.45), 0, rng.randf_range(-0.4, 0.4))
		var h := rng.randf_range(0.2, 0.65)
		var lean := Vector3(rng.randf_range(-0.15, 0.15), 1.0, rng.randf_range(-0.15, 0.15)).normalized()
		limb(root, p, p + lean * h, 0.05, 0.04, stem, 8)
		var s := SphereMesh.new()
		var r := 0.12 + h * 0.25
		s.radius = r
		s.height = r
		s.is_hemisphere = true
		s.radial_segments = 16
		s.rings = 6
		part(root, s, cap, p + lean * h, Vector3.ZERO, Vector3(1.0, 0.8, 1.0))
	glow_light(root, Vector3(0, 0.6, 0), col, 1.2, 3.0)


# ------------------------------------------------------------------ cay thuy sinh that (MultiMesh)

func _gh(lx: float, lz: float) -> float:
	if ground.is_valid():
		return float(ground.call(lx, lz))
	return 0.0


static func _dir(yaw: float, tilt: float) -> Vector3:
	return Vector3(sin(tilt) * cos(yaw), cos(tilt), sin(tilt) * sin(yaw))


## Dat mot chiec la: goc tai p, huong dir, mat la ngua len tren.
static func leaf_xf(p: Vector3, dir: Vector3, size: float, roll: float) -> Transform3D:
	var y := dir.normalized()
	var z := Vector3.UP - y * y.dot(Vector3.UP)
	if z.length() < 0.05:
		z = Vector3(cos(roll * 7.0), 0.0, sin(roll * 7.0))
	z = z.normalized().rotated(y, roll)
	var x := y.cross(z).normalized()
	z = x.cross(y).normalized()
	return Transform3D(Basis(x * size, y * size, z * size), p)


## Hinh dang la (dai 1 don vi theo +Y, mat la huong +Z).
func leaf_mesh(kind: String) -> ArrayMesh:
	if _leaf_cache.has(kind):
		return _leaf_cache[kind]
	var m: ArrayMesh
	match kind:
		"tron": m = _make_leaf(0.85, 5, 0.15, 0.22, 0.12)
		"thon": m = _make_leaf(0.26, 5, 0.25, 0.12, 0.0)
		"soi": m = _make_leaf(0.035, 5, 0.3, 0.0, 0.0)
		"rong": m = _make_leaf(0.5, 6, 0.2, 0.15, 0.06)
		"ray": m = _make_leaf(0.5, 7, 0.1, 0.12, 0.3)
		"crypto": m = _make_leaf(0.3, 7, 0.4, 0.1, 0.15)
		"reu": m = _make_leaf(0.2, 2, 0.25, 0.0, 0.0)
		_: m = _make_leaf(0.3, 4, 0.2, 0.1, 0.0)
	_leaf_cache[kind] = m
	return m


func _make_leaf(width: float, segs: int, curl: float, cup: float, stalk: float) -> ArrayMesh:
	var mb := MeshBuilder.new()
	var prev: Array = []
	for s in segs + 1:
		var f := float(s) / segs
		var lf := 0.0
		if stalk < 0.999:
			lf = clampf((f - stalk) / (1.0 - stalk), 0.0, 1.0)
		var w := width * 0.06
		if f > stalk:
			w = maxf(width * pow(sin(PI * lf), 0.7), width * 0.03)
		var c := Vector3(0.0, f, curl * f * f)
		var n := Vector3(0.0, -2.0 * curl * f, 1.0).normalized()
		var il := mb.add_vertex(c + Vector3(-w * 0.5, 0.0, cup * w), n, Vector2(0.0, f))
		var ic := mb.add_vertex(c, n, Vector2(0.5, f))
		var ir := mb.add_vertex(c + Vector3(w * 0.5, 0.0, cup * w), n, Vector2(1.0, f))
		if not prev.is_empty():
			mb.add_quad(prev[0], prev[1], ic, il)
			mb.add_quad(prev[1], prev[2], ir, ic)
		prev = [il, ic, ir]
	return mb.commit()


func leaf_mm(parent: Node3D, leaf: Mesh, xf: Array, cu: Array, mat: Material, shadow: bool) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = leaf
	mm.instance_count = xf.size()
	for i in xf.size():
		mm.set_instance_transform(i, xf[i])
		mm.set_instance_custom_data(i, cu[i])
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


## Tham Monte Carlo: hang nghin la tron nho phu kin nen.
func _tham(root: Node3D, rng: RandomNumberGenerator) -> void:
	var xf: Array = []
	var cu: Array = []
	var R := 1.3
	for i in 5200:
		var a := rng.randf() * TAU
		var r := sqrt(rng.randf()) * R
		var lx := cos(a) * r * 1.15
		var lz := sin(a) * r * 0.85
		var edge := 1.0 - pow(r / R, 3.0)
		if rng.randf() > edge + 0.2:
			continue
		var y := _gh(lx, lz) + rng.randf() * 0.13 * edge + 0.005
		var dir := _dir(rng.randf() * TAU, rng.randf_range(0.45, 1.25))
		xf.append(leaf_xf(Vector3(lx, y, lz), dir, rng.randf_range(0.07, 0.11), rng.randf_range(-0.5, 0.5)))
		cu.append(Color(clampf(y * 2.0, 0.0, 0.3), rng.randf(), rng.randf(), 0.05))
	var mat := foliage_mat("tham", {"base_color": Color(0.1, 0.32, 0.06), "tip_color": Color(0.38, 0.75, 0.18), "sway_amp": 0.03, "translucency": 0.7, "gloss": 0.5, "midrib": 0.15, "color_var": 0.35})
	leaf_mm(root, leaf_mesh("tron"), xf, cu, mat, false)
	bubble_emitter(root, Vector3(0, 0.1, 0), 4, R * 0.7, 0.03)


## Co ngưu mao chien: soi co manh moc thanh bui.
func _co(root: Node3D, rng: RandomNumberGenerator) -> void:
	var xf: Array = []
	var cu: Array = []
	for i in 1500:
		var a := rng.randf() * TAU
		var r := sqrt(rng.randf()) * 0.95
		var lx := cos(a) * r
		var lz := sin(a) * r * 0.8
		var blade_len := rng.randf_range(0.18, 0.5) * (1.0 - r * 0.35)
		var dir := _dir(a + rng.randf_range(-0.6, 0.6), rng.randf_range(0.0, 0.4) + r * 0.2)
		xf.append(leaf_xf(Vector3(lx, _gh(lx, lz), lz), dir, blade_len, rng.randf_range(-1.0, 1.0)))
		cu.append(Color(0.0, rng.randf(), rng.randf(), blade_len / 0.5))
	var mat := foliage_mat("co_ngu", {"base_color": Color(0.05, 0.22, 0.04), "tip_color": Color(0.45, 0.85, 0.25), "sway_amp": 0.06, "sway_speed": 1.0, "translucency": 0.8, "gloss": 0.4, "midrib": 0.0, "color_var": 0.3})
	leaf_mm(root, leaf_mesh("soi"), xf, cu, mat, false)


## Bui cay than dai (Rotala do, Rotala xanh, Ludwigia) moc kin hau canh.
func _stems(root: Node3D, rng: RandomNumberGenerator, kind: String) -> void:
	var xf: Array = []
	var cu: Array = []
	var H := rng.randf_range(3.2, 4.5)
	var step := 0.065
	var per := 4
	var leaf_len := 0.23
	var leaf := "thon"
	var params := {}
	match kind:
		"rotala_do":
			params = {"base_color": Color(0.12, 0.3, 0.06), "tip_color": Color(0.55, 0.72, 0.22), "red_color": Color(0.95, 0.35, 0.3), "red_amount": 0.9}
		"rotala_xanh":
			params = {"base_color": Color(0.05, 0.26, 0.05), "tip_color": Color(0.5, 0.9, 0.28), "red_amount": 0.0}
		"ludwigia":
			params = {"base_color": Color(0.2, 0.28, 0.08), "tip_color": Color(0.7, 0.35, 0.18), "red_color": Color(0.85, 0.15, 0.12), "red_amount": 0.7}
			step = 0.1
			per = 2
			leaf_len = 0.32
			leaf = "rong"
	params["sway_amp"] = 0.2
	params["sway_speed"] = 0.55
	params["translucency"] = 0.7
	params["gloss"] = 0.5
	var n_stems := rng.randi_range(22, 30)
	for si in n_stems:
		var bx := rng.randf_range(-0.5, 0.5)
		var bz := rng.randf_range(-0.35, 0.35)
		var h := H * rng.randf_range(0.55, 1.0)
		var lean := Vector3(bx * 0.7 + rng.randf_range(-0.25, 0.25), 0.0, bz * 0.7 + rng.randf_range(-0.25, 0.25))
		var y0 := _gh(bx, bz)
		var y := 0.04
		var k := 0
		var ph := rng.randf()
		while y < h:
			var f := y / h
			var p := Vector3(bx + lean.x * f * f, y0 + y, bz + lean.z * f * f)
			for j in per:
				var yaw := float(k) * 0.9 + TAU * float(j) / float(per) + rng.randf_range(-0.2, 0.2)
				var tilt := lerpf(1.15, 0.5, f) + rng.randf_range(-0.15, 0.15)
				var sz := leaf_len * lerpf(1.0, 0.55, f) * rng.randf_range(0.85, 1.15)
				xf.append(leaf_xf(p, _dir(yaw, tilt), sz, rng.randf_range(-0.3, 0.3)))
				cu.append(Color(y / H, rng.randf(), ph, sz / H))
			y += step * rng.randf_range(0.85, 1.15)
			k += 1
	var mat := foliage_mat(kind, params)
	leaf_mm(root, leaf_mesh(leaf), xf, cu, mat, true)
	bubble_emitter(root, Vector3(0, H * 0.75, 0), 4, 0.5, 0.025)


## Ray (Anubias): la day bong, xanh tham tren than bo.
func _ray(root: Node3D, rng: RandomNumberGenerator) -> void:
	var rh := decor_mat("than_ray", {"albedo": Color(0.25, 0.3, 0.12), "albedo2": Color(0.15, 0.18, 0.08), "noise_scale": 12.0, "roughness_v": 0.6})
	var a := Vector3(-0.3, _gh(-0.3, 0.0) + 0.04, 0.0)
	var b := Vector3(0.3, _gh(0.3, 0.05) + 0.05, 0.05)
	limb(root, a, b, 0.035, 0.03, rh, 8)
	var xf: Array = []
	var cu: Array = []
	for i in rng.randi_range(9, 13):
		var p := a.lerp(b, rng.randf())
		var dir := _dir(rng.randf() * TAU, rng.randf_range(0.35, 0.95))
		var sz := rng.randf_range(0.32, 0.5)
		xf.append(leaf_xf(p, dir, sz, rng.randf_range(-0.3, 0.3)))
		cu.append(Color(0.0, rng.randf(), rng.randf(), 0.25))
	var mat := foliage_mat("ray", {"base_color": Color(0.03, 0.13, 0.04), "tip_color": Color(0.1, 0.32, 0.09), "sway_amp": 0.04, "translucency": 0.25, "gloss": 0.78, "midrib": 0.7, "color_var": 0.2})
	leaf_mm(root, leaf_mesh("ray"), xf, cu, mat, true)


## Cryptocoryne: hoa thi la thon gon song mau dong.
func _crypto(root: Node3D, rng: RandomNumberGenerator) -> void:
	var xf: Array = []
	var cu: Array = []
	var gy := _gh(0.0, 0.0)
	for i in rng.randi_range(14, 20):
		var dir := _dir(rng.randf() * TAU, rng.randf_range(0.25, 0.85))
		var sz := rng.randf_range(0.35, 0.6)
		xf.append(leaf_xf(Vector3(rng.randf_range(-0.05, 0.05), gy, rng.randf_range(-0.05, 0.05)), dir, sz, rng.randf_range(-0.3, 0.3)))
		cu.append(Color(0.0, rng.randf(), rng.randf(), 0.6))
	var mat := foliage_mat("crypto", {"base_color": Color(0.2, 0.15, 0.06), "tip_color": Color(0.32, 0.42, 0.12), "red_color": Color(0.5, 0.2, 0.12), "red_amount": 0.4, "sway_amp": 0.06, "translucency": 0.5, "gloss": 0.55, "midrib": 0.5})
	leaf_mm(root, leaf_mesh("crypto"), xf, cu, mat, true)


## Mot dum reu (dung cho Reu Java va phu len da, lua).
func moss_patch(root: Node3D, rng: RandomNumberGenerator, center: Vector3, radius: float, count: int, height: float, on_ground: bool, bright: bool = false) -> void:
	var xf: Array = []
	var cu: Array = []
	for i in count:
		var a := rng.randf() * TAU
		var r := sqrt(rng.randf()) * radius
		var lx := center.x + cos(a) * r
		var lz := center.z + sin(a) * r
		var dome := sqrt(maxf(1.0 - pow(r / radius, 2.0), 0.0)) * height
		var base_y := center.y
		if on_ground:
			base_y = _gh(lx, lz)
		var y := base_y + dome * rng.randf_range(0.6, 1.0)
		var dir := _dir(rng.randf() * TAU, rng.randf_range(0.2, 1.4))
		xf.append(leaf_xf(Vector3(lx, y, lz), dir, rng.randf_range(0.03, 0.055), rng.randf_range(-1.0, 1.0)))
		cu.append(Color(0.05, rng.randf(), rng.randf(), 0.02))
	var mat := foliage_mat("reu", {"base_color": Color(0.05, 0.17, 0.03), "tip_color": Color(0.28, 0.5, 0.1), "sway_amp": 0.02, "translucency": 0.6, "gloss": 0.25, "midrib": 0.0, "color_var": 0.4})
	if bright:
		mat = foliage_mat("reu_xanh", {"base_color": Color(0.08, 0.3, 0.04), "tip_color": Color(0.45, 0.9, 0.2), "sway_amp": 0.02, "translucency": 0.8, "gloss": 0.3, "midrib": 0.0, "color_var": 0.45})
	leaf_mm(root, leaf_mesh("reu"), xf, cu, mat, false)


func _reu(root: Node3D, rng: RandomNumberGenerator) -> void:
	moss_patch(root, rng, Vector3.ZERO, 0.5, 1800, 0.22, true)


## Bo cuc da Seiryu (Iwagumi): mot tang chinh dung nghieng va cac vien phu.
func _seiryu(root: Node3D, rng: RandomNumberGenerator) -> void:
	var m := seiryu_mat()
	var stones := [
		[Vector3(0.0, 0.0, 0.0), 0.85, 1.55, 0.45, 0.22],
		[Vector3(-0.95, 0.0, 0.45), 0.55, 1.1, 0.35, -0.15],
		[Vector3(0.85, 0.0, 0.35), 0.45, 0.95, 0.3, 0.18],
		[Vector3(-0.35, 0.0, 0.9), 0.25, 0.7, 0.2, 0.0],
		[Vector3(0.45, 0.0, 0.95), 0.18, 0.65, 0.1, 0.0],
	]
	for st in stones:
		var p: Vector3 = st[0]
		var r: float = st[1]
		p.y = _gh(p.x, p.z) - r * 0.2
		part(root, rock_mesh(rng, r, st[2], st[3]), m, p, Vector3(rng.randf_range(-0.08, 0.08), rng.randf() * TAU, st[4]))
	moss_patch(root, rng, Vector3(-0.45, 0.0, 0.5), 0.35, 500, 0.08, true)


func _branch_wood(root: Node3D, rng: RandomNumberGenerator, a: Vector3, dir: Vector3, seg: float, r: float, segs: int, depth: int, mat: Material, moss_pts: Array) -> void:
	var p := a
	var d := dir
	var rr := r
	for i in segs:
		d = (d + Vector3(rng.randf_range(-0.45, 0.45), rng.randf_range(-0.1, 0.35), rng.randf_range(-0.45, 0.45))).normalized()
		if d.y < -0.15:
			d.y = -0.15
			d = d.normalized()
		var b := p + d * seg * rng.randf_range(0.8, 1.2)
		limb(root, p, b, rr, rr * 0.86, mat, 7)
		p = b
		rr *= 0.86
		if rr < 0.012:
			break
		if depth > 0 and rng.randf() < 0.35:
			_branch_wood(root, rng, p, (d + Vector3(rng.randf_range(-0.8, 0.8), 0.2, rng.randf_range(-0.8, 0.8))).normalized(), seg * 0.8, rr * 0.8, segs - 2, depth - 1, mat, moss_pts)
		if rng.randf() < 0.12:
			moss_pts.append(p)


## Lua re cay (spider wood): nhieu nhanh manh vuon len, co reu bam.
func _lua(root: Node3D, rng: RandomNumberGenerator) -> void:
	var wood := decor_mat("lua_nhen", {"albedo": Color(0.58, 0.45, 0.32), "albedo2": Color(0.3, 0.22, 0.15), "noise_scale": 5.0, "stripes": 1.4, "moss": 0.15, "roughness_v": 0.75})
	var base := Vector3(0.0, _gh(0.0, 0.0) + 0.05, 0.0)
	var moss_pts: Array = []
	for i in rng.randi_range(6, 8):
		var d := _dir(rng.randf() * TAU, rng.randf_range(0.35, 1.0))
		_branch_wood(root, rng, base, d, rng.randf_range(0.32, 0.42), rng.randf_range(0.07, 0.1), 9, 2, wood, moss_pts)
	for i in 3:
		var d2 := _dir(rng.randf() * TAU, rng.randf_range(1.3, 1.5))
		_branch_wood(root, rng, base, d2, 0.3, 0.08, 4, 0, wood, moss_pts)
	for mp in moss_pts:
		moss_patch(root, rng, mp, rng.randf_range(0.1, 0.18), 120, 0.06, false)
	moss_patch(root, rng, base, 0.35, 400, 0.12, true)
