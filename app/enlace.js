// APARCADA el 27/12/2026 por decisión de Antonio: no se ve ni se conecta con nada. La vía principal es el PDF y «Lo ha confirmado por mensaje»
// PresuPro · Firma por enlace, lado de la empresa: crea el enlace, lo anula y recoge lo que contesta el cliente
// Una firma recibida se guarda como las de «Que lo firme aquí» (p.firma + imagen en medios): la protegen las mismas comprobaciones.
// p.enlace = { c: código, d: secreto de la empresa, id, creado, caduca, papel: huella de lo congelado, h: SHA-256 de la foto, total, estado }
'use strict';

const CLAVE_FIRMA = 'presupro_firma_clave', COLA_ANULAR = 'presupro_enlaces_anular'; // fuera de presupro_v3: la clave no va en las copias
const claveFirmaEmpresa = () => { try { return localStorage.getItem(CLAVE_FIRMA) || ''; } catch (e) { return ''; } };
const CLAVE_BUENA = /^[\w-]{32,200}$/; // la misma regla que el servidor
const enlacePermitido = (p) => !FIRMA_SOLO_PRUEBA || p.prueba === true;
const enlacesAbiertos = () => db.clientes.reduce((n, c) => n + (c.presupuestos || []).filter(p => p.enlace && p.enlace.estado === 'pendiente').length, 0);
const enlaceActivo = () => !!SERVIDOR_FIRMA && !!claveFirmaEmpresa();
const paginaFirma = (codigo) => new URL('../firmar/', location.href.split('#')[0]).href + '#' + codigo;
const fechaMs = (ms) => fechaHora(new Date(ms).toISOString());
const condAhora = () => db.ajustes.condiciones || '';
// Huella de lo que lee el cliente: cliente, empresa, logo, partidas, importes y condiciones. No cambia si cambia el dibujo del PDF
const huellaPapel = (p, c) => Cifra.sha(JSON.stringify([contenidoFirmado(p, c), condAhora()]));
const papelDe = (p, c) => huella([contenidoFirmado(p, c), condAhora()]);

// La foto congelada: solo lo que sale en el papel. «papel» es el mismo documento del PDF, para que el cliente guarde su copia
function fotoDe(p, c) {
    const t = totalesDePresupuesto(p), a = db.ajustes, u = (l) => l.unidad || unidadDe(l.tipo);
    return {
        v: 1, numero: String(p.numero), fecha: p.fecha, obra: p.nombreObra,
        empresa: { nombre: a.nombre || '', cif: a.cif || '', dir: [a.dir, a.cp, a.ciudad].filter(Boolean).join(' · '), tel: a.tel || '', email: a.email || '' },
        cliente: { nombre: c.nombre, cif: c.cif || '', dir: [c.dir, c.cp].filter(Boolean).join(' · '), tel: c.tel || '' },
        lineas: p.lineas.map(l => ({ t: tituloLinea(l), d: [l.zona, detalleMedida(l), notasLinea(l), TXT_ACABADO[l.acabado]].filter(Boolean).join(' · '), q: fNum(l.cantidad) + ' ' + u(l), p: fNum(l.precio) + ' €/' + u(l), s: fNum(l.subtotal) + ' €' })),
        ajuste: t.ajuste ? fNum(t.ajuste) + ' €' : '', base: fNum(t.base) + ' €', iva: p.iva || 0, cuota: fNum(t.cuotaIva) + ' €', total: fNum(t.total) + ' €',
        fuera: p.lineas.some(l => l.alcance === 'encintado' && l.acabado) ? NO_INCLUYE_ENCINTADO : '', cond: condAhora(),
        papel: htmlPresupuesto(Object.assign({}, p, { estado: 'aceptado', firma: undefined, acepta: undefined }), c, null)
    };
}

// ---------- Crear y compartir ----------
let creandoEnlace = false;
window.enviarParaFirmar = async () => {
    const p0 = presuVer, c0 = clienteActual; if (creandoEnlace || !p0 || !enlaceActivo() || !enlacePermitido(p0)) return;
    if (!db.ajustes.nombre || !(db.ajustes.tel || db.ajustes.email)) return alert('Antes pon en Mi empresa tu nombre y un teléfono o correo: el cliente tiene que saber quién guarda sus datos y cómo escribirte.');
    if (p0.firma) return alert('Este presupuesto ya está firmado.');
    if (!manoObraLista(p0, 'el enlace')) return;
    if (p0.enlace && p0.enlace.estado === 'pendiente') return alert('Este presupuesto ya tiene un enlace abierto. Compártelo otra vez o anúlalo antes de crear otro.');
    creandoEnlace = true; renderPresupuesto();
    try {
        const c = Cifra.azar(32), d = Cifra.azar(32), k = await Cifra.derivar(c), papel = papelDe(p0, c0), foto = fotoDe(p0, c0), total = totalesDePresupuesto(p0).total;
        const datos = { id: k.id, pruebaH: await Cifra.sha(k.prueba), duenoH: await Cifra.sha(d), foto: await Cifra.cerrar(k, 'foto', foto) };
        let r; try { r = await Cifra.llamar('crear', datos, claveFirmaEmpresa()); } catch (e) { if (e.limite) throw e; r = await Cifra.llamar('crear', datos, claveFirmaEmpresa()); } // el segundo intento no duplica
        if (!r.ok) { alert(r.error === 'clave' ? 'No se ha creado el enlace: la clave de firma no es la buena. Revísala en Mi empresa.' : 'No se ha creado el enlace. Si el logo pesa mucho, prueba con otro más pequeño.'); return; }
        const cli = db.clientes.find(x => x.id === c0.id), p = cli && (cli.presupuestos || []).find(x => x.id === p0.id);
        if (!p || p.firma || papelDe(p, cli) !== papel) { porAnular({ id: k.id, d }); alert('El presupuesto ha cambiado mientras se creaba el enlace. No se ha guardado: vuelve a pulsar «Enviar para firmar».'); return; }
        p.enlace = { c, d, id: k.id, creado: Date.now(), caduca: r.caduca, papel, h: await Cifra.sha(JSON.stringify(foto)), total, estado: 'pendiente' };
        apuntarHist(p, 'Enlace para firmar creado, vale hasta el ' + fechaMs(r.caduca));
        if (!guardarTodo('El enlace no se ha guardado y no vale.')) porAnular({ id: k.id, d });
    } catch (e) { alert(e.limite === 'dia' ? 'No se ha creado el enlace: hoy ya se han creado demasiados. Si no has sido tú, cambia la clave de firma.' : e.limite ? 'No se ha creado el enlace: demasiados seguidos. Espera un minuto.' : 'No se ha creado el enlace: no hay conexión con el servidor de firmas. No se ha enviado nada al cliente. Vuelve a intentarlo.'); }
    finally { creandoEnlace = false; if (presuVer) renderPresupuesto(); }
};
const mensajeEnlace = (p) => `${db.ajustes.nombre || 'Hola'}: presupuesto nº ${p.numero}, total ${fNum(p.enlace.total)} €. Ábrelo para verlo y firmarlo; no necesitas registrarte.\n\n${paginaFirma(p.enlace.c)}`;
window.compartirEnlace = async () => {
    const p = presuVer, texto = mensajeEnlace(p);
    if (navigator.share) {
        try { await navigator.share({ text: texto }); trasCompartirPresu(p, 'compartido'); if (presuVer) renderPresupuesto(); return; }
        catch (e) { if (e && e.name === 'AbortError') return; }
    }
    copiarEnlace();
};
window.copiarEnlace = async () => { try { await navigator.clipboard.writeText(mensajeEnlace(presuVer)); alert('Mensaje copiado, con el enlace. Pégalo en WhatsApp o en un correo.'); } catch (e) { prompt('Copia el enlace:', paginaFirma(presuVer.enlace.c)); } };

// ---------- Anular ----------
// Lo que hay que anular en el servidor va a una cola aparte: si no hay conexión, se reintenta
const colaAnular = () => { try { const v = JSON.parse(localStorage.getItem(COLA_ANULAR)); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
const ponCola = (v) => { try { localStorage.setItem(COLA_ANULAR, JSON.stringify(v)); } catch (e) { } };
const porAnular = (x) => { ponCola(colaAnular().filter(y => y.id !== x.id).concat([x])); vaciarCola(); };
window.anularEnlaces = (ps) => ps.forEach(p => { if (p.enlace && ['pendiente', 'firmado', 'rechazado'].includes(p.enlace.estado)) porAnular({ id: p.enlace.id, d: p.enlace.d, forzar: true }); });
let vaciando = false;
async function vaciarCola() {
    if (vaciando || !SERVIDOR_FIRMA) return; vaciando = true;
    try {
        const vistos = new Set(); let x;
        while ((x = colaAnular().find(y => !vistos.has(y.id)))) {
            vistos.add(x.id);
            const r = await Cifra.llamar('anular', { id: x.id, dueno: x.d, forzar: x.forzar === true });
            if (['firmado', 'rechazado'].includes(r.estado)) { // contestó justo antes de anularlo: que no se pierda el aviso
                await Cifra.llamar('anular', { id: x.id, dueno: x.d, forzar: true });
                db.clientes.forEach(c => (c.presupuestos || []).forEach(p => { if (p.enlace && p.enlace.id === x.id) apuntarHist(p, `El cliente había ${r.estado === 'firmado' ? 'firmado' : 'contestado'} la versión anterior antes de anular el enlace. No vale para la de ahora`); }));
                guardarTodo('El historial no se ha guardado.');
            } else if (r.error) continue;
            ponCola(colaAnular().filter(y => y.id !== x.id));
        }
    } catch (e) { } finally { vaciando = false; }
}
window.anularEnlace = () => {
    const p = presuVer; if (!p.enlace || p.enlace.estado !== 'pendiente' || !confirm('¿Anular el enlace? El cliente ya no podrá firmar con él. Puedes crear otro.')) return;
    const { id, d } = p.enlace; p.enlace = { id, estado: 'anulado' }; apuntarHist(p, 'Enlace para firmar anulado'); if (guardarYPintar()) porAnular({ id, d });
};
// Después de cada guardado: un enlace que ya no corresponde al papel deja de valer, venga el cambio de donde venga (partidas, cliente, empresa, logo o condiciones)
window.revisarEnlaces = () => {
    const fuera = []; let n = 0;
    db.clientes.forEach(c => (c.presupuestos || []).forEach(p => {
        const e = p.enlace; if (!e || !e.d) return;
        const motivo = e.estado === 'pendiente' ? (p.firma ? 'ya está firmado' : estadoDe(p) === 'rechazado' ? 'está rechazado' : papelDe(p, c) !== e.papel ? 'el presupuesto ha cambiado' : '') : e.estado === 'firmado' && !(p.firma && p.firma.enlace) ? 'la firma se ha quitado' : '';
        if (!motivo) return;
        fuera.push({ id: e.id, d: e.d, forzar: e.estado === 'firmado' }); p.enlace = { id: e.id, estado: 'anulado' }; apuntarHist(p, `Enlace para firmar anulado: ${motivo}`); n++;
    }));
    if (!n) return;
    if (guardarTodo('El enlace viejo no se ha anulado.')) fuera.forEach(porAnular);
    if (presuVer && seVe('pantalla-presupuesto')) renderPresupuesto();
};
let relojRevisar = 0;
window.revisarEnlacesLuego = () => { clearTimeout(relojRevisar); relojRevisar = setTimeout(revisarEnlaces, 0); };

// ---------- Recoger lo que contesta el cliente ----------
const FIRMA_PNG = /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/;
let recogiendoE = false;
window.recogerEnlaces = async (aviso) => {
    if (!SERVIDOR_FIRMA || recogiendoE || seVe('pantalla-trabajo')) return; recogiendoE = true;
    try {
        await vaciarCola();
        const v = db.clientes.flatMap(c => (c.presupuestos || []).filter(p => p.enlace && p.enlace.estado === 'pendiente').map(p => p.enlace));
        for (let i = 0; i < v.length; i += 50) for (const r of (await Cifra.llamar('recoger', { enlaces: v.slice(i, i + 50).map(e => ({ id: e.id, dueno: e.d })) })).enlaces || []) await ponRespuesta(r);
        if (aviso && presuVer && presuVer.enlace && presuVer.enlace.estado === 'pendiente') alert('Aún no ha contestado.');
    } catch (e) { if (aviso) alert('No hay conexión con el servidor de firmas. No se sabe todavía si ha firmado: vuelve a probar más tarde.'); }
    finally { recogiendoE = false; }
};
const buscaEnlace = (id) => { for (const c of db.clientes) for (const p of c.presupuestos || []) if (p.enlace && p.enlace.id === id && p.enlace.estado === 'pendiente') return { c, p }; return null; };
async function ponRespuesta(r) {
    let x = buscaEnlace(r.id); if (!x || r.estado === 'pendiente') return;
    const e = x.p.enlace, cierra = (estado, texto, mas) => { x.p.enlace = Object.assign({ id: e.id, estado }, mas); apuntarHist(x.p, texto); };
    let dicho = '', imagen = '';
    if (r.estado === 'firmado' || r.estado === 'rechazado') {
        let y = null; try { y = await Cifra.abrir(await Cifra.derivar(e.c), 'respuesta', r.respuesta); } catch (_) { }
        x = buscaEnlace(r.id); if (!x) return;
        const cuando = new Date(r.respondido).toISOString(), nombre = String(y && y.nombre || '').trim().slice(0, 120);
        if (r.estado === 'rechazado') {
            const t = String(y && y.comentario || '').trim().slice(0, 1000);
            cierra('rechazado', `Por enlace: no lo acepta o quiere cambios${t ? `. «${t}»` : ''}`, { d: e.d, f: cuando, comentario: t }); dicho = `El presupuesto nº ${x.p.numero} no se ha aceptado: el cliente pide cambios.${t ? `\n\n«${t}»` : ''}`;
        } else if (!y || !nombre || !FIRMA_PNG.test(y.firma || '') || !(y.ratio > 0.05 && y.ratio < 50) || y.h !== e.h) cierra('error', 'Llegó una firma por enlace que no se puede comprobar. No se da por firmado', { d: e.d });
        else if (x.p.firma) cierra('viejo', `${nombre} firmó también por enlace, pero ya estaba firmado`, { d: e.d });
        else if (papelDe(x.p, x.c) !== e.papel) { cierra('viejo', `${nombre} firmó la versión anterior, de ${fNum(e.total)} €. No vale para la de ahora: pide la firma otra vez`, { d: e.d }); dicho = `${nombre} ha firmado una versión anterior del presupuesto nº ${x.p.numero}. No vale para la de ahora: crea otro enlace.`; }
        else {
            const k = x.p.id + '-' + Date.now().toString(36); imagen = 'firma-presu:' + k;
            await medios.set(imagen, y.firma); // primero la imagen, como en la firma en persona
            x = buscaEnlace(r.id); if (!x || papelDe(x.p, x.c) !== e.papel || x.p.firma) { medios.del(imagen); return; } // ha cambiado mientras tanto: se vuelve a mirar en la próxima
            const p = x.p; p.firma = { nombre, f: cuando, ratio: y.ratio, cond: condAhora(), k, v: 2, enlace: { h: e.h, total: e.total } }; p.firma.doc = docDeFirma(p, x.c);
            p.enlace = { id: e.id, d: e.d, estado: 'firmado' };
            if (estadoDe(p) === 'aceptado') apuntarHist(p, 'Firmado por enlace por ' + nombre); else ponerEstado(p, 'aceptado', 'Firmado por enlace por ' + nombre);
            dicho = `${nombre} ha firmado el presupuesto nº ${p.numero}, de ${fNum(e.total)} €.\n\nExporta una copia en Mi empresa: la firma está en este móvil y del servidor se borra en 30 días.`;
        }
    } else cierra(r.estado === 'anulado' ? 'anulado' : 'caducado', r.estado === 'anulado' ? 'Enlace para firmar anulado' : 'El enlace para firmar ha caducado sin respuesta');
    if (!guardarTodo('Lo que ha contestado el cliente no se ha guardado. Se volverá a recoger.')) { if (imagen) medios.del(imagen); return; }
    if (['firmado', 'rechazado'].includes(r.estado)) Cifra.llamar('recogido', { id: e.id, dueno: e.d }).catch(() => { });
    if (presuVer && seVe('pantalla-presupuesto')) renderPresupuesto(); else if (seVe('pantalla-inicio')) renderListaInicio();
    if (dicho) alert(dicho);
}

// ---------- En pantalla ----------
window.htmlEnlace = (p) => {
    const e = p.enlace;
    if (p.acepta && !p.firma && estadoDe(p) === 'aceptado') return `<div class="group enlace-f"><h3>Confirmado por mensaje</h3><div class="kv"><span>Apuntado el</span><span>${fechaHora(p.acepta.f)}</span></div><div class="kv"><span>Total confirmado</span><span>${fNum(p.acepta.total)} €</span></div><p class="small" style="overflow-wrap:anywhere">Huella del presupuesto: ${esc(p.acepta.h)}</p></div>`;
    if (p.firma && p.firma.enlace) return `<div class="group enlace-f"><h3>Firmado por enlace</h3><div class="kv"><span>Nombre</span><span>${esc(p.firma.nombre)}</span></div><div class="kv"><span>Fecha y hora</span><span>${fechaHora(p.firma.f)}</span></div><div class="kv"><span>Total aceptado</span><span>${fNum(p.firma.enlace.total)} €</span></div><p class="small" style="overflow-wrap:anywhere">Huella del presupuesto: ${esc(p.firma.enlace.h)}</p></div>`;
    if (!e) return '';
    if (e.estado === 'pendiente') return `<div class="group enlace-f"><h3>Enlace para firmar</h3><p class="small">${Date.now() >= e.caduca ? 'Ha caducado. Compruébalo por si firmó antes.' : `Vale hasta el ${fechaMs(e.caduca)} y solo para este presupuesto.`} Si cambias el presupuesto, se anula.</p>${btn('btn-primary', 'compartirEnlace()', 'Compartir el enlace')}${btn('btn-light', 'copiarEnlace()', 'Copiar el mensaje')}${btn('btn-light', 'recogerEnlaces(true)', 'Comprobar si ha firmado')}<button class="btn-link-danger" onclick="anularEnlace()">Anular el enlace</button></div>`;
    if (e.estado === 'rechazado') return `<div class="notice enlace-f"><span><b>No lo acepta o quiere cambios</b>, ${fechaHora(e.f)}.${e.comentario ? `<br>«${esc(e.comentario)}»` : ''}</span></div>`;
    return e.estado === 'viejo' || e.estado === 'error' ? `<div class="notice enlace-f"><span>${e.estado === 'viejo' ? 'La firma que llegó por enlace no cubre este presupuesto.' : 'Llegó una firma que no se puede comprobar.'} Pídela otra vez.</span></div>` : '';
};
const botonEnlace = (p) => enlaceActivo() && enlacePermitido(p) && !p.firma && !(p.enlace && p.enlace.estado === 'pendiente') ? btn('btn-dark', 'enviarParaFirmar()', creandoEnlace ? 'Creando el enlace…' : 'Enviar para firmar') : '';
window.pintarFirmaEnlace = () => {
    const el = document.getElementById('firma-enlace'); if (!el) return;
    el.classList.toggle('hidden', !SERVIDOR_FIRMA); if (!SERVIDOR_FIRMA) return; // aparcada: no se ve
    el.innerHTML = `<h3>Firma por enlace</h3>` + (SERVIDOR_FIRMA ? `<p class="small">${FIRMA_SOLO_PRUEBA ? '<b>Solo para pruebas.</b> Todavía no se puede mandar a clientes. ' : ''}La clave tiene que ser la misma aquí y en Cloudflare. Se queda en este móvil y no va en la copia: si cambias de móvil, escríbela otra vez. No la mandes por ningún chat.</p><label class="field"><span>Clave de firma</span><input id="firma-clave" type="password" autocomplete="off" placeholder="${claveFirmaEmpresa() ? 'Ya hay una guardada' : ''}"></label>${btn('btn-light', 'guardarClaveFirma()', 'Guardar la clave')}${btn('btn-light', 'nuevaClaveFirma()', 'Crear una clave nueva')}${FIRMA_SOLO_PRUEBA && claveFirmaEmpresa() ? btn('btn-light', 'crearPresuPrueba()', 'Crear un presupuesto de prueba') : ''}`
        : `<p class="small"><b>Sin activar.</b> El cliente recibirá un enlace, verá el presupuesto y firmará con el dedo. De momento solo puedes probarlo con un presupuesto de ejemplo: no envía ni guarda nada.</p>`) +
        btn('btn-dark', 'compartirEjemploFirma()', 'Enviar el ejemplo') + `<a class="btn btn-light" href="${esc(paginaFirma('ejemplo'))}" target="_blank" rel="noopener">Verlo aquí</a>`;
    const n = enlacesAbiertos(), av = document.getElementById('copia-enlaces'); av.classList.toggle('hidden', !n);
    av.textContent = n ? `⚠ La copia lleva el código y el secreto de ${n === 1 ? '1 enlace para firmar abierto' : n + ' enlaces para firmar abiertos'}. Guárdala como una llave.` : '';
};
// 256 bits al azar. Se copia para pegarla en Cloudflare; mientras no se pegue allí, el servidor la rechaza
window.nuevaClaveFirma = async () => {
    if (!confirm(claveFirmaEmpresa() ? '¿Crear una clave nueva? La de ahora deja de servir en cuanto pongas la nueva en Cloudflare. Los enlaces ya enviados siguen valiendo.' : '¿Crear la clave de firma?')) return;
    const v = Cifra.azar(32); try { localStorage.setItem(CLAVE_FIRMA, v); } catch (e) { return alert('No se ha guardado: no queda espacio.'); }
    pintarFirmaEnlace();
    try { await navigator.clipboard.writeText(v); alert('Clave creada, guardada en este móvil y copiada. Pégala ahora en Cloudflare, en el secreto CLAVE_EMPRESA. No la mandes por ningún chat.'); } catch (e) { prompt('Clave creada y guardada. Cópiala para Cloudflare y no la mandes por ningún chat:', v); }
};
// Un cliente y un presupuesto inventados, con número aparte: no gasta los tuyos
window.crearPresuPrueba = () => {
    const id = Date.now(), n = db.clientes.flatMap(c => c.presupuestos || []).filter(p => p.prueba).length + 1;
    let c = db.clientes.find(x => x.nombre === 'PRUEBA DE FIRMA'); if (!c) db.clientes.push(c = { id, nombre: 'PRUEBA DE FIRMA', presupuestos: [] });
    const p = { id: id + 1, numero: 'PRUEBA-' + n, prueba: true, aceptado: false, nombreObra: 'REFORMA DE EJEMPLO', fechaISO: hoyISO(), fecha: fechaES(hoyISO()), lineas: [{ id: 1, tipo: 'tabiques', tarea: 'TABIQUE', cantidad: 25, precio: 38, subtotal: 950, m1: 10, m2: 2.5, unidad: 'm²' }], iva: 21, subtotal: 950, ajuste: 0, base: 950, cuotaIva: 199.5, total: 1149.5 };
    ponerEstado(p, 'borrador', 'Presupuesto de prueba'); (c.presupuestos || (c.presupuestos = [])).push(p);
    if (guardarTodo()) abrirPresupuesto(c.id, p.id, 'inicio');
};
window.guardarClaveFirma = () => { const v = document.getElementById('firma-clave').value.trim(); if (!v) return; if (!CLAVE_BUENA.test(v)) return alert('Esa clave no vale: tiene que tener 32 caracteres o más, solo letras sin acentos, números, guion o guion bajo.'); try { localStorage.setItem(CLAVE_FIRMA, v); alert('Clave guardada en este móvil.'); } catch (e) { alert('No se ha guardado: no queda espacio.'); } pintarFirmaEnlace(); };
window.compartirEjemploFirma = async () => {
    const texto = 'Prueba de PresuPro: ábrelo, mira el presupuesto de ejemplo y fírmalo con el dedo. No necesitas registrarte y no se guarda nada.\n\n' + paginaFirma('ejemplo');
    if (navigator.share) { try { await navigator.share({ text: texto }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(texto); alert('Mensaje copiado. Pégalo en WhatsApp o en un correo.'); } catch (e) { prompt('Copia el enlace:', paginaFirma('ejemplo')); }
};
// Al abrir la aplicación y al volver a ella
if (SERVIDOR_FIRMA) { setTimeout(() => { revisarEnlaces(); recogerEnlaces(); }, 1200); document.addEventListener('visibilitychange', () => { if (!document.hidden) recogerEnlaces(); }); }
