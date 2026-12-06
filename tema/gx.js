/* Gestor · piezas del tema claro 3D, compartidas por la app (index.html) y la pantalla del negocio (negocio.html).
   - GX.higgs(...): el espacio 16:9 para el video del Inicio. Si existe media/higgsfield.mp4
     (o .webm) lo reproduce en bucle y sin sonido, fijo (el usuario no lo puede pausar, mover,
     descargar ni cambiar); si no, muestra el recuadro de espera.
   - Tarjetas 3D: las que llevan la clase gx-3d se inclinan siguiendo al mouse (en celular quedan con la
     inclinación fija y flotan suave). La caja (vender) no lleva animaciones, para cobrar rápido. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var quieto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, cls, texto) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (texto != null) e.textContent = texto;
    return e;
  }

  function iconoPlay() {
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', '#1d4ed8');
    svg.setAttribute('stroke-width', '1.6');
    var c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', '12'); c.setAttribute('cy', '12'); c.setAttribute('r', '10');
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M10 8l6 4-6 4z');
    svg.appendChild(c); svg.appendChild(p);
    return svg;
  }

  // opciones: { etiqueta, mensaje, accion: { texto, href } }
  function higgs(op) {
    op = op || {};
    var caja = el('section', 'gx-higgs');
    caja.setAttribute('aria-label', 'Video o avatar de Higgsfield AI');
    var v = el('div', 'gx-higgs-v');
    var ph = el('div', 'gx-higgs-ph');
    ph.appendChild(iconoPlay());
    ph.appendChild(el('strong', null, 'Video / avatar Higgsfield AI'));
    ph.appendChild(el('span', null, '16:9 · MP4 o WebM en bucle'));
    v.appendChild(ph);
    var video = document.createElement('video');
    video.muted = true; video.loop = true; video.playsInline = true; video.autoplay = !quieto;
    video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.setAttribute('preload', 'metadata');
    video.setAttribute('aria-label', 'Video de bienvenida');
    // fijo: sin controles, sin descargar, sin pantalla completa ni ventana flotante, no se arrastra ni se pausa
    video.controls = false;
    video.disablePictureInPicture = true;
    video.setAttribute('disablepictureinpicture', '');
    video.setAttribute('disableremoteplayback', '');
    video.setAttribute('controlslist', 'nodownload nofullscreen noremoteplayback noplaybackrate');
    video.setAttribute('draggable', 'false');
    video.setAttribute('tabindex', '-1');
    video.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    video.addEventListener('pause', function () {
      if (!quieto && !document.hidden && caja.classList.contains('con-video')) {
        var pr = video.play(); if (pr && pr.catch) pr.catch(function () {});
      }
    });
    ['webm', 'mp4'].forEach(function (ext) {
      var s = document.createElement('source');
      s.src = './media/higgsfield.' + ext;
      s.type = 'video/' + ext;
      video.appendChild(s);
    });
    video.addEventListener('loadeddata', function () {
      caja.classList.add('con-video');
      if (!quieto) { var pr = video.play(); if (pr && pr.catch) pr.catch(function () {}); }
    });
    v.appendChild(video);
    caja.appendChild(v);
    var t = el('div', 'gx-higgs-t');
    if (op.etiqueta) t.appendChild(el('span', 'gx-pill', op.etiqueta));
    if (op.mensaje) t.appendChild(el('p', null, op.mensaje));
    if (op.accion) {
      var a = el('a', null, op.accion.texto);
      a.href = op.accion.href;
      t.appendChild(a);
    }
    caja.appendChild(t);
    return caja;
  }

  // ---------- inclinación 3D con el mouse ----------
  var SEL = '.gx-3d';
  var actual = null;
  function soltar() {
    if (!actual) return;
    actual.style.removeProperty('--gx-rx');
    actual.style.removeProperty('--gx-ry');
    actual.classList.remove('gx-activa');
    actual = null;
  }
  if (!quieto) {
    document.addEventListener('pointermove', function (ev) {
      if (ev.pointerType !== 'mouse') return;
      var t = ev.target && ev.target.closest ? ev.target.closest(SEL) : null;
      if (t !== actual) soltar();
      if (!t) return;
      actual = t;
      var r = t.getBoundingClientRect();
      var x = (ev.clientX - r.left) / r.width - 0.5;
      var y = (ev.clientY - r.top) / r.height - 0.5;
      t.style.setProperty('--gx-rx', (-y * 8).toFixed(2) + 'deg');
      t.style.setProperty('--gx-ry', (x * 10).toFixed(2) + 'deg');
      t.classList.add('gx-activa');
    }, { passive: true });
    document.addEventListener('pointerleave', soltar);
  }

  // ---------- pantalla del negocio: Higgsfield y tarjetas 3D en «Inicio» ----------
  function negocio() {
    var ini = document.getElementById('v-inicio');
    if (!ini) return;
    if (!document.getElementById('gx-higgs-neg')) {
      var b = higgs({
        etiqueta: 'Asistente',
        mensaje: '«Dime qué vendiste y lo registro por ti. También te aviso qué productos reponer.»',
        accion: { texto: 'Hablar con el asistente', href: '#asist' },
      });
      b.id = 'gx-higgs-neg';
      var cab = ini.querySelector('.vh');
      if (cab && cab.nextSibling) ini.insertBefore(b, cab.nextSibling); else ini.insertBefore(b, ini.firstChild);
    }
    // las KPI se vuelven a dibujar en cada carga: se marcan cada vez
    var marcar = function () {
      var ks = document.querySelectorAll('#v-inicio .kpi, #v-caja .kpi, #v-reportes .kpi');
      for (var i = 0; i < ks.length; i++) if (!ks[i].classList.contains('gx-3d')) ks[i].classList.add('gx-3d', 'gx-flota');
    };
    marcar();
    if (window.MutationObserver) {
      var mo = new MutationObserver(marcar);
      ['i-kpi', 'cj-main', 'v-reportes'].forEach(function (id) {
        var n = document.getElementById(id);
        if (n) mo.observe(n, { childList: true, subtree: true });
      });
    }
  }

  window.GX = { higgs: higgs };
  if (document.documentElement.hasAttribute('data-gx-negocio')) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', negocio);
    else negocio();
  }
})();
