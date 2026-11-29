// Scan de codes-barres : BarcodeDetector natif (Android) sinon ZXing (iPhone, etc.)
import { $ } from './util.js';

let zxingLoading = null;
function loadZXing() {
  if (window.ZXing) return Promise.resolve();
  zxingLoading ??= new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = './js/vendor/zxing.min.js';
    s.onload = ok; s.onerror = ko;
    document.head.appendChild(s);
  });
  return zxingLoading;
}

export function eanValide(code) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const d = code.split('').map(Number);
  const check = d.pop();
  const sum = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

export function scanner() {
  return new Promise(async (resolve) => {
    const ov = $('#scan');
    const video = $('#scan-video');
    const msg = $('#scan-msg');
    let stream = null, timer = null, reader = null, done = false;
    ov.hidden = false;
    msg.textContent = 'Vise le code-barres';

    const finish = (code) => {
      if (done) return; done = true;
      clearInterval(timer);
      try { reader?.reset(); } catch { /* rien */ }
      stream?.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
      ov.hidden = true;
      $('#scan-close').onclick = $('#scan-manual').onclick = $('#scan-torch').onclick = null;
      resolve(code);
    };

    $('#scan-close').onclick = () => finish(null);
    $('#scan-manual').onclick = () => {
      const f = $('#scan-form');
      f.hidden = false;
      const inp = $('#scan-input');
      inp.value = ''; inp.focus();
      f.onsubmit = (e) => {
        e.preventDefault();
        const c = inp.value.replace(/\D/g, '');
        f.hidden = true;
        if (c) finish(c);
      };
    };

    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch (e) {
      msg.textContent = 'Caméra indisponible : saisis le code à la main.';
      $('#scan-manual').click();
      return;
    }
    if (done) { stream.getTracks().forEach((t) => t.stop()); return; }
    video.srcObject = stream;
    await video.play().catch(() => {});

    const track = stream.getVideoTracks()[0];
    const caps = track.getCapabilities?.() || {};
    const torchBtn = $('#scan-torch');
    torchBtn.hidden = !caps.torch;
    let torch = false;
    torchBtn.onclick = () => { torch = !torch; track.applyConstraints({ advanced: [{ torch }] }).catch(() => {}); torchBtn.classList.toggle('on', torch); };

    let dernier = null;
    const trouve = (code) => {
      if (!eanValide(code)) return;
      // ZXing : on exige deux lectures identiques pour éviter les erreurs
      if (reader && dernier !== code) { dernier = code; return; }
      finish(code);
    };

    if ('BarcodeDetector' in window) {
      try {
        const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
        timer = setInterval(async () => {
          if (done || video.readyState < 2) return;
          try {
            const r = await det.detect(video);
            if (r[0]) trouve(r[0].rawValue);
          } catch { /* image pas prête */ }
        }, 120);
        return;
      } catch { /* on passe à ZXing */ }
    }
    try {
      await loadZXing();
      const Z = window.ZXing;
      const hints = new Map([[Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E]]]);
      reader = new Z.BrowserMultiFormatReader(hints, 150);
      reader.decodeFromStream(stream, video, (res) => { if (res) trouve(res.getText()); });
    } catch (e) {
      msg.textContent = 'Lecteur indisponible : saisis le code à la main.';
    }
  });
}
