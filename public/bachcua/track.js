// Dựng con đèo từ danh sách đoạn đường: tâm đường, độ cao, các khúc cua, lan can và địa hình quanh đường.
// Không phụ thuộc Three.js để kiểm thử được trong Node.
import { makeNoise } from './noise.js';

export const STEP = 2;            // khoảng cách giữa hai điểm tâm đường (m)
export const G = 9.81;
const DEG = Math.PI / 180;

/** Làm mượt mảng số bằng trung bình trượt cửa sổ ±w (giữ nguyên tổng). */
function smooth(a, w) {
  const n = a.length, out = new Array(n);
  let sum = 0, cnt = 0;
  for (let i = -w; i <= w; i++) if (i >= 0 && i < n) { sum += a[i]; cnt++; }
  for (let i = 0; i < n; i++) {
    out[i] = sum / cnt;
    const add = i + w + 1, rem = i - w;
    if (add < n) { sum += a[add]; cnt++; }
    if (rem >= 0) { sum -= a[rem]; cnt--; }
  }
  return out;
}

/** Hàm độ cao địa hình tự nhiên (chưa san đường) của một con đèo. */
export function makeNatural(t) {
  const fbm = makeNoise(t.seed || 1);
  const fbm2 = makeNoise((t.seed || 1) + 99);
  const [tx, tz] = t.tilt || [0, 0];
  return (x, z) => {
    const n = fbm(x / t.scale, z / t.scale);
    const ridge = 1 - Math.abs(fbm2(x / (t.scale * 0.6), z / (t.scale * 0.6), 4));
    return t.base + tx * x + tz * z + t.amp * n + (t.ridge || 0) * ridge * ridge;
  };
}

/**
 * Dựng đường đèo.
 * spec.segs: [[dài m, góc quay độ (+ là cua phải)], ...]
 * Trả về đối tượng Track với mảng điểm, khúc cua, hàm chiếu vị trí và hàm độ cao địa hình.
 */
export function buildTrack(spec) {
  const ks = [];
  for (const [len, turn] of spec.segs) {
    const n = Math.max(1, Math.round(len / STEP));
    const k = -turn * DEG / (n * STEP);
    for (let i = 0; i < n; i++) ks.push(k);
  }
  let k2 = smooth(smooth(ks, 5), 5);
  const n = k2.length + 1;
  const xs = new Float64Array(n), zs = new Float64Array(n), hs = new Float64Array(n), kk = new Float64Array(n);
  let x = 0, z = 0, h = spec.heading || 0;
  for (let i = 0; i < n; i++) {
    const k = k2[Math.min(i, k2.length - 1)];
    xs[i] = x; zs[i] = z; hs[i] = h; kk[i] = k;
    h += k * STEP * 0.5;
    x += Math.sin(h) * STEP; z += Math.cos(h) * STEP;
    h += k * STEP * 0.5;
  }
  const natural = makeNatural(spec.terrain);
  // Độ cao mặt đường: bám địa hình rồi làm mượt và giới hạn độ dốc.
  let ys = Array.from(xs, (_, i) => natural(xs[i], zs[i]));
  ys = smooth(smooth(ys, 25), 25);
  const gmax = (spec.maxGrade || 0.09) * STEP;
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 1; i < n; i++) ys[i] = Math.min(ys[i - 1] + gmax, Math.max(ys[i - 1] - gmax, ys[i]));
    for (let i = n - 2; i >= 0; i--) ys[i] = Math.min(ys[i + 1] + gmax, Math.max(ys[i + 1] - gmax, ys[i]));
    ys = smooth(ys, 6);
  }
  const minY = (spec.terrain.sea ? 0 : -1e9) + 4;
  ys = ys.map((y) => Math.max(minY, y));
  return new Track(spec, { xs, zs, hs, kk, ys: Float64Array.from(ys) }, natural);
}

export class Track {
  constructor(spec, p, natural) {
    this.spec = spec;
    this.n = p.xs.length;
    Object.assign(this, p);
    this.length = (this.n - 1) * STEP;
    this.half = (spec.width || 7) / 2;         // nửa bề rộng mặt nhựa
    this.shoulder = spec.shoulder || 2.4;       // lề đất đá trước lan can/vách
    this.natural = natural;
    this._buildHash();
    this._sides();
    this.corners = findCorners(this);
  }

  _buildHash() {
    this.cell = 16;
    this.hash = new Map();
    for (let i = 0; i < this.n; i++) {
      const key = this._key(Math.floor(this.xs[i] / this.cell), Math.floor(this.zs[i] / this.cell));
      let a = this.hash.get(key);
      if (!a) this.hash.set(key, (a = []));
      a.push(i);
    }
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < this.n; i++) {
      x0 = Math.min(x0, this.xs[i]); x1 = Math.max(x1, this.xs[i]);
      z0 = Math.min(z0, this.zs[i]); z1 = Math.max(z1, this.zs[i]);
    }
    this.bounds = { x0, x1, z0, z1 };
  }

  _key(cx, cz) { return cx * 100003 + cz; }

  /** Bên nào là vực (cần lan can): so địa hình tự nhiên hai bên với mặt đường. */
  _sides() {
    const n = this.n, off = this.half + 9;
    const gl = new Uint8Array(n), gr = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const rx = -Math.cos(this.hs[i]), rz = Math.sin(this.hs[i]);
      const y = this.ys[i];
      gr[i] = this.natural(this.xs[i] + rx * off, this.zs[i] + rz * off) < y - 2.5 ? 1 : 0;
      gl[i] = this.natural(this.xs[i] - rx * off, this.zs[i] - rz * off) < y - 2.5 ? 1 : 0;
    }
    // bỏ các đoạn lan can quá ngắn, nối các khe ngắn
    const clean = (a) => {
      const sm = smooth(Array.from(a), 6);
      for (let i = 0; i < n; i++) a[i] = sm[i] > 0.5 ? 1 : 0;
    };
    clean(gl); clean(gr);
    this.guardL = gl; this.guardR = gr;
  }

  /** Các chỉ số điểm tâm đường trong bán kính r quanh (x, z). */
  near(x, z, r, cb) {
    const c = this.cell, rc = Math.ceil(r / c);
    const cx = Math.floor(x / c), cz = Math.floor(z / c);
    for (let i = -rc; i <= rc; i++) for (let j = -rc; j <= rc; j++) {
      const a = this.hash.get(this._key(cx + i, cz + j));
      if (a) for (const k of a) cb(k);
    }
  }

  /**
   * Chiếu điểm (x, z) lên tâm đường. hint là chỉ số lần trước để tìm nhanh.
   * Trả về { i, s, lat } với lat > 0 là lệch sang phải.
   */
  project(x, z, hint = -1) {
    let best = -1, bd = Infinity;
    const test = (i) => {
      const dx = x - this.xs[i], dz = z - this.zs[i], d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = i; }
    };
    if (hint >= 0) {
      for (let i = Math.max(0, hint - 15); i <= Math.min(this.n - 1, hint + 30); i++) test(i);
    }
    if (best < 0 || bd > 30 * 30) { bd = Infinity; this.near(x, z, 40, test); }
    if (best < 0) for (let i = 0; i < this.n; i++) test(i);
    const i = best, h = this.hs[i];
    const dx = x - this.xs[i], dz = z - this.zs[i];
    const along = dx * Math.sin(h) + dz * Math.cos(h);
    const lat = -dx * Math.cos(h) + dz * Math.sin(h);
    const s = Math.max(0, Math.min(this.length, i * STEP + along));
    return { i, s, lat };
  }

  /** Nội suy một mảng theo quãng đường s. */
  at(arr, s) {
    const f = Math.max(0, Math.min(this.n - 1.0001, s / STEP)), i = Math.floor(f), t = f - i;
    return arr[i] + (arr[i + 1] - arr[i]) * t;
  }

  /** Điểm trên đường ở quãng s, lệch ngang lat (m, + là bên phải). */
  pointAt(s, lat = 0) {
    const x = this.at(this.xs, s), z = this.at(this.zs, s), h = this.headingAt(s);
    return { x: x - Math.cos(h) * lat, z: z + Math.sin(h) * lat, y: this.at(this.ys, s), h };
  }

  headingAt(s) {
    const f = Math.max(0, Math.min(this.n - 1.0001, s / STEP)), i = Math.floor(f), t = f - i;
    const a = this.hs[i], b = this.hs[i + 1];
    return a + (b - a) * t;
  }

  gradeAt(s) {
    const i = Math.max(1, Math.min(this.n - 2, Math.round(s / STEP)));
    return (this.ys[i + 1] - this.ys[i - 1]) / (2 * STEP);
  }

  /** Độ cong (1/m) ở quãng s, dương là cua trái. */
  curvAt(s) { return this.at(this.kk, s); }

  /**
   * Độ cao địa hình đã san theo đường: sát đường thì bằng mặt đường,
   * giữa hai nhánh đường (cua tay áo) thì nối dốc giữa hai nhánh, xa đường thì là địa hình tự nhiên.
   */
  groundAt(x, z) {
    const nat = this.natural(x, z);
    let i1 = -1, d1 = Infinity;
    this.near(x, z, 60, (k) => {
      const dx = x - this.xs[k], dz = z - this.zs[k], d = dx * dx + dz * dz;
      if (d < d1) { d1 = d; i1 = k; }
    });
    if (i1 < 0) { this.lastD = 1e9; return nat; }
    let i2 = -1, d2 = Infinity;
    this.near(x, z, 60, (k) => {
      if (Math.abs(k - i1) * STEP < 70) return;
      const dx = x - this.xs[k], dz = z - this.zs[k], d = dx * dx + dz * dz;
      if (d < d2) { d2 = d; i2 = k; }
    });
    d1 = Math.sqrt(d1);
    this.lastD = d1;
    const edge = this.half + this.shoulder + 0.6;
    const y1 = this.ys[i1] - 0.12;
    if (d1 <= edge) return y1;
    const blend = this.spec.blend || 26;
    const w = Math.min(1, (d1 - edge) / blend);
    let wf = w * w * (3 - 2 * w);
    let road = y1;
    if (i2 >= 0) {
      // giữa hai nhánh đường (cua tay áo): nối dốc từ nhánh này sang nhánh kia
      d2 = Math.sqrt(d2);
      const y2 = this.ys[i2] - 0.12;
      if (d2 <= edge) return y2;
      const t = Math.min(1, (d1 - edge) / Math.max(0.01, d1 + d2 - 2 * edge));
      road = y1 + (y2 - y1) * t * t * (3 - 2 * t);
      wf *= Math.max(0, Math.min(1, (d2 - edge - 12) / 30));
    }
    return road + (nat - road) * wf;
  }
}

/** Tìm các khúc cua từ độ cong: hướng, bán kính nhỏ nhất, góc quay, tốc độ khuyến nghị. */
export function findCorners(t) {
  const out = [];
  const thr = 1 / 200;
  let i = 0;
  while (i < t.n) {
    if (Math.abs(t.kk[i]) < thr) { i++; continue; }
    const sign = Math.sign(t.kk[i]);
    let j = i, apex = i, turn = 0;
    while (j < t.n && Math.sign(t.kk[j]) === sign && Math.abs(t.kk[j]) >= thr * 0.6) {
      if (Math.abs(t.kk[j]) > Math.abs(t.kk[apex])) apex = j;
      turn += t.kk[j] * STEP; j++;
    }
    const minR = 1 / Math.abs(t.kk[apex]);
    const deg = Math.abs(turn) / DEG;
    if (deg > 12) {
      const vAdv = Math.sqrt(0.8 * G * minR);
      out.push({
        start: i * STEP, end: j * STEP, apex: apex * STEP, dir: sign > 0 ? 'trái' : 'phải', sign,
        minR, deg, kind: deg > 140 ? 'Cua tay áo' : minR < 35 ? 'Cua gấp' : deg > 70 ? 'Cua vòng' : 'Cua',
        adv: Math.max(20, Math.round(vAdv * 3.6 / 5) * 5),
      });
    }
    i = j;
  }
  return out;
}
