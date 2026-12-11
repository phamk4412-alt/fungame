extends "res://scripts/decor.gd"
## Vat trang tri lon kieu "be phong canh": nui da den co thac nuoc, bonsai,
## thanh co Nhat Ban, cong torii, den da, tuong rong, tau dam.
## Ke thua bo dung decor.gd; build() goi cac ham _<id> o day.

const WATERFALL_SHADER = preload("res://shaders/waterfall.gdshader")

var _mist_mesh: QuadMesh
var _spray_mesh: QuadMesh


# ------------------------------------------------------------------ material

func dark_rock_mat() -> ShaderMaterial:
	return decor_mat("da_nui", {"albedo": Color(0.17, 0.17, 0.19), "albedo2": Color(0.05, 0.05, 0.06), "noise_scale": 3.2, "moss": 0.45, "moss_color": Color(0.12, 0.32, 0.08), "roughness_v": 0.85})


func gold_mat() -> ShaderMaterial:
	return decor_mat("vang", {"albedo": Color(1.0, 0.78, 0.3), "albedo2": Color(0.85, 0.6, 0.15), "metallic_v": 1.0, "roughness_v": 0.25, "emission_color": Color(1.0, 0.7, 0.2), "emission_energy": 0.15, "night_emission": 1.2})


func waterfall_mat() -> ShaderMaterial:
	if mats.has("thac"):
		return mats["thac"]
	var m := ShaderMaterial.new()
	m.shader = WATERFALL_SHADER
	mats["thac"] = m
	return m


# ------------------------------------------------------------------ helper

## Dat mot hon da (xoay ngau nhien quanh truc dung).
func rock_at(root: Node3D, rng: RandomNumberGenerator, r: float, squash: float, taper: float, pos: Vector3, mat: Material) -> MeshInstance3D:
	return part(root, rock_mesh(rng, r, squash, taper), mat, pos, Vector3(0, rng.randf() * TAU, 0))


## Do cao cao nhat cua hon da quanh diem (lx, lz), tinh theo toa do cua node cha.
static func top_at(mi: MeshInstance3D, lx: float, lz: float, rad: float) -> float:
	var arr := mi.mesh.surface_get_arrays(0)
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var best := -1.0e9
	var xf := mi.transform
	for p in v:
		var w: Vector3 = xf * p
		if Vector2(w.x - lx, w.z - lz).length() < rad and w.y > best:
			best = w.y
	if best < -1.0e8:
		return mi.position.y
	return best


## Duong cong muot (Catmull-Rom) qua cac diem dieu khien.
static func spline(ctrl: Array, per: int) -> PackedVector3Array:
	var out := PackedVector3Array()
	var n := ctrl.size()
	for i in n - 1:
		var p0: Vector3 = ctrl[maxi(i - 1, 0)]
		var p1: Vector3 = ctrl[i]
		var p2: Vector3 = ctrl[i + 1]
		var p3: Vector3 = ctrl[mini(i + 2, n - 1)]
		for k in per:
			out.append(p1.cubic_interpolate(p2, p0, p3, float(k) / per))
	out.append(ctrl[n - 1])
	return out


## Ong tron chay theo duong cong. UV.x = quang duong (m), UV.y = vong quanh (0..1).
func tube_mesh(pts: PackedVector3Array, radii: PackedFloat32Array, sides: int) -> ArrayMesh:
	var mb := MeshBuilder.new()
	var n := pts.size()
	var tang: Array[Vector3] = []
	for i in n:
		tang.append((pts[mini(i + 1, n - 1)] - pts[maxi(i - 1, 0)]).normalized())
	var nrm := Vector3.UP.cross(tang[0])
	if nrm.length() < 0.01:
		nrm = Vector3.RIGHT.cross(tang[0])
	nrm = nrm.normalized()
	var rings: Array = []
	var dist := 0.0
	for i in n:
		if i > 0:
			dist += pts[i].distance_to(pts[i - 1])
			var axis := tang[i - 1].cross(tang[i])
			if axis.length() > 0.0001:
				nrm = nrm.rotated(axis.normalized(), tang[i - 1].angle_to(tang[i]))
		var bin := tang[i].cross(nrm).normalized()
		var row: Array[int] = []
		for s in sides + 1:
			var a := TAU * float(s) / sides
			var d := nrm * cos(a) + bin * sin(a)
			row.append(mb.add_vertex(pts[i] + d * radii[i], d, Vector2(dist, float(s) / sides)))
		rings.append(row)
	for i in n - 1:
		var r0: Array[int] = rings[i]
		var r1: Array[int] = rings[i + 1]
		for s in sides:
			mb.add_quad(r0[s], r1[s], r1[s + 1], r0[s + 1])
	return mb.commit()


## Mai cong kieu Nhat (hoac tuong doc): day bw x bd, dinh tw x td, cao h.
## flare < 1 lam mai thoai o vanh, lift lam goc mai cong vut len.
func roof_mesh(bw: float, bd: float, tw: float, td: float, h: float, flare: float, lift: float, wall: bool = false) -> ArrayMesh:
	var mb := MeshBuilder.new()
	var R := 5
	var N := 8
	var sides := [
		[Vector2(1, 1), Vector2(-1, 1), Vector3(0, 0, 1)],
		[Vector2(-1, 1), Vector2(-1, -1), Vector3(-1, 0, 0)],
		[Vector2(-1, -1), Vector2(1, -1), Vector3(0, 0, -1)],
		[Vector2(1, -1), Vector2(1, 1), Vector3(1, 0, 0)],
	]
	var up_w := 0.35 if wall else 1.0
	for sd in sides:
		var c0: Vector2 = sd[0]
		var c1: Vector2 = sd[1]
		var sn: Vector3 = sd[2]
		var nrm := (sn + Vector3.UP * up_w).normalized()
		var prev: Array[int] = []
		for r in R + 1:
			var t := float(r) / R
			var s := pow(t, flare)
			var ex := lerpf(bw * 0.5, tw * 0.5, s)
			var ez := lerpf(bd * 0.5, td * 0.5, s)
			var row: Array[int] = []
			for k in N + 1:
				var f := float(k) / N
				var c := c0.lerp(c1, f)
				var corner := pow(absf(f - 0.5) * 2.0, 3.0)
				var y := h * t + lift * corner * pow(1.0 - t, 2.0)
				row.append(mb.add_vertex(Vector3(c.x * ex, y, c.y * ez), nrm, Vector2(f, t)))
			if not prev.is_empty():
				for k in N:
					mb.add_quad(prev[k], prev[k + 1], row[k + 1], row[k])
			prev = row
	# nap tren va day
	var tx := tw * 0.5
	var tz := td * 0.5
	if tx > 0.005 and tz > 0.005:
		var a := mb.add_vertex(Vector3(tx, h, tz), Vector3.UP, Vector2.ZERO)
		var b := mb.add_vertex(Vector3(-tx, h, tz), Vector3.UP, Vector2.ZERO)
		var c2 := mb.add_vertex(Vector3(-tx, h, -tz), Vector3.UP, Vector2.ZERO)
		var d := mb.add_vertex(Vector3(tx, h, -tz), Vector3.UP, Vector2.ZERO)
		mb.add_quad(a, b, c2, d)
	var bx := bw * 0.5
	var bz := bd * 0.5
	var e := mb.add_vertex(Vector3(bx, 0, bz), Vector3.DOWN, Vector2.ZERO)
	var f2 := mb.add_vertex(Vector3(-bx, 0, bz), Vector3.DOWN, Vector2.ZERO)
	var g := mb.add_vertex(Vector3(-bx, 0, -bz), Vector3.DOWN, Vector2.ZERO)
	var hh := mb.add_vertex(Vector3(bx, 0, -bz), Vector3.DOWN, Vector2.ZERO)
	mb.add_quad(e, f2, g, hh)
	return mb.commit()


## Mai dau hoi tam giac (chidori-hafu) huong ra phia truoc (+Z).
func gable_mesh(w: float, h: float, d: float) -> ArrayMesh:
	var mb := MeshBuilder.new()
	var nl := Vector3(-h, w * 0.5, 0).normalized()
	var nr := Vector3(h, w * 0.5, 0).normalized()
	var a := mb.add_vertex(Vector3(-w * 0.5, 0, 0), nl, Vector2.ZERO)
	var b := mb.add_vertex(Vector3(0, h, 0), nl, Vector2.ZERO)
	var c := mb.add_vertex(Vector3(0, h, d), nl, Vector2.ZERO)
	var e := mb.add_vertex(Vector3(-w * 0.5, 0, d), nl, Vector2.ZERO)
	mb.add_quad(a, b, c, e)
	var a2 := mb.add_vertex(Vector3(w * 0.5, 0, 0), nr, Vector2.ZERO)
	var b2 := mb.add_vertex(Vector3(0, h, 0), nr, Vector2.ZERO)
	var c3 := mb.add_vertex(Vector3(0, h, d), nr, Vector2.ZERO)
	var e2 := mb.add_vertex(Vector3(w * 0.5, 0, d), nr, Vector2.ZERO)
	mb.add_quad(a2, b2, c3, e2)
	var f0 := mb.add_vertex(Vector3(-w * 0.5, 0, d), Vector3.BACK, Vector2.ZERO)
	var f1 := mb.add_vertex(Vector3(w * 0.5, 0, d), Vector3.BACK, Vector2.ZERO)
	var f2 := mb.add_vertex(Vector3(0, h, d), Vector3.BACK, Vector2.ZERO)
	mb.add_tri(f0, f1, f2)
	return mb.commit()


func _soft_quad(size: float, color: Color) -> QuadMesh:
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 1.0])
	g.colors = PackedColorArray([Color(1, 1, 1, 1), Color(1, 1, 1, 0)])
	var tex := GradientTexture2D.new()
	tex.gradient = g
	tex.fill = GradientTexture2D.FILL_RADIAL
	tex.fill_from = Vector2(0.5, 0.5)
	tex.fill_to = Vector2(1.0, 0.5)
	tex.width = 64
	tex.height = 64
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.albedo_texture = tex
	m.albedo_color = color
	m.vertex_color_use_as_albedo = true
	var q := QuadMesh.new()
	q.size = Vector2(size, size)
	q.material = m
	return q


# ------------------------------------------------------------------ thac nuoc

## Mot dong thac tu mep da (top) roi xuong nen (bottom_y), kem bui nuoc va bot.
func waterfall(root: Node3D, top: Vector3, bottom_y: float, w0: float, w1: float, push: float, mist: bool = true) -> void:
	var mb := MeshBuilder.new()
	var steps := 24
	var fall := top.y - bottom_y
	var prev: Array[int] = []
	for i in steps + 1:
		var t := float(i) / steps
		# quy dao parabol: lao ra roi roi thang
		var z := top.z + push * sqrt(t) + t * 0.08
		var y := top.y - fall * t
		var w := lerpf(w0, w1, t * t)
		var row: Array[int] = []
		for k in 3:
			var fx := float(k) / 2.0
			var bulge := sin(fx * PI) * 0.05
			row.append(mb.add_vertex(Vector3(top.x + (fx - 0.5) * w, y, z + bulge), Vector3.BACK, Vector2(fx, t)))
		if not prev.is_empty():
			mb.add_quad(prev[0], prev[1], row[1], row[0])
			mb.add_quad(prev[1], prev[2], row[2], row[1])
		prev = row
	var mi := part(root, mb.commit(), waterfall_mat(), Vector3.ZERO)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var foot := Vector3(top.x, bottom_y + 0.08, top.z + push + 0.08)
	# bui nuoc trang o chan thac
	if _mist_mesh == null:
		_mist_mesh = _soft_quad(0.45, Color(0.9, 0.96, 1.0, 0.22))
		_spray_mesh = _soft_quad(0.05, Color(0.95, 1.0, 1.0, 0.8))
	if not mist:
		pm_spray(root, top, fall, w0)
		return
	var p := GPUParticles3D.new()
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(w1 * 0.4, 0.05, 0.1)
	pm.direction = Vector3(0, 0.4, 1)
	pm.spread = 70.0
	pm.initial_velocity_min = 0.15
	pm.initial_velocity_max = 0.45
	pm.gravity = Vector3(0, 0.05, 0)
	pm.damping_min = 0.2
	pm.damping_max = 0.4
	pm.scale_min = 0.6
	pm.scale_max = 1.6
	var fade := Gradient.new()
	fade.offsets = PackedFloat32Array([0.0, 0.2, 1.0])
	fade.colors = PackedColorArray([Color(1, 1, 1, 0), Color(1, 1, 1, 1), Color(1, 1, 1, 0)])
	var ft := GradientTexture1D.new()
	ft.gradient = fade
	pm.color_ramp = ft
	p.process_material = pm
	p.draw_pass_1 = _mist_mesh
	p.amount = 36
	p.lifetime = 2.6
	p.preprocess = 3.0
	p.position = foot
	p.visibility_aabb = AABB(Vector3(-2, -1, -2), Vector3(4, 3, 4))
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(p)
	pm_spray(root, top, fall, w0)


## Hat nuoc li ti roi theo dong thac.
func pm_spray(root: Node3D, top: Vector3, fall: float, w0: float) -> void:
	var sp := GPUParticles3D.new()
	var sm := ParticleProcessMaterial.new()
	sm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	sm.emission_box_extents = Vector3(w0 * 0.45, 0.02, 0.03)
	sm.direction = Vector3(0, 0, 1)
	sm.spread = 12.0
	sm.initial_velocity_min = 0.35
	sm.initial_velocity_max = 0.6
	sm.gravity = Vector3(0, -3.5, 0)
	sm.scale_min = 0.5
	sm.scale_max = 1.3
	sp.process_material = sm
	sp.draw_pass_1 = _spray_mesh
	sp.amount = 70
	sp.lifetime = sqrt(2.0 * fall / 3.5)
	sp.preprocess = sp.lifetime
	sp.position = top + Vector3(0, -0.02, 0.02)
	sp.visibility_aabb = AABB(Vector3(-2, -fall - 1, -1), Vector3(4, fall + 2, 3))
	sp.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(sp)


# ------------------------------------------------------------------ cay bonsai

## Cay bonsai: than xoan, cac tang la dep nhu may.
func bonsai_tree(root: Node3D, rng: RandomNumberGenerator, base: Vector3, k: float) -> void:
	var bark := decor_mat("vo_bonsai", {"albedo": Color(0.42, 0.34, 0.26), "albedo2": Color(0.18, 0.14, 0.11), "noise_scale": 9.0, "stripes": 1.2, "roughness_v": 0.85})
	var xf: Array = []
	var cu: Array = []
	var pads: Array = []
	var p := base
	var d := Vector3(rng.randf_range(-0.3, 0.3), 1.0, rng.randf_range(-0.2, 0.2)).normalized()
	var r := 0.085 * k
	var segs := 6
	for i in segs:
		d = (d + Vector3(sin(float(i) * 1.7 + rng.randf()) * 0.55, 0.25, rng.randf_range(-0.25, 0.25))).normalized()
		var q := p + d * 0.2 * k
		limb(root, p, q, r, r * 0.84, bark, 9)
		p = q
		r *= 0.84
		if i >= 2:
			# canh ngang vuon ra mot tang la
			var side := Vector3(cos(float(i) * 2.4 + rng.randf()), 0.0, sin(float(i) * 2.4 + rng.randf()) * 0.6).normalized()
			var b0 := p
			var bd := (side + Vector3(0, 0.15, 0)).normalized()
			var bl := rng.randf_range(0.28, 0.42) * k
			var b1 := b0 + bd * bl
			limb(root, b0, b1, r * 0.7, r * 0.35, bark, 7)
			pads.append([b1 + Vector3(0, 0.03 * k, 0), rng.randf_range(0.22, 0.3) * k])
	pads.append([p + Vector3(0, 0.05 * k, 0), 0.26 * k])
	for pd in pads:
		var c: Vector3 = pd[0]
		var pr: float = pd[1]
		for j in int(380 * k + 120):
			var a := rng.randf() * TAU
			var rr := sqrt(rng.randf())
			var lx := cos(a) * rr * pr
			var lz := sin(a) * rr * pr * 0.85
			var dome := sqrt(maxf(1.0 - rr * rr, 0.0)) * pr * 0.42
			var y := rng.randf_range(-0.25, 1.0) * dome
			var dir := _dir(rng.randf() * TAU, rng.randf_range(0.1, 0.9))
			xf.append(leaf_xf(c + Vector3(lx, y, lz), dir, rng.randf_range(0.05, 0.08) * k, rng.randf_range(-1.0, 1.0)))
			cu.append(Color(0.55 + 0.45 * (y / maxf(dome, 0.001)) * 0.5, rng.randf(), rng.randf(), 0.05))
	var mat := foliage_mat("bonsai", {"base_color": Color(0.04, 0.15, 0.05), "tip_color": Color(0.3, 0.62, 0.2), "sway_amp": 0.025, "sway_speed": 0.6, "translucency": 0.55, "gloss": 0.35, "midrib": 0.2, "color_var": 0.4})
	leaf_mm(root, leaf_mesh("thon"), xf, cu, mat, true)


func _bonsai(root: Node3D, rng: RandomNumberGenerator) -> void:
	var rock := dark_rock_mat()
	var gy := _gh(0, 0)
	var mi := rock_at(root, rng, 0.45, 0.7, 0.2, Vector3(0, gy - 0.1, 0), rock)
	rock_at(root, rng, 0.25, 0.6, 0.0, Vector3(0.4, gy - 0.05, 0.25), rock)
	var top := top_at(mi, 0.0, 0.0, 0.2)
	bonsai_tree(root, rng, Vector3(0, top - 0.06, 0), 1.0)
	moss_patch(root, rng, Vector3(0, top - 0.02, 0), 0.3, 300, 0.06, false, true)


# ------------------------------------------------------------------ nui da thac nuoc

func _nui_thac(root: Node3D, rng: RandomNumberGenerator) -> void:
	var rock := dark_rock_mat()
	var gy := _gh(0, 0)
	# hang vach da cao phia sau
	var wall_def := [[-1.5, -0.45, 0.85, 2.3], [-0.35, -0.75, 0.95, 2.75], [0.85, -0.7, 0.9, 2.5], [1.85, -0.35, 0.7, 1.9]]
	var walls: Array[MeshInstance3D] = []
	for wd in wall_def:
		walls.append(rock_at(root, rng, wd[2], wd[3], 0.35, Vector3(wd[0], gy - 0.25, wd[1]), rock))
	var peaks: Array[Vector3] = []
	for i in walls.size():
		var x: float = wall_def[i][0]
		var z: float = wall_def[i][1]
		var tp := top_at(walls[i], x, z, 0.35)
		var cap := rock_at(root, rng, 0.5, 1.2, 0.45, Vector3(x + rng.randf_range(-0.15, 0.15), tp - 0.35, z), rock)
		peaks.append(Vector3(x, top_at(cap, x, z, 0.25), z))
	# ba bac da cho thac do nhieu tang
	var y1 := top_at(walls[1], -0.35, -0.75, 0.4) - 0.55
	var y2 := gy + (y1 - gy) * 0.58
	var y3 := gy + (y1 - gy) * 0.27
	var lips := [[-0.3, y1, 0.0], [0.3, y2, 0.55], [-0.1, y3, 1.0]]
	var tops: Array[float] = []
	for lp in lips:
		var lm := part(root, rock_mesh(rng, 0.5, 0.42, 0.0), rock, Vector3(lp[0], lp[1], lp[2]), Vector3(0, rng.randf_range(-0.2, 0.2), 0), Vector3(1.15, 1.0, 1.4))
		tops.append(top_at(lm, lp[0], float(lp[2]) + 0.2, 0.25))
	waterfall(root, Vector3(-0.3, tops[0] - 0.03, 0.56), tops[1] - 0.04, 0.42, 0.55, 0.2, false)
	waterfall(root, Vector3(0.3, tops[1] - 0.03, 1.1), tops[2] - 0.04, 0.5, 0.65, 0.2, false)
	waterfall(root, Vector3(-0.1, tops[2] - 0.03, 1.55), gy + 0.02, 0.6, 0.85, 0.18, true)
	# thac nho ben phai tu tren cao
	var ry := top_at(walls[3], 1.85, -0.35, 0.3) - 0.5
	var rl := part(root, rock_mesh(rng, 0.32, 0.4, 0.0), rock, Vector3(1.75, ry, 0.15), Vector3.ZERO, Vector3(1.0, 1.0, 1.3))
	waterfall(root, Vector3(1.75, top_at(rl, 1.75, 0.3, 0.2) - 0.03, 0.55), gy + 0.02, 0.2, 0.36, 0.12, true)
	# chan nui
	rock_at(root, rng, 0.55, 0.7, 0.0, Vector3(-1.45, gy - 0.1, 0.65), rock)
	rock_at(root, rng, 0.45, 0.6, 0.0, Vector3(1.05, gy - 0.1, 0.95), rock)
	for i in 8:
		rock_at(root, rng, rng.randf_range(0.1, 0.22), 0.6, 0.0, Vector3(rng.randf_range(-2.0, 2.0), gy - 0.03, rng.randf_range(1.1, 1.7)), rock)
	# bonsai tren cac dinh va reu phu
	bonsai_tree(root, rng, peaks[0] - Vector3(0, 0.08, 0), 1.0)
	bonsai_tree(root, rng, peaks[2] - Vector3(0, 0.08, 0), 1.15)
	bonsai_tree(root, rng, peaks[3] - Vector3(0, 0.06, 0), 0.7)
	for pk in peaks:
		moss_patch(root, rng, pk - Vector3(0, 0.03, 0), 0.35, 260, 0.07, false, true)
	for i in tops.size():
		var lp2: Array = lips[i]
		moss_patch(root, rng, Vector3(float(lp2[0]) + 0.45, tops[i] - 0.03, float(lp2[2])), 0.28, 200, 0.06, false, true)
		moss_patch(root, rng, Vector3(float(lp2[0]) - 0.5, tops[i] - 0.05, float(lp2[2])), 0.25, 160, 0.05, false, true)
	moss_patch(root, rng, Vector3(-1.2, 0.0, 1.2), 0.6, 600, 0.14, true, true)
	moss_patch(root, rng, Vector3(1.4, 0.0, 1.3), 0.5, 450, 0.12, true, true)


## Doi reu xanh muot tren da, kem vai bui la nho.
func _bui_reu(root: Node3D, rng: RandomNumberGenerator) -> void:
	var rock := dark_rock_mat()
	var gy := _gh(0, 0)
	var m := rock_at(root, rng, 0.45, 0.55, 0.0, Vector3(0, gy - 0.12, 0), rock)
	rock_at(root, rng, 0.25, 0.7, 0.2, Vector3(0.5, gy - 0.05, 0.2), rock)
	var tp := top_at(m, 0, 0, 0.25)
	moss_patch(root, rng, Vector3(0, tp - 0.12, 0), 0.55, 900, 0.22, false, true)
	moss_patch(root, rng, Vector3(-0.3, 0.0, 0.35), 0.45, 400, 0.12, true, true)
	_crypto(root, rng)


# ------------------------------------------------------------------ cum da den nho

func _da_nui(root: Node3D, rng: RandomNumberGenerator) -> void:
	var rock := dark_rock_mat()
	var gy := _gh(0, 0)
	var main := rock_at(root, rng, 0.42, 0.9, 0.35, Vector3(0, gy - 0.1, 0), rock)
	for i in rng.randi_range(3, 5):
		var a := rng.randf() * TAU
		var rr := rng.randf_range(0.35, 0.7)
		var x := cos(a) * rr
		var z := sin(a) * rr * 0.8
		rock_at(root, rng, rng.randf_range(0.12, 0.26), rng.randf_range(0.5, 0.9), 0.2, Vector3(x, _gh(x, z) - 0.05, z), rock)
	moss_patch(root, rng, Vector3(0, top_at(main, 0, 0, 0.2) - 0.02, 0), 0.25, 200, 0.05, false)
	moss_patch(root, rng, Vector3.ZERO, 0.6, 400, 0.1, true, true)


# ------------------------------------------------------------------ thanh co Nhat Ban

func _thanh_nhat(root: Node3D, rng: RandomNumberGenerator) -> void:
	var rock := dark_rock_mat()
	var stone := decor_mat("thanh_da", {"albedo": Color(0.45, 0.44, 0.42), "albedo2": Color(0.2, 0.2, 0.2), "noise_scale": 9.0, "moss": 0.35, "roughness_v": 0.9})
	var wall := decor_mat("thanh_tuong", {"albedo": Color(0.93, 0.93, 0.91), "albedo2": Color(0.78, 0.78, 0.77), "noise_scale": 6.0, "roughness_v": 0.8, "moss": 0.04})
	var roof := decor_mat("thanh_mai", {"albedo": Color(0.32, 0.35, 0.4), "albedo2": Color(0.14, 0.16, 0.2), "noise_scale": 10.0, "stripes": 2.5, "metallic_v": 0.25, "roughness_v": 0.5})
	var win := decor_mat("thanh_cua", {"albedo": Color(0.08, 0.07, 0.06), "albedo2": Color(0.05, 0.05, 0.05), "emission_color": Color(1.0, 0.7, 0.35), "emission_energy": 0.3, "night_emission": 3.0})
	var gold := gold_mat()
	var gy := _gh(0, 0)
	# go da de thanh
	var mound := rock_at(root, rng, 1.0, 0.6, 0.0, Vector3(0, gy - 0.25, 0), rock)
	rock_at(root, rng, 0.55, 0.7, 0.0, Vector3(-0.95, gy - 0.1, 0.35), rock)
	rock_at(root, rng, 0.5, 0.7, 0.0, Vector3(0.95, gy - 0.1, 0.4), rock)
	rock_at(root, rng, 0.35, 0.6, 0.0, Vector3(0.3, gy - 0.05, 0.85), rock)
	var y := top_at(mound, 0.0, 0.0, 0.5) - 0.12
	part(root, roof_mesh(1.4, 1.1, 1.12, 0.86, 0.42, 1.0, 0.0, true), stone, Vector3(0, y, 0))
	y += 0.42
	var tiers := [[1.0, 0.76, 0.4], [0.78, 0.6, 0.34], [0.58, 0.46, 0.3], [0.42, 0.34, 0.28]]
	var win_box := BoxMesh.new()
	win_box.size = Vector3(0.055, 0.075, 0.02)
	for i in tiers.size():
		var tw: float = tiers[i][0]
		var td: float = tiers[i][1]
		var th: float = tiers[i][2]
		var box := BoxMesh.new()
		box.size = Vector3(tw, th, td)
		part(root, box, wall, Vector3(0, y + th * 0.5, 0))
		var nw := int(tw / 0.15)
		for k in nw:
			var wx := (float(k) - float(nw - 1) * 0.5) * 0.15
			part(root, win_box, win, Vector3(wx, y + th * 0.55, td * 0.5 + 0.005))
			part(root, win_box, win, Vector3(wx, y + th * 0.55, -td * 0.5 - 0.005))
		var nd := int(td / 0.15)
		for k in nd:
			var wz := (float(k) - float(nd - 1) * 0.5) * 0.15
			part(root, win_box, win, Vector3(tw * 0.5 + 0.005, y + th * 0.55, wz), Vector3(0, PI * 0.5, 0))
			part(root, win_box, win, Vector3(-tw * 0.5 - 0.005, y + th * 0.55, wz), Vector3(0, PI * 0.5, 0))
		y += th
		var last := i == tiers.size() - 1
		var ow := tw + 0.44
		var od := td + 0.4
		if last:
			part(root, roof_mesh(ow, od, tw * 0.5, 0.02, 0.4, 0.6, 0.09), roof, Vector3(0, y - 0.04, 0))
			# ca vang shachihoko hai dau noc
			var fin := CylinderMesh.new()
			fin.top_radius = 0.0
			fin.bottom_radius = 0.03
			fin.height = 0.12
			fin.radial_segments = 6
			for sx in [-1.0, 1.0]:
				part(root, fin, gold, Vector3(sx * tw * 0.25, y + 0.42, 0), Vector3(0, 0, -sx * 0.5))
		else:
			part(root, roof_mesh(ow, od, tw * 0.6, td * 0.6, 0.2, 0.55, 0.07), roof, Vector3(0, y - 0.04, 0))
			if i < 2:
				part(root, gable_mesh(0.34, 0.17, 0.12), roof, Vector3(0, y + 0.04, td * 0.5 - 0.02))
			y += 0.14
	glow_light(root, Vector3(0, y - 0.5, 0.9), Color(1.0, 0.72, 0.4), 0.6, 2.5)
	moss_patch(root, rng, Vector3(0.0, 0.0, 0.8), 0.6, 500, 0.1, true, true)
	bonsai_tree(root, rng, Vector3(0.85, top_at(mound, 0.75, 0.2, 0.2) - 0.06, 0.25), 0.55)


# ------------------------------------------------------------------ cong torii, den da

func _torii(root: Node3D, rng: RandomNumberGenerator) -> void:
	var red := decor_mat("son_do", {"albedo": Color(0.85, 0.1, 0.06), "albedo2": Color(0.62, 0.06, 0.04), "noise_scale": 8.0, "roughness_v": 0.45, "moss": 0.12, "emission_color": Color(1.0, 0.15, 0.05), "emission_energy": 0.02, "night_emission": 0.15})
	var black := decor_mat("son_den", {"albedo": Color(0.06, 0.06, 0.06), "albedo2": Color(0.02, 0.02, 0.02), "roughness_v": 0.4})
	var gy := _gh(0, 0)
	var H := 1.15
	var base_b := BoxMesh.new()
	base_b.size = Vector3(0.18, 0.08, 0.18)
	for sx in [-1.0, 1.0]:
		var bx: float = sx * 0.48
		var g := _gh(bx, 0.0)
		part(root, base_b, black, Vector3(bx, g + 0.04, 0))
		limb(root, Vector3(bx, g, 0), Vector3(sx * 0.44, gy + H, 0), 0.055, 0.048, red, 14)
	var nuki := BoxMesh.new()
	nuki.size = Vector3(1.22, 0.07, 0.06)
	part(root, nuki, red, Vector3(0, gy + H * 0.74, 0))
	var post := BoxMesh.new()
	post.size = Vector3(0.07, H * 0.2, 0.05)
	part(root, post, red, Vector3(0, gy + H * 0.86, 0))
	var shimaki := BoxMesh.new()
	shimaki.size = Vector3(1.36, 0.07, 0.11)
	part(root, shimaki, red, Vector3(0, gy + H * 0.97, 0))
	# xa tren cong vut hai dau
	var pts := PackedVector3Array()
	var radii := PackedFloat32Array()
	for i in 13:
		var f := float(i) / 12.0
		var x := lerpf(-0.82, 0.82, f)
		pts.append(Vector3(x, gy + H * 1.04 + pow(absf(x) / 0.82, 2.5) * 0.1, 0))
		radii.append(0.05)
	part(root, tube_mesh(pts, radii, 10), black, Vector3.ZERO, Vector3.ZERO, Vector3(1, 1, 1.4))
	moss_patch(root, rng, Vector3(-0.48, 0, 0.05), 0.18, 120, 0.05, true, true)


func _den_da(root: Node3D, rng: RandomNumberGenerator) -> void:
	var stone := decor_mat("den_da", {"albedo": Color(0.55, 0.54, 0.5), "albedo2": Color(0.28, 0.28, 0.27), "noise_scale": 10.0, "moss": 0.55, "roughness_v": 0.95})
	var lamp := decor_mat("den_sang", {"albedo": Color(1.0, 0.85, 0.55), "albedo2": Color(1.0, 0.75, 0.4), "emission_color": Color(1.0, 0.7, 0.35), "emission_energy": 1.2, "night_emission": 4.0})
	var gy := _gh(0, 0)
	var y := gy
	var parts := [[0.2, 0.2, 0.07, 6], [0.06, 0.07, 0.42, 12], [0.17, 0.12, 0.06, 6]]
	for pp in parts:
		var c := CylinderMesh.new()
		c.top_radius = pp[0]
		c.bottom_radius = pp[1]
		c.height = pp[2]
		c.radial_segments = pp[3]
		part(root, c, stone, Vector3(0, y + float(pp[2]) * 0.5, 0))
		y += float(pp[2])
	var light := BoxMesh.new()
	light.size = Vector3(0.13, 0.15, 0.13)
	part(root, light, lamp, Vector3(0, y + 0.075, 0))
	var post := BoxMesh.new()
	post.size = Vector3(0.035, 0.16, 0.035)
	for cx in [-1.0, 1.0]:
		for cz in [-1.0, 1.0]:
			part(root, post, stone, Vector3(cx * 0.075, y + 0.08, cz * 0.075))
	y += 0.16
	var rf := CylinderMesh.new()
	rf.top_radius = 0.03
	rf.bottom_radius = 0.24
	rf.height = 0.13
	rf.radial_segments = 6
	part(root, rf, stone, Vector3(0, y + 0.065, 0))
	var knob := SphereMesh.new()
	knob.radius = 0.04
	knob.height = 0.09
	part(root, knob, stone, Vector3(0, y + 0.16, 0))
	glow_light(root, Vector3(0, y - 0.08, 0.15), Color(1.0, 0.72, 0.38), 0.8, 2.2)
	moss_patch(root, rng, Vector3.ZERO, 0.3, 200, 0.06, true, true)


# ------------------------------------------------------------------ tuong rong

func _rong_than(root: Node3D, rng: RandomNumberGenerator) -> void:
	var skin := decor_mat("rong_da", {"albedo": Color(0.7, 0.72, 0.76), "albedo2": Color(0.2, 0.21, 0.24), "noise_scale": 3.0, "metallic_v": 0.2, "roughness_v": 0.38, "scales": 1.0, "scale_rep": Vector2(11.0, 14.0), "scale_bump": 0.014, "belly": 1.0, "belly_color": Color(0.78, 0.76, 0.68), "emission_color": Color(0.15, 0.35, 1.0), "night_emission": 0.25})
	var spike := decor_mat("rong_gai", {"albedo": Color(0.75, 0.78, 0.85), "albedo2": Color(0.35, 0.38, 0.45), "metallic_v": 0.6, "roughness_v": 0.35, "emission_color": Color(0.25, 0.5, 1.0), "emission_energy": 0.05, "night_emission": 0.8})
	var bone := decor_mat("rong_sung", {"albedo": Color(0.82, 0.78, 0.7), "albedo2": Color(0.55, 0.5, 0.42), "noise_scale": 12.0, "roughness_v": 0.5})
	var eye := decor_mat("rong_mat", {"albedo": Color(0.6, 0.85, 1.0), "albedo2": Color(0.5, 0.8, 1.0), "emission_color": Color(0.3, 0.7, 1.0), "emission_energy": 3.5, "night_emission": 3.0})
	var mouth := decor_mat("rong_mieng", {"albedo": Color(0.45, 0.06, 0.06), "albedo2": Color(0.25, 0.03, 0.03), "emission_color": Color(1.0, 0.2, 0.1), "emission_energy": 0.2, "night_emission": 1.0})
	var rock := dark_rock_mat()
	var gy := _gh(0, 0)
	# tru da de rong quan
	rock_at(root, rng, 0.6, 1.4, 0.3, Vector3(0, gy - 0.15, -0.1), rock)
	rock_at(root, rng, 0.48, 1.4, 0.35, Vector3(0.05, gy + 1.1, -0.12), rock)
	rock_at(root, rng, 0.36, 1.3, 0.4, Vector3(-0.05, gy + 2.1, -0.1), rock)
	rock_at(root, rng, 0.5, 0.6, 0.0, Vector3(1.0, gy - 0.1, 0.45), rock)
	rock_at(root, rng, 0.42, 0.6, 0.0, Vector3(-1.0, gy - 0.1, 0.3), rock)
	# duong than: duoi nam tren cat roi xoan oc len tru da
	var ctrl: Array = [Vector3(0.1, gy + 0.08, 1.25), Vector3(0.75, gy + 0.12, 1.05)]
	for i in 13:
		var f := float(i) / 12.0
		var th := 0.25 + f * TAU * 1.5
		var rc := lerpf(1.05, 0.72, f)
		ctrl.append(Vector3(rc * cos(th), gy + lerpf(0.22, 3.1, f), rc * sin(th) - 0.1))
	ctrl.append(Vector3(-0.45, gy + 3.6, 0.05))
	ctrl.append(Vector3(-0.3, gy + 4.15, 0.45))
	ctrl.append(Vector3(-0.15, gy + 4.4, 0.75))
	var pts := spline(ctrl, 6)
	var n := pts.size()
	var radii := PackedFloat32Array()
	for i in n:
		var u := float(i) / float(n - 1)
		var r := lerpf(0.015, 0.27, smoothstep(0.0, 0.3, u))
		r *= lerpf(1.0, 0.72, smoothstep(0.82, 1.0, u))
		radii.append(r)
	var body := part(root, tube_mesh(pts, radii, 18), skin, Vector3.ZERO)
	body.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	# gai lung va chan
	for i in range(4, n - 2, 3):
		var p := pts[i]
		var t := (pts[i + 1] - pts[i - 1]).normalized()
		var up := Vector3.UP - t * t.dot(Vector3.UP)
		if up.length() < 0.1:
			up = t.cross(Vector3.RIGHT)
		up = up.normalized()
		var r: float = radii[i]
		var base := p + up * r * 0.8
		var dir := (up - t * 0.6).normalized()
		limb(root, base, base + dir * r * 1.5, r * 0.32, 0.004, spike, 6)
	for uu in [0.4, 0.82]:
		var i := int(float(n - 1) * uu)
		var p := pts[i]
		var t := (pts[i + 1] - pts[i - 1]).normalized()
		var up := (Vector3.UP - t * t.dot(Vector3.UP)).normalized()
		var side := t.cross(up).normalized()
		var r: float = radii[i]
		for s in [-1.0, 1.0]:
			var sh: Vector3 = p + side * s * r * 0.8
			var el: Vector3 = sh + side * s * 0.32 + Vector3.DOWN * 0.12 + t * 0.12
			var wr: Vector3 = el + Vector3.DOWN * 0.22 + t * 0.12 + side * s * 0.04
			limb(root, sh, el, r * 0.42, r * 0.3, skin, 10)
			limb(root, el, wr, r * 0.3, r * 0.22, skin, 10)
			for c in 3:
				var cd: Vector3 = (t * 0.7 + Vector3.DOWN * 0.6 + side * s * (float(c) - 1.0) * 0.5).normalized()
				limb(root, wr, wr + cd * 0.12, 0.022, 0.002, bone, 6)
	# dau rong
	var hp := pts[n - 1]
	var hd := Vector3(-0.6, 0.0, 0.8).normalized()
	var head := Node3D.new()
	root.add_child(head)
	head.transform = Transform3D(Basis.looking_at(-hd, Vector3.UP), hp)
	head.scale = Vector3.ONE * 2.2
	var sph := SphereMesh.new()
	sph.radius = 0.5
	sph.height = 1.0
	sph.radial_segments = 24
	sph.rings = 12
	part(head, sph, skin, Vector3(0, 0.02, 0.0), Vector3.ZERO, Vector3(0.44, 0.38, 0.55))
	part(head, sph, skin, Vector3(0, -0.01, 0.3), Vector3(-0.08, 0, 0), Vector3(0.28, 0.22, 0.5))
	part(head, sph, skin, Vector3(0, 0.01, 0.52), Vector3.ZERO, Vector3(0.2, 0.13, 0.16))
	part(head, sph, mouth, Vector3(0, -0.08, 0.26), Vector3.ZERO, Vector3(0.18, 0.08, 0.4))
	var jaw := Node3D.new()
	jaw.position = Vector3(0, -0.09, 0.04)
	jaw.rotation = Vector3(0.62, 0, 0)
	head.add_child(jaw)
	part(jaw, sph, skin, Vector3(0, -0.03, 0.27), Vector3.ZERO, Vector3(0.24, 0.09, 0.52))
	for k in 4:
		var tz := 0.18 + float(k) * 0.08
		for sx in [-1.0, 1.0]:
			limb(head, Vector3(sx * 0.08, -0.07, tz + 0.08), Vector3(sx * 0.08, -0.13, tz + 0.09), 0.012, 0.001, bone, 5)
			limb(jaw, Vector3(sx * 0.07, 0.0, tz + 0.05), Vector3(sx * 0.07, 0.05, tz + 0.06), 0.011, 0.001, bone, 5)
	var eye_s := SphereMesh.new()
	eye_s.radius = 0.038
	eye_s.height = 0.076
	for sx in [-1.0, 1.0]:
		part(head, eye_s, eye, Vector3(sx * 0.15, 0.08, 0.2))
		part(head, sph, skin, Vector3(sx * 0.13, 0.14, 0.17), Vector3(0, 0, -sx * 0.2), Vector3(0.14, 0.06, 0.24))
		# sung
		var h0 := Vector3(sx * 0.1, 0.16, -0.05)
		var h1 := Vector3(sx * 0.24, 0.42, -0.42)
		var h2 := Vector3(sx * 0.3, 0.5, -0.72)
		limb(head, h0, h1, 0.045, 0.026, bone, 8)
		limb(head, h1, h2, 0.026, 0.002, bone, 8)
		# rau
		var w0 := Vector3(sx * 0.11, -0.03, 0.46)
		var w1 := w0 + Vector3(sx * 0.25, -0.05, -0.05)
		var w2 := w1 + Vector3(sx * 0.25, -0.2, -0.2)
		var w3 := w2 + Vector3(sx * 0.1, -0.25, -0.15)
		limb(head, w0, w1, 0.012, 0.009, skin, 5)
		limb(head, w1, w2, 0.009, 0.006, skin, 5)
		limb(head, w2, w3, 0.006, 0.001, skin, 5)
	# bom gai sau gay va rau cam
	for k in 11:
		var a := (float(k) - 5.0) * 0.11
		var m0 := Vector3(a * 0.9, 0.1 + absf(a) * -0.15, -0.14)
		var m1 := m0 + Vector3(a * 1.4, 0.16 + rng.randf() * 0.12, -0.42 - rng.randf() * 0.12)
		limb(head, m0, m1, 0.04, 0.002, spike, 6)
	for k in 5:
		var bx := (float(k) - 2.0) * 0.05
		limb(jaw, Vector3(bx, -0.07, 0.15), Vector3(bx * 1.6, -0.24, 0.02), 0.022, 0.002, spike, 5)
	# gai mi mat
	for sx in [-1.0, 1.0]:
		limb(head, Vector3(sx * 0.16, 0.16, 0.12), Vector3(sx * 0.3, 0.3, -0.12), 0.03, 0.002, spike, 5)
	glow_light(head, Vector3(0, 0.1, 0.45), Color(0.35, 0.6, 1.0), 0.9, 2.6)
	moss_patch(root, rng, Vector3(0.0, 0.0, 0.7), 0.5, 300, 0.08, true, true)


# ------------------------------------------------------------------ tau dam

func _tau_dam(root: Node3D, rng: RandomNumberGenerator) -> void:
	var wood := decor_mat("go_tau", {"albedo": Color(0.55, 0.42, 0.29), "albedo2": Color(0.24, 0.17, 0.11), "noise_scale": 4.0, "stripes": 1.6, "moss": 0.35, "roughness_v": 0.85})
	var dark := decor_mat("go_tau_toi", {"albedo": Color(0.28, 0.2, 0.14), "albedo2": Color(0.11, 0.08, 0.05), "noise_scale": 5.0, "stripes": 2.0, "roughness_v": 0.9})
	var rope := decor_mat("day_tau", {"albedo": Color(0.3, 0.26, 0.2), "albedo2": Color(0.2, 0.17, 0.13)})
	var lamp := decor_mat("den_tau", {"albedo": Color(1.0, 0.8, 0.45), "albedo2": Color(1.0, 0.7, 0.35), "emission_color": Color(1.0, 0.65, 0.3), "emission_energy": 0.8, "night_emission": 3.5})
	var ship := Node3D.new()
	ship.position = Vector3(0, _gh(0, 0) - 0.22, 0)
	ship.rotation = Vector3(0.07, 0.0, 0.2)
	root.add_child(ship)
	var L := 3.2
	var B := 1.1
	var H := 0.75
	var NS := 20
	var NA := 10
	var hull := MeshBuilder.new()
	var rows: Array = []
	var deck_y: Array[float] = []
	var half_w: Array[float] = []
	for i in NS + 1:
		var u := float(i) / NS
		var x := lerpf(-L * 0.5, L * 0.5, u)
		var w := B * 0.5 * (1.0 - pow(maxf(u - 0.5, 0.0) / 0.5, 1.8)) * (0.8 + 0.2 * sin(minf(u * 2.5, 1.0) * PI * 0.5))
		w = maxf(w, 0.01)
		var dk := H + 0.24 * pow(absf(u - 0.45) * 2.0, 2.0)
		var keel := 0.1 * pow(absf(u - 0.5) * 2.0, 3.0)
		deck_y.append(dk)
		half_w.append(w)
		var row: Array[int] = []
		for j in NA + 1:
			var th := lerpf(-PI * 0.5, PI * 0.5, float(j) / NA)
			var nrm := Vector3(0, -cos(th), sin(th)).normalized()
			row.append(hull.add_vertex(Vector3(x, lerpf(dk, keel, pow(cos(th), 0.7)), sin(th) * w), nrm, Vector2(u, float(j) / NA)))
		rows.append(row)
	for i in NS:
		var r0: Array[int] = rows[i]
		var r1: Array[int] = rows[i + 1]
		for j in NA:
			hull.add_quad(r0[j], r1[j], r1[j + 1], r0[j + 1])
	# vach duoi tau
	var r_st: Array[int] = rows[0]
	var cst := hull.add_vertex(Vector3(-L * 0.5, (deck_y[0] + 0.1) * 0.5, 0), Vector3.LEFT, Vector2.ZERO)
	for j in NA:
		hull.add_tri(cst, r_st[j], r_st[j + 1])
	part(ship, hull.commit(), wood, Vector3.ZERO)
	# sàn tau
	var dmb := MeshBuilder.new()
	var prev: Array[int] = []
	for i in NS + 1:
		var u := float(i) / NS
		var x := lerpf(-L * 0.5, L * 0.5, u)
		var yy: float = deck_y[i] - 0.06
		var ww: float = half_w[i] * 0.97
		var row2: Array[int] = [dmb.add_vertex(Vector3(x, yy, -ww), Vector3.UP, Vector2(u, 0)), dmb.add_vertex(Vector3(x, yy, ww), Vector3.UP, Vector2(u, 1))]
		if not prev.is_empty():
			dmb.add_quad(prev[0], prev[1], row2[1], row2[0])
		prev = row2
	part(ship, dmb.commit(), dark, Vector3.ZERO)
	# lau duoi tau
	var cab := BoxMesh.new()
	cab.size = Vector3(0.75, 0.42, 0.8)
	var cab_y: float = deck_y[2] + 0.12
	part(ship, cab, wood, Vector3(-L * 0.5 + 0.45, cab_y, 0))
	var cab_top := BoxMesh.new()
	cab_top.size = Vector3(0.85, 0.05, 0.9)
	part(ship, cab_top, dark, Vector3(-L * 0.5 + 0.45, cab_y + 0.23, 0))
	var wnd := BoxMesh.new()
	wnd.size = Vector3(0.02, 0.09, 0.09)
	for k in 3:
		part(ship, wnd, lamp, Vector3(-L * 0.5 + 0.06, cab_y + 0.02, (float(k) - 1.0) * 0.22))
	# cot buom (mot cot gay)
	var masts := [[0.15, 2.6, 0.0], [1.0, 2.0, 0.05], [-0.85, 1.9, -0.06]]
	for ms in masts:
		var mx: float = ms[0]
		var mh: float = ms[1]
		var lean: float = ms[2]
		var i0 := clampi(int((mx / L + 0.5) * NS), 0, NS)
		var m0 := Vector3(mx, deck_y[i0] - 0.1, 0)
		var m1 := m0 + Vector3(lean * 0.4, mh, lean * 0.3)
		limb(ship, m0, m1, 0.055, 0.035, dark, 10)
		if mh > 1.5:
			for fy in [0.3, 0.55, 0.85]:
				var yc: Vector3 = m0.lerp(m1, fy)
				var half: float = 0.7 * (1.15 - fy)
				limb(ship, yc + Vector3(0, 0, -half), yc + Vector3(0, 0, half), 0.025, 0.025, dark, 6)
			# day chang
			for sz in [-1.0, 1.0]:
				for dx in [-0.35, 0.3]:
					var ia := clampi(int(((mx + dx) / L + 0.5) * NS), 0, NS)
					limb(ship, m1, Vector3(mx + dx, deck_y[ia], sz * half_w[ia]), 0.006, 0.006, rope, 4)
	# gay mui tau
	limb(ship, Vector3(L * 0.5 - 0.05, deck_y[NS] - 0.02, 0), Vector3(L * 0.5 + 0.75, deck_y[NS] + 0.38, 0), 0.04, 0.02, dark, 8)
	# buom rach tren ca ba cot
	var sail_mat := StandardMaterial3D.new()
	sail_mat.albedo_color = Color(0.66, 0.6, 0.48)
	sail_mat.roughness = 0.95
	sail_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	for ms in masts:
		var mx: float = ms[0]
		var mh: float = ms[1]
		var i0 := clampi(int((mx / L + 0.5) * NS), 0, NS)
		var base_y: float = deck_y[i0] - 0.1
		_sail(ship, rng, mx + float(ms[2]) * 0.4 * 0.7, base_y + mh * 0.55, base_y + mh * 0.85, 0.7 * 0.6, 0.7 * 0.3, sail_mat)
		_sail(ship, rng, mx + float(ms[2]) * 0.4 * 0.4, base_y + mh * 0.3, base_y + mh * 0.53, 0.7 * 0.75, 0.7 * 0.55, sail_mat)
	# lan can hai ben man tau
	for side in [-1.0, 1.0]:
		var rp := PackedVector3Array()
		var rr := PackedFloat32Array()
		for i in range(1, NS):
			var x := lerpf(-L * 0.5, L * 0.5, float(i) / NS)
			var top_p := Vector3(x, deck_y[i] + 0.12, side * half_w[i] * 0.97)
			rp.append(top_p)
			rr.append(0.014)
			if i % 2 == 0:
				limb(ship, Vector3(x, deck_y[i] - 0.03, side * half_w[i] * 0.97), top_p, 0.012, 0.012, dark, 5)
		part(ship, tube_mesh(rp, rr, 6), dark, Vector3.ZERO)
	# tang hai lau duoi
	var cab2 := BoxMesh.new()
	cab2.size = Vector3(0.5, 0.3, 0.7)
	part(ship, cab2, wood, Vector3(-L * 0.5 + 0.35, cab_y + 0.4, 0))
	var cab2_top := BoxMesh.new()
	cab2_top.size = Vector3(0.6, 0.04, 0.8)
	part(ship, cab2_top, dark, Vector3(-L * 0.5 + 0.35, cab_y + 0.57, 0))
	# reu va bot khi
	for k in 4:
		var i2 := rng.randi_range(3, NS - 3)
		var mx2 := lerpf(-L * 0.5, L * 0.5, float(i2) / NS)
		moss_patch(ship, rng, Vector3(mx2, deck_y[i2] - 0.04, rng.randf_range(-0.2, 0.2)), 0.2, 120, 0.05, false)
	glow_light(ship, Vector3(-L * 0.5 - 0.1, cab_y + 0.1, 0), Color(1.0, 0.7, 0.35), 0.6, 2.2)
	bubble_emitter(root, Vector3(0.4, _gh(0.4, 0) + 0.7, 0.0), 8, 0.12, 0.06)
	moss_patch(root, rng, Vector3(0.9, 0.0, 0.9), 0.45, 200, 0.05, true, true)


## Mot tam buom rach (luoi o vuong bo bot vai o) treo giua hai thanh ngang.
func _sail(ship: Node3D, rng: RandomNumberGenerator, x: float, y0: float, y1: float, half0: float, half1: float, mat: Material) -> void:
	var smb := MeshBuilder.new()
	var GW := 8
	var GH := 5
	for gx in GW:
		for gyy in GH:
			if gyy < 2 and rng.randf() < 0.3:
				continue
			var cells: Array[int] = []
			for c in [[0, 0], [1, 0], [1, 1], [0, 1]]:
				var fx := float(gx + int(c[0])) / GW
				var fy := float(gyy + int(c[1])) / GH
				var half := lerpf(half0, half1, fy) * 0.95
				var bul := sin(fx * PI) * 0.12 * (1.0 - fy * 0.5)
				cells.append(smb.add_vertex(Vector3(x + bul, lerpf(y0 + 0.04, y1 - 0.03, fy), lerpf(-half, half, fx)), Vector3.RIGHT, Vector2(fx, fy)))
			smb.add_quad(cells[0], cells[1], cells[2], cells[3])
	var sail := MeshInstance3D.new()
	sail.mesh = smb.commit()
	sail.material_override = mat
	ship.add_child(sail)


## Reu/bui "xanh muot": la tron to hon, xep thanh doi tron phu kin (dung khi bright = true).
func moss_patch(root: Node3D, rng: RandomNumberGenerator, center: Vector3, radius: float, count: int, height: float, on_ground: bool, bright: bool = false) -> void:
	if not bright:
		super(root, rng, center, radius, count, height, on_ground, false)
		return
	var xf: Array = []
	var cu: Array = []
	var dome_h := height * 1.6 + radius * 0.25
	var n := int(count * 0.9) + 60
	for i in n:
		var a := rng.randf() * TAU
		var rr := sqrt(rng.randf())
		var lx := center.x + cos(a) * rr * radius
		var lz := center.z + sin(a) * rr * radius
		var base_y := center.y
		if on_ground:
			base_y = _gh(lx, lz)
		var shell := sqrt(maxf(1.0 - rr * rr, 0.0))
		var y := base_y + shell * dome_h * rng.randf_range(0.75, 1.0)
		var outward := Vector3(cos(a) * rr, shell + 0.3, sin(a) * rr).normalized()
		var dir := (outward + Vector3(rng.randf_range(-0.4, 0.4), rng.randf_range(-0.2, 0.4), rng.randf_range(-0.4, 0.4))).normalized()
		xf.append(leaf_xf(Vector3(lx, y, lz), dir, rng.randf_range(0.05, 0.085), rng.randf_range(-1.0, 1.0)))
		cu.append(Color(0.35 + 0.65 * shell, rng.randf(), rng.randf(), 0.08))
	var mat := foliage_mat("bui_xanh", {"base_color": Color(0.025, 0.13, 0.035), "tip_color": Color(0.17, 0.48, 0.1), "sway_amp": 0.03, "sway_speed": 0.7, "translucency": 0.45, "gloss": 0.45, "midrib": 0.25, "color_var": 0.5})
	leaf_mm(root, leaf_mesh("tron"), xf, cu, mat, false)


## Cum soi va da den rai tren nen.
func _soi_den(root: Node3D, rng: RandomNumberGenerator) -> void:
	var rock := dark_rock_mat()
	var pebble := rock_mesh(rng, 1.0, 0.6)
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = pebble
	var n := 70
	mm.instance_count = n
	for i in n:
		var a := rng.randf() * TAU
		var r := pow(rng.randf(), 0.7) * 1.3
		var x := cos(a) * r
		var z := sin(a) * r * 0.8
		var sz := rng.randf_range(0.04, 0.13) * (1.2 - r * 0.4)
		var b := Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(sz, sz, sz))
		mm.set_instance_transform(i, Transform3D(b, Vector3(x, _gh(x, z) + sz * 0.1, z)))
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = rock
	root.add_child(mi)
	for i in rng.randi_range(2, 3):
		var x2 := rng.randf_range(-0.6, 0.6)
		var z2 := rng.randf_range(-0.4, 0.4)
		rock_at(root, rng, rng.randf_range(0.15, 0.28), rng.randf_range(0.6, 0.9), 0.2, Vector3(x2, _gh(x2, z2) - 0.05, z2), rock)
	moss_patch(root, rng, Vector3(rng.randf_range(-0.3, 0.3), 0.0, 0.0), 0.35, 180, 0.06, true, true)
