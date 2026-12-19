// Tạo icon app (180, 192, 512 px) cho Câu Cá Pixel từ chính hình cá pixel trong game.
// Chạy khi server đang mở: node tools/caucapixel/make-icons.js [http://localhost:3000]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const base = process.argv[2] || 'http://localhost:3000';
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(base + '/caucapixel/');
  const urls = await page.evaluate(async () => {
    const { fishCanvas } = await import('/caucapixel/sprites.js');
    const cat = await (await fetch('/api/caucapixel/catalog')).json();
    const out = {};
    for (const size of [180, 192, 512]) {
      const n = 48; // lưới pixel của icon
      const s = document.createElement('canvas');
      s.width = n;
      s.height = n;
      const c = s.getContext('2d');
      const sky = ['#1a1450', '#3a2a7a', '#8a3a8a', '#e0605a', '#ffa66e'];
      for (let i = 0; i < 5; i++) {
        c.fillStyle = sky[i];
        c.fillRect(0, i * 5, n, 5);
      }
      c.fillStyle = '#ffe08a';
      c.fillRect(30, 14, 10, 6);
      c.fillRect(31, 13, 8, 1);
      c.fillStyle = '#16356a';
      c.fillRect(0, 25, n, n - 25);
      c.fillStyle = '#1f4a88';
      for (let y = 27; y < n; y += 4) c.fillRect((y * 7) % 20, y, 10, 1);
      c.fillStyle = '#ffd88a';
      for (let y = 26; y < 40; y += 2) c.fillRect(32 + (y % 3), y, 5, 1);
      c.save();
      c.translate(24, 26);
      c.rotate(-0.5);
      c.drawImage(fishCanvas(cat.fish.chepvang.sp, 1), -18, -10);
      c.restore();
      c.fillStyle = 'rgba(255,255,255,0.8)';
      for (const [x, y] of [[8, 36], [12, 33], [36, 30], [40, 34], [10, 40]]) c.fillRect(x, y, 1, 1);
      const cv = document.createElement('canvas');
      cv.width = size;
      cv.height = size;
      const g = cv.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(s, 0, 0, size, size);
      out[size] = cv.toDataURL('image/png');
    }
    return out;
  });
  for (const [size, url] of Object.entries(urls)) {
    const file = path.join(__dirname, '..', '..', 'public', 'caucapixel', `icon-${size}.png`);
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log('Đã ghi', file);
  }
  await browser.close();
})();
