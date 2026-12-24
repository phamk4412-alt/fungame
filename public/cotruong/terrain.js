// Cơ Trưởng — địa hình quần đảo tất định, đường băng phẳng, gió và nhiễu động.
// Dùng chung cho kết xuất và va chạm: heightAt nội suy đúng tam giác lưới.
import { AIRPORTS, STRIPS, ISLANDS } from './data.js';

export const WORLD = { size: 76000, n: 400 };
WORLD.half = WORLD.size / 2;
WORLD.cell = WORLD.size / WORLD.n;

function hash(i, j) {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Nhiễu fbm trong [0,1]. */
export function fbm(x, z, oct = 5) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let o = 0; o < oct; o++) { s += a * vnoise(x * f, z * f); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

/** Hệ trục đường băng: dir là hướng đường băng (hdg), right vuông góc. */
export function runwayAxes(ap) {
  const h = ap.hdg * Math.PI / 180;
  return { dir: [Math.sin(h), -Math.cos(h)], right: [Math.cos(h), Math.sin(h)] };
}
/** Toạ độ cục bộ của điểm (x,z) với đường băng: along (dọc), cross (ngang). */
export function runwayLocal(ap, x, z) {
  const { dir, right } = runwayAxes(ap);
  const dx = x - ap.x, dz = z - ap.z;
  return { along: dx * dir[0] + dz * dir[1], cross: dx * right[0] + dz * right[1] };
}

/** Độ cao tự nhiên (trước khi làm phẳng sân bay). */
function rawHeight(x, z) {
  let land = -40;
  for (const is of ISLANDS) {
    const d = Math.hypot(x - is.x, z - is.z) / is.r;
    const warp = (fbm(x * 0.00025 + is.x, z * 0.00025, 3) - 0.5) * 0.55;
    const f = 1 - (d + warp);
    if (f <= 0) continue;
    const ridge = 1 - Math.abs(fbm(x * 0.0006, z * 0.0006, 4) * 2 - 1);
    const shape = Math.pow(f, 1.25) * (0.55 + 0.45 * ridge) + fbm(x * 0.002, z * 0.002, 4) * 0.12 * f;
    land = Math.max(land, -40 + (is.h + 40) * shape * 1.25 + (f > 0.05 ? 0 : 0));
  }
  return land;
}

/** Làm phẳng nền sân bay và khoét thung lũng tiếp cận. */
function shaped(x, z) {
  let h = rawHeight(x, z);
  for (const id in AIRPORTS) {
    const ap = AIRPORTS[id];
    const { along, cross } = runwayLocal(ap, x, z);
    const halfL = ap.len / 2 + 450, halfW = 260;
    const da = Math.max(0, Math.abs(along) - halfL), dc = Math.max(0, Math.abs(cross) - halfW);
    const d = Math.hypot(da, dc);
    const k = 1 - smooth(0, 1100, d);
    if (k > 0) h = h * (1 - k) + ap.elev * k;
    if (d < 1) h = ap.elev;
    // Hành lang tiếp cận hai đầu: địa hình không cao hơn mặt dốc 2.2°.
    if (Math.abs(along) > halfL) {
      const out = Math.abs(along) - halfL;
      const lim = Math.max(ap.elev + 1.5, ap.elev + out * Math.tan(2.2 * Math.PI / 180) - 20);
      const w = 1 - smooth(500 + out * 0.08, 1500 + out * 0.12, Math.abs(cross));
      if (w > 0 && h > lim && out < 20000) h = h * (1 - w) + lim * w;
    }
  }
  for (const id in STRIPS) {
    const st = STRIPS[id], { along, cross } = runwayLocal(st, x, z);
    const d = Math.hypot(Math.max(0, Math.abs(along) - st.len / 2 - 300), Math.max(0, Math.abs(cross) - 260));
    const k = 1 - smooth(0, 900, d);
    if (k > 0) h = h * (1 - k) + st.base * k;
  }
  return h;
}

/** Sân bay hoặc dải đáp theo mã. */
export const placeOf = (id) => AIRPORTS[id] || STRIPS[id];

let grid = null;
/** Lưới độ cao (n+1)² dùng cho cả mesh và va chạm. */
export function getGrid() {
  if (grid) return grid;
  const n = WORLD.n, N = n + 1;
  grid = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    grid[j * N + i] = shaped(-WORLD.half + i * WORLD.cell, -WORLD.half + j * WORLD.cell);
  }
  return grid;
}

/** Độ cao địa hình (m) tại (x,z); dưới 0 là đáy biển. Khớp tam giác lưới (a,b,d)/(b,c,d). */
export function heightAt(x, z) {
  const g = getGrid(), n = WORLD.n, N = n + 1;
  const fx = (x + WORLD.half) / WORLD.cell, fz = (z + WORLD.half) / WORLD.cell;
  if (fx < 0 || fz < 0 || fx >= n || fz >= n) return -40;
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const a = g[j * N + i], b = g[j * N + i + 1], d = g[(j + 1) * N + i], c = g[(j + 1) * N + i + 1];
  // Tam giác 1: a(0,0) b(1,0) d(0,1) khi u+v<=1; tam giác 2: b(1,0) c(1,1) d(0,1)
  if (u + v <= 1) return a + (b - a) * u + (d - a) * v;
  return c + (d - c) * (1 - u) + (b - c) * (1 - v);
}

const LANDABLE = { ...AIRPORTS, ...STRIPS };
/** Đường băng (hoặc dải đáp) chứa điểm (x,z) nếu có. */
export function runwayAt(x, z, margin = 0) {
  for (const id in LANDABLE) {
    const ap = LANDABLE[id];
    const l = runwayLocal(ap, x, z);
    if (Math.abs(l.along) <= ap.len / 2 + margin && Math.abs(l.cross) <= ap.wid / 2 + 4 + margin) {
      return { id, ap, along: l.along, cross: l.cross };
    }
  }
  return null;
}

/** Thông tin mặt đất: độ cao chạm (mặt nước = 0), nước hay đất, đường băng. */
export function groundAt(x, z) {
  const rw = runwayAt(x, z);
  if (rw) return { h: rw.ap.elev, water: false, rwy: rw };
  const h = heightAt(x, z);
  return h < 0 ? { h: 0, water: true, rwy: null } : { h, water: false, rwy: null };
}

/** Sân bay gần nhất với (x,z). */
export function nearestAirport(x, z, exclude) {
  let best = null, bd = Infinity;
  for (const id in AIRPORTS) {
    if (id === exclude) continue;
    const ap = AIRPORTS[id], d = Math.hypot(ap.x - x, ap.z - z);
    if (d < bd) { bd = d; best = ap; }
  }
  return best;
}

/**
 * Hướng hạ cánh nên dùng: đầu đường băng ngược gió.
 * windFrom: hướng gió thổi tới (độ). Trả về hdg hạ cánh (độ).
 */
export function activeRunway(ap, windFrom) {
  const a = ((windFrom - ap.hdg) % 360 + 540) % 360 - 180;
  return Math.abs(a) <= 90 ? ap.hdg : (ap.hdg + 180) % 360;
}

/**
 * Đường tiếp cận ILS cho hướng hạ cánh landHdg.
 * Điểm chạm bánh nằm cách đầu thềm 350 m. Trả về hàm tính sai lệch.
 */
export function ilsFor(ap, landHdg) {
  const h = landHdg * Math.PI / 180;
  const d = [Math.sin(h), -Math.cos(h)];
  const aim = [ap.x - d[0] * (ap.len / 2 - 350), ap.z - d[1] * (ap.len / 2 - 350)];
  const thr = [ap.x - d[0] * ap.len / 2, ap.z - d[1] * ap.len / 2];
  const gs = 3 * Math.PI / 180;
  return {
    ap, hdg: landHdg, dir: d, aim, thr, gs,
    /** Điểm trên đường tiếp cận cách điểm chạm dist mét. */
    point(dist) { return [aim[0] - d[0] * dist, ap.elev + Math.tan(gs) * dist, aim[1] - d[1] * dist]; },
    /** Sai lệch tại vị trí p: loc (độ, + là lệch phải), gs (độ, + là cao hơn), dist m. */
    dev(p) {
      const dx = p[0] - aim[0], dz = p[2] - aim[1];
      const along = -(dx * d[0] + dz * d[1]);
      const cross = dx * -d[1] + dz * d[0];
      const dist = Math.max(1, along);
      const loc = Math.atan2(-cross, dist) * 180 / Math.PI;
      const ang = Math.atan2(p[1] - ap.elev, dist) * 180 / Math.PI;
      return { loc, gs: ang - 3, dist: along, ok: along > 0 && along < 30000 && Math.abs(loc) < 12 };
    },
  };
}

/** Tạo môi trường gió cho một chuyến bay. */
export function makeAir(weather, diff, seed = 1) {
  const w = weather || {};
  const [from, kt] = w.wind || [0, 0];
  const spd = (kt / 1.943844) * diff.wind;
  const a = (from + 180) * Math.PI / 180; // gió thổi về hướng này
  const base = [Math.sin(a) * spd, 0, -Math.cos(a) * spd];
  const gust = ((w.gust || 0) / 1.943844) * diff.wind;
  const storms = (w.storms || []).map(([x, z, r]) => ({ x, z, r }));
  const rotorAp = w.rotor ? AIRPORTS.VNN : null;
  const ph = [seed * 1.7, seed * 2.3, seed * 3.1, seed * 0.7];
  return {
    base, from, kt, storms,
    /** Gió (m/s) và nhiễu động 0..1 tại vị trí p, thời điểm t. */
    at(p, t) {
      const agl = p[1] - Math.max(0, heightAt(p[0], p[2]));
      const shear = Math.min(1, 0.55 + Math.max(0, agl) / 900);
      const g = gust * (0.5 * Math.sin(t * 0.61 + ph[0]) + 0.3 * Math.sin(t * 1.37 + ph[1]) + 0.2 * Math.sin(t * 2.9 + ph[2]));
      const k = shear + (spd > 0 ? g / Math.max(spd, 1) : 0);
      let turb = (w.turb || 0) * diff.turb * (agl < 600 ? 1.3 : 1);
      let storm = 0;
      for (const s of storms) {
        const d = Math.hypot(p[0] - s.x, p[2] - s.z);
        const f = 1 - smooth(s.r * 0.45, s.r * 1.25, d);
        storm = Math.max(storm, f);
      }
      turb += storm * 0.95 * diff.turb;
      if (rotorAp) {
        const d = Math.hypot(p[0] - rotorAp.x, p[2] - rotorAp.z);
        if (d < 9000 && agl < 1500) turb += 0.35 * diff.turb * (1 - d / 9000);
      }
      return { wind: [base[0] * k, 0, base[2] * k], turb: Math.min(1.6, turb), storm, gust: Math.abs(g) };
    },
  };
}
