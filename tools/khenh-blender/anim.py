"""Hoạt ảnh cho P.D.Khénh: 'dung_tho' (đứng thở, 48 khung) và 'di_bo' (đi bộ tại chỗ, 32 khung), 24 hình/giây.
Xoay mỗi xương quanh trục thế giới (X = trục ngang hông, Y = trước/sau, Z = lên), đổi sang hệ trục của xương."""
import math
import bpy
from mathutils import Quaternion, Vector

FPS = 24


def _local(rig, bone, axis, deg):
    """Quaternion cục bộ của xương tương ứng với phép xoay quanh trục thế giới."""
    R = Quaternion(Vector(axis), math.radians(deg))
    M = rig.data.bones[bone].matrix_local.to_quaternion()
    return M.inverted() @ R @ M


def _combine(rig, bone, rots):
    q = Quaternion()
    for axis, deg in rots:
        q = _local(rig, bone, axis, deg) @ q
    return q


X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def pose_fn_idle(t):
    """t: 0..1 trong một vòng thở. Tư thế đứng nghiêm, tay buông, thở nhẹ, đầu hơi nghiêng."""
    b = math.sin(t * 2 * math.pi)
    b2 = math.sin(t * 2 * math.pi * 0.5 + 0.6)
    return {
        'spine': [(X, -1.2 * b)],
        'neck': [(X, 0.8 * b)],
        'head': [(X, 2.0 - 0.6 * b), (Z, 4 * b2), (Y, 1.5 * b2)],
        'upperarm_L': [(Y, -7 - 1.2 * b), (X, 2)],
        'upperarm_R': [(Y, 7 + 1.2 * b), (X, 2)],
        'forearm_L': [(X, -10 - 2 * b)],
        'forearm_R': [(X, -10 - 2 * b)],
        'thigh_L': [(Y, -1.5)], 'thigh_R': [(Y, 1.5)],
        '_bob': 0.004 * b,
    }


def pose_fn_walk(t):
    """t: 0..1 trong một chu kỳ hai bước. Chân trái bước trước ở t=0."""
    p = t * 2 * math.pi
    s = math.sin(p)
    c = math.cos(p)
    knee_L = max(0.0, math.sin(p + math.pi * 0.5)) ** 1.5 * 0 + max(0.0, -math.sin(p - 0.4)) * 48 + 6
    knee_R = max(0.0, math.sin(p - 0.4)) * 48 + 6
    return {
        'hips': [(Z, 5 * s), (Y, 2.5 * c)],
        'spine': [(Z, -8 * s), (X, -3)],
        'neck': [(Z, 3 * s)],
        'head': [(X, 3), (Z, 1.5 * s)],
        'thigh_L': [(X, -26 * s)],
        'thigh_R': [(X, 26 * s)],
        'shin_L': [(X, knee_L)],
        'shin_R': [(X, knee_R)],
        'upperarm_L': [(Y, -6), (X, 20 * s)],
        'upperarm_R': [(Y, 6), (X, -20 * s)],
        'forearm_L': [(X, -18 - 10 * max(0, s))],
        'forearm_R': [(X, -18 - 10 * max(0, -s))],
        '_bob': 0.022 * abs(math.cos(p)) - 0.012,
    }


def make_action(rig, name, fn, frames):
    act = bpy.data.actions.new(name)
    rig.animation_data_create()
    rig.animation_data.action = act
    pbs = rig.pose.bones
    for pb in pbs:
        pb.rotation_mode = 'QUATERNION'
    hip_axis = rig.data.bones['hips'].matrix_local.to_quaternion().inverted() @ Vector((0, 0, 1))
    for f in range(frames + 1):
        t = f / frames
        P = fn(t)
        for pb in pbs:
            rots = P.get(pb.name, [])
            pb.rotation_quaternion = _combine(rig, pb.name, rots)
            pb.keyframe_insert('rotation_quaternion', frame=f + 1)
        pbs['hips'].location = hip_axis * P.get('_bob', 0.0)
        pbs['hips'].keyframe_insert('location', frame=f + 1)
    # vòng lặp mượt: nội suy tuyến tính đều
    try:
        for fc in act.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = 'BEZIER'
    except AttributeError:
        pass
    tr = rig.animation_data.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, 1, act)
    rig.animation_data.action = None
    return act


def add_actions(rig):
    sc = bpy.context.scene
    sc.render.fps = FPS
    a1 = make_action(rig, 'dung_tho', pose_fn_idle, 48)
    a2 = make_action(rig, 'di_bo', pose_fn_walk, 32)
    for tr in rig.animation_data.nla_tracks:
        tr.mute = True
    rig.animation_data.action = a2
    sc.frame_start, sc.frame_end = 1, 32
    return a1, a2


def play(rig, act, frames):
    for tr in rig.animation_data.nla_tracks:
        tr.mute = True
    rig.animation_data.action = act
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = 1, frames
