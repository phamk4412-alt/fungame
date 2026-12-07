extends RefCounted
## Dung hinh ca 3D bang thu tuc tu thong so loai ca (catalog.gd).
## Ca dai 1 don vi doc truc X (mui o +X), duoi keo dai them ve -X.
## Be mat 0: than ca. Be mat 1: vay (trong suot, hai mat).
## UV.x = vi tri doc than (0 chop duoi, 1 mui) dung cho chuyen dong uon luon.
## UV2.x = loai vay (1 duoi, 2 lung/hau mon, 3 nguc), UV2.y = khoang cach tu goc vay.

const MeshBuilder = preload("res://scripts/mesh_builder.gd")

const RINGS := 26
const SEGS := 16
const PED := 0.17 # do thon cua cuong duoi


static func build(sp: Dictionary) -> ArrayMesh:
	var h: float = sp.get("h", 0.4)
	var w: float = sp.get("w", 0.2)
	var tail: float = sp.get("tail", 0.4)
	var xmin := -0.5 - tail
	var body := MeshBuilder.new()

	# ---- than ca ----
	var grid := []
	for i in RINGS + 2:
		var t: float
		if i == 0:
			t = -0.04
		else:
			t = float(i - 1) / float(RINGS)
		var ring := []
		for j in SEGS + 1:
			var a := PI * 0.5 + TAU * float(j) / float(SEGS)
			var p := _pos(t, a, h, w)
			var n := _normal(t, a, h, w)
			var u := (p.x - xmin) / (0.5 - xmin)
			ring.append(body.add_vertex(p, n, Vector2(u, float(j) / float(SEGS))))
		grid.append(ring)
	for i in RINGS + 1:
		for j in SEGS:
			body.add_quad(grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])

	var mesh := body.commit()

	# ---- vay ----
	var fins := MeshBuilder.new()
	var long: bool = sp.get("long_fins", false)
	_tail(fins, sp, h, tail, xmin, long)
	var du: Array = sp.get("dorsal_u", [0.4, 0.7])
	_fin_strip(fins, h, w, xmin, du[0], du[1], sp.get("dorsal", 0.2) * h, 1.0, long)
	var au: Array = sp.get("anal_u", [0.14, 0.42])
	_fin_strip(fins, h, w, xmin, au[0], au[1], sp.get("anal", 0.1) * h, -1.0, long)
	_pectoral(fins, h, w, xmin, 1.0, long)
	_pectoral(fins, h, w, xmin, -1.0, long)
	fins.commit(mesh)
	return mesh


## Do day than tai vi tri t (0 cuong duoi -> 1 mui).
static func _profile(t: float) -> float:
	if t < 0.0:
		return PED * clampf(1.0 + t / 0.04, 0.0, 1.0)
	var s := sin(PI * pow(clampf(t, 0.0, 1.0), 1.15))
	return clampf(pow(maxf(s, 0.0), 0.6) + PED * pow(1.0 - t, 3.0), 0.0, 1.0)


static func _pos(t: float, a: float, h: float, w: float) -> Vector3:
	var p := _profile(t)
	var y := sin(a) * h * 0.5 * p
	if y < 0.0:
		y *= 1.08
	return Vector3(-0.5 + t, y + h * 0.04 * p, cos(a) * w * 0.5 * p)


static func _normal(t: float, a: float, h: float, w: float) -> Vector3:
	var e := 0.004
	var dt := _pos(t + e, a, h, w) - _pos(t - e, a, h, w)
	var da := _pos(t, a + e, h, w) - _pos(t, a - e, h, w)
	var n := da.cross(dt)
	var c := _pos(t, a, h, w)
	var radial := Vector3(0.0, c.y - h * 0.04 * _profile(t), c.z)
	if n.length() < 0.000001:
		return Vector3(1.0 if t > 0.5 else -1.0, 0.0, 0.0)
	n = n.normalized()
	if radial.length() > 0.00001 and n.dot(radial) < 0.0:
		n = -n
	return n


static func _u(x: float, xmin: float) -> float:
	return (x - xmin) / (0.5 - xmin)


## Vay duoi: luoi hinh quat sau cuong duoi.
static func _tail(m, sp: Dictionary, h: float, tail: float, xmin: float, long: bool) -> void:
	var spread: float = sp.get("spread", 0.5)
	var fork: float = sp.get("fork", 0.0)
	var R := 6
	var C := 10
	var base_h := h * 0.5 * PED * 1.4
	var x0 := -0.47
	var ids := []
	for r in R + 1:
		var rr := float(r) / R
		var row := []
		for c in C + 1:
			var s := -1.0 + 2.0 * float(c) / C
			var lenf := 1.0 - fork * 0.65 * (1.0 - absf(s)) - (1.0 - fork) * 0.18 * s * s
			var x := x0 - tail * rr * lenf
			var y := s * (base_h * (1.0 - rr) + spread * 0.5 * rr * lenf) + h * 0.03
			if long:
				y -= rr * rr * tail * 0.18
			var p := Vector3(x, y, 0.0)
			row.append(m.add_vertex(p, Vector3(0, 0, 1), Vector2(_u(x, xmin), s * 0.5 + 0.5), Vector2(1.0, rr)))
		ids.append(row)
	for r in R:
		for c in C:
			m.add_quad(ids[r][c], ids[r + 1][c], ids[r + 1][c + 1], ids[r][c + 1])


## Vay lung (side = 1) hoac vay hau mon (side = -1).
static func _fin_strip(m, h: float, w: float, xmin: float, t0: float, t1: float, height: float, side: float, long: bool) -> void:
	if height <= 0.001:
		return
	var C := 10
	var R := 4
	var ids := []
	for c in C + 1:
		var q := float(c) / C
		var t := lerpf(t0, t1, q)
		var env := pow(sin(PI * clampf(q * 0.85 + 0.15, 0.0, 1.0)), 0.7)
		if long:
			env = pow(clampf(q * 1.1, 0.0, 1.0), 0.5) * (1.0 - pow(q, 6.0))
		var base := _pos(t, PI * 0.5 * side, h, w)
		var col := []
		for r in R + 1:
			var rr := float(r) / R
			var sweep := rr * height * (0.55 if not long else 1.1)
			var p := Vector3(base.x - sweep, base.y + side * (rr * height * env - 0.01), 0.0)
			col.append(m.add_vertex(p, Vector3(0, 0, 1), Vector2(_u(p.x, xmin), q), Vector2(2.0, rr)))
		ids.append(col)
	for c in C:
		for r in R:
			m.add_quad(ids[c][r], ids[c + 1][r], ids[c + 1][r + 1], ids[c][r + 1])


## Vay nguc hai ben.
static func _pectoral(m, h: float, w: float, xmin: float, zs: float, long: bool) -> void:
	var t := 0.7
	var base := _pos(t, 0.0, h, w)
	var bz := base.z * zs * 0.92
	var by := -h * 0.12
	var L := 0.16 if not long else 0.24
	var ids := []
	for r in 4:
		var rr := float(r) / 3.0
		var row := []
		for c in 4:
			var s := float(c) / 3.0
			var p := Vector3(
				base.x - 0.05 * s - rr * L * (0.7 + 0.3 * s),
				by - rr * L * 0.35 - s * 0.03,
				bz + zs * rr * L * 0.55)
			var n := Vector3(0.0, 1.0, 0.0)
			row.append(m.add_vertex(p, n, Vector2(_u(p.x, xmin), s), Vector2(3.0, rr)))
		ids.append(row)
	for r in 3:
		for c in 3:
			m.add_quad(ids[r][c], ids[r + 1][c], ids[r + 1][c + 1], ids[r][c + 1])
