// ĐUỔI BẮT — chiếu lại chuyển động của người khác cho mượt khi mạng giật hoặc máy chủ khựng.
// Dùng chung cho trình duyệt (thẻ script) và kiểm thử (require). Mọi thời gian tính bằng giây.
(function (root) {
  'use strict';
  const MIN_DELAY = 0.1, MAX_DELAY = 0.4; // xem trễ một chút để luôn có sẵn mẫu kế tiếp
  const GLIDE = 13; // lệch chỗ thì lướt tới với tốc độ này (m/s), không nhảy cóc

  const lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

  /**
   * Đường đi của một người. Mỗi mẫu mang giờ mà người đó thật sự đứng ở đó, nên gói tin tới
   * không đều (có nhịp máy chủ nhận 0 gói, có nhịp 2 gói) thì tốc độ chiếu ra vẫn đều.
   */
  class Track {
    constructor(seq) { this.seq = seq; this.list = []; this.delay = MIN_DELAY; this.rt = null; this.last = 0; this.gone = Infinity; }

    /** head = giờ máy chủ ước tính lúc nhận mẫu. */
    push(t, q, head) {
      const p = this.list[this.list.length - 1];
      if (p && t <= p.t + 1e-4) return;
      // ngay trước khi mẫu này tới, mẫu mới nhất đã cũ chừng này: phải chiếu trễ hơn thế mới không bị cụt
      const late = p ? Math.min(MAX_DELAY, head - p.t + 0.008) : 0;
      this.delay = Math.max(MIN_DELAY, late > this.delay ? late : this.delay - 0.0006);
      this.list.push({ t, q }); if (this.list.length > 40) this.list.shift();
    }

    /** Đồng hồ chạy trơn: chỉ nhanh hay chậm hơn thật 15%, trừ khi lệch quá xa. */
    clock(head) {
      const want = head - this.delay, dt = Math.max(0, head - this.last); this.last = head;
      if (this.rt === null || Math.abs(want - this.rt - dt) > 1) this.rt = want;
      else this.rt += dt + Math.max(-0.15 * dt, Math.min(0.15 * dt, want - this.rt - dt));
      return this.rt;
    }

    at(rt) {
      const s = this.list; let i = s.length - 1;
      while (i > 0 && s[i - 1].t > rt) i--;
      const b = s[i], a = s[i - 1] || b, k = a === b ? 1 : Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t))), A = a.q, B = b.q, m = (n) => A[n] + (B[n] - A[n]) * k;
      return { x: m(1), y: m(2), z: m(3), a: lerpA(A[4], B[4], k), p: m(5), c: B[6], act: B[7], wet: B[8], seq: this.seq };
    }
  }

  class Playback {
    constructor() { this.reset(); }
    reset() { this.tracks = new Map(); this.off = null; this.t = 0; }

    /** Nhận một ảnh chụp m vào lúc now. m.t là giờ máy chủ; mỗi dòng m.pl: [id, x, y, z, a, p, c, act, wet, tuổi của mẫu, seq]. */
    push(m, now) {
      if (this.off !== null && (m.t < this.t || m.t - this.t > 5)) this.reset();
      this.t = m.t;
      const lag = now - m.t;
      // off = độ lệch giờ của gói tới nhanh nhất; nhích dần lên để theo kịp khi đường truyền chậm hẳn đi
      this.off = this.off === null || lag < this.off ? lag : this.off + Math.min(0.0005, (lag - this.off) * 0.02);
      const here = new Set();
      for (const q of m.pl) {
        here.add(q[0]);
        let tr = this.tracks.get(q[0]);
        if (!tr || tr.seq !== q[10] || tr.gone < Infinity) this.tracks.set(q[0], tr = new Track(q[10])); // bị dời chỗ hoặc vừa chui ra: đường mới
        tr.push(m.t - (q[9] || 0), q, now - this.off);
      }
      for (const [id, tr] of this.tracks) if (!here.has(id) && tr.gone === Infinity) tr.gone = m.t;
    }

    /** Mọi người đang thấy được vào lúc now: Map id -> vị trí đã làm mượt. */
    sample(now) {
      const out = new Map();
      for (const [id, tr] of this.tracks) {
        const rt = tr.clock(now - this.off);
        if (rt >= tr.gone) this.tracks.delete(id); else out.set(id, tr.at(rt));
      }
      return out;
    }

    /** Giờ của hình ảnh từng người đang chiếu, để máy chủ tính cú chém đúng thứ người chơi thấy. */
    times() { const o = {}; for (const [id, tr] of this.tracks) if (tr.rt !== null) o[id] = Math.round(tr.rt * 1000) / 1000; return o; }
  }

  /** Đưa o tới (x, z): bình thường là tới luôn, xa quá thì lướt dần. */
  function glide(o, x, z, dt) {
    const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), max = GLIDE * dt;
    if (d <= max) { o.x = x; o.z = z; } else { o.x += dx / d * max; o.z += dz / d * max; }
  }

  const API = { Playback, glide };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DB_PLAYBACK = API;
})(typeof window !== 'undefined' ? window : this);
