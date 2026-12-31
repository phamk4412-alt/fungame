// ĐUỔI BẮT — chiếu lại chuyển động của người khác cho mượt khi mạng giật hoặc máy chủ khựng.
// Dùng chung cho trình duyệt (thẻ script) và kiểm thử (require). Mọi thời gian tính bằng giây.
(function (root) {
  'use strict';
  const MIN_DELAY = 0.1, MAX_DELAY = 0.4; // xem trễ một chút để luôn có sẵn mẫu kế tiếp
  const GLIDE = 13; // lệch chỗ thì lướt tới với tốc độ này (m/s), không nhảy cóc
  const AHEAD = 0.35; // hết mẫu thì đoán tiếp theo đà đang chạy tối đa chừng này rồi mới đứng lại
  const MEND = 7; // đoán lệch thì sửa dần, mỗi giây bớt e^7 lần, không giật về
  const GRAVITY = 13, VMAX = 8;

  const lerpA = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

  /**
   * Đường đi của một người. Mỗi mẫu mang giờ mà người đó thật sự đứng ở đó, nên gói tin tới
   * không đều (có nhịp máy chủ nhận 0 gói, có nhịp 2 gói) thì tốc độ chiếu ra vẫn đều.
   */
  class Track {
    constructor(seq, floor) { this.seq = seq; this.floor = floor; this.list = []; this.delay = MIN_DELAY; this.rt = null; this.last = 0; this.gone = Infinity; this.ex = 0; this.ez = 0; }

    /** head = giờ máy chủ ước tính lúc nhận mẫu. */
    push(t, q, head, slide) {
      const p = this.list[this.list.length - 1];
      if (p && t <= p.t + 1e-4) return;
      const was = this.rt !== null && this.rt > p.t ? this.raw(this.rt, slide) : null; // đang phải đoán: nhớ chỗ đang hiện
      // ngay trước khi mẫu này tới, mẫu mới nhất đã cũ chừng này: phải chiếu trễ hơn thế mới không bị cụt
      const late = p ? Math.min(MAX_DELAY, head - p.t + 0.008) : 0;
      this.delay = Math.max(MIN_DELAY, late > this.delay ? late : this.delay - 0.0006);
      this.list.push({ t, q }); if (this.list.length > 40) this.list.shift();
      if (was) { const r = this.raw(this.rt, slide); this.ex += was.x - r.x; this.ez += was.z - r.z; }
    }

    /** Đồng hồ chạy trơn: chỉ nhanh hay chậm hơn thật 15%, trừ khi lệch quá xa. */
    clock(head) {
      const want = head - this.delay, dt = Math.max(0, head - this.last); this.last = head;
      if (this.rt === null || Math.abs(want - this.rt - dt) > 1) this.rt = want;
      else this.rt += dt + Math.max(-0.15 * dt, Math.min(0.15 * dt, want - this.rt - dt));
      const k = Math.exp(-MEND * dt); this.ex *= k; this.ez *= k;
      return this.rt;
    }

    at(rt, slide) { const o = this.raw(rt, slide); o.x += this.ex; o.z += this.ez; return o; }

    /** Chỗ đứng lúc rt. Chưa có mẫu nào mới hơn rt thì chạy tiếp theo đà, không xuyên tường. */
    raw(rt, slide) {
      const o = this.between(rt), n = this.list.length, b = this.list[n - 1], a = this.list[n - 3] || this.list[n - 2];
      const d = Math.min(AHEAD, rt - b.t), T = a ? b.t - a.t : 0;
      if (d <= 0 || T < 0.03 || T > 0.5 || b.q[7]) return o;
      const v = (i) => (b.q[i] - a.q[i]) / T, vx = v(1), vz = v(3), c = Math.hypot(vx, vz) > VMAX ? 0 : 1, x = o.x + vx * d * c, z = o.z + vz * d * c;
      [o.x, o.z] = slide ? slide(o.x, o.z, x, z, 0.3, o.y) : [x, z];
      if (this.floor && Math.abs(o.y - this.floor(b.q[1], b.q[3], b.q[2] + 0.1)) < 0.15) o.y = this.floor(o.x, o.z, o.y + 0.3); // đang đứng trên sàn hay cầu thang: bám theo mặt sàn
      else if (o.y > 0.02 && Math.abs(v(2)) > 0.3) o.y = Math.max(0, o.y + v(2) * d - GRAVITY * d * d / 2); // đang nhảy thì rơi tiếp
      return o;
    }

    between(rt) {
      const s = this.list; let i = s.length - 1;
      while (i > 0 && s[i - 1].t > rt) i--;
      const b = s[i], a = s[i - 1] || b, k = a === b ? 1 : Math.max(0, Math.min(1, (rt - a.t) / (b.t - a.t))), A = a.q, B = b.q, m = (n) => A[n] + (B[n] - A[n]) * k;
      return { x: m(1), y: m(2), z: m(3), a: lerpA(A[4], B[4], k), p: m(5), c: B[6], act: B[7], wet: B[8], seq: this.seq };
    }
  }

  class Playback {
    /** slide(x0, z0, x1, z1, r, y) và floor(x, z, y) = hàm trượt theo vật cản và độ cao mặt sàn của bản đồ, để lúc đoán không đi xuyên tường hay lún cầu thang. */
    constructor(slide, floor) { this.slide = slide; this.floor = floor; this.reset(); }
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
        if (!tr || tr.seq !== q[10] || tr.gone < Infinity) this.tracks.set(q[0], tr = new Track(q[10], this.floor)); // bị dời chỗ hoặc vừa chui ra: đường mới
        tr.push(m.t - (q[9] || 0), q, now - this.off, this.slide);
      }
      for (const [id, tr] of this.tracks) if (!here.has(id) && tr.gone === Infinity) tr.gone = m.t;
    }

    /** Mọi người đang thấy được vào lúc now: Map id -> vị trí đã làm mượt. */
    sample(now) {
      const out = new Map();
      for (const [id, tr] of this.tracks) {
        const rt = tr.clock(now - this.off);
        if (rt >= tr.gone) this.tracks.delete(id); else out.set(id, tr.at(rt, this.slide));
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
