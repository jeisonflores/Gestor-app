/* Gestor · escáner de códigos de barras con la cámara (caja e inventario).
   Usa el lector del propio navegador cuando existe (Chrome y la app de Android) y, si no (Safari del iPhone),
   el lector ZXing en WebAssembly que viene dentro de la app (vendor/barcode.js + vendor/zxing_reader.wasm),
   así funciona sin internet y sin depender de otro servidor.
   API: GxEscaner.disponible() · GxEscaner.montar(caja, { alLeer }) → { parar } · GxEscaner.abrir({ titulo }) → Promise<código|null> */
(function () {
  'use strict';
  var FORMATOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'code_93', 'codabar', 'itf', 'qr_code'];
  var detectorP = null;

  function wasmUrl() {
    return new URL('./vendor/zxing_reader.wasm', location.href).href;
  }
  function detector() {
    if (detectorP) return detectorP;
    detectorP = (async function () {
      var nativo = window.BarcodeDetector;
      if (nativo && typeof nativo.getSupportedFormats === 'function') {
        try {
          var sop = await nativo.getSupportedFormats();
          var f = FORMATOS.filter(function (x) { return sop.indexOf(x) >= 0; });
          if (f.indexOf('ean_13') >= 0 && f.indexOf('code_128') >= 0) return new nativo({ formats: f });
        } catch (e) { /* sigue con ZXing */ }
      }
      var api = window.BarcodeDetectionAPI;
      if (!api || !api.BarcodeDetector) throw new Error('SIN_LECTOR');
      api.prepareZXingModule({
        overrides: { locateFile: function (p, pre) { return /\.wasm$/.test(p) ? wasmUrl() : pre + p; } },
      });
      return new api.BarcodeDetector({ formats: FORMATOS });
    })();
    detectorP.catch(function () { detectorP = null; });
    return detectorP;
  }

  // un "bip" corto y una vibración: el cajero sabe que leyó sin mirar la pantalla
  var audio = null;
  function bip(bien) {
    try {
      if (navigator.vibrate) navigator.vibrate(bien ? 40 : [60, 60, 60]);
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      audio = audio || new C();
      if (audio.state === 'suspended') audio.resume();
      var o = audio.createOscillator(), g = audio.createGain();
      o.type = 'square';
      o.frequency.value = bien ? 1760 : 330;
      g.gain.value = 0.06;
      o.connect(g); g.connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + (bien ? 0.08 : 0.25));
    } catch (e) { /* sin sonido */ }
  }

  function disponible() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.isSecureContext !== false);
  }

  function mensajeError(e) {
    var n = (e && e.name) || '', m = String((e && e.message) || '');
    if (n === 'NotAllowedError' || n === 'SecurityError') {
      return /iPhone|iPad/.test(navigator.userAgent)
        ? 'No hay permiso para usar la cámara. En el iPhone: Ajustes → Gestor (o Safari) → Cámara → Permitir.'
        : 'No hay permiso para usar la cámara. Toca el candado o Ajustes de la app → Permisos → Cámara → Permitir.';
    }
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'Este equipo no tiene cámara disponible.';
    if (n === 'NotReadableError') return 'Otra app está usando la cámara. Ciérrala y vuelve a intentar.';
    if (m === 'SIN_LECTOR') return 'Este equipo no puede leer códigos con la cámara. Escribe el código o usa una pistola lectora.';
    return 'No se pudo abrir la cámara. Escribe el código a mano.';
  }

  function css() {
    if (document.getElementById('gx-esc-css')) return;
    var st = document.createElement('style');
    st.id = 'gx-esc-css';
    st.textContent =
      '.gxe{position:relative;overflow:hidden;border-radius:18px;background:#0F172A;min-height:180px;aspect-ratio:16/9;max-height:42vh;width:100%;' +
      'box-shadow:0 10px 30px rgba(31,79,216,.18),inset 0 0 0 1px rgba(255,255,255,.08)}' +
      '.gxe video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}' +
      '.gxe .gxe-guia{position:absolute;left:12%;right:12%;top:28%;bottom:28%;border:3px solid rgba(255,255,255,.9);border-radius:14px;' +
      'box-shadow:0 0 0 999px rgba(15,23,42,.35)}' +
      '.gxe .gxe-laser{position:absolute;left:4%;right:4%;top:50%;height:2px;background:#0E7C61;box-shadow:0 0 12px 2px #10b981;animation:gxeL 1.6s ease-in-out infinite}' +
      '@keyframes gxeL{0%,100%{transform:translateY(-34px)}50%{transform:translateY(34px)}}' +
      '.gxe.ok .gxe-guia{border-color:#10b981}' +
      '.gxe .gxe-msg{position:absolute;left:10px;right:10px;bottom:10px;margin:0;padding:8px 12px;border-radius:12px;background:rgba(255,255,255,.94);' +
      'color:#0F172A;font:600 14px/1.3 Inter,system-ui,sans-serif;text-align:center}' +
      '.gxe .gxe-msg:empty{display:none}' +
      '.gxe .gxe-luz{position:absolute;top:10px;right:10px;border:0;border-radius:12px;padding:8px 12px;background:rgba(255,255,255,.92);color:#1F4FD8;' +
      'font:700 13px Inter,system-ui,sans-serif;cursor:pointer}' +
      '.gxe .gxe-luz[aria-pressed=true]{background:#1F4FD8;color:#fff}' +
      '.gxe-err{display:grid;place-items:center;position:absolute;inset:0;padding:18px;color:#fff;text-align:center;font:500 15px/1.4 Inter,system-ui,sans-serif}' +
      '.gxe-ov{position:fixed;inset:0;z-index:9000;background:rgba(15,23,42,.55);display:grid;align-items:end;justify-items:center}' +
      '@media(min-width:700px){.gxe-ov{align-items:center}}' +
      '.gxe-hoja{width:min(560px,100%);background:#fff;border-radius:22px 22px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));display:grid;gap:12px;' +
      'box-shadow:0 -10px 40px rgba(15,23,42,.25)}' +
      '@media(min-width:700px){.gxe-hoja{border-radius:22px}}' +
      '.gxe-hoja h2{margin:0;font:700 19px "Space Grotesk",Inter,system-ui,sans-serif;color:#0F172A}' +
      '.gxe-fila{display:flex;gap:8px}' +
      '.gxe-fila input{flex:1;min-width:0;height:48px;border:1.5px solid #CBD5E1;border-radius:14px;padding:0 14px;font:600 17px Inter,system-ui,sans-serif;color:#0F172A}' +
      '.gxe-fila input:focus{outline:none;border-color:#1F4FD8;box-shadow:0 0 0 3px #EAF1FF}' +
      '.gxe-b{height:48px;border:0;border-radius:14px;padding:0 16px;font:700 15px Inter,system-ui,sans-serif;cursor:pointer;background:#F4F6FA;color:#0F172A}' +
      '.gxe-b.pri{background:#1F4FD8;color:#fff}';
    document.head.appendChild(st);
  }

  // Cámara en vivo dentro de "caja". alLeer(código) se llama cada vez que lee uno (el mismo código se
  // ignora 1,5 s para no sumarlo dos veces sin querer). Devuelve { parar, aviso(texto, bien) }.
  function montar(caja, op) {
    op = op || {};
    css();
    var vivo = true, stream = null, timer = 0, ultimo = '', ultimoT = 0, pausaHasta = 0;
    caja.innerHTML = '';
    var marco = document.createElement('div');
    marco.className = 'gxe';
    var video = document.createElement('video');
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.muted = true;
    video.autoplay = true;
    var guia = document.createElement('div');
    guia.className = 'gxe-guia';
    var laser = document.createElement('div');
    laser.className = 'gxe-laser';
    var msg = document.createElement('p');
    msg.className = 'gxe-msg';
    msg.setAttribute('aria-live', 'polite');
    marco.append(video, guia, laser, msg);
    caja.appendChild(marco);

    function aviso(t, bien) {
      msg.textContent = t || '';
      marco.classList.toggle('ok', !!bien);
    }
    function error(e) {
      if (!vivo) return;
      parar();
      vivo = true;
      var d = document.createElement('div');
      d.className = 'gxe-err';
      d.textContent = mensajeError(e);
      marco.replaceChildren(d);
      if (op.alError) op.alError(e);
    }
    function parar() {
      vivo = false;
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null;
      try { video.srcObject = null; } catch (e) { /* nada */ }
    }

    aviso('Abriendo la cámara…');
    Promise.all([
      navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      }),
      detector(),
    ]).then(function (r) {
      if (!vivo) { r[0].getTracks().forEach(function (t) { t.stop(); }); return; }
      stream = r[0];
      var det = r[1];
      video.srcObject = stream;
      var pl = video.play();
      if (pl && pl.catch) pl.catch(function () { /* iOS lo arranca solo con playsinline */ });
      aviso(op.texto || 'Apunta al código de barras');
      // linterna, si el celular la tiene
      var pista = stream.getVideoTracks()[0];
      var cap = pista && pista.getCapabilities ? pista.getCapabilities() : {};
      if (cap && cap.torch) {
        var luz = document.createElement('button');
        luz.type = 'button';
        luz.className = 'gxe-luz';
        luz.textContent = 'Linterna';
        luz.setAttribute('aria-pressed', 'false');
        luz.onclick = function () {
          var on = luz.getAttribute('aria-pressed') !== 'true';
          pista.applyConstraints({ advanced: [{ torch: on }] }).then(function () { luz.setAttribute('aria-pressed', String(on)); }, function () {});
        };
        marco.appendChild(luz);
      }
      var ocupado = false;
      function ciclo() {
        if (!vivo) return;
        timer = setTimeout(ciclo, 140);
        if (ocupado || video.readyState < 2 || Date.now() < pausaHasta || document.hidden) return;
        if (op.pausado && op.pausado()) return;
        ocupado = true;
        det.detect(video).then(function (cods) {
          ocupado = false;
          if (!vivo || !cods || !cods.length) return;
          var t = String(cods[0].rawValue || '').trim();
          if (!t) return;
          var ahora = Date.now();
          if (t === ultimo && ahora - ultimoT < 1500) { ultimoT = ahora; return; }
          ultimo = t;
          ultimoT = ahora;
          pausaHasta = ahora + 450;
          var res = op.alLeer ? op.alLeer(t) : true;
          bip(res !== false);
        }, function () { ocupado = false; });
      }
      ciclo();
    }).catch(error);

    // al salir de la app el sistema apaga la cámara: al volver se enciende otra vez
    function visible() {
      if (document.hidden || !vivo || !stream) return;
      if (stream.getVideoTracks().some(function (t) { return t.readyState === 'ended'; })) {
        api.parar();
        var nuevo = montar(caja, op);
        api.parar = nuevo.parar;
        api.aviso = nuevo.aviso;
      }
    }
    document.addEventListener('visibilitychange', visible);
    var api = {
      parar: function () { document.removeEventListener('visibilitychange', visible); parar(); },
      aviso: aviso,
    };
    return api;
  }

  // Ventana que lee UN código y se cierra. También deja escribirlo a mano.
  function abrir(op) {
    op = op || {};
    css();
    return new Promise(function (listo) {
      var ov = document.createElement('div');
      ov.className = 'gxe-ov';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      var hoja = document.createElement('div');
      hoja.className = 'gxe-hoja';
      var h2 = document.createElement('h2');
      h2.textContent = op.titulo || 'Escanear código de barras';
      var cam = document.createElement('div');
      var fila = document.createElement('form');
      fila.className = 'gxe-fila';
      var inp = document.createElement('input');
      inp.placeholder = 'O escribe el código';
      inp.inputMode = 'text';
      inp.autocomplete = 'off';
      inp.setAttribute('aria-label', 'Código de barras');
      var ok = document.createElement('button');
      ok.className = 'gxe-b pri';
      ok.textContent = 'Usar';
      fila.append(inp, ok);
      var cerrar = document.createElement('button');
      cerrar.type = 'button';
      cerrar.className = 'gxe-b';
      cerrar.textContent = 'Cancelar';
      hoja.append(h2, cam, fila, cerrar);
      ov.appendChild(hoja);
      document.body.appendChild(ov);
      var hecho = false;
      var esc = null;
      function fin(v) {
        if (hecho) return;
        hecho = true;
        if (esc) esc.parar();
        ov.remove();
        document.removeEventListener('keydown', tecla, true);
        listo(v ? String(v).trim() : null);
      }
      function tecla(e) { if (e.key === 'Escape') { e.stopPropagation(); fin(null); } }
      document.addEventListener('keydown', tecla, true);
      fila.onsubmit = function (e) { e.preventDefault(); if (inp.value.trim()) fin(inp.value); };
      cerrar.onclick = function () { fin(null); };
      ov.onclick = function (e) { if (e.target === ov) fin(null); };
      if (disponible()) {
        esc = montar(cam, { alLeer: function (t) { setTimeout(function () { fin(t); }, 150); return true; } });
      } else {
        cam.textContent = mensajeError({ message: 'SIN_LECTOR' });
        setTimeout(function () { inp.focus(); }, 50);
      }
    });
  }

  window.GxEscaner = { disponible: disponible, montar: montar, abrir: abrir, bip: bip };
})();
