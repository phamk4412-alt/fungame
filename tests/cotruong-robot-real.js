// Phi công tự động cho 10 chuyến có thật của Cơ Trưởng: lái tay hoàn toàn (không dùng lái tự động của game),
// tự bấm các nút trên bảng thao tác, lượn không động cơ, đáp nước. Dùng chung cho kiểm thử và chụp hình.
const DEG = Math.PI / 180, FT = 3.28084;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Tạo phi công cho chuyến f. Trả về hàm fly(dt) sửa lệnh c mỗi bước. */
function makeRealPilot(f, c) {
  const kind = f.def.inc.kind, s = f.sim, sp = f.spec;
  let mode = 'far', thrI = 0.5, actT = 0, orbit = false;
  c.flaps = Math.round(s.flap); c.gear = s.gearDown; c.throttle = s.engines[0].n;

  const steer = (hdg, max = 25) => {
    const phiT = clamp(wrap(hdg - s.psi) * 1.6, -max * DEG, max * DEG);
    c.roll = clamp((phiT - s.phi) * 2.2 - s.p * 0.8, -1, 1);
  };
  const path = (vs) => { // giữ tốc độ lên xuống vs (m/s)
    const g = Math.asin(clamp(vs / Math.max(s.V, 30), -0.35, 0.3)), base = Math.cos(s.gamma) * (1 / Math.max(0.5, Math.cos(s.phi)) - 0.98);
    c.pitch = clamp((base + clamp((g - s.gamma) * 4, -0.45, 0.45)) / (sp.nGain * s.authority), -1, 1);
  };
  let vsI = -7;
  const speedByPitch = (kt) => { // chỉnh độ chúi để giữ tốc độ khi không có lực đẩy
    const e = s.ias - kt; vsI = clamp(vsI + e * 0.004 / 30 * 10, -18, -2); path(clamp(vsI + e * 0.22, -25, 2));
  };
  const speedByThrottle = (kt, dt) => { const e = kt - s.ias; thrI = clamp(thrI + e * 0.012 * dt, 0, 1); c.throttle = clamp(thrI + e * 0.03, 0, 1); };
  const rudder = () => { // bù động cơ lệch
    let a = 0; s.engines.forEach((e, i) => { a += (i < sp.engines / 2 ? 1 : -1) * s.thrustOf(e); });
    c.yaw = clamp(-(a / (sp.thrust * sp.engines)) * 0.3 / 0.28, -1, 1);
  };
  const toward = (d) => { const t = f.ils.point(d); return Math.atan2(t[0] - s.pos[0], -(t[2] - s.pos[2])) - wrap(s.track - s.psi); };

  // Việc tổ lái tự làm, theo những gì đồng hồ cho thấy
  const crew = () => {
    const I = f.incident;
    if (I.open && !I.mask) return f.act('mask');
    if (kind === 'pressure' && I.man) return f.act('press');
    if ((kind === 'birds' || kind === 'hail') && !I.apu) return f.act('apu');
    if (kind === 'ash' && I.stage === 2) return f.act('relight');
    if (kind === 'hail' && I.stage === 2 && !I.trying) return f.act('relight');
    if (kind === 'hail' && I.stage === 3) { f.act('offL'); return f.act('offR'); }
    return false;
  };

  return function fly(dt) {
    const alive = s.engines.some((e) => !e.failed) && s.fuel > 0;
    c.spoiler = false; c.brake = false; c.yaw = 0;
    if (f.fear > 0) f.announce();
    if (f.t > actT) { actT = f.t + 5; if (f.incident.stage > 0) crew(); }
    if (s.landed) {
      c.throttle = 0; c.pitch = 0; c.roll = 0; c.brake = true;
      const g = f.env.ground(s.pos[0], s.pos[2]);
      if (g.rwy) { const h = f.landHdg * DEG, l = f.ils.dev(s.pos); void l; c.yaw = clamp(wrap(h - clamp(g.rwy.cross * (Math.cos(h - g.rwy.ap.hdg * DEG) > 0 ? 1 : -1) * 0.01, -0.1, 0.1) - s.psi) * 8, -1, 1); }
      return;
    }
    if (s.onGround) { c.throttle = 1; c.flaps = 1; c.pitch = s.ias > sp.vr ? 0.45 : 0; return; }
    if (f.incident.stage === 0) {
      if (!s.ap.on && kind !== 'birds' && f.incident.departing && f.aglFt > 1500) f.climbAp();
      if (s.ias > 200) c.flaps = 0;
      if (!s.ap.on) { if (f.aglFt > 200) c.gear = false; c.throttle = 1; steer(f.depHdg * DEG); path(clamp((s.ias - sp.vr - 15) * 0.6, 3, 13)); } else c.throttle = s.ap.thr;
      return;
    }
    if (s.ap.on && kind !== 'upset' && !['pressure', 'ash', 'glide'].includes(kind)) s.setAutopilot(false);
    if (s.ap.on && kind === 'pressure' && f.incident.stage >= 2) s.setAutopilot(false);
    if (s.ap.on) { c.throttle = s.ap.thr; return; }
    if (alive) rudder();
    const d = f.ils.dev(s.pos), hAbove = s.pos[1] - f.dest.elev;

    if (kind === 'upset') {
      c.roll = clamp(-s.phi * 2.5 - s.p, -1, 1); c.throttle = s.ias > 300 ? 0.2 : 0.7;
      if (Math.abs(s.bankDeg) < 30) path(clamp((290 - s.ias) * -0.1, -6, 3)); else c.pitch = 0;
      return;
    }
    if (kind === 'birds') { // đáp xuống biển thẳng phía trước
      c.throttle = 0; c.gear = false; c.flaps = s.ias < 190 ? 2 : s.ias < 215 ? 1 : 0;
      steer(f.depHdg * DEG, 10);
      if (s.agl > 45) speedByPitch(f.aglFt > 900 ? 175 : 155);
      else path(-(s.agl * 0.11 + 0.9));
      return;
    }

    // Về điểm tiếp cận rồi bám trục đường băng
    if (mode === 'far' && d.ok && Math.abs(d.loc) < 6) mode = 'final';
    if (mode === 'final' && !d.ok && d.dist > 4000) mode = 'far';
    if (!alive) {
      // Lượn: còn cao quá so với khoảng cách thì bay vòng, vừa thì bay thẳng, dư ít thì phanh khí
      const need = Math.max(0, d.dist) * 0.085 + 90;
      if (!orbit && d.dist < 14000 && d.dist > 4500 && hAbove > need + 900) orbit = { h: hAbove, psi: s.psi, acc: 0 };
      if (orbit) {
        orbit.acc += Math.abs(wrap(s.psi - orbit.psi)); orbit.psi = s.psi;
        c.roll = clamp((30 * DEG - s.phi) * 2.2 - s.p * 0.8, -1, 1);
        if (orbit.acc > Math.PI * 1.93) orbit = false;
      } else steer(d.dist < 20000 ? toward(Math.max(-1500, d.dist - Math.max(1800, s.V * 18))) : toward(12000));
      const slow = d.dist < 12000 ? (s.maxFlap ? sp.vref + 20 : Math.max(sp.vref + 45, 170)) : f.def.inc.bestKt;
      if (s.agl < 40) { path(-(s.agl * 0.16 + 0.8)); c.roll = clamp(-s.phi * 2 - s.p, -1, 1); c.gear = true; return; }
      if (d.dist < 14000 && !orbit) {
        c.spoiler = hAbove > need + 60 || s.ias > slow + 25;
        path(clamp(-s.gs * Math.max(0.02, hAbove - 8) / Math.max(400, d.dist + 250), -24, 0));
        if (s.ias < slow - 8) speedByPitch(slow - 8);
      } else speedByPitch(slow);
      if (d.dist < 9000 && !orbit && (hAbove > need + 150 || s.ias > slow + 12 || s.agl < 175)) c.gear = true;
      if (s.maxFlap > 1 && d.dist < 9000) c.flaps = s.ias < 185 ? 2 : s.ias < 215 ? 1 : 0;
      return;
    }
    const slowV = Math.max(f.def.inc.slowKt || 0, s.maxFlap < 2 || kind === 'fanblade' ? 170 : sp.vref + 10);
    const maxFlap = kind === 'fanblade' ? 1 : s.maxFlap;
    if (s.agl < 14 && mode === 'final') { path(-(s.agl * 0.2 + 0.7)); c.roll = clamp(-s.phi * 2 - s.p, -1, 1); c.throttle = s.agl < 6 ? 0 : c.throttle * 0.98; c.gear = true; return; }
    if (mode === 'far') {
      const e = f.ils.point(15000), de = Math.hypot(e[0] - s.pos[0], e[2] - s.pos[2]);
      steer(toward(15000)); if (de < 2500) mode = 'final';
      speedByThrottle(de < 15000 ? 215 : 280, dt);
      const tgt = Math.max(e[1], de < 12000 ? 0 : 1500);
      path(clamp((tgt - s.pos[1]) * 0.08, -22, 8));
      c.spoiler = s.pos[1] > tgt + 600 && s.nFelt < 1.3;
      return;
    }
    steer(toward(Math.max(-1500, d.dist - Math.max(2000, s.V * 25))));
    const h = f.ils.point(Math.max(0, d.dist))[1], high = s.pos[1] - h;
    const v = d.dist > 26000 || high > 1500 ? 285 : d.dist > 13000 ? 215 : slowV;
    speedByThrottle(v, dt);
    path(d.dist > 30000 ? clamp((Math.max(h, 1500) - s.pos[1]) * 0.08, -24, 5) : clamp(-high * 0.1 - s.V * Math.tan(3 * DEG), -22, 6));
    c.spoiler = (high > 400 || s.ias > v + 18) && f.aglFt > 900 && s.nFelt < 1.4;
    if (d.dist < 15000) { let k = 0; for (let n = 1; n <= maxFlap; n++) if (s.ias < sp.vfe[n] - 6) k = n; c.flaps = Math.max(c.flaps, k); while (c.flaps && s.ias > sp.vfe[c.flaps] + 2) c.flaps--; }
    if (d.dist < 10000 && s.ias < sp.vle) c.gear = true;
  };
}

/** Bay hết chuyến f, trả về kết quả. log: nhận f mỗi 10 giây. */
function flyReal(f, makeControls, maxT = 6000, log = null) {
  const c = makeControls(), fly = makeRealPilot(f, c);
  c.gear = f.sim.gearDown;
  for (let i = 0; i < maxT * 30 && !f.result; i++) { fly(1 / 30); f.update(1 / 30, c); if (log && i % 300 === 0) log(f, c); }
  return f.result;
}
module.exports = { makeRealPilot, flyReal };
