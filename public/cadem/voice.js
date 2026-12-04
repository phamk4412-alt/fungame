// ĐÈN KHUYA — giọng đọc tiếng Việt bằng Web Speech (giọng có sẵn của máy).
// Không có giọng tiếng Việt thì chỉ hiện phụ đề kèm tiếng "lách cách" (không đọc tiếng Việt bằng giọng Anh).
const D = window.CADEM_DATA;
let viVoice = null, ready = false;
const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;

function pick() {
  if (!synth) return;
  const vs = synth.getVoices();
  const vi = vs.filter((v) => /^vi/i.test(v.lang));
  viVoice = vi.find((v) => /google|natural|online|hoai|nam/i.test(v.name)) || vi[0] || null;
  ready = true;
}
if (synth) { pick(); synth.onvoiceschanged = pick; }

export const Voice = {
  enabled: true,
  get available() { return !!viVoice; },
  get name() { return viVoice ? viVoice.name : ''; },
  /** Đọc một câu theo giọng nhân vật. Trả Promise xong khi đọc hết (hoặc ngay nếu không đọc được). */
  say(who, text) {
    return new Promise((res) => {
      const c = D.characters[who];
      if (!this.enabled || !synth || !viVoice || !c || !c.voice) return res(false);
      const clean = text.replace(/^\(.*?\)\s*/, '').replace(/[()"“”…]/g, ' ').trim();
      if (!clean) return res(false);
      synth.cancel();
      const u = new SpeechSynthesisUtterance(clean);
      u.voice = viVoice; u.lang = viVoice.lang;
      u.pitch = c.voice.pitch; u.rate = c.voice.rate; u.volume = 1;
      let done = false;
      const fin = () => { if (!done) { done = true; res(true); } };
      u.onend = fin; u.onerror = fin;
      setTimeout(fin, 1500 + clean.length * 110);
      synth.speak(u);
    });
  },
  stop() { if (synth) synth.cancel(); },
  get ready() { return ready; },
};
