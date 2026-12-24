// Hệ thống máy bay trong buồng lái: điện, APU, bơm dầu, khởi động động cơ, đèn, phanh đỗ.
// Không phụ thuộc three.js nên kiểm thử được bằng Node.

/** Thời gian (giây) của các bước khởi động. */
export const SYS = {
  apuStart: 9,       // APU từ lúc bấm START tới AVAIL
  engStart: { jet: 16, prop: 9 }, // từ lúc mở ENG MASTER tới khi động cơ chạy ổn định
  n2Run: 0.62,       // N2 (0..1) coi như đã chạy
};

/** Thứ tự danh sách kiểm tra khởi động (id công tắc, chữ hiện ra). */
export const CHECKLIST = [
  { id: 'bat', text: 'Bật ắc quy BAT 1 + BAT 2 (bảng trần)', done: (y) => y.sw.bat1 && y.sw.bat2 },
  { id: 'beacon', text: 'Bật đèn BEACON (báo sắp nổ máy)', done: (y) => y.sw.beacon },
  { id: 'pump', text: 'Bật 2 bơm dầu FUEL PUMP', done: (y) => y.sw.pump[0] && y.sw.pump[1] },
  { id: 'apu', text: 'APU MASTER rồi APU START, chờ AVAIL', done: (y) => y.apuAvail || y.allRunning },
  { id: 'mode', text: 'Xoay núm ENG MODE sang IGN/START (bệ cần ga)', done: (y) => y.sw.mode === 'ign' || y.allRunning },
  { id: 'eng1', text: 'Gạt ENG MASTER 1 lên ON', done: (y) => y.eng[0].state !== 'off' },
  { id: 'eng2', text: 'Gạt ENG MASTER 2 lên ON', done: (y) => y.eng[1].state !== 'off' },
  { id: 'run', text: 'Chờ các động cơ chạy ổn định', done: (y) => y.allRunning },
  { id: 'lights', text: 'Bật đèn STROBE và LAND trước khi cất cánh', done: (y) => y.sw.strobe && y.sw.land },
  { id: 'park', text: 'Nhả phanh đỗ PARK BRK rồi đẩy ga', done: (y) => !y.sw.park },
];

/**
 * Trạng thái các công tắc và hệ thống. `sim` là Airliner; động cơ tắt bằng cờ `e.off`.
 * cold = true: bắt đầu với buồng lái tắt hết, phải tự khởi động.
 */
export class Systems {
  constructor(sim, { cold = false, jet = true } = {}) {
    this.sim = sim;
    this.jet = jet;
    this.cold = cold;
    const on = !cold;
    this.sw = {
      bat1: on, bat2: on, pump: [on, on], apuMaster: false, apuStart: false,
      mode: 'norm', master: [on, on],
      beacon: on, nav: true, strobe: on && !sim.onGround, land: on && !sim.onGround, taxi: on && sim.onGround,
      wiper: false, dome: false, integ: 0.7, park: cold, noSmoke: true,
    };
    if (cold) { this.sw.nav = false; this.sw.noSmoke = false; }
    this.apuN = 0;
    this.eng = sim.engines.map(() => ({ state: on ? 'run' : 'off', n2: on ? 0.75 : 0 }));
    if (cold) for (const e of sim.engines) { e.off = true; e.n = 0; }
    this.msgs = [];
    this.onToggle = null; // gọi sau khi gạt công tắc động cơ hoặc APU
    this.wiperPhase = 0;
  }

  get power() { return this.sw.bat1 || this.sw.bat2 || this.apuAvail || this.eng.some((e) => e.state === 'run'); }
  get apuAvail() { return this.apuN >= 0.95; }
  get allRunning() { return this.eng.every((e) => e.state === 'run'); }
  /** Bước tiếp theo trong danh sách khởi động (hoặc null nếu xong). */
  get nextStep() {
    for (const c of CHECKLIST) if (!c.done(this)) return c;
    return null;
  }

  _say(t, kind = 'info') { this.msgs.push([t, kind]); }

  /**
   * Bấm / gạt một công tắc. id như 'bat1', 'pump0', 'master1', 'mode', 'apuMaster'...
   * Trả về true nếu có thay đổi.
   */
  toggle(id) {
    const sw = this.sw;
    const m = /^(pump|master)(\d)$/.exec(id);
    if (m) {
      const i = Number(m[2]);
      sw[m[1]][i] = !sw[m[1]][i];
      // Máy bay 4 động cơ: mỗi công tắc lo hai động cơ (1 và 3, 2 và 4)
      if (m[1] === 'master') for (let j = i; j < this.eng.length; j += 2) this._master(j, sw.master[i]);
      if (this.onToggle) this.onToggle(id);
      return true;
    }
    if (id === 'mode') { sw.mode = sw.mode === 'norm' ? 'ign' : 'norm'; return true; }
    if (id === 'apuStart') {
      if (!sw.apuMaster) { this._say('Bật APU MASTER trước rồi mới bấm START.', 'warn'); return false; }
      if (!this.power) { this._say('Chưa có điện: bật ắc quy BAT trước.', 'warn'); return false; }
      sw.apuStart = true; if (this.onToggle) this.onToggle(id); return true;
    }
    if (id === 'integ') { sw.integ = sw.integ >= 0.95 ? 0.15 : Math.min(1, sw.integ + 0.28); return true; }
    if (!(id in sw)) return false;
    sw[id] = !sw[id];
    if (id === 'apuMaster' && !sw.apuMaster) sw.apuStart = false;
    return true;
  }

  _master(i, on) {
    const e = this.eng[i], se = this.sim.engines[i];
    if (!on) {
      if (e.state !== 'off') this._say(`Động cơ ${i + 1}: TẮT`, 'warn');
      e.state = 'off'; se.off = true; return;
    }
    if (e.state === 'run') return;
    const why = this.startBlock(i);
    if (why) { this._say(`Động cơ ${i + 1} chưa khởi động được: ${why}`, 'warn'); e.state = 'wait'; return; }
    e.state = 'starting';
    this._say(`Đang khởi động động cơ ${i + 1}…`, 'info');
  }

  /** Lý do chưa khởi động được động cơ i (chuỗi rỗng nếu được). */
  startBlock(i) {
    if (this.sim.fuel <= 0) return 'hết nhiên liệu';
    if (this.sim.engines[i].failed) return 'động cơ hỏng';
    if (!this.power) return 'chưa có điện (BAT)';
    if (!this.sw.pump[i % 2]) return `bơm dầu ${(i % 2) + 1} đang tắt`;
    const air = this.apuAvail || this.eng.some((e, k) => k !== i && e.state === 'run') || this.sim.ias > 200;
    if (!air) return 'chưa có khí nén để quay máy (chạy APU trước)';
    if (this.sw.mode !== 'ign' && this.sim.ias < 200) return 'núm ENG MODE chưa ở IGN/START';
    return '';
  }

  /** Cập nhật mỗi khung hình. dt giây. */
  update(dt) {
    const sw = this.sw, sim = this.sim;
    // APU
    const apuOn = sw.apuMaster && sw.apuStart && sim.fuel > 0;
    const prevAvail = this.apuAvail;
    this.apuN = Math.max(0, Math.min(1, this.apuN + (apuOn ? dt / SYS.apuStart : -dt / 6)));
    if (!prevAvail && this.apuAvail) this._say('APU AVAIL: đã có điện và khí nén.', 'good');
    // Động cơ
    const tStart = SYS.engStart[this.jet ? 'jet' : 'prop'];
    this.eng.forEach((e, i) => {
      const se = sim.engines[i];
      if (e.state === 'wait' && sw.master[i % 2] && !this.startBlock(i)) { e.state = 'starting'; this._say(`Đang khởi động động cơ ${i + 1}…`, 'info'); }
      if (e.state === 'starting') {
        if (this.startBlock(i)) { e.state = 'wait'; }
        else {
          e.n2 = Math.min(0.75, e.n2 + dt * 0.75 / tStart);
          se.off = true; se.n = 0;
          if (e.n2 >= SYS.n2Run) {
            e.state = 'run'; se.off = false;
            this._say(`Động cơ ${i + 1} đã chạy.`, 'good');
            if (this.allRunning) this._say('Các động cơ đã chạy. Có thể tắt APU, nhả phanh đỗ và lăn bánh.', 'good');
          }
        }
      } else if (e.state === 'run') {
        if (se.failed || sim.fuel <= 0) { e.n2 = Math.max(0, e.n2 - dt * 0.05); }
        else e.n2 = 0.62 + 0.38 * se.n;
        se.off = false;
      } else {
        se.off = true;
        e.n2 = Math.max(0, e.n2 - dt * 0.06);
      }
    });
    if (sw.wiper) this.wiperPhase += dt * 1.6;
  }

  /** Tự khởi động (phím U hoặc mức Dễ): bật hết công tắc theo thứ tự, mỗi bước cách nhau. */
  autoStep() {
    const s = this.nextStep;
    if (!s) return null;
    const sw = this.sw;
    switch (s.id) {
      case 'bat': if (!sw.bat1) this.toggle('bat1'); else this.toggle('bat2'); break;
      case 'beacon': this.toggle('beacon'); break;
      case 'pump': this.toggle(sw.pump[0] ? 'pump1' : 'pump0'); break;
      case 'apu': if (!sw.apuMaster) this.toggle('apuMaster'); else if (!sw.apuStart) this.toggle('apuStart'); else return 'wait'; break;
      case 'mode': this.toggle('mode'); break;
      case 'eng1': this.toggle('master0'); break;
      case 'eng2': if (this.eng[0].state === 'run') this.toggle('master1'); else return 'wait'; break;
      case 'run': return 'wait';
      case 'lights': this.toggle(sw.strobe ? 'land' : 'strobe'); break;
      case 'park': this.toggle('park'); break;
      default: return null;
    }
    return s.id;
  }

  /** Các dòng nhắc (memo) như ECAM: [chữ, màu]. */
  memo(flight, ctl = {}) {
    const sw = this.sw, sim = this.sim, out = [];
    if (sw.park && sim.onGround) out.push(['PARK BRK', 'amber']);
    if (flight.belt) out.push(['SEAT BELTS', 'green']);
    if (sw.noSmoke) out.push(['NO SMOKING', 'green']);
    if (this.apuAvail) out.push(['APU AVAIL', 'green']);
    else if (this.apuN > 0.02 && sw.apuStart) out.push(['APU START', 'green']);
    if (sw.mode === 'ign') out.push(['IGNITION', 'green']);
    if (ctl.spoiler) out.push(['SPEED BRK', sim.onGround ? 'green' : 'amber']);
    if (sw.land) out.push(['LDG LT', 'green']);
    if (sw.wiper) out.push(['WIPER', 'green']);
    this.eng.forEach((e, i) => { if (e.state !== 'run' && sw.master[i % 2]) out.push([`ENG ${i + 1} ${e.state === 'starting' ? 'START' : 'START FAULT'}`, e.state === 'starting' ? 'green' : 'amber']); });
    if (sim.engines.some((e) => e.failed)) out.push(['ENG FAIL', 'red']);
    if (!sim.hydraulic) out.push(['HYD LO PR', 'red']);
    return out;
  }
}
