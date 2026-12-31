// Nhiễu giá trị 2D có hạt giống: dùng để dựng địa hình đồi núi, không phụ thuộc Three.js.

/** Tạo hàm nhiễu fbm(x, z) trong khoảng xấp xỉ [-1, 1] từ một hạt giống. */
export function makeNoise(seed = 1) {
  const hash = (ix, iz) => {
    let h = (ix * 374761393 + iz * 668265263 + seed * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h & 0xffff) / 0x8000 - 1;
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  const value = (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = smooth(x - ix), fz = smooth(z - iz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
  return function fbm(x, z, oct = 5) {
    let s = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) {
      s += amp * value(x * f + i * 17.3, z * f - i * 9.1);
      norm += amp; amp *= 0.5; f *= 2.03;
    }
    return s / norm;
  };
}

/** Bộ sinh số ngẫu nhiên có hạt giống (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
