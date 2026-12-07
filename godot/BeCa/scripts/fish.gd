extends Node3D
## Mot con ca: tu boi lang thang trong be, ne thanh kinh/day cat,
## boi theo dan (neu loai co dan) va boi toi an moi khi co thuc an.

var species: Dictionary
var tank  # tham chieu toi main.gd (gioi han be, thuc an, diem tu tap dan)
var mi: MeshInstance3D

var vel := Vector3.ZERO
var target := Vector3.ZERO
var retarget_t := 0.0
var swim_phase := 0.0
var bend_v := 0.0
var size := 1.0
var base_speed := 1.0
var burst := 0.0
var hunger := 1.0
var school_offset := Vector3.ZERO
var prev_heading := Vector3.RIGHT


## Khoi tao: mesh dung chung theo loai, kich thuoc ngau nhien nhe.
func setup(sp: Dictionary, mesh: ArrayMesh, tank_ref, rng: RandomNumberGenerator) -> void:
	species = sp
	tank = tank_ref
	size = float(sp.get("size", 0.6)) * rng.randf_range(0.85, 1.15)
	base_speed = float(sp.get("speed", 0.8)) * rng.randf_range(0.85, 1.15)
	mi = MeshInstance3D.new()
	mi.mesh = mesh
	mi.scale = Vector3.ONE * size
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	add_child(mi)
	swim_phase = rng.randf() * TAU
	school_offset = Vector3(rng.randf_range(-1, 1), rng.randf_range(-0.5, 0.5), rng.randf_range(-1, 1)) * 0.8
	vel = Vector3(rng.randf_range(-1, 1), 0, rng.randf_range(-0.3, 0.3)).normalized() * base_speed
	hunger = rng.randf_range(0.3, 1.0)
	_pick_target()


func _pick_target() -> void:
	var lo: Vector3 = tank.swim_min()
	var hi: Vector3 = tank.swim_max()
	var zone: Array = species.get("zone", [0.2, 0.9])
	var yr := randf_range(float(zone[0]), float(zone[1]))
	target = Vector3(randf_range(lo.x, hi.x), lerpf(lo.y, hi.y, yr), randf_range(lo.z, hi.z))
	retarget_t = randf_range(3.0, 9.0)


func _process(delta: float) -> void:
	delta = minf(delta, 0.1)
	hunger = minf(hunger + delta * 0.01, 1.0)
	retarget_t -= delta
	var speed := base_speed
	var goal := target

	# an moi
	var food: Node3D = null
	if hunger > 0.25:
		food = tank.nearest_food(global_position)
	if food != null:
		goal = food.global_position
		speed *= 1.9
		if global_position.distance_to(goal) < 0.15 + size * 0.35:
			tank.eat_food(food)
			hunger = maxf(hunger - 0.35, 0.0)
			burst = 0.6
	elif int(species.get("school", 1)) > 2:
		goal = tank.school_point(String(species["id"])) + school_offset
	if food == null and (retarget_t <= 0.0 or global_position.distance_to(target) < 0.6):
		_pick_target()
		if randf() < 0.2:
			burst = randf_range(0.4, 1.0)

	if burst > 0.0:
		burst -= delta
		speed *= 1.8

	# lai huong
	var to_goal := goal - global_position
	var desired := to_goal.normalized() * speed if to_goal.length() > 0.01 else vel
	desired += _avoid() * speed * 2.5
	desired.y *= 0.6
	var turn := 1.6 if food == null else 3.0
	vel = vel.lerp(desired, clampf(turn * delta, 0.0, 1.0))
	if vel.length() < 0.05:
		vel = prev_heading * 0.05
	global_position += vel * delta
	_clamp_inside()

	# huong ca theo van toc, nghieng khi re
	var fwd := vel.normalized()
	fwd.y = clampf(fwd.y, -0.45, 0.45)
	fwd = fwd.normalized()
	var turn_rate := prev_heading.cross(fwd).y / maxf(delta, 0.001)
	prev_heading = fwd
	bend_v = lerpf(bend_v, clampf(-turn_rate * 0.12, -0.6, 0.6), clampf(delta * 4.0, 0.0, 1.0))
	var up := (Vector3.UP - fwd * fwd.dot(Vector3.UP)).normalized()
	var right := fwd.cross(up)
	var target_basis := Basis(fwd, up, right).orthonormalized()
	target_basis = target_basis.rotated(fwd, clampf(-bend_v * 0.5, -0.4, 0.4))
	var q := Quaternion(global_basis.orthonormalized()).slerp(Quaternion(target_basis), clampf(delta * 5.0, 0.0, 1.0))
	global_basis = Basis(q)

	# nhip quay duoi
	var spd := vel.length()
	swim_phase += delta * (4.0 + spd * 7.0 / maxf(size, 0.3))
	mi.set_instance_shader_parameter("swim_phase", swim_phase)
	mi.set_instance_shader_parameter("swim_amp", clampf(0.5 + spd / maxf(base_speed, 0.1) * 0.6, 0.4, 1.6))
	mi.set_instance_shader_parameter("bend", bend_v)


## Luc day ra khoi thanh be, day cat va mat nuoc.
func _avoid() -> Vector3:
	var p := global_position
	var lo: Vector3 = tank.swim_min()
	var hi: Vector3 = tank.swim_max()
	var f := Vector3.ZERO
	var m := 0.8
	if p.x < lo.x + m: f.x += (lo.x + m - p.x) / m
	if p.x > hi.x - m: f.x -= (p.x - (hi.x - m)) / m
	if p.z < lo.z + m: f.z += (lo.z + m - p.z) / m
	if p.z > hi.z - m: f.z -= (p.z - (hi.z - m)) / m
	var floor_y: float = tank.sand_height(p.x, p.z) + 0.35 + size * 0.2
	if p.y < floor_y + 0.4: f.y += (floor_y + 0.4 - p.y) / 0.4
	if p.y > hi.y - 0.4: f.y -= (p.y - (hi.y - 0.4)) / 0.4
	return f


func _clamp_inside() -> void:
	var lo: Vector3 = tank.swim_min()
	var hi: Vector3 = tank.swim_max()
	var p := global_position
	p.x = clampf(p.x, lo.x, hi.x)
	p.z = clampf(p.z, lo.z, hi.z)
	var floor_y: float = tank.sand_height(p.x, p.z) + 0.25 + size * 0.15
	p.y = clampf(p.y, floor_y, hi.y)
	global_position = p
