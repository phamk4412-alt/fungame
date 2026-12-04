// Xuất phim của Đèn Khuya thành MP4 (1920×1080, 30 khung/giây, có nhạc và hiệu ứng âm thanh).
// Cần: Playwright (chromium), ffmpeg, và server tĩnh đang phục vụ thư mục public/ (ES module không chạy qua file://).
//   npx http-server public -p 8791 &
//   node tools/cadem-video.js intro ra.mp4 [--fps 30] [--base http://localhost:8791] [--frames 3,20]
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const id = args[0] || 'intro';
const out = path.resolve(args.find((a) => a.endsWith('.mp4')) || `den-khuya-${id}.mp4`);
const fps = Number(opt('--fps', 30));
const base = opt('--base', 'http://localhost:8791');
const frames = opt('--frames', null);

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await pg.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await pg.goto(`${base}/cadem/film.html?f=${id}&rec`);
  await pg.waitForFunction(() => window.__film);
  const dur = await pg.evaluate(() => window.__film.duration);
  if (frames) {
    for (const s of frames.split(',').map(Number)) {
      await pg.evaluate((x) => window.__film.seek(x), s);
      const f = out.replace(/\.mp4$/, `-${String(s).replace('.', '_')}s.png`);
      await pg.screenshot({ path: f }); console.log(f);
    }
    await browser.close(); return;
  }
  const wav = out.replace(/\.mp4$/, '.wav');
  fs.writeFileSync(wav, Buffer.from(await pg.evaluate(() => window.__film.renderAudio()), 'base64'));
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-i', wav,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', out],
  { stdio: ['pipe', 'inherit', 'inherit'] });
  const total = Math.round(dur * fps);
  for (let i = 0; i < total; i++) {
    await pg.evaluate((x) => window.__film.seek(x), i / fps);
    const jpg = await pg.screenshot({ type: 'jpeg', quality: 90 });
    if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % (fps * 2) === 0) process.stdout.write(`\r${id} ${Math.round((i / total) * 100)}%`);
  }
  ff.stdin.end();
  await new Promise((r, j) => ff.on('close', (c) => (c ? j(new Error('ffmpeg lỗi ' + c)) : r())));
  fs.unlinkSync(wav);
  await browser.close();
  console.log('\nĐã ghi', out);
})().catch((e) => { console.error(e); process.exit(1); });
