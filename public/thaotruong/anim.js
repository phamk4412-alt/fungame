// Điều khiển khung xương: tư thế viết trong hệ toạ độ nhân vật (+Y lên, +Z phía trước mặt, +X bên trái nhân vật).
// Tay/chân đặt bằng HƯỚNG (vector) của đoạn xương, thân/đầu bằng góc Euler (độ). Hoạt động cho mọi mô hình
// có xương tên hips, spine, neck, head, upperarm_L/R, forearm_L/R, thigh_L/R, shin_L/R, foot_L/R.
import * as THREE from 'three';

const Q = () => new THREE.Quaternion();
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]).normalize();
const D2R = Math.PI / 180;
const eul = (e) => Q().setFromEuler(new THREE.Euler(e[0] * D2R, e[1] * D2R, e[2] * D2R, 'YXZ'));
const UP = new THREE.Vector3(0, 1, 0);

// Thư viện tư thế, viết cho tay chính là tay PHẢI (aM) và tay còn lại (aO); tay chính trái thì lật gương.
// Mỗi tay/chân: [hướng đoạn trên, hướng đoạn dưới]. Tay phải nằm phía -X.
export const POSES = {
  ready: { hy: -.05, spine: [8, 0, 0], aM: [[-.35, -.85, .35], [-.15, -.25, .96]], aO: [[.35, -.85, .25], [.15, -.4, .9]], lL: [[.15, -.97, .12], [.05, -.95, -.2]], lR: [[-.15, -.97, -.08], [-.05, -.95, -.25]] },
  windup: { hy: -.08, spine: [4, -35, 0], aM: [[-.55, .75, -.35], [-.1, .95, -.3]], aO: [[.5, -.6, .5], [.3, -.2, .9]], lL: [[.15, -.95, .2], [.05, -.95, -.1]], lR: [[-.15, -.95, -.2], [-.05, -.95, -.3]] },
  slash: { hy: -.13, hz: .1, spine: [18, 38, 0], aM: [[.55, -.35, .75], [.75, -.45, .45]], aO: [[-.1, -.7, -.7], [.1, -.9, -.4]], lL: [[.12, -.75, .65], [.05, -.97, .05]], lR: [[-.12, -.8, -.6], [-.05, -.75, -.65]] },
  slashUp: { hy: -.06, spine: [5, -30, 0], aM: [[-.55, .65, .5], [-.35, .85, .4]], aO: [[.4, -.7, .4], [.2, -.5, .85]] },
  punch: { hy: -.1, hz: .14, spine: [12, 32, 0], aM: [[-.05, .02, 1], [0, .02, 1]], aO: [[.4, -.45, .5], [-.3, .4, .7]], lL: [[.1, -.75, .65], [.05, -.97, .05]], lR: [[-.1, -.8, -.6], [-.05, -.75, -.65]] },
  point: { spine: [0, 18, 0], head: [0, 8, 0], aM: [[-.12, .08, 1], [-.02, .05, 1]], aO: [[.35, -.85, .3], [.15, -.6, .75]] },
  raise: { spine: [-12, 0, 0], head: [-25, 0, 0], aM: [[-.3, .95, .1], [-.1, 1, .05]], aO: [[.45, -.8, .2], [.3, -.9, .2]] },
  power: { hy: -.05, spine: [-15, 0, 0], head: [-20, 0, 0], aM: [[-.75, .6, .25], [-.6, .8, .1]], aO: [[.75, .6, .25], [.6, .8, .1]], lL: [[.25, -.96, 0], [.15, -.98, 0]], lR: [[-.25, -.96, 0], [-.15, -.98, 0]] },
  wide: { hy: -.12, spine: [-6, 0, 0], head: [-8, 0, 0], aM: [[-1, -.05, .2], [-1, .1, .3]], aO: [[1, -.05, .2], [1, .1, .3]], lL: [[.3, -.95, 0], [.2, -.97, 0]], lR: [[-.3, -.95, 0], [-.2, -.97, 0]] },
  crouch: { hy: -.42, hz: .05, spine: [32, 0, 0], head: [-15, 0, 0], aM: [[-.25, -.75, .6], [-.1, -.97, .25]], aO: [[.45, -.4, -.4], [.6, -.2, -.5]], lL: [[.12, -.3, .95], [.05, -.96, -.3]], lR: [[-.12, -.8, -.55], [-.05, -.9, -.4]] },
  jump: { air: 1, hy: .04, spine: [8, 0, 0], aM: [[-.55, .5, .3], [-.3, .9, .1]], aO: [[.55, .5, .3], [.3, .9, .1]], lL: [[.1, -.45, .9], [.05, -.97, -.2]], lR: [[-.1, -.65, .75], [-.05, -.85, -.5]] },
  dash: { air: 1, hy: -.12, hz: .05, spine: [35, 0, 0], head: [-20, 0, 0], aM: [[-.25, -.45, -.85], [-.1, -.2, -.98]], aO: [[.25, -.45, -.85], [.1, -.2, -.98]], lL: [[.1, -.55, .83], [.05, -.97, .2]], lR: [[-.1, -.7, -.7], [-.05, -.45, -.88]] },
  throwWind: { hy: -.06, spine: [0, -40, 0], aM: [[-.75, .45, -.45], [-.2, .9, -.35]], aO: [[.3, .2, .9], [.1, .3, .95]] },
  throw: { hy: -.1, hz: .1, spine: [14, 32, 0], aM: [[.1, .05, 1], [.35, 0, .94]], aO: [[.5, -.6, -.4], [.3, -.8, -.4]], lL: [[.1, -.75, .65], [.05, -.97, .05]], lR: [[-.1, -.8, -.6], [-.05, -.75, -.65]] },
  radio: { head: [5, -15, 10], aM: [[-.6, .2, .5], [.65, .75, .1]], aO: [[.6, .1, .8], [.2, .1, .98]] },
  guard: { hy: -.08, spine: [5, 0, 0], aM: [[-.35, .1, .93], [.15, .55, .82]], aO: [[.35, .1, .93], [-.15, .55, .82]], lL: [[.2, -.97, .1], [.1, -.97, 0]], lR: [[-.2, -.97, -.1], [-.1, -.97, -.1]] },
  kick: { hy: -.02, spine: [-18, 10, 0], aO: [[.6, -.3, .3], [.4, .4, .5]], aM: [[-.6, -.3, .3], [-.4, .4, .5]], lR: [[-.05, .2, 1], [-.05, .3, 1]], lL: [[.1, -1, -.05], [.05, -1, -.1]] },
  kneeUp: { hy: .02, spine: [5, 0, 0], lR: [[-.1, -.1, 1], [-.05, -1, .12]], lL: [[.1, -1, 0], [.05, -1, -.05]] },
  sheath: { spine: [0, 10, 0], head: [8, 0, 0], aM: [[-.4, -.75, .4], [.5, -.3, .8]], aO: [[.3, -.9, .1], [.2, -.95, .1]] },
  kneel: { hy: -.5, spine: [12, 0, 0], head: [-5, 0, 0], aM: [[-.4, -.7, .5], [-.2, -.9, .3]], aO: [[.45, -.85, .2], [.3, -.9, .2]], lL: [[.12, -.35, .93], [.05, -.97, -.2]], lR: [[-.12, -.6, -.75], [-.05, .05, -1]] },
};

// Biên độ tối đa (độ) theo từng người: áo choàng/áo khoác dính liền tay nên tay chỉ cử động nhẹ
export const LIMS = {
  khenh: { arm: 15, fore: 20, leg: 24, shin: 38 }, hoang: { leg: 18, shin: 30 }, nam: { arm: 30, fore: 40, leg: 24, shin: 40 },
  khai: { arm: 12, fore: 15, leg: 18, shin: 30 }, nhan: { arm: 15, fore: 20, leg: 18, shin: 30 }, ken: { arm: 15, fore: 20, leg: 18, shin: 30 },
};

const LIMBS = { aM: 'arm', aO: 'arm', lL: 'leg', lR: 'leg' };

export class Rig {
  /** root: gltf.scene (đã scale), free: các tay được phép cử động ['L','R'], main: tay chính 'L' | 'R' | null */
  constructor(root, { free = ['L', 'R'], main = 'R', lim = {} } = {}) {
    this.root = root; this.free = new Set(free); this.main = main;
    // giới hạn góc lệch so với tư thế gốc (độ): áo khoác dính liền tay/chân nên không được vung quá xa
    this.lim = { arm: 38, fore: 55, leg: 28, shin: 45, ...lim };
    this.b = {}; root.traverse((o) => { if (o.isBone) this.b[o.name] = o; });
    this.ok = !!this.b.hips;
    if (!this.ok) return;
    root.updateMatrixWorld(true);
    const inv = root.getWorldQuaternion(Q()).invert();
    this.Rw = {}; this.dir = {}; this.restLocal = {};
    for (const n in this.b) {
      const bn = this.b[n];
      this.Rw[n] = inv.clone().multiply(bn.getWorldQuaternion(Q()));
      this.dir[n] = UP.clone().applyQuaternion(this.Rw[n]).normalize();
      this.restLocal[n] = bn.quaternion.clone();
    }
    this.parentRel = inv.clone().multiply(this.b.hips.parent.getWorldQuaternion(Q()));
    this.hipsRest = this.b.hips.position.clone();
    const ws = new THREE.Vector3(); this.b.hips.parent.getWorldScale(ws); const rs = new THREE.Vector3(); root.getWorldScale(rs);
    this.posScale = rs.x / ws.x; // đổi mét trong hệ nhân vật sang đơn vị của cha xương hông
    this.rootScale = rs.x;
    this.footY0 = this.footY(); this.air = false;
    this.cur = this.rest(); this.from = this.rest(); this.target = this.rest(); this.t = 1; this.dur = .2;
    this.runW = 0; this.runOn = false; this.ph = 0; this.time = 0;
  }
  rest() {
    const d = (n) => (this.dir[n] ? this.dir[n].toArray() : [0, -1, 0]);
    return { air: 0, hy: 0, hz: 0, hx: 0, hips: [0, 0, 0], spine: [0, 0, 0], head: [0, 0, 0],
      aL: [d('upperarm_L'), d('forearm_L')], aR: [d('upperarm_R'), d('forearm_R')],
      lL: [d('thigh_L'), d('shin_L')], lR: [d('thigh_R'), d('shin_R')] };
  }
  /** biến tư thế trong thư viện (tay chính/phụ) thành tư thế theo tay trái/phải thật của nhân vật */
  resolve(p) {
    if (typeof p === 'string') p = POSES[p];
    const r = this.rest(), out = { ...r, air: p.air ? 1 : 0, hy: p.hy || 0, hz: p.hz || 0, hx: p.hx || 0, hips: p.hips || [0, 0, 0], spine: p.spine || [0, 0, 0], head: p.head || [0, 0, 0] };
    const mirror = this.main === 'L';
    const mx = (seg) => seg.map((v) => [-v[0], v[1], v[2]]);
    if (mirror) { out.spine = [out.spine[0], -out.spine[1], -out.spine[2]]; out.head = [out.head[0], -out.head[1], -out.head[2]]; out.hips = [out.hips[0], -out.hips[1], -out.hips[2]]; }
    const mainSide = mirror ? 'L' : 'R', otherSide = mirror ? 'R' : 'L';
    if (p.aM && this.free.has(mainSide)) out['a' + mainSide] = mirror ? mx(p.aM) : p.aM;
    if (p.aO && this.free.has(otherSide)) out['a' + otherSide] = mirror ? mx(p.aO) : p.aO;
    if (p.lL) out[mirror ? 'lR' : 'lL'] = mirror ? mx(p.lL) : p.lL;
    if (p.lR) out[mirror ? 'lL' : 'lR'] = mirror ? mx(p.lR) : p.lR;
    return out;
  }
  to(p, dur = .15) { this.from = JSON.parse(JSON.stringify(this.cur)); this.target = this.resolve(p); this.t = 0; this.dur = Math.max(.001, dur); }
  idle(dur = .3) { this.to({}, dur); }
  run(on) { this.runOn = on; }
  update(dt) {
    if (!this.ok) return;
    this.time += dt;
    this.t = Math.min(1, this.t + dt / this.dur);
    const k = 1 - (1 - this.t) ** 3, L = (a, b) => a + (b - a) * k;
    const c = this.cur, f = this.from, g = this.target;
    for (const key of ['air', 'hy', 'hz', 'hx']) c[key] = L(f[key], g[key]);
    for (const key of ['hips', 'spine', 'head']) c[key] = f[key].map((v, i) => L(v, g[key][i]));
    for (const key of ['aL', 'aR', 'lL', 'lR']) c[key] = f[key].map((seg, j) => seg.map((v, i) => L(v, g[key][j][i])));
    this.runW += ((this.runOn ? 1 : 0) - this.runW) * Math.min(1, dt * 12);
    this.ph += dt * 13;
    this.apply(c);
  }
  apply(c) {
    const b = this.b, F = {};
    // lớp thở + lớp chạy
    const br = Math.sin(this.time * 2.2), rw = this.runW, s = Math.sin(this.ph), s2 = Math.sin(this.ph * 2);
    const spineE = [c.spine[0] + br * 1.2 + rw * 18, c.spine[1] + rw * s * 8, c.spine[2]];
    const headE = [c.head[0] + br * .8 - rw * 10, c.head[1], c.head[2]];
    const Dh = eul(c.hips);
    const Ds = Dh.clone().multiply(eul(spineE));
    const Dn = Ds.clone().multiply(eul(headE.map((v) => v * .5)));
    const Dhd = Dn.clone().multiply(eul(headE.map((v) => v * .5)));
    F.hips = Dh.clone().multiply(this.Rw.hips);
    F.spine = Ds.clone().multiply(this.Rw.spine);
    if (b.neck) F.neck = Dn.clone().multiply(this.Rw.neck);
    if (b.head) F.head = Dhd.clone().multiply(this.Rw.head);
    const lim = this.lim;
    // kẹp hướng đoạn xương: không lệch quá 'max' độ so với hướng gốc 'base' (trong hệ D)
    const clampDir = (base, d, max) => { const a = base.angleTo(d), m = max * D2R; if (a <= m) return d.clone();
      const q = Q().setFromUnitVectors(base, d); return base.clone().applyQuaternion(Q().slerp(q, m / a)).normalize(); };
    const limb = (up, lo, segs, D, mu, ml) => { // trả về [hướng trên, hướng dưới] đã kẹp, trong hệ nhân vật
      const ru = this.dir[up].clone(), rl = this.dir[lo].clone(); // hướng gốc (cùng hệ với tư thế)
      const du = clampDir(ru, V3(segs[0]), mu); const qu = Q().setFromUnitVectors(ru, du);
      const dl = clampDir(rl.clone().applyQuaternion(qu), V3(segs[1]), ml); return [du.toArray(), dl.toArray()]; };
    const aim = (n, dirArr, D) => { const t = V3(dirArr).applyQuaternion(D); return Q().setFromUnitVectors(this.dir[n], t).multiply(this.Rw[n]); };
    const runLeg = (sign) => { const a = (sign * s) * 42 * D2R, bend = Math.max(0, -sign * s) * 70 * D2R + 15 * D2R;
      return [[sign * .05, -Math.cos(a), Math.sin(a)], [sign * .03, -Math.cos(a - bend), Math.sin(a - bend)]]; };
    const runArm = (sign, side) => { const a = (-sign * s) * 38 * D2R; const x = side === 'L' ? .18 : -.18;
      return [[x, -Math.cos(a), Math.sin(a)], [x * .5, -Math.cos(a + 70 * D2R) * .6, Math.sin(a + 70 * D2R)]]; };
    const mixSeg = (A, Bv, w) => A.map((v, j) => v.map((x, i) => x + (Bv[j][i] - x) * w));
    for (const side of ['L', 'R']) {
      const sign = side === 'L' ? 1 : -1;
      if (b['upperarm_' + side]) {
        let seg = c['a' + side];
        if (rw > .01 && this.free.has(side)) seg = mixSeg(seg, runArm(sign, side), rw);
        seg = limb('upperarm_' + side, 'forearm_' + side, seg, Ds, lim.arm, lim.fore);
        F['upperarm_' + side] = aim('upperarm_' + side, seg[0], Ds);
        F['forearm_' + side] = aim('forearm_' + side, seg[1], Ds);
      }
      let leg = c['l' + side];
      if (rw > .01) leg = mixSeg(leg, runLeg(sign), rw);
      leg = limb('thigh_' + side, 'shin_' + side, leg, Dh, lim.leg, lim.shin);
      F['thigh_' + side] = aim('thigh_' + side, leg[0], Dh);
      F['shin_' + side] = aim('shin_' + side, leg[1], Dh);
      F['foot_' + side] = Dh.clone().multiply(this.Rw['foot_' + side]);
    }
    const parentF = (n) => { const p = b[n].parent; return p && p.isBone ? F[p.name] : this.parentRel; };
    for (const n of ['hips', 'spine', 'neck', 'head', 'upperarm_L', 'forearm_L', 'upperarm_R', 'forearm_R', 'thigh_L', 'shin_L', 'foot_L', 'thigh_R', 'shin_R', 'foot_R']) {
      if (!b[n] || !F[n]) continue;
      b[n].quaternion.copy(parentF(n).clone().invert().multiply(F[n]));
    }
    const off = new THREE.Vector3(c.hx, c.hy - rw * .05 + Math.abs(s2) * rw * .05, c.hz).multiplyScalar(this.posScale).applyQuaternion(this.parentRel.clone().invert());
    b.hips.position.copy(this.hipsRest).add(off);
    // bám sàn: bàn chân thấp nhất luôn chạm sàn (khi nhảy thì chỉ chặn không cho lún)
    this.root.updateMatrixWorld(true);
    let dy = (this.footY0 - this.footY()) * this.rootScale; // mét
    if (this.air || c.air > .5) dy = Math.max(0, dy);
    if (Math.abs(dy) > 1e-4) { b.hips.position.add(new THREE.Vector3(0, dy * this.posScale, 0).applyQuaternion(this.parentRel.clone().invert())); this.root.updateMatrixWorld(true); }
  }
  /** độ cao thấp nhất của hai bàn chân, trong hệ của root (đơn vị gốc) */
  footY() {
    const inv = this.root.matrixWorld.clone().invert(); let m = 1e9;
    for (const s of ['L', 'R']) { const f = this.b['foot_' + s]; if (f) m = Math.min(m, f.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv).y); }
    return m;
  }
  /** vị trí bàn tay (thế giới) */
  hand(side) {
    side = side || this.main || 'R';
    const fb = this.b['forearm_' + side], ub = this.b['upperarm_' + side];
    if (!fb || !ub) return null;
    const p = fb.getWorldPosition(new THREE.Vector3());
    const len = p.distanceTo(ub.getWorldPosition(new THREE.Vector3()));
    return p.add(UP.clone().applyQuaternion(fb.getWorldQuaternion(Q())).multiplyScalar(len));
  }
}
