// Kiểm thử Bẻ Cua: dựng 4 con đèo, giới hạn bám lốp, va chạm lề, người lái tự động chạy hết mọi đèo với mọi xe.
const assert = require('assert');

function test(name, fn) {
  return Promise.resolve(fn()).then(() => console.log('  ✓ ' + name));
}

(async () => {
  const D = await import('../public/bachcua/data.js');
  const T = await import('../public/bachcua/track.js');
  const P = await import('../public/bachcua/physics.js');
  const DEG = Math.PI / 180;
  const tracks = Object.fromEntries(D.TRACKS.map((s) => [s.id, T.buildTrack(s)]));
  console.log('Bẻ Cua');

  await test('đủ 4 con đèo, mỗi đèo dài 2–4 km và có ít nhất 10 khúc cua', () => {
    assert.strictEqual(D.TRACKS.length, 4);
    for (const t of Object.values(tracks)) {
      assert.ok(t.length > 2000 && t.length < 4000, t.spec.id + ' dài ' + t.length);
      assert.ok(t.corners.length >= 10, t.spec.id + ' có ' + t.corners.length + ' cua');
    }
  });

  await test('Đèo Chín Khúc có đúng 9 cua tay áo', () => {
    assert.strictEqual(tracks.chinkhuc.corners.filter((c) => c.kind === 'Cua tay áo').length, 9);
  });

  await test('đường không tự cắt hay đè lên nhau', () => {
    for (const t of Object.values(tracks)) {
      const lim = 2 * (t.half + t.shoulder) + 4;
      for (let i = 0; i < t.n; i += 2) for (let j = i + 40; j < t.n; j += 2) {
        const d = Math.hypot(t.xs[i] - t.xs[j], t.zs[i] - t.zs[j]);
        assert.ok(d >= lim, `${t.spec.id}: đoạn ${i * 2} m và ${j * 2} m chỉ cách ${d.toFixed(1)} m`);
      }
    }
  });

  await test('độ dốc mặt đường không vượt giới hạn, mặt đất sát đường bằng mặt đường', () => {
    for (const t of Object.values(tracks)) {
      const gmax = (t.spec.maxGrade || 0.09) + 0.005;
      for (let s = 4; s < t.length - 4; s += 10) {
        assert.ok(Math.abs(t.gradeAt(s)) <= gmax, `${t.spec.id} dốc ${t.gradeAt(s).toFixed(3)} ở ${s} m`);
        const p = t.pointAt(s, 2);
        assert.ok(Math.abs(t.groundAt(p.x, p.z) - p.y) < 0.3, `${t.spec.id}: mặt đất lệch mặt đường ở ${s} m`);
      }
    }
  });

  await test('chiếu vị trí lên đường trả đúng quãng đường và độ lệch ngang', () => {
    const t = tracks.may;
    for (const s of [100, 777, 1500, 2400]) {
      const p = t.pointAt(s, 2.5);
      const pr = t.project(p.x, p.z);
      assert.ok(Math.abs(pr.s - s) < 0.5 && Math.abs(pr.lat - 2.5) < 0.2, `s ${pr.s} lat ${pr.lat}`);
    }
  });

  await test('nghiêng trong giới hạn bám thì không trượt, nghiêng quá thì trượt bánh rồi ngã', () => {
    const spec = D.BIKES[1];
    const ok = new P.Bike(spec, tracks.may); ok.place(10, 15);
    const safe = ok.safeLean();
    assert.ok(Math.abs(safe - Math.atan(spec.grip)) < 0.01, 'góc an toàn = atan(μ)');
    for (let i = 0; i < 30; i++) { ok.step(1 / 60, { throttle: 0, brake: 0, leanT: safe * 0.9 }); assert.ok(ok.usage <= 1); }
    const bad = new P.Bike(spec, tracks.may); bad.place(10, 15);
    let crash = null;
    for (let i = 0; i < 120 && !crash; i++) {
      for (const e of bad.step(1 / 60, { throttle: 0, brake: 0, leanT: spec.maxLean * DEG })) if (e.type === 'crash') crash = e.reason;
    }
    assert.strictEqual(crash, 'Trượt bánh, ngã xe');
  });

  await test('phanh gấp làm giảm góc nghiêng an toàn (vòng tròn ma sát)', () => {
    const b = new P.Bike(D.BIKES[2], tracks.may); b.place(10, 30);
    const free = b.safeLean();
    b.step(1 / 60, { throttle: 0, brake: 1, leanT: 0 });
    assert.ok(b.safeLean() < free - 10 * DEG, `${(b.safeLean() / DEG).toFixed(1)}° so với ${(free / DEG).toFixed(1)}°`);
  });

  await test('đường ướt bám kém hơn đường khô', () => {
    const dry = new P.Bike(D.BIKES[0], tracks.may), wet = new P.Bike(D.BIKES[0], tracks.suong);
    assert.ok(wet.safeLean() < dry.safeLean() - 5 * DEG);
  });

  await test('vặn ga thẳng vào cua tay áo không nghiêng thì đâm lan can hoặc vách núi', () => {
    const t = tracks.chinkhuc, c = t.corners.find((x) => x.kind === 'Cua tay áo');
    const b = new P.Bike(D.BIKES[2], t); b.place(c.start - 120, 25);
    let crash = null;
    for (let i = 0; i < 60 * 20 && !crash; i++) for (const e of b.step(1 / 60, { throttle: 1, brake: 0, leanT: 0 })) if (e.type === 'crash') crash = e.reason;
    assert.ok(/Đâm|Lao/.test(crash || ''), 'lý do: ' + crash);
    assert.strictEqual(b.stats.crashes, 1);
  });

  await test('sau khi ngã thì dựng xe lại trên đường', () => {
    const b = new P.Bike(D.BIKES[1], tracks.may); b.place(400, 20);
    b.state = 'crash'; b.crashT = 0;
    let resp = false;
    for (let i = 0; i < 60 * 4 && !resp; i++) for (const e of b.step(1 / 60, P.makeInput())) if (e.type === 'respawn') resp = true;
    assert.ok(resp && b.state === 'ride' && Math.abs(b.lat) < 0.01);
  });

  await test('người lái tự động chạy hết 4 đèo với cả 3 xe, không ngã, qua cua nào cũng sạch', () => {
    for (const t of Object.values(tracks)) for (const spec of D.BIKES) {
      const b = new P.Bike(spec, t), inp = P.makeInput();
      for (let i = 0; i < 60 * 600 && !b.finished; i++) { P.robotInput(b, inp, 0.9); b.step(1 / 60, inp); }
      const tag = `${t.spec.id}/${spec.id}`;
      assert.ok(b.finished, tag + ' không về đích');
      assert.strictEqual(b.stats.crashes, 0, tag + ' bị ngã');
      assert.strictEqual(b.stats.clean, t.corners.length, tag + ' có cua không sạch');
      assert.ok(b.stats.score > 10000, tag + ' điểm ' + b.stats.score);
      assert.ok(b.time > 60 && b.time < 240, tag + ' thời gian ' + b.time.toFixed(1));
    }
  });

  await test('chơi bằng bàn phím (phím bật/tắt, phản xạ 0,1 giây) vẫn qua được các đèo khô', () => {
    // giống readInput trong main.js: giữ phím đổ thêm, bấm ngược dựng nhanh, thả phím giữ gần nguyên góc
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    for (const id of ['may', 'chinkhuc', 'bien']) for (const spec of D.BIKES.slice(0, 2)) {
      const b = new P.Bike(spec, tracks[id]), want = P.makeInput(), inp = P.makeInput();
      let kb = 0, dir = 0, gas = 0, brk = 0;
      for (let i = 0; i < 60 * 600 && !b.finished; i++) {
        P.robotInput(b, want, 0.85);
        if (i % 6 === 0) {
          const cur = kb * b.safeLean() * 0.97;
          dir = want.leanT > cur + 0.05 ? 1 : want.leanT < cur - 0.05 ? -1 : 0;
          gas = want.throttle > 0.3 ? 1 : 0; brk = want.brake > 0.3 ? 1 : 0;
        }
        if (dir) kb = clamp(kb + dir / 60 * (dir * kb < 0 ? 4.5 : 3.0), -1, 1);
        else kb -= Math.sign(kb) * Math.min(Math.abs(kb), 0.4 / 60);
        inp.leanT = kb * b.safeLean() * 0.97; inp.throttle = gas; inp.brake = brk;
        b.step(1 / 60, inp);
      }
      assert.ok(b.finished && b.stats.crashes === 0, `${id}/${spec.id}: ngã ${b.stats.crashes} lần`);
    }
  });

  await test('xe mạnh hơn về đích nhanh hơn', () => {
    const t = tracks.bien, times = D.BIKES.map((spec) => {
      const b = new P.Bike(spec, t), inp = P.makeInput();
      for (let i = 0; i < 60 * 600 && !b.finished; i++) { P.robotInput(b, inp, 0.9); b.step(1 / 60, inp); }
      return b.time;
    });
    assert.ok(times[0] > times[1] && times[1] > times[2], times.map((x) => x.toFixed(1)).join(' > '));
  });

  console.log('Bẻ Cua: tất cả kiểm thử đều qua');
})().catch((e) => { console.error(e); process.exit(1); });
