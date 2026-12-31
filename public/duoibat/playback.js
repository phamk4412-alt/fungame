// ĐUỔI BẮT — chiếu lại chuyển động của người khác cho mượt khi mạng giật hoặc máy chủ khựng.
// Dùng chung cho trình duyệt (thẻ script) và kiểm thử (require). Mọi thời gian tính bằng giây.
(function (root) {
  'use strict';
  const MIN_DELAY = 0.1, MAX_DELAY = 0.35; // xem trễ một chút để luôn có sẵn gói tin kế tiếp
  const GLIDE = 13; // lệch chỗ thì lướt tới với tốc độ này (m/s), không nhảy cóc

  class Playback {
    constructor() { this.reset(); }
    reset() { this.snaps = []; this.off = null; this.delay = MIN_DELAY; this.rt = 0; this.last = null; }

    /** Nhận một ảnh chụp m (m.t là giờ máy chủ) vào lúc now. */
    push(m, now) {
      const prev = this.snaps[this.snaps.length - 1];
      if (prev && (m.t < prev.t || m.t - prev.t > 5)) this.reset();
      const lag = now - m.t;
      // off = độ lệch giờ của gói tới nhanh nhất; nhích dần lên để theo kịp khi đường truyền chậm hẳn đi
      this.off = this.off === null || lag < this.off ? lag : this.off + Math.min(0.002, (lag - this.off) * 0.02);
      const late = Math.min(MAX_DELAY, lag - this.off + 0.06);
      this.delay = Math.max(MIN_DELAY, late > this.delay ? late : this.delay - 0.0008);
      this.snaps.push(m); if (this.snaps.length > 40) this.snaps.shift();
    }

    /** Giờ máy chủ của hình ảnh đang chiếu. Đồng hồ chạy trơn: chỉ nhanh hay chậm hơn thật 15%, trừ khi lệch quá xa. */
    clock(now) {
      if (this.off === null) return 0;
      const want = now - this.off - this.delay, dt = this.last === null ? 0 : now - this.last; this.last = now;
      const d = want - (this.rt + dt);
      this.rt = !this.rt || Math.abs(d) > 1 ? want : this.rt + dt + Math.max(-0.15 * dt, Math.min(0.15 * dt, d));
      return this.rt;
    }

    /** Hai ảnh chụp kẹp giờ đang chiếu và tỉ lệ giữa chúng. */
    pair(now) {
      const rt = this.clock(now), s = this.snaps, n = s.length;
      if (!n) return null;
      for (let i = n - 1; i > 0; i--) if (s[i - 1].t <= rt) return { a: s[i - 1], b: s[i], k: Math.max(0, Math.min(1, (rt - s[i - 1].t) / (s[i].t - s[i - 1].t || 1))) };
      return { a: s[0], b: s[0], k: 1 };
    }
  }

  /** Đưa o tới (x, z): bình thường là tới luôn, xa quá thì lướt dần. */
  function glide(o, x, z, dt) {
    const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), max = GLIDE * dt;
    if (d <= max) { o.x = x; o.z = z; } else { o.x += dx / d * max; o.z += dz / d * max; }
  }

  const API = { Playback, glide };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DB_PLAYBACK = API;
})(typeof window !== 'undefined' ? window : this);
