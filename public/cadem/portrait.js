// ĐÈN KHUYA — chân dung 2D cho khung thoại, ảnh polaroid và màn hình gọi video.
const D = window.CADEM_DATA;

const HAIR = { hai: 'short', bay: 'bald', vy: 'pony', ba: 'bun', man: 'hood', child: 'short', na: 'bob', khoa: 'short', sv: 'messy', taxi: 'cap', pin: 'hood', nurse: 'bob', voice: 'none' };

/**
 * Vẽ chân dung nhân vật `who` vào ô vuông (x, y, s).
 * mood: 'normal' | 'smile' | 'sad' | 'black' | 'blank' | 'pale' | 'hollow'
 */
export function drawPortrait(g, who, x, y, s, mood = 'normal', bg = true) {
  const c = D.characters[who] || D.characters.voice;
  const hs = HAIR[who] || 'short';
  g.save();
  g.translate(x, y); g.scale(s / 200, s / 200);
  if (bg) {
    const gr = g.createLinearGradient(0, 0, 0, 200);
    gr.addColorStop(0, who === 'voice' || who === 'man' ? '#0b0b0e' : '#24303a'); gr.addColorStop(1, '#0c1014');
    g.fillStyle = gr; g.fillRect(0, 0, 200, 200);
  }
  if (who === 'voice') {
    g.fillStyle = '#000'; g.beginPath(); g.ellipse(100, 120, 60, 85, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.ellipse(80, 105, 5, 2, 0, 0, 7); g.ellipse(120, 105, 5, 2, 0, 0, 7); g.fill();
    g.restore(); return;
  }
  // vai áo
  g.fillStyle = c.shirt; g.beginPath(); g.ellipse(100, 215, 88, 62, 0, PI2(1), 0, true); g.fill();
  g.beginPath(); g.moveTo(14, 200); g.quadraticCurveTo(30, 150, 100, 145); g.quadraticCurveTo(170, 150, 186, 200); g.fill();
  if (who === 'vy' || who === 'khoa') { g.fillStyle = '#e9efe9'; g.fillRect(70, 160, 60, 40); g.fillStyle = '#f2c230'; g.fillRect(112, 168, 14, 6); }
  // cổ
  g.fillStyle = c.skin; g.fillRect(86, 120, 28, 32);
  // tóc phía sau
  g.fillStyle = c.hair;
  if (hs === 'bob' || hs === 'pony') { g.beginPath(); g.ellipse(100, 92, 56, 62, 0, 0, 7); g.fill(); }
  if (hs === 'hood') { g.fillStyle = c.shirt; g.beginPath(); g.ellipse(100, 92, 64, 74, 0, 0, 7); g.fill(); }
  // mặt
  const skin = mood === 'pale' ? '#b9bbb5' : c.skin;
  g.fillStyle = skin; g.beginPath(); g.ellipse(100, 92, 44, 52, 0, 0, 7); g.fill();
  if (mood === 'blank' || who === 'man') {
    const gr = g.createRadialGradient(100, 96, 4, 100, 96, 50); gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0.85)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(100, 92, 44, 52, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.ellipse(100, 116, 16, 2.5, 0, 0, Math.PI); g.fill();
  } else {
    const black = mood === 'black' || mood === 'hollow';
    for (const sx of [-1, 1]) {
      const ex = 100 + sx * 17;
      g.fillStyle = black ? '#000' : '#fff'; g.beginPath(); g.ellipse(ex, 90, mood === 'hollow' ? 9 : 8, mood === 'hollow' ? 11 : 5.5, 0, 0, 7); g.fill();
      if (!black) { g.fillStyle = '#1b1210'; g.beginPath(); g.arc(ex, 90, 4.2, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(ex + 1, 87, 2, 2); }
      g.strokeStyle = /e9e6e0|d8d4cc/.test(c.hair) ? '#9a9a9a' : '#2a1d16'; g.lineWidth = 3.4;
      g.beginPath(); g.moveTo(ex - 9, 78 + (mood === 'sad' ? sx * 3 : 0)); g.lineTo(ex + 9, 78 - (mood === 'sad' ? sx * 3 : 0)); g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,0.15)'; g.beginPath(); g.ellipse(100, 102, 4, 6, 0, 0, 7); g.fill();
    g.strokeStyle = '#7a3b33'; g.lineWidth = 3; g.beginPath();
    if (mood === 'smile') g.arc(100, 110, 11, 0.15 * Math.PI, 0.85 * Math.PI);
    else if (mood === 'sad') g.arc(100, 126, 9, 1.2 * Math.PI, 1.8 * Math.PI);
    else { g.moveTo(91, 117); g.lineTo(109, 117); }
    g.stroke();
    g.fillStyle = 'rgba(210,90,80,0.14)'; g.beginPath(); g.arc(75, 106, 8, 0, 7); g.arc(125, 106, 8, 0, 7); g.fill();
    if (who === 'bay') { g.strokeStyle = '#222'; g.lineWidth = 2.5; g.beginPath(); g.arc(83, 90, 11, 0, 7); g.moveTo(128, 90); g.arc(117, 90, 11, 0, 7); g.moveTo(94, 90); g.lineTo(106, 90); g.stroke(); }
  }
  // tóc phía trước
  g.fillStyle = c.hair;
  if (hs === 'short' || hs === 'messy' || hs === 'pony' || hs === 'bob' || hs === 'bun') {
    g.beginPath(); g.ellipse(100, 62, 47, 30, 0, Math.PI, 0); g.fill();
    g.beginPath(); g.moveTo(54, 66); g.quadraticCurveTo(80, 52, 112, 70); g.quadraticCurveTo(130, 58, 147, 70); g.lineTo(147, 52); g.lineTo(54, 52); g.fill();
  }
  if (hs === 'messy') for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(58 + i * 13, 44); g.lineTo(64 + i * 13, 26 + (i % 2) * 8); g.lineTo(70 + i * 13, 46); g.fill(); }
  if (hs === 'bun') { g.beginPath(); g.arc(100, 30, 18, 0, 7); g.fill(); }
  if (hs === 'bald') { g.beginPath(); g.ellipse(58, 78, 8, 18, 0, 0, 7); g.ellipse(142, 78, 8, 18, 0, 0, 7); g.fill(); }
  if (hs === 'cap') { g.fillStyle = '#1f5c2f'; g.beginPath(); g.ellipse(100, 58, 48, 26, 0, Math.PI, 0); g.fill(); g.fillRect(96, 54, 70, 9); }
  if (hs === 'hood') { g.fillStyle = c.shirt; g.beginPath(); g.ellipse(100, 50, 52, 26, 0, Math.PI, 0); g.fill(); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(60, 40, 6, 30); }
  g.restore();
}
function PI2(k) { return Math.PI * k; }
