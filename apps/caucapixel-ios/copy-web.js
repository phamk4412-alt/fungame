// Chép giao diện game từ public/caucapixel vào www để Capacitor đóng gói vào app iOS.
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', '..', 'public', 'caucapixel');
const dst = path.join(__dirname, 'www');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
console.log('Đã chép', fs.readdirSync(dst).length, 'tệp vào www/');
