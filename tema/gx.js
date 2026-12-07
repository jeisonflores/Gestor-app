/* Gestor · piezas del tema claro 3D, compartidas por la app (index.html) y la pantalla del negocio (negocio.html).
   - GX.videoFijo(): el recuadro 16:9 con el video de presentación (media/higgsfield.mp4, póster higgsfield.jpg), en bucle,
     sin sonido y fijo (el usuario no lo puede pausar, mover, descargar ni cambiar). Sale en el ingreso y el registro.
   - GX.higgs(...): banner del asistente en el Inicio del negocio (sin video).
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

  // Recuadro 16:9 con el video de presentación (media/higgsfield.mp4), en bucle, sin sonido y fijo:
  // sin controles, sin descargar, sin pantalla completa ni ventana flotante, no responde a toques y se reanuda solo.
  // Para que no se vea «cargando»: la primera imagen del video (media/higgsfield.jpg, ~30 KB) sale al instante como
  // fondo y póster; el video (540p, ~0.4 MB) se pide recién cuando el recuadro está en pantalla y aparece con un
  // fundido cuando ya está corriendo. Con «ahorro de datos» o «reducir movimiento» se queda solo la imagen.
  // alListo se llama cuando el video ya cargó.
  function videoFijo(alListo) {
    var POSTER = './media/higgsfield.jpg';
    var v = el('div', 'gx-higgs-v');
    // debajo, una miniatura de 0.5 KB ya incluida aquí: el recuadro nunca se ve vacío, ni por un instante
    v.style.backgroundImage = 'url("' + POSTER + '"), url("data:image/jpeg;base64,/9j//gAQTGF2YzYwLjMxLjEwMgD/2wBDAAgQEBMQExYWFhYWFhoYGhsbGxoaGhobGxsdHR0iIiIdHR0bGx0dICAiIiUmJSMjIiMmJigoKDAwLi44ODpFRVP/xABuAAEBAQEBAQAAAAAAAAAAAAAEBQMCAAcBAAMBAQEAAAAAAAAAAAAAAAIBAwAEBRAAAQQBAwUBAQAAAAAAAAAAAQADEQIxBEESUXGRIYETMxEBAQEAAQQDAQAAAAAAAAAAAAERAjFxEiEDQkEE/8AAEQgAGwAwAwESAAISAAMSAP/aAAwDAQACEQMRAD8A+1ElJ4rsQ1w7V/FmCVsKqlS0EVkabKFrHGrNuM/rVuxrEn1G+8A+sgGYSFx3dHCqrZStHZsNNtB2jlqiMiTEz6k4TjXd0yhRlJIVUdCIGzZvuR1TQjqeocuHl+1ckWFhIMqPpD/TuErLOrs+b6tLOXue3D/P05d1gycGPkry4TegyffTNuWNrVbtY7lsE+eyenpEacGKtnlUUqeooAfMppWYLCSRkz8heKRpm45LlIw6z//Z")';
    var ph = el('div', 'gx-higgs-ph');
    ph.appendChild(iconoPlay());
    ph.appendChild(el('strong', null, 'Gestor'));
    ph.appendChild(el('span', null, 'Vende, factura y controla tu negocio'));
    v.appendChild(ph);
    // si la imagen llegó, el recuadro de espera ya no hace falta
    var img = new Image();
    img.onload = function () { v.classList.add('con-poster'); };
    img.src = POSTER;
    var red = navigator.connection || {};
    var ahorro = red.saveData === true || /(^|-)2g$/.test(red.effectiveType || '');
    if (quieto || ahorro) return v;
    var video = document.createElement('video');
    video.muted = true; video.loop = true; video.playsInline = true; video.autoplay = true;
    video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', '');
    video.setAttribute('preload', 'none');
    video.setAttribute('poster', POSTER);
    video.setAttribute('aria-label', 'Video de presentación de Gestor');
    video.controls = false;
    video.disablePictureInPicture = true;
    video.setAttribute('disablepictureinpicture', '');
    video.setAttribute('disableremoteplayback', '');
    video.setAttribute('controlslist', 'nodownload nofullscreen noremoteplayback noplaybackrate');
    video.setAttribute('draggable', 'false');
    video.setAttribute('tabindex', '-1');
    video.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    var listo = false;
    function jugar() { var pr = video.play(); if (pr && pr.catch) pr.catch(function () {}); }
    video.addEventListener('pause', function () {
      if (listo && !document.hidden && video.isConnected) jugar();
    });
    video.addEventListener('playing', function () {
      if (listo) return;
      listo = true;
      v.classList.add('con-video');
      if (alListo) alListo();
    });
    // un video que no carga (sin internet, formato no soportado) deja la imagen: nunca un recuadro vacío
    video.addEventListener('error', function () { video.remove(); }, true);
    v.appendChild(video);
    var cargado = false;
    function cargar() {
      if (cargado) return;
      cargado = true;
      video.src = './media/higgsfield.mp4';
      video.load();
      jugar();
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        if (es.some(function (x) { return x.isIntersecting; })) { io.disconnect(); cargar(); }
      });
      // espera a que el recuadro esté en la página
      setTimeout(function () { if (v.isConnected) io.observe(v); else cargar(); }, 0);
    } else setTimeout(cargar, 0);
    return v;
  }

  // Banner del Inicio del negocio (asistente). Ya no lleva video dentro de la app, para no gastar datos ni batería:
  // el video de presentación solo sale en el ingreso y el registro.
  // opciones: { etiqueta, mensaje, accion: { texto, href } }
  function higgs(op) {
    op = op || {};
    var caja = el('section', 'gx-higgs gx-higgs-solo');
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

  // ---------- cifras que siempre entran en su tarjeta ----------
  // Montos grandes (S/ 115,602.30) se achican lo justo para entrar completos en su tarjeta o botón, sin cortarse
  // ni partirse en dos líneas. Se revisa al dibujar, al girar el celular y al cambiar el tamaño de la ventana.
  var CIFRAS = '.kpi b, .tag .tp, .tot b, .pbig b, .vc .t, .cartbar b, .cash .vu b, .facts dd, .rcpt .rt, .orbe-card b.cifra, [data-cifra]';
  var MIN_PX = 13;
  // por tandas (todas las lecturas juntas y luego todas las escrituras) para no trabar la caja
  function ajustarTodas(ls) {
    var i, e, m = [];
    for (i = 0; i < ls.length; i++) if (ls[i].style.fontSize) ls[i].style.fontSize = '';
    for (i = 0; i < ls.length; i++) {
      e = ls[i];
      if (!e.offsetParent) continue;
      var ancho = e.clientWidth;
      if (ancho && e.scrollWidth > ancho + 0.5) m.push([e, ancho, e.scrollWidth, parseFloat(getComputedStyle(e).fontSize) || 16]);
    }
    for (i = 0; i < m.length; i++) m[i][0].style.fontSize = Math.max(MIN_PX, Math.floor(m[i][3] * m[i][1] / m[i][2] * 10) / 10) + 'px';
    // repaso fino (raro): el texto pequeño (S/, «/ und.») no siempre se achica en la misma proporción
    for (var k = 0; k < 4 && m.length; k++) {
      m = m.filter(function (x) { return x[0].scrollWidth > x[0].clientWidth + 0.5 && parseFloat(x[0].style.fontSize) > MIN_PX; });
      for (i = 0; i < m.length; i++) m[i][0].style.fontSize = Math.max(MIN_PX, parseFloat(m[i][0].style.fontSize) - 1) + 'px';
    }
  }
  var pendiente = 0;
  function ajustarCifras() {
    if (pendiente) return;
    pendiente = requestAnimationFrame(function () {
      pendiente = 0;
      ajustarTodas(document.querySelectorAll(CIFRAS));
    });
  }
  function vigilarCifras() {
    if (window.MutationObserver) {
      new MutationObserver(ajustarCifras).observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    window.addEventListener('resize', ajustarCifras, { passive: true });
    window.addEventListener('orientationchange', ajustarCifras);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajustarCifras);
    ajustarCifras();
  }

  // ---------- teclado del celular ----------
  // Con el teclado abierto se esconden el menú inferior y la barra de la venta (no tapan el campo) y el campo
  // con el cursor se centra en lo que queda de pantalla.
  function vigilarTeclado() {
    var vv = window.visualViewport;
    var escribiendo = function (t) {
      return t && t.matches && t.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]),textarea,select');
    };
    var alto0 = vv ? vv.height : window.innerHeight;
    var revisar = function () {
      var alto = vv ? vv.height : window.innerHeight;
      if (alto > alto0) alto0 = alto;
      var abierto = escribiendo(document.activeElement) && alto < alto0 - 120;
      document.body.classList.toggle('gx-teclado', !!abierto);
    };
    if (vv) vv.addEventListener('resize', revisar);
    window.addEventListener('resize', revisar);
    window.addEventListener('orientationchange', function () { alto0 = 0; setTimeout(revisar, 400); });
    document.addEventListener('focusin', function (ev) {
      if (!escribiendo(ev.target) || !matchMedia('(pointer: coarse)').matches) return;
      setTimeout(function () {
        revisar();
        var t = ev.target;
        if (document.activeElement !== t || !t.getBoundingClientRect) return;
        var r = t.getBoundingClientRect();
        var alto = vv ? vv.height : window.innerHeight;
        if (r.top < 70 || r.bottom > alto - 20) t.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 350);
    });
    document.addEventListener('focusout', function () { setTimeout(revisar, 120); });
  }

  // la barra de la venta va justo encima del menú inferior, mida lo que mida (fuente, áreas seguras)
  function medirMenu() {
    var t = document.querySelector('.tabbar');
    if (!t) return;
    var poner = function () {
      var h = t.offsetHeight;
      if (h) document.documentElement.style.setProperty('--gx-tabbar', h + 'px');
    };
    poner();
    window.addEventListener('resize', poner, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(poner).observe(t);
  }

  function arrancar() { vigilarCifras(); vigilarTeclado(); medirMenu(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar);
  else arrancar();

  window.GX = { higgs: higgs, videoFijo: videoFijo, ajustarCifras: ajustarCifras };
  if (document.documentElement.hasAttribute('data-gx-negocio')) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', negocio);
    else negocio();
  }
})();
