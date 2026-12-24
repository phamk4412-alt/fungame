// Kiểm thử Cơ Trưởng: dữ liệu, địa hình sân bay, mô hình bay, luật chơi và bay trọn 8 chuyến cùng 10 chuyến có thật bằng phi công tự động.
const assert = require('assert');

function test(name, fn) {
  return Promise.resolve(fn()).then(() => console.log('  ✓ ' + name));
}

(async () => {
  const D = await import('../public/cotruong/data.js');
  const T = await import('../public/cotruong/terrain.js');
  const S = await import('../public/cotruong/sim.js');
  const F = await import('../public/cotruong/flight.js');
  const calm = T.makeAir({ wind: [0, 0] }, D.DIFFICULTY.thuong);
  const env = { ground: T.groundAt, air: (p, t) => calm.at(p, t) };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /** Phi công tự động dùng cho kiểm thử: cất cánh, bay theo lái tự động, bám ILS, tự hạ cánh. */
  function robotFly(f, maxT = 1500) {
    const s = f.sim, c = S.makeControls(), sp = f.spec;
    c.flaps = 1; c.gear = true;
    let thr = 0.5, flare = false, mode = 'enroute', dest = null;
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    for (let i = 0; i < maxT * 30 && !f.result; i++) {
      const dt = 1 / 30;
      if (dest !== f.dest) { dest = f.dest; mode = 'enroute'; }
      if (s.onGround && !s.landed) {
        c.throttle = 1; c.pitch = s.ias > sp.vr ? 0.45 : 0;
      } else if (!s.landed) {
        if (f.aglFt > 300) c.gear = false;
        if (s.ias > sp.vfe[1] - 25 && f.aglFt > 250 && mode === 'enroute') c.flaps = 0;
        const dev = f.ils.dev(s.pos);
        const e = f.ils.point(15000);
        const de = Math.hypot(e[0] - s.pos[0], e[2] - s.pos[2]);
        if (mode === 'enroute' && (de < 3000 || (dev.ok && dev.dist < 15000 && Math.abs(dev.loc) < 4))) mode = 'final';
        if (mode === 'final' && f.aglFt < 30) flare = true;
        if (!flare) {
          if (!s.ap.on) { c.throttle = 1; c.pitch = clamp((s.ias - (sp.vr + 12)) * 0.04 - Math.max(0, (s.fpm - 2500) / 1500), f.aglFt < 200 ? 0 : -0.4, 0.5) - s.gamma * 0.3; c.roll = clamp(-s.phi * 2, -1, 1); }
          if (!s.ap.on && f.aglFt > 600) s.setAutopilot(true);
          if (s.ap.on) {
            let tgt, alt;
            if (mode === 'enroute') {
              tgt = e;
              alt = de < 14000 ? e[1] : Math.max(e[1], f.from.elev + f.def.cruiseFt / 3.28084);
              s.ap.ias = de < 16000 ? Math.min(sp.cruiseKt, sp.vfe[1] - 12) : sp.cruiseKt;
              s.ap.vsff = 0;
            } else {
              tgt = f.ils.point(Math.max(-1500, dev.dist - Math.max(2000, s.V * 25)));
              alt = f.ils.point(Math.max(0, dev.dist))[1];
              s.ap.vsff = -s.V * Math.tan(3 * Math.PI / 180);
              s.ap.ias = sp.vref + 8;
              if (dev.dist < 13000) { let k = 0; for (let n = 1; n <= 4; n++) if (s.ias < sp.vfe[n] - 6) k = n; c.flaps = Math.max(c.flaps, k); }
              if (dev.dist < 10000) c.gear = true;
            }
            s.ap.hdg = Math.atan2(tgt[0] - s.pos[0], -(tgt[2] - s.pos[2])) - wrap(s.track - s.psi);
            s.ap.alt = alt;
            c.spoiler = s.ias > s.ap.ias + 12 && f.aglFt > 1000;
          }
          thr = s.ap.thr;
        } else {
          if (s.ap.on) s.setAutopilot(false);
          c.spoiler = false;
          c.pitch = clamp(((-(s.agl * 0.22 + 0.5)) - s.vs) * 0.5, -1, 1);
          c.roll = clamp(-s.phi * 2, -1, 1);
          c.throttle = s.agl < 6 ? 0 : thr * 0.6;
          c.gear = true;
        }
      } else {
        c.throttle = 0; c.pitch = 0; c.roll = 0; c.brake = true; c.yaw = 0;
        const g = T.groundAt(s.pos[0], s.pos[2]);
        if (g.rwy) {
          const h = g.rwy.ap.hdg * Math.PI / 180, fw = Math.cos(wrap(s.psi - h)) >= 0 ? h : h + Math.PI, sg = fw === h ? 1 : -1;
          c.yaw = clamp(wrap(fw - clamp(g.rwy.cross * sg * 0.01, -0.1, 0.1) - s.psi) * 8, -1, 1);
        }
      }
      f.setBelt(!f.quiet);
      if (f.fear > 0) f.announce();
      f.update(dt, c);
    }
    return f.result;
  }

  console.log('Cơ Trưởng:');

  await test('dữ liệu: chuyến bay tham chiếu đúng sân bay và máy bay, độ khó tăng dần', () => {
    for (const fl of D.FLIGHTS) {
      assert.ok(D.AIRPORTS[fl.from] && D.AIRPORTS[fl.to] && D.PLANES[fl.plane], fl.code);
      assert.ok(D.TIMES[fl.time], fl.code + ' time');
    }
    const ds = D.DIFF_ORDER.map((k) => D.DIFFICULTY[k]);
    for (let i = 1; i < ds.length; i++) {
      assert.ok(ds[i].wind >= ds[i - 1].wind && ds[i].sat >= ds[i - 1].sat && ds[i].sched <= ds[i - 1].sched && ds[i].fuel <= ds[i - 1].fuel);
    }
  });

  await test('địa hình tất định, đường băng phẳng và cao hơn mặt biển', () => {
    assert.strictEqual(T.heightAt(1234.5, -987.25), T.heightAt(1234.5, -987.25));
    for (const ap of Object.values(D.AIRPORTS)) {
      for (const k of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const { dir } = T.runwayAxes(ap);
        const g = T.groundAt(ap.x + dir[0] * ap.len * k * 0.98, ap.z + dir[1] * ap.len * k * 0.98);
        assert.ok(g.rwy && g.rwy.id === ap.id && g.h === ap.elev && !g.water, ap.id);
      }
    }
  });

  await test('đường tiếp cận 3° của mọi sân, cả hai đầu, không vướng núi trong 15 km', () => {
    for (const ap of Object.values(D.AIRPORTS)) {
      for (const h of [ap.hdg, (ap.hdg + 180) % 360]) {
        const ils = T.ilsFor(ap, h);
        for (let d = 600; d <= 15000; d += 150) {
          const p = ils.point(d);
          const ground = Math.max(0, T.heightAt(p[0], p[2]));
          assert.ok(p[1] - ground > 25, `${ap.id} hướng ${h} cách ${d} m: dốc ${p[1].toFixed(0)} m, đất ${ground.toFixed(0)} m`);
        }
      }
    }
  });

  await test('bay bằng lái tự động 90 giây giữ độ cao, hướng và tốc độ', () => {
    for (const id of ['prop', 'narrow', 'wide']) {
      const sp = D.PLANES[id], a = new S.Airliner(sp, env), c = S.makeControls();
      a.reset({ pos: [0, 1500, 0], hdg: 90, ias: sp.cruiseKt * 0.8, onGround: false, gear: false, flaps: 0, fuel: 9000, throttle: 0.5 });
      a.setAutopilot(true); a.ap.hdg = Math.PI;
      for (let i = 0; i < 90 * 60; i++) a.step(1 / 60, c);
      assert.strictEqual(a.crashed, null);
      assert.ok(Math.abs(a.pos[1] - a.ap.alt) < 15, id + ' độ cao');
      assert.ok(Math.abs(a.hdgDeg - 180) < 2, id + ' hướng ' + a.hdgDeg);
      assert.ok(Math.abs(a.ias - a.ap.ias) < 10, id + ' tốc độ ' + a.ias);
    }
  });

  await test('luật thường chống thất tốc, tắt bảo vệ thì thất tốc khi kéo cần lúc chậm', () => {
    const sp = D.PLANES.narrow;
    for (const law of ['normal', 'direct']) {
      const a = new S.Airliner(sp, env, { law }), c = S.makeControls();
      a.reset({ pos: [0, 2000, 0], hdg: 0, ias: 170, onGround: false, gear: false, flaps: 0, fuel: 9000, throttle: 0 });
      c.throttle = 0; c.pitch = 1;
      let stalled = false;
      for (let i = 0; i < 40 * 60; i++) { a.step(1 / 60, c); if (a.stall) stalled = true; }
      if (law === 'normal') assert.ok(!stalled && a.aFloor === false || !stalled, 'luật thường không thất tốc');
      else assert.ok(stalled, 'không bảo vệ phải thất tốc');
    }
  });

  await test('hạ cánh: chưa thả càng, ngoài đường băng, xuống biển, quá mạnh đều rơi', () => {
    const sp = D.PLANES.prop, ap = D.AIRPORTS.VLC;
    const drop = (pos, opts, fpm) => {
      const a = new S.Airliner(sp, env), c = S.makeControls();
      a.reset({ pos, hdg: 90, ias: 120, onGround: false, gear: opts.gear, flaps: 4, fuel: 500, throttle: 0.2 });
      a.gamma = -Math.asin((fpm / 196.85) / a.V);
      c.gear = opts.gear; c.flaps = 4; c.throttle = 0.2;
      for (let i = 0; i < 600 && !a.onGround && !a.crashed; i++) a.step(1 / 60, c);
      return a;
    };
    assert.match(drop([ap.x, ap.elev + 2, ap.z], { gear: false }, 300).crashed, /chưa thả càng/);
    assert.match(drop([ap.x, ap.elev + 3, ap.z + 600], { gear: true }, 300).crashed, /ngoài đường băng|địa hình/);
    assert.match(drop([ap.x + 9000, 3, ap.z - 9000], { gear: true }, 300).crashed, /biển/);
    assert.match(drop([ap.x, ap.elev + 3, ap.z], { gear: true }, 1500).crashed, /quá mạnh/);
    const ok = drop([ap.x, ap.elev + 2, ap.z], { gear: true }, 200);
    assert.strictEqual(ok.crashed, null); assert.ok(ok.onGround && ok.landed);
  });

  await test('khách: không thắt dây khi xóc thì bị thương và mất hài lòng nhiều hơn', () => {
    const def = { ...D.FLIGHTS[2], events: [], start: { air: { dist: 30000, alt: 6000, ias: 200 } }, weather: { wind: [0, 0], turb: 0.6 } };
    const run = (belt) => {
      const f = new F.Flight(def, 'thuong', 5);
      f.sim.setAutopilot(true);
      f.belt = belt;
      const c = S.makeControls();
      for (let i = 0; i < 40 * 30; i++) f.update(1 / 30, c);
      return f;
    };
    const on = run(true), off = run(false);
    assert.ok(off.injuries > 0 && on.injuries === 0);
    assert.ok(off.sat < on.sat - 10, `${off.sat} vs ${on.sat}`);
  });

  await test('sự cố: hỏng động cơ ở độ cao kịch bản, cấp cứu đổi đích sang sân gần nhất', () => {
    const f = new F.Flight(D.FLIGHTS[4], 'thuong');
    robotFly(f, 160);
    assert.ok(f.sim.engines[1].failed && f.emergency === 'engine');
    const g = new F.Flight(D.FLIGHTS[5], 'thuong');
    robotFly(g, 80);
    assert.strictEqual(g.emergency, 'medical');
    const near = T.nearestAirport(g.sim.pos[0], g.sim.pos[2], g.from.id);
    assert.ok(g.dest === near || Math.hypot(g.dest.x - g.sim.pos[0], g.dest.z - g.sim.pos[2]) < 60000);
  });

  await test('kết quả: hạ cánh nhầm sân bay là thất bại, sao và tiền được tính', () => {
    const f = new F.Flight(D.FLIGHTS[0], 'thuong');
    f._arrive('VNN');
    assert.ok(!f.result.ok && /nhầm/.test(f.result.reason));
    const g = new F.Flight(D.FLIGHTS[0], 'thuong');
    g.touch = { fpm: 150, grade: 'Rất êm' }; g.sat = 90; g.t = 10;
    g._arrive('VLC');
    assert.ok(g.result.ok && g.result.nStars === 3 && g.result.money.profit > 0);
  });

  const Y = await import('../public/cotruong/systems.js');
  await test('buồng lái lạnh: động cơ tắt, không có lực đẩy dù đẩy ga', () => {
    const f = new F.Flight(D.FLIGHTS[3], 'thuong');
    const y = new Y.Systems(f.sim, { cold: true, jet: true });
    assert.ok(!y.power && y.sw.park && y.nextStep.id === 'bat');
    const c = S.makeControls(); c.throttle = 1; c.brake = true;
    for (let i = 0; i < 90; i++) { y.update(1 / 30); f.update(1 / 30, c); }
    assert.ok(f.sim.engines.every((e) => e.n < 0.01) && f.sim.ias < 1);
  });
  await test('khởi động sai thứ tự thì động cơ chờ và báo lý do', () => {
    const f = new F.Flight(D.FLIGHTS[3], 'thuong');
    const y = new Y.Systems(f.sim, { cold: true, jet: true });
    y.toggle('master0');
    assert.strictEqual(y.eng[0].state, 'wait');
    assert.ok(/điện/.test(y.msgs.pop()[0]));
    y.toggle('bat1'); y.toggle('pump0');
    assert.ok(/khí nén/.test(y.startBlock(0)));
    assert.strictEqual(y.toggle('apuStart'), false, 'APU START cần APU MASTER trước');
  });
  await test('làm đủ danh sách kiểm tra thì 2 động cơ chạy, lịch bay chờ', () => {
    const f = new F.Flight(D.FLIGHTS[3], 'thuong');
    const y = new Y.Systems(f.sim, { cold: true, jet: true });
    const sched0 = f.sched;
    let t = 0;
    for (let i = 0; i < 400 && y.nextStep; i++) {
      y.autoStep();
      for (let k = 0; k < 15; k++) { y.update(1 / 30); if (!y.allRunning) f.holdClock(1 / 30); t += 1 / 30; }
    }
    assert.ok(!y.nextStep, 'còn bước ' + (y.nextStep && y.nextStep.id));
    assert.ok(y.allRunning && f.sim.engines.every((e) => !e.off));
    assert.ok(t > Y.SYS.apuStart + Y.SYS.engStart.jet, 'khởi động quá nhanh: ' + t);
    assert.ok(f.sched > sched0 + 20, 'lịch bay phải lùi theo thời gian khởi động');
    // Đẩy ga thì có lực đẩy
    const c = S.makeControls(); c.throttle = 1;
    for (let i = 0; i < 300; i++) { y.update(1 / 30); f.update(1 / 30, c); }
    assert.ok(f.sim.ias > 20, 'phải lăn được sau khi khởi động: ' + f.sim.ias);
  });
  await test('tắt ENG MASTER khi bay thì động cơ mất lực đẩy, bật lại được', () => {
    const f = new F.Flight(D.FLIGHTS[6], 'thuong');
    const y = new Y.Systems(f.sim, { cold: false, jet: true });
    y.toggle('master0');
    const c = S.makeControls(); c.throttle = 0.8;
    for (let i = 0; i < 30 * 20; i++) { y.update(1 / 30); f.update(1 / 30, c); }
    assert.ok(f.sim.engines[0].n < 0.05 && f.sim.engines[1].n > 0.5);
    y.toggle('master0');
    assert.strictEqual(y.eng[0].state, 'starting', 'bay nhanh thì khởi động lại bằng gió');
    for (let i = 0; i < 30 * 20; i++) { y.update(1 / 30); f.update(1 / 30, c); }
    assert.strictEqual(y.eng[0].state, 'run');
  });

  const E = await import('../public/cotruong/economy.js');
  const airline = (extra) => E.ensureAirline({ best: {}, done: {}, money: 0, flights: 0, ...extra });
  await test('bản lưu: phiên bản cũ bị coi là phải reset, bản mới có Cánh Bạc 72 và tiền ban đầu', () => {
    assert.ok(E.isOldSave({ money: 5, done: { 1: true } }));
    const n = E.newSave();
    assert.ok(!E.isOldSave(n) && !E.isOldSave(JSON.parse(JSON.stringify(n))));
    assert.deepStrictEqual(Object.keys(n.planes), ['prop']); assert.strictEqual(n.money, 500e6);
    assert.ok(!E.giveStartMoney(n) && n.money === 500e6, 'người mới không được cộng thêm lần nữa');
    const old = { ver: D.SAVE_VERSION, money: -100e6, done: { 1: true } };
    assert.ok(E.giveStartMoney(old) && !E.giveStartMoney(old));
    assert.ok(old.money === 400e6 && old.done[1], 'người đang chơi được cộng đúng một lần, giữ tiến trình');
  });
  await test('mua máy bay cần đủ sao, thiếu tiền thì ghi nợ, nợ quá 10 tỷ thì không mua được', () => {
    const price = D.PLANES.narrow.price, s = airline({ money: -D.ECONOMY.maxDebt - 1 });
    assert.ok(!E.buyPlane(s, 'narrow', 24), 'nợ quá 10 tỷ');
    const edge = airline({ money: -10e9 });
    assert.ok(E.buyPlane(edge, 'narrow', 24) && edge.money === -10e9 - price, 'nợ đúng 10 tỷ vẫn mua được');
    s.money = price;
    assert.ok(!E.buyPlane(s, 'narrow', D.LICENSE.narrow - 1), 'thiếu sao');
    assert.ok(E.buyPlane(s, 'narrow', D.LICENSE.narrow));
    assert.ok(s.money === 0 && s.sel === 'narrow' && !E.buyPlane(s, 'narrow', 24));
  });
  await test('điểm danh: mỗi ngày một lần, liên tiếp thì tăng, bỏ ngày thì về ngày 1', () => {
    const s = airline(), R = D.ECONOMY.daily;
    assert.strictEqual(E.claimDaily(s, 100), R[0]);
    assert.strictEqual(E.claimDaily(s, 100), 0, 'cùng ngày');
    assert.strictEqual(E.claimDaily(s, 99), 0, 'chỉnh lùi đồng hồ');
    for (let i = 1; i < 7; i++) assert.strictEqual(E.claimDaily(s, 100 + i), R[i]);
    assert.strictEqual(E.claimDaily(s, 107), R[0], 'hết 7 ngày quay lại');
    assert.strictEqual(E.claimDaily(s, 108), R[1]);
    assert.strictEqual(E.claimDaily(s, 110), R[0], 'bỏ một ngày');
    assert.strictEqual(s.money, R.reduce((a, b) => a + b) + 2 * R[0] + R[1]);
    assert.strictEqual(E.dayNumber(new Date(2026, 11, 25, 0, 1)) - E.dayNumber(new Date(2026, 11, 24, 23, 59)), 1);
  });
  await test('nâng cấp: giá tăng dần, tối đa 3 bậc, có tác dụng thật khi bay', () => {
    const s = airline({ money: 1e12 });
    let prev = 0;
    for (let i = 0; i < 3; i++) { const c = E.upgradeCost(s, 'prop', 'engine'); assert.ok(c > prev); prev = c; assert.ok(E.buyUpgrade(s, 'prop', 'engine')); }
    assert.ok(E.upgradeCost(s, 'prop', 'engine') === null && !E.buyUpgrade(s, 'prop', 'engine'));
    assert.ok(!E.buyUpgrade(airline(), 'prop', 'seat'), 'không có tiền');
    const def = { ...D.FLIGHTS[2], events: [] };
    // Quãng chạy đà và quãng phanh
    const roll = (up) => {
      const f = new F.Flight(def, 'thuong', 5, { plane: 'prop', up }), c = S.makeControls();
      c.throttle = 1; c.flaps = 1;
      while (f.sim.ias < 100) f.update(1 / 60, c);
      const go = f.t; c.throttle = 0; c.brake = true;
      while (f.sim.gs > 1) f.update(1 / 60, c);
      return { go, stop: f.t - go };
    };
    const a = roll({}), b = roll({ engine: 3, brake: 3 });
    assert.ok(b.go < a.go && b.stop < a.stop);
    // Ghế êm và radar
    const plain = new F.Flight(def, 'thuong', 5), good = new F.Flight(def, 'thuong', 5, { up: { seat: 3, radar: 3 } });
    const start = [plain.sat, good.sat];
    plain._scare(10); good._scare(10);
    assert.ok(good.sat > plain.sat && start[1] - good.sat < start[0] - plain.sat);
    assert.ok(plain.radarStorms().length < good.radarStorms().length, 'radar tốt phải thấy nhiều ổ giông hơn');
  });
  await test('sửa máy bay: rơi thì hư 100% và phải sửa, thiếu tiền thì ghi nợ', () => {
    const s = airline(), f = new F.Flight(D.FLIGHTS[0], 'thuong');
    f.sim._crash('Đâm vào địa hình'); f.update(1 / 60, S.makeControls());
    assert.ok(!f.result.ok && f.result.money.fuelBack === 0);
    E.settle(s, 'prop', f.result);
    assert.ok(s.planes.prop.damage === 100 && E.isGrounded(s, 'prop'));
    const before = s.money;
    assert.ok(E.repair(s, 'prop') && !E.isGrounded(s, 'prop'));
    assert.strictEqual(s.money, before - 100 * D.PLANES.prop.repairPct);
    assert.ok(s.money < 0 && !E.repair(s, 'prop'));
  });
  await test('đáp mạnh tốn tiền sửa hơn đáp êm, hư hại cũ không tính vào chuyến mới', () => {
    const land = (fpm) => {
      const f = new F.Flight(D.FLIGHTS[0], 'thuong', 5, { damage: 20 });
      f._simEvent({ type: 'touchdown', fpm }); f._arrive('VLC');
      return f.result;
    };
    assert.strictEqual(land(200).damage, 0); assert.ok(land(200).smooth);
    assert.ok(land(550).damage > 0);
  });
  await test('dầu: mua nhiều thì tốn tiền và nặng hơn, mua ít mà bay lâu thì cạn', () => {
    const def = D.FLIGHTS[3], xs = D.FUEL.options.map((o) => o.x);
    const fs = xs.map((x) => new F.Flight(def, 'thuong', 5, { plane: 'narrow', fuelX: x }));
    for (let i = 1; i < fs.length; i++) assert.ok(fs[i].sim.fuel0 > fs[i - 1].sim.fuel0 && fs[i].sim.mass > fs[i - 1].sim.mass && fs[i].sim.stallKt() > fs[i - 1].sim.stallKt());
    for (const d of Object.values(D.DIFFICULTY)) assert.ok(xs.includes(d.fuel), 'mức gợi ý phải có trong danh sách: ' + d.id);
    const profit = (f) => { f.touch = { fpm: 100 }; f.sat = 90; f._arrive('VDX'); return f.result.money.profit; };
    assert.ok(profit(fs[0]) > profit(fs[4]));
    const g = new F.Flight(D.FLIGHTS[6], 'thuong', 5, { plane: 'narrow', fuelX: xs[0] }), c = S.makeControls();
    c.gear = false; g.sim.setAutopilot(true); g.sim.ap.ias = 300; g.sim.ap.hdg = 0; g.sim.ap.alt = 3000;
    for (let i = 0; i < 400 * 30 && g.sim.fuel > 0 && !g.result; i++) g.update(1 / 30, c);
    assert.strictEqual(g.sim.fuel, 0);
  });
  await test('bỏ chuyến giữa đường mất tiền dầu, chưa rời đất thì không mất gì', () => {
    const f = new F.Flight(D.FLIGHTS[0], 'thuong');
    assert.strictEqual(f.abandon(), null);
    f.airborne = true;
    const r = f.abandon();
    assert.ok(!r.ok && r.money.profit < 0 && f.abandon() === null);
  });
  for (const plane of ['prop', 'narrow', 'wide']) {
    await test(`mọi chuyến đều bay được bằng ${D.PLANES[plane].name}`, () => {
      for (const def of D.FLIGHTS) {
        const f = new F.Flight(def, 'thuong', undefined, { plane });
        const r = robotFly(f);
        assert.ok(r && r.ok, `${def.code}: ${r ? r.reason : 'chưa xong'}`);
        assert.ok(r.money.profit > 0, def.code + ' phải có lời');
      }
    });
  }

  for (const def of D.FLIGHTS) {
    await test(`phi công tự động bay trọn ${def.code} ${def.name} (Thường)`, () => {
      const f = new F.Flight(def, 'thuong');
      const r = robotFly(f);
      assert.ok(r, 'chưa kết thúc sau thời gian giới hạn, ở ' + f.phase + ' cách đích ' + Math.round(f.distDest));
      assert.ok(r.ok, `${r.reason} (hài lòng ${r.sat}, chạm ${r.fpm})`);
    });
  }
  // ---------- 10 chuyến bay có thật ----------
  const R = await import('../public/cotruong/real.js');
  const I = await import('../public/cotruong/incidents.js');
  const { flyReal, makeRealPilot } = require('./cotruong-robot-real.js');
  const real = (id) => R.REAL_FLIGHTS.find((f) => f.id === id);
  await test('chuyến có thật: đủ 10, mã không trùng, có nguồn, máy bay và nơi đáp hợp lệ', () => {
    assert.strictEqual(R.REAL_FLIGHTS.length, 10);
    assert.strictEqual(new Set([...D.FLIGHTS, ...R.REAL_FLIGHTS].map((f) => f.id)).size, D.FLIGHTS.length + 10);
    for (const f of R.REAL_FLIGHTS) {
      assert.ok(R.REAL_PLANES[f.plane] && T.placeOf(f.from) && T.placeOf(f.to) && D.TIMES[f.time], f.code);
      assert.ok(f.real.src.length >= 2 && f.real.src.every(([, u]) => u.startsWith('https://')) && f.real.died <= f.real.onboard, f.code);
    }
    const g = T.groundAt(D.STRIPS.DE.x + 1000, D.STRIPS.DE.z);
    assert.ok(g.rwy && g.rwy.ap.grass && g.h === D.STRIPS.DE.elev);
    assert.ok(!T.groundAt(D.STRIPS.DE.x + 1000, D.STRIPS.DE.z + 60).water, 'quanh đê là đất');
  });
  for (const def of R.REAL_FLIGHTS) {
    await test(`${def.code} ${def.name}: bay được tới cuối ở mức Cơ Trưởng`, () => {
      const f = new F.Flight(def, 'ac'), s = f.sim;
      assert.ok(s.onGround && f.env.ground(s.pos[0], s.pos[2]).rwy.id === def.from && s.engines.every((e) => !e.failed) && s.hydraulic, 'bắt đầu trên đường băng, máy bay bình thường');
      let t0 = null, soonT = null, maxAlt = 0;
      const act = f.update.bind(f);
      f.update = (dt, c) => {
        act(dt, c);
        if (soonT == null && f.incident.soon) soonT = f.t;
        if (t0 == null) maxAlt = Math.max(maxAlt, f.aglFt);
        if (t0 == null && (f.emergency || s.engines.some((e) => e.failed))) t0 = f.t;
      };
      const r = flyReal(f, S.makeControls);
      assert.ok(maxAlt > 2500 && t0 > 60, `sự cố chỉ xảy ra sau khi cất cánh (${Math.round(t0)}s)`);
      assert.ok(soonT < t0 - 8, 'tua nhanh dừng trước khi có sự cố');
      assert.strictEqual(f.legsLeft, 0);
      assert.ok(r && r.ok, r ? r.reason : 'chưa xong');
      assert.ok(r.nStars >= 1 && r.money.profit > 0 && f.incident.stage > 0);
    });
  }
  await test('Helios 522: không đeo mặt nạ thì tổ lái bất tỉnh, thiếu oxy càng cao càng nhanh', () => {
    assert.ok(I.consciousTime(9000) === Infinity && I.consciousTime(20000) > I.consciousTime(30000) && I.consciousTime(45000) > 0);
    const f = new F.Flight(real(108), 'ac'), c = S.makeControls(); c.gear = false;
    const fly = makeRealPilot(f, c);
    for (let i = 0; i < 1500 * 30 && !f.result; i++) { if (!f.incident.stage) fly(1 / 30); f.update(1 / 30, c); }
    assert.ok(!f.result.ok && /thiếu oxy/.test(f.result.reason), f.result.reason);
  });
  await test('chuyến có thật: quay lại hạ cánh trước khi có sự cố thì không tính là hoàn thành', () => {
    const f = new F.Flight(real(102), 'ac'); f.airborne = true;
    f._arrive('VLC');
    assert.ok(!f.result.ok && f.result.nStars === 0);
  });
  await test('chuyến có thật: chuyển chặng giữ hư hại, cần lái khớp máy bay, giờ thật nhảy theo', () => {
    const f = new F.Flight(real(104), 'ac'), c = S.makeControls();
    f.sim.damage = 7; f.nextLeg(); f.update(1 / 60, c);
    assert.ok(f.leg === 1 && f.sim.damage === 7 && !c.gear && c.flaps === 0 && f.sim.ap.on && f.sim.engines.every((e) => !e.failed));
    assert.ok(Math.abs(f.realClock - 5.587) < 0.01 && f.sim.pos[1] > 11000);
  });
  await test('Boeing 747 khởi động lạnh: hai công tắc nổ đủ bốn động cơ', () => {
    const f = new F.Flight(real(105), 'ac'), y = new Y.Systems(f.sim, { cold: true, jet: true });
    for (let i = 0; i < 400 && y.nextStep; i++) { y.autoStep(); y.update(0.5); }
    assert.ok(y.allRunning && y.eng.length === 4 && f.sim.engines.every((e) => !e.off));
  });
  await test('chuyến có thật: chỉ báo tình trạng, không gợi ý cách xử lý; bảng thao tác giống nhau ở mọi chuyến', () => {
    const { ACTIONS } = I;
    assert.strictEqual(new Set(ACTIONS.map((a) => a.key)).size, ACTIONS.length);
    for (const def of R.REAL_FLIGHTS) {
      assert.ok(!def.real.tasks, def.code);
      const f = new F.Flight(def, 'ac'), seen = new Set(), up = f.update.bind(f);
      f.update = (dt, c) => { up(dt, c); if (f.incident.stage) for (const x of f.incident.status) seen.add(x); };
      flyReal(f, S.makeControls);
      assert.ok(seen.size > 0, def.code + ' có báo tình trạng');
      const texts = [...seen, ...f.msgs.filter((m) => m.kind !== 'info' || !/^Phím Z/.test(m.text)).map((m) => m.text)];
      for (const x of texts) assert.ok(!/<b>|[Bb]ấm |[Đđ]ạp |hãy |phải tắt|Q\/E|\(W\)/.test(x), `${def.code}: ${x}`);
    }
  });
  await test('thao tác sai vẫn có hậu quả thật: tắt động cơ đang tốt thì mất lực đẩy, nổ lại được', () => {
    const f = new F.Flight(real(110), 'ac'), c = S.makeControls();
    f.nextLeg(); f.update(1 / 60, c);
    f.act('offR'); for (let i = 0; i < 900; i++) f.update(1 / 60, c);
    assert.ok(f.sim.engines[1].n < 0.1 && f.sim.engines[0].n > 0.3);
    f.act('relight'); for (let i = 0; i < 900; i++) f.update(1 / 60, c);
    assert.ok(f.sim.engines[1].n > 0.3);
  });
  await test('Helios 522: chỉnh điều áp từ trước thì còi không kêu', () => {
    const f = new F.Flight(real(108), 'ac'); f.act('press');
    const r = flyReal(f, S.makeControls);
    assert.ok(r.ok && !f.msgs.some((m) => /CÒI/.test(m.text)), r.reason);
  });
  await test('đáp nước: êm và thu càng thì nổi, thả càng hoặc quá mạnh thì hỏng', () => {
    const drop = (gear, fpm) => {
      const a = new S.Airliner(R.REAL_PLANES.a320, env, { ditch: real(106).inc.ditch }), c = S.makeControls();
      a.reset({ pos: [0, 3, -9000], hdg: 0, ias: 135, onGround: false, gear, flaps: 2, fuel: 500 });
      a.gamma = -Math.asin(fpm / 196.85 / a.V); c.gear = gear; c.flaps = 2;
      for (let i = 0; i < 3000 && !a.stopped && !a.crashed; i++) a.step(1 / 60, c);
      return a;
    };
    const ok = drop(false, 250);
    assert.ok(ok.ditched && ok.stopped && !ok.crashed, ok.crashed);
    assert.match(drop(true, 250).crashed, /càng/); assert.match(drop(false, 1400).crashed, /quá mạnh/);
  });
  await test('Air Canada 143: bay trượt cạnh mất độ cao nhanh hơn mà không tăng tốc', () => {
    const sp = R.REAL_PLANES.b762, run = (yaw) => {
      const a = new S.Airliner(sp, env, { slip: 2, autoRudder: false }), c = S.makeControls();
      a.reset({ pos: [0, 2500, -20000], hdg: 0, ias: 230, onGround: false, gear: false, flaps: 0, fuel: 0 });
      c.gear = false; c.flaps = 0; c.yaw = yaw;
      for (let i = 0; i < 40 * 60; i++) { c.pitch = clamp((a.ias - 200) * 0.02 - a.gamma * 0.5 - 0.06, -0.3, 0.3); a.step(1 / 60, c); }
      return a;
    };
    const plain = run(0), slip = run(1);
    assert.ok(slip.pos[1] + slip.V ** 2 / 19.62 < plain.pos[1] + plain.V ** 2 / 19.62 - 100);
  });
  await test('chuyến có thật không làm hư máy bay của hãng, phụ cấp chỉ trả cho sao mới', () => {
    const s = airline(), f = new F.Flight(real(101), 'ac');
    f.sim._crash('Rơi xuống biển'); f.update(1 / 60, S.makeControls());
    assert.strictEqual(E.settleReal(s, f.result), 0);
    assert.ok(s.money === 0 && s.planes.prop.damage === 0);
    const pay = (n) => ({ nStars: n, money: { profit: n * R.REAL_RULES.starPay } });
    assert.strictEqual(E.settleReal(s, pay(2), 0), 2 * R.REAL_RULES.starPay);
    assert.strictEqual(E.settleReal(s, pay(3), 2), R.REAL_RULES.starPay);
    assert.strictEqual(E.settleReal(s, pay(3), 3), 0);
  });
  console.log('Cơ Trưởng: tất cả đều qua.');
})().catch((e) => { console.error(e); process.exit(1); });
