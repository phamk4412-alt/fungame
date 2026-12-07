extends RefCounted
## Bo dung luoi (mesh) don gian: them dinh, them tam giac, xuat ArrayMesh.

var verts := PackedVector3Array()
var normals := PackedVector3Array()
var uvs := PackedVector2Array()
var uv2s := PackedVector2Array()
var indices := PackedInt32Array()


## Them mot dinh va tra ve chi so cua no.
func add_vertex(p: Vector3, n: Vector3, uv: Vector2, uv2: Vector2 = Vector2.ZERO) -> int:
	verts.append(p)
	normals.append(n)
	uvs.append(uv)
	uv2s.append(uv2)
	return verts.size() - 1


## Them tam giac. Godot coi mat truoc la mat co thu tu dinh theo chieu kim dong ho,
## nen ta tu sap xep lai cho mat truoc huong theo phap tuyen cua dinh.
func add_tri(a: int, b: int, c: int) -> void:
	var pa := verts[a]
	var gn := (verts[b] - pa).cross(verts[c] - pa)
	var avg := normals[a] + normals[b] + normals[c]
	if gn.dot(avg) > 0.0:
		indices.append(a)
		indices.append(c)
		indices.append(b)
	else:
		indices.append(a)
		indices.append(b)
		indices.append(c)


## Them tu giac a-b-c-d (theo vong).
func add_quad(a: int, b: int, c: int, d: int) -> void:
	add_tri(a, b, c)
	add_tri(a, c, d)


func is_empty() -> bool:
	return indices.is_empty()


## Ghi vao mesh thanh mot be mat moi.
func commit(mesh: ArrayMesh = null) -> ArrayMesh:
	if mesh == null:
		mesh = ArrayMesh.new()
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_NORMAL] = normals
	arr[Mesh.ARRAY_TEX_UV] = uvs
	arr[Mesh.ARRAY_TEX_UV2] = uv2s
	arr[Mesh.ARRAY_INDEX] = indices
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return mesh
