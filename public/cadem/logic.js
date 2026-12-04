// ĐÈN KHUYA — luật chơi thuần (không đụng DOM/Three.js), dùng chung cho trình duyệt và test Node.
(function (root) {
  'use strict';
  const D = typeof module !== 'undefined' && module.exports ? require('./data.js') : root.CADEM_DATA;
  const S = D.settings;

  /** "23:25" → số phút tính từ 0:00 của ngày bắt đầu ca (00:40 → 24*60+40). */
  function parseAt(s) {
    const [h, m] = s.split(':').map(Number);
    return (h < 12 ? h + 24 : h) * 60 + m;
  }
  /** Phút → "HH:MM". */
  function fmtClock(min) {
    const m = Math.floor(min);
    return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }
  const fmtMoney = (n) => Math.round(n).toLocaleString('vi-VN') + 'đ';

  /** Trạng thái một lượt chơi (cả ba đêm). */
  function createRun() {
    return { night: 1, am: 0, trust: 0, money: 0, flags: {}, dead: null, history: [] };
  }
  const snapshot = (s) => JSON.parse(JSON.stringify(s));

  /** Điều kiện: 'trust>=2', 'flag:a', 'flag:a|flag:b' (hoặc), 'am<2'. Rỗng = luôn đúng. */
  function check(state, cond) {
    if (!cond) return true;
    return cond.split('|').some((c) => {
      let m = c.match(/^flag:(\w+)$/);
      if (m) return !!state.flags[m[1]];
      m = c.match(/^(trust|am|money)(>=|<=|<|>|==)(-?\d+)$/);
      if (m) {
        const v = state[m[1]], n = Number(m[3]);
        return { '>=': v >= n, '<=': v <= n, '<': v < n, '>': v > n, '==': v === n }[m[2]];
      }
      throw new Error('Điều kiện lạ: ' + c);
    });
  }
  const visibleChoices = (state, node) => (node.choices || []).filter((c) => check(state, c.if));

  /**
   * Áp hiệu ứng của một lựa chọn. Trả về những gì game cần diễn:
   * { am: số lần phạm quy thực tính, threadUsed, dead: 'am'|'leave'|null, act }
   */
  function applyFx(state, fx) {
    const out = { am: 0, threadUsed: false, dead: null, act: null };
    if (!fx) return out;
    if (fx.trust) state.trust += fx.trust;
    if (fx.money) state.money += fx.money;
    if (fx.flag) state.flags[fx.flag] = true;
    if (fx.unflag) delete state.flags[fx.unflag];
    if (fx.act) out.act = fx.act;
    let am = fx.am || 0;
    if (am > 0 && state.flags.thread) {
      delete state.flags.thread;
      out.threadUsed = true;
      am -= 1;
    }
    if (am > 0) { state.am += am; out.am = am; }
    if (fx.fatal) { state.dead = fx.fatal; out.dead = fx.fatal; }
    else if (state.am >= S.amMax) { state.dead = 'am'; out.dead = 'am'; }
    return out;
  }

  /** Nhiệt độ tủ số 3 của giờ h (0..4) trong đêm n. */
  function fridgeReading(n, h) {
    const t = D.nights[n - 1].fridge[String(h).padStart(2, '0')];
    return t === undefined ? 4 : t;
  }

  /**
   * Ghi sổ nhiệt độ: action 'write4' | 'writeTrue' | 'open'.
   * Trả { fx, d } — hiệu ứng và hội thoại phản ứng.
   */
  function logAction(reading, action) {
    if (reading >= 0) {
      if (action === 'open') return { fx: null, d: 'log_open_safe', ok: true };
      return { fx: null, d: 'log_ok', ok: true };
    }
    if (action === 'write4') return { fx: null, d: 'log_ok', ok: true };
    if (action === 'writeTrue') return { fx: { am: 1 }, d: 'log_true', ok: false };
    return { fx: { am: 1 }, d: 'log_open', ok: false };
  }

  /**
   * Lịch đầy đủ của đêm n: sự kiện trong truyện + 5 lần ghi sổ (00:00..04:00), xếp theo giờ.
   * Sự kiện có điều kiện (e.if) vẫn nằm trong lịch; game xét điều kiện đúng lúc tới giờ,
   * vì cờ có thể được bật ngay trong đêm (gọi tên Khoa lúc 03:33 → Khoa quay về lúc 04:20).
   */
  function schedule(n) {
    const night = D.nights[n - 1];
    const ev = night.events
      .map((e) => Object.assign({ min: parseAt(e.at) }, e));
    for (let h = 0; h < 5; h++) ev.push({ min: 24 * 60 + h * 60, type: 'log', hour: h, at: fmtClock(24 * 60 + h * 60) });
    return ev.sort((a, b) => a.min - b.min || (a.type === 'log' ? -1 : 1));
  }

  /** Thứ tự thao tác lúc 05:00 theo quy định 9: phải 'lamp' trước 'unlock'. */
  function closingOk(order) {
    const a = order.indexOf('lamp'), b = order.indexOf('unlock');
    return a >= 0 && b > a;
  }

  /** Ba mức tiền thối để chọn (một đúng, hai sai), luôn cùng kết quả với cùng seed. */
  function changeOptions(total, paid, seed) {
    const right = paid - total;
    const deltas = [-10000, -5000, -2000, 2000, 5000, 10000].filter((d) => right + d >= 0);
    let x = (seed * 9301 + 49297) % 233280;
    const pick = () => { x = (x * 9301 + 49297) % 233280; return deltas.splice(x % deltas.length, 1)[0]; };
    const opts = [right, right + pick(), right + pick()];
    return opts.sort((a, b) => a - b);
  }

  /** Kết thúc dựa trên trạng thái cuối. */
  function ending(state) {
    if (state.dead) return 'death';
    if (state.flags.signed) return 'dark';
    if (state.flags.khoa_freed) return 'true';
    return 'normal';
  }

  const total = (items) => items.reduce((s, k) => s + D.products[k].price, 0);

  const L = { parseAt, fmtClock, fmtMoney, createRun, snapshot, check, visibleChoices, applyFx, fridgeReading, logAction, schedule, closingOk, changeOptions, ending, total };
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
  else root.CADEM_LOGIC = L;
})(typeof window !== 'undefined' ? window : this);
