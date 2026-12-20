// Chép game Patrol (public/patrol.html) vào www để Capacitor đóng gói vào app iOS.
// Phông chữ cũng được chép vào app để chạy được khi không có mạng (bản web lấy từ Google Fonts).
// Không mạng thì vẫn bay với máy bay tập; có mạng thì app vào phòng chơi trên server Render.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', '..');
const nm = path.join(__dirname, 'node_modules', '@fontsource');
const dst = path.join(__dirname, 'www');
fs.rmSync(dst, { recursive: true, force: true });
const fontDir = path.join(dst, 'fonts');
fs.mkdirSync(fontDir, { recursive: true });

// Chỉ các cỡ và bộ chữ game dùng
const FONTS = [
  ['press-start-2p', 'Press Start 2P', [400], ['latin', 'latin-ext']],
  ['jetbrains-mono', 'JetBrains Mono', [400, 700], ['latin', 'latin-ext', 'vietnamese']],
];
let css = '';
for (const [pkg, name, weights, subsets] of FONTS) {
  for (const w of weights) {
    const srcCss = fs.readFileSync(path.join(nm, pkg, `${w}.css`), 'utf8');
    for (const s of subsets) {
      const file = `${pkg}-${s}-${w}-normal.woff2`;
      const block = srcCss.split('@font-face').find((b) => b.includes(file));
      const range = block && /unicode-range:\s*([^;]+);/.exec(block);
      fs.copyFileSync(path.join(nm, pkg, 'files', file), path.join(fontDir, file));
      css += `@font-face{font-family:'${name}';font-style:normal;font-display:swap;font-weight:${w};` +
        `src:url(./${file}) format('woff2');${range ? `unicode-range:${range[1]};` : ''}}\n`;
    }
  }
}
fs.writeFileSync(path.join(fontDir, 'fonts.css'), css);

let html = fs.readFileSync(path.join(root, 'public', 'patrol.html'), 'utf8');
html = html.replace(/<link rel="preconnect"[^>]*>\n?/g, '');
html = html.replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, '<link href="fonts/fonts.css" rel="stylesheet">');
if (/fonts\.g(oogleapis|static)\.com/.test(html)) throw new Error('patrol.html đổi cách nạp phông chữ, sửa copy-web.js');
fs.writeFileSync(path.join(dst, 'index.html'), html);
console.log('Đã chép Patrol vào www/ (game + phông chữ).');
