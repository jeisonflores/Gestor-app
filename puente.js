/* Gestor · puente entre la pantalla del negocio y Supabase (app móvil).
   La pantalla del negocio es la misma de la ferretería: todo lo que pide al servidor pasa por API(fn, args).
   Aquí eso se convierte en supabase.rpc('negocio_api', …) con la sesión de la cuenta. La base de datos revisa
   en cada pedido que seas miembro de la empresa y de la sucursal, y lo que tu rol puede hacer. */
(function () {
  'use strict';
  var cfg = window.GESTOR_SB || {};
  var q = new URLSearchParams(location.search);
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var empresa = q.get('e') || '';
  var sucursal = q.get('s') || '';
  // abre una pantalla de la cuenta (Mi cuenta, Comprobantes, Configuración SUNAT…): su «‹» vuelve aquí
  function volver(ruta) {
    ruta = ruta || 'inicio';
    try { sessionStorage.setItem('gx-vuelve:' + ruta.split('/')[0], 'negocio'); } catch (e) { /* sin sessionStorage */ }
    location.replace('./index.html#/' + ruta);
  }
  // ya no tienes acceso a esa empresa o sucursal: «Mi cuenta» te deja elegir otra (sin volver a entrar aquí)
  function sinNegocio() {
    try { sessionStorage.setItem('gx-aviso', 'Ya no tienes acceso a ese negocio o sucursal. Elige otro.'); } catch (e) { /* nada */ }
    volver('cuenta');
  }
  window.__SB_VOLVER = volver;
  if (!cfg.url || !cfg.key || !window.supabase || !UUID.test(empresa) || !UUID.test(sucursal)) {
    volver('inicio');
    return;
  }
  var cap = window.Capacitor;
  var Pref = cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.Preferences;
  var almacen = {
    getItem: function (k) {
      if (Pref) return Pref.get({ key: k }).then(function (r) { return r.value; });
      try { return Promise.resolve(localStorage.getItem(k)); } catch (e) { return Promise.resolve(null); }
    },
    setItem: function (k, v) {
      if (Pref) return Pref.set({ key: k, value: v });
      try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ }
      return Promise.resolve();
    },
    removeItem: function (k) {
      if (Pref) return Pref.remove({ key: k });
      try { localStorage.removeItem(k); } catch (e) { /* nada */ }
      return Promise.resolve();
    }
  };
  var sb = window.supabase.createClient(cfg.url, cfg.key, {
    auth: { storage: almacen, storageKey: 'gestor-sesion', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });
  // cada sucursal guarda su propia copia en el equipo (ventas sin internet incluidas)
  window.__NEG = sucursal.replace(/-/g, '').slice(0, 12);
  // la sucursal abierta (para pasar mercadería a otra)
  window.__SUC = sucursal;
  var RED = /Failed to fetch|NetworkError|Load failed|fetch failed|network|ERR_INTERNET/i;
  // DNI y RUC: los consulta la función del servidor «consultar-doc» (token secreto + caché compartida).
  // Responde como Apps Script ({ ok, motivo… }); si no hay red, la pantalla deja escribir el nombre a mano.
  function consultarDoc(fn, args) {
    var a = (args && args[0]) || {};
    var cuerpo = { empresa: empresa, numero: String(a.numero || '') };
    if (fn === 'probarDoc') cuerpo.probar = true;
    return sb.functions.invoke('consultar-doc', { body: cuerpo }).then(function (r) {
      if (r.data && typeof r.data === 'object' && 'ok' in r.data) return r.data;
      var ctx = r.error && r.error.context;
      if (ctx && typeof ctx.json === 'function') {
        return ctx.json().then(function (j) {
          if (j && j.error === 'SESION') { setTimeout(function () { volver('ingreso'); }, 1200); throw new Error('SESION'); }
          return j && typeof j === 'object' && 'ok' in j ? j : { ok: false, motivo: 'error' };
        }, function () { return { ok: false, motivo: 'error' }; });
      }
      var m = String((r.error && r.error.message) || '');
      if (RED.test(m) || /FunctionsFetchError|Failed to send/i.test((r.error && r.error.name) + ' ' + m)) throw new Error('network ' + m);
      return { ok: false, motivo: 'error' };
    });
  }
  // Boletas y facturas desde la caja: la función del servidor «sunat» (la misma de Comprobantes) arma el XML,
  // lo firma, lo envía a SUNAT y guarda el CDR. Responde { ok, comprobante | url } o { ok: false, error }.
  // notas de crédito y débito de la sucursal entre dos instantes (ms), para que Reportes las reste o sume
  window.__SB_NOTAS = function (desde, hasta) {
    var dia = function (ms) { return new Date(Math.max(0, ms) - 5 * 3600e3).toISOString().slice(0, 10); };
    return sb.from('comprobantes_electronicos').select('tipo, total, estado').eq('empresa_id', empresa).eq('sucursal_id', sucursal)
      .in('tipo', ['07', '08']).not('estado', 'in', '("Rechazado","Anulado")')
      .gte('fecha_emision', dia(desde)).lte('fecha_emision', dia(hasta - 1)).limit(5000)
      .then(function (r) { if (r.error) throw r.error; return r.data || []; });
  };
  window.__SB_SUNAT = function (accion, datos) {
    var cuerpo = Object.assign({ accion: accion, empresa: empresa, sucursal: sucursal }, datos || {});
    return sb.functions.invoke('sunat', { body: cuerpo }).then(function (r) {
      if (r.data && typeof r.data === 'object' && !r.error) return r.data;
      var ctx = r.error && r.error.context;
      if (ctx && typeof ctx.json === 'function') {
        return ctx.json().then(function (j) {
          if (j && j.error === 'NO_SESION') setTimeout(function () { volver('ingreso'); }, 1200);
          return j && typeof j === 'object' ? j : { ok: false, error: 'SERVIDOR' };
        }, function () { return { ok: false, error: 'SERVIDOR' }; });
      }
      var m = String((r.error && r.error.message) || '');
      if (RED.test(m) || /FunctionsFetchError|Failed to send/i.test((r.error && r.error.name) + ' ' + m)) return { ok: false, error: 'RED' };
      return { ok: false, error: 'SERVIDOR' };
    }, function () { return { ok: false, error: 'RED' }; });
  };
  // Código de barras que no está en Open Food Facts: la función «buscar-codigo» lo pide a UPCitemdb (herramientas,
  // ferretería, electrónica), que no acepta pedidos desde el navegador. Guarda lo encontrado para no repetir. null = nada.
  window.__SB_CODIGO = function (codigo) {
    return sb.functions.invoke('buscar-codigo', { body: { codigo: String(codigo || '') } }).then(function (r) {
      return r.data && typeof r.data === 'object' && r.data.ok ? r.data : null;
    }, function () { return null; });
  };
  // Resumen del día por correo: «Enviarme uno de prueba ahora» (función «avisos-correo»; el servidor revisa el rol).
  window.__SB_AVISO_PRUEBA = function () {
    return sb.functions.invoke('avisos-correo', { body: { prueba: true, empresa: empresa } }).then(function (r) {
      if (r.data && typeof r.data === 'object' && !r.error) return r.data;
      var ctx = r.error && r.error.context;
      if (ctx && typeof ctx.json === 'function') return ctx.json().then(function (j) { return j && typeof j === 'object' ? j : { ok: false, error: 'SERVIDOR' }; }, function () { return { ok: false, error: 'SERVIDOR' }; });
      return { ok: false, error: 'RED' };
    }, function () { return { ok: false, error: 'RED' }; });
  };
  // Avisos con Gestor cerrado (Web Push, función «avisos-push»): la llave pública del servidor, guardar o quitar
  // este equipo (solo dueño o administrador; lo revisa la base) y el aviso de prueba.
  function pushFn(cuerpo) {
    return sb.functions.invoke('avisos-push', { body: cuerpo }).then(function (r) {
      if (r.data && typeof r.data === 'object' && !r.error) return r.data;
      var ctx = r.error && r.error.context;
      if (ctx && typeof ctx.json === 'function') return ctx.json().then(function (j) { return j && typeof j === 'object' ? j : { ok: false, error: 'SERVIDOR' }; }, function () { return { ok: false, error: 'SERVIDOR' }; });
      return { ok: false, error: 'RED' };
    }, function () { return { ok: false, error: 'RED' }; });
  }
  window.__SB_PUSH = {
    clave: function () { return pushFn({ accion: 'clave' }).then(function (r) { return r && r.ok ? r.clave : ''; }); },
    probar: function () { return pushFn({ accion: 'probar', empresa: empresa, sucursal: sucursal }); },
    guardar: function (sus) {
      return sb.rpc('push_guardar', { p_empresa: empresa, p_sucursal: sucursal, p_sus: sus }).then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; });
    },
    quitar: function (endpoint) {
      return sb.rpc('push_quitar', { p_endpoint: endpoint }).then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; });
    },
    // app de Android: ¿el servidor ya tiene la llave de Firebase?, y guardar o quitar el código de este celular
    fcm: function () { return pushFn({ accion: 'clave' }).then(function (r) { return !!(r && r.ok && r.fcm); }); },
    guardarFcm: function (token, equipo) {
      return sb.rpc('push_fcm_guardar', { p_empresa: empresa, p_sucursal: sucursal, p_token: token, p_equipo: equipo || '' })
        .then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; });
    },
    quitarFcm: function (token) {
      return sb.rpc('push_fcm_quitar', { p_token: token }).then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; });
    }
  };
  // Cobro automático (Yape, Plin y bancos): la caja pregunta qué ventas esperan pago y cuáles ya llegaron; el
  // celular Android que lee los avisos se activa con una llave propia (CobroAuto la guarda y la usa sin sesión).
  function cobroRpc(fn, args) {
    return sb.rpc(fn, Object.assign({ p_empresa: empresa, p_sucursal: sucursal }, args || {})).then(function (r) {
      if (!r.error) return r.data;
      var m = String(r.error.message || r.error.code || 'server');
      if (!r.error.code && RED.test(m + ' ' + (r.error.details || ''))) throw new Error('network ' + m);
      throw new Error(m);
    }, function (e) { throw new Error('network ' + ((e && e.message) || '')); });
  }
  window.__SB_COBRO = {
    url: cfg.url,
    key: cfg.key,
    estado: function () { return cobroRpc('cobro_estado'); },
    confirmar: function (venta, pago) { return cobroRpc('cobro_confirmar', { p_venta: venta, p_pago: pago || null }); },
    ignorar: function (pago) { return cobroRpc('cobro_ignorar', { p_pago: pago }); },
    deshacer: function (venta) { return cobroRpc('cobro_deshacer', { p_venta: venta }); },
    equipoNuevo: function (nombre) { return cobroRpc('cobro_equipo_nuevo', { p_nombre: nombre || '' }); },
    equipoQuitar: function (id) { return cobroRpc('cobro_equipo_quitar', { p_id: id }); },
    aMano: function (venta, foto, por) { return cobroRpc('cobro_a_mano', { p_venta: venta, p_foto: foto, p_por: por || '' }); },
    aManoLista: function () { return cobroRpc('cobro_a_mano_lista'); },
    aManoFoto: function (venta) { return cobroRpc('cobro_a_mano_foto', { p_venta: venta }); },
    aManoRevisado: function (venta, por) { return cobroRpc('cobro_a_mano_revisado', { p_venta: venta, p_por: por || '' }); }
  };
  // Asistente con IA y voz natural: la función del servidor «asistente» (claves cifradas del dueño, límite por día).
  // Responde como Apps Script; los errores llegan como código (IA_NO, IA_LIMITE, IA_CLAVE…) y la pantalla los explica.
  // «vozStream»: la voz natural por pedacitos; llega como flujo (Response) y la pantalla la va tocando mientras llega.
  var IA = { asistente: 1, voz: 1, vozStream: 1, guardarIA: 1, probarIA: 1, nombresIA: 1 };
  // cuánto se espera a la función: la IA piensa hasta ~100 s en una consulta experta; la voz por pedacitos, hasta que
  // empieza a llegar el audio (lo demás lo vigila la pantalla). Si no responde a tiempo: IA_ERROR (no se queda colgado)
  var IA_ESPERA = { asistente: 115000, voz: 40000, vozStream: 9500, guardarIA: 30000, probarIA: 60000, nombresIA: 30000 };
  // sin cupo de Google: «IA_LIMITE:segundos» (cuánto falta para que Google lo renueve)
  function codigoIA(j) {
    var c = String((j && j.error) || 'IA_ERROR');
    return c === 'IA_LIMITE' && j && Number(j.espera) > 0 ? 'IA_LIMITE:' + Math.round(Number(j.espera)) : c;
  }
  function asistente(fn, args) {
    var cuerpo = { accion: fn, empresa: empresa, sucursal: sucursal, args: args || [] };
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var reloj = ctl ? setTimeout(function () { ctl.abort(); }, IA_ESPERA[fn] || 60000) : 0;
    var op = { body: cuerpo };
    if (ctl) op.signal = ctl.signal;
    return sb.functions.invoke('asistente', op).then(function (r) {
      clearTimeout(reloj);
      if (r.data && typeof r.data === 'object' && !r.error && !r.data.error) return r.data;
      if (r.data && r.data.error) throw new Error(codigoIA(r.data));
      var ctx = r.error && r.error.context;
      if (ctx && typeof ctx.json === 'function') {
        return ctx.json().then(function (j) { return j; }, function () { return null; }).then(function (j) {
          var c = codigoIA(j);
          if (c === 'SESION') setTimeout(function () { volver('ingreso'); }, 1200);
          if (c === 'SIN_NEGOCIO') setTimeout(sinNegocio, 2500);
          throw new Error(c);
        });
      }
      var m = String((r.error && r.error.message) || '');
      if (ctl && ctl.signal.aborted) throw new Error('IA_ERROR (sin respuesta a tiempo)');
      if (RED.test(m) || /FunctionsFetchError|Failed to send/i.test((r.error && r.error.name) + ' ' + m)) throw new Error('network ' + m);
      throw new Error('IA_ERROR');
    });
  }
  window.__SB_API = function (fn, args) {
    if (fn === 'consultarDoc' || fn === 'probarDoc') return consultarDoc(fn, args);
    if (IA[fn]) return asistente(fn, args);
    return sb.rpc('negocio_api', { p_empresa: empresa, p_sucursal: sucursal, p_fn: fn, p_args: args || [] }).then(function (r) {
      if (!r.error) return r.data;
      var m = String(r.error.message || r.error.code || 'server');
      if (!r.error.code && RED.test(m + ' ' + (r.error.details || ''))) throw new Error('network ' + m);
      if (/\bSESION\b|JWT|PGRST30[0-3]/.test(m + ' ' + (r.error.code || ''))) {
        setTimeout(function () { volver('ingreso'); }, 1200);
        throw new Error('SESION');
      }
      if (/SIN_NEGOCIO/.test(m)) setTimeout(sinNegocio, 2500);
      throw new Error(m);
    }, function (e) {
      throw new Error('network ' + ((e && e.message) || ''));
    });
  };
  // tu nombre (el de tu cuenta): queda en cada venta y sale arriba a la derecha, donde se abre «Mi cuenta».
  // Primero la copia del equipo (abre sin internet); si no está, se pregunta al servidor.
  window.__SB_YO = sb.auth.getSession().then(function (r) {
    var u = r && r.data && r.data.session && r.data.session.user;
    if (!u) return '';
    var porCorreo = String(u.email || '').split('@')[0];
    return almacen.getItem('gestor-cuenta:' + u.id).then(function (v) {
      var copia = null;
      try { copia = v ? JSON.parse(v) : null; } catch (e) { copia = null; }
      var n = copia && copia.perfil && copia.perfil.nombre;
      if (n) return String(n);
      return sb.from('perfiles').select('nombre').eq('id', u.id).maybeSingle().then(function (p) {
        return (p && p.data && p.data.nombre) || porCorreo;
      }, function () { return porCorreo; });
    });
  }).catch(function () { return ''; });
  // botón atrás de Android: cierra la ventana abierta o vuelve a la pantalla anterior del negocio
  // (gas/src/46-atras.js deja esos pasos en el historial); en la primera, sale de la app como cualquier otra
  var AppNativa = cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.App;
  if (AppNativa && AppNativa.addListener) {
    AppNativa.addListener('backButton', function () {
      var st = {};
      try { st = history.state || {}; } catch (e) { st = {}; }
      if (st.gxR || st.gxS || st.gxT) history.back();
      else AppNativa.exitApp();
    });
  }
})();
