// PresuPro · Inicio, estados de los presupuestos y botón «atrás» del móvil
// Usa db, clienteActual, obraEnCurso, esc, fNum, irAPantalla... de app.js
'use strict';

// ---------- Estados ----------
// Los presupuestos guardados antes de la versión 31 no tienen estado: no se inventa, salen «Sin estado» hasta que se marque
const ESTADOS = { borrador: 'Borrador', enviado: 'Enviado', aceptado: 'Aceptado', rechazado: 'Rechazado' };
const estadoDe = (p) => ESTADOS[p.estado] ? p.estado : p.aceptado ? 'aceptado' : 'sin';
const nombreEstado = (e) => ESTADOS[e] || 'Sin estado';
const chipEstado = (p) => { const e = estadoDe(p); return `<span class="chip chip-${e}">${nombreEstado(e)}</span>`; };

const apuntarHist = (p, t) => { if (!Array.isArray(p.hist)) p.hist = []; p.hist.push({ f: hoyISO(), t }); };
window.apuntarHist = apuntarHist;
function ponerEstado(p, e, texto) {
    if (estadoDe(p) === e && p.estado) return;
    if (e !== 'aceptado') delete p.acepta;
    if (e === 'enviado' || e === 'aceptado') delete p.reenviar; // ya tiene la versión buena
    p.estado = e; p.estadoF = hoyISO(); p.aceptado = e === 'aceptado'; // «aceptado» lo usa el resumen de Mi empresa
    apuntarHist(p, texto || 'Pasa a ' + nombreEstado(e).toLowerCase());
}
window.ponerEstado = ponerEstado;

const diasDesde = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); if (!m) return null; const h = new Date(); return Math.max(0, Math.round((new Date(h.getFullYear(), h.getMonth(), h.getDate()) - new Date(+m[1], m[2] - 1, +m[3])) / 86400000)); };
const hace = (iso) => { const d = diasDesde(iso); return d === null ? '' : d === 0 ? 'hoy' : d === 1 ? 'ayer' : 'hace ' + d + ' días'; };
const DIAS_RECORDAR = 3;
function siguientePaso(p) {
    const e = estadoDe(p), d = diasDesde(p.estadoF);
    if (e !== 'rechazado' && (p.lineas || []).some(l => l.faltaMO)) return 'Pon la mano de obra que falta';
    if (e === 'borrador') return p.reenviar ? 'Reenvíaselo al cliente' : 'Envíaselo al cliente';
    if (e !== 'aceptado' && e !== 'rechazado' && p.enlace && p.enlace.estado === 'rechazado') return 'Pide cambios: míralo';
    if (e === 'enviado') return d >= DIAS_RECORDAR ? 'Recuérdaselo' : 'Espera respuesta';
    if (e === 'aceptado') return 'Pide el material y prepara el parte';
    if (e === 'rechazado') return 'Duplícalo si el cliente vuelve';
    return 'Marca si lo enviaste o lo aceptaron';
}

// ---------- Inicio ----------
let filtroInicio = '', verTodosInicio = false;
const todosPresupuestos = () => db.clientes.flatMap(c => (c.presupuestos || []).map(p => ({ c, p }))).sort((a, b) => b.p.id - a.p.id);

window.renderInicio = () => {
    renderAvisoBorrador(); renderAvisoCopia();
    // Un solo aviso a la vez: el de los sistemas espera a que no haya otro
    const av = document.getElementById('aviso-sistemas');
    if (document.getElementById('aviso-copia').innerHTML || document.getElementById('aviso-borrador').innerHTML) av.innerHTML = '';
    else if (typeof renderAvisoSistemas === 'function') renderAvisoSistemas();
    renderListaInicio();
};
window.renderListaInicio = () => {
    const todos = todosPresupuestos(), hay = todos.length > 0, cuenta = (e) => todos.filter(x => estadoDe(x.p) === e);
    const enviados = cuenta('enviado');
    document.getElementById('inicio-espera').innerHTML = enviados.length
        ? `<button class="espera" onclick="filtrarInicio('enviado')"><span>${enviados.length === 1 ? '1 presupuesto espera' : enviados.length + ' presupuestos esperan'} respuesta</span><b>${fNum(enviados.reduce((a, x) => a + (Number(x.p.total) || 0), 0))} €</b></button>` : '';
    document.getElementById('buscar-presus-box').classList.toggle('hidden', todos.length < 6);
    if (filtroInicio && !cuenta(filtroInicio).length) filtroInicio = '';
    const tipos = ['borrador', 'enviado', 'aceptado', 'rechazado', 'sin'].filter(e => cuenta(e).length);
    document.getElementById('inicio-filtros').innerHTML = tipos.length < 2 ? '' : [['', 'Todos', todos.length], ...tipos.map(e => [e, nombreEstado(e), cuenta(e).length])]
        .map(([v, n, k]) => `<button class="filtro" aria-pressed="${filtroInicio === v}" onclick="filtrarInicio('${v}')">${n} <span>${k}</span></button>`).join('');
    const q = document.getElementById('buscar-presus').value.trim().toLowerCase();
    const lista = todos.filter(({ c, p }) => (!filtroInicio || estadoDe(p) === filtroInicio) && (!q || `${p.numero} ${p.nombreObra} ${c.nombre}`.toLowerCase().includes(q)));
    const TOPE = 30, visibles = verTodosInicio ? lista : lista.slice(0, TOPE);
    document.getElementById('inicio-titulo').classList.toggle('hidden', !hay);
    document.getElementById('lista-presus').innerHTML = !hay
        ? '<div class="empty" style="padding:28px 12px"><b>Aún no hay presupuestos</b>Toca «Nuevo presupuesto» y mide. El cliente lo puedes poner al final.</div>'
        : !lista.length ? '<div class="empty" style="padding:28px 12px">No hay ninguno así.</div>'
        : visibles.map(({ c, p }) => tarjetaPresu(c, p, true)).join('') + (lista.length > visibles.length ? `<button class="btn btn-light" onclick="verMasInicio()">Ver los ${lista.length}</button>` : '');
};
window.filtrarInicio = (e) => { filtroInicio = filtroInicio === e ? '' : e; renderListaInicio(); };
window.verMasInicio = () => { verTodosInicio = true; renderListaInicio(); };

const tarjetaPresu = (c, p, conCliente) => `<button class="tarj" onclick="abrirPresupuesto(${c.id}, ${p.id}, '${conCliente ? 'inicio' : 'expediente'}')">
    <span class="tarj-a"><b>${esc(p.nombreObra)}</b><span class="amount">${fNum(p.total)} €</span></span>
    <span class="tarj-b"><span>${conCliente ? esc(c.nombre) + ' · ' : ''}Nº ${esc(p.numero)}${p.estadoF ? ' · ' + hace(p.estadoF) : ' · ' + esc(p.fecha)}</span>${chipEstado(p)}</span>
    <span class="tarj-c">${siguientePaso(p)}</span></button>`;
window.tarjetaPresu = tarjetaPresu;

// ---------- Un presupuesto ----------
let presuVer = null, presuDesde = 'inicio';
window.abrirPresupuesto = (idCli, idPresu, desde) => {
    const c = db.clientes.find(x => x.id === idCli), p = c && (c.presupuestos || []).find(x => x.id === idPresu);
    if (!p) return irAPantalla('inicio');
    clienteActual = c; presuVer = p; if (desde) presuDesde = desde;
    renderPresupuesto(); irAPantalla('presupuesto'); recogerEnlaces();
};
window.volverDePresupuesto = () => { if (presuDesde === 'expediente' && clienteActual) abrirExpediente(clienteActual.id); else irAPantalla('inicio'); };

const telWhatsApp = (t) => { let n = String(t || '').replace(/\D/g, '').replace(/^00/, ''); return /^[6-9]\d{8}$/.test(n) ? '34' + n : n.length > 9 ? n : ''; };
const btn = (clase, accion, texto) => `<button class="btn ${clase}" onclick="${accion}">${texto}</button>`;

// Mensaje escrito para que el cliente conteste que lo acepta. Se abre WhatsApp sin número: el contacto y el envío los pone quien la usa.
// Solo texto: el PDF va aparte, como siempre. No cambia el estado ni guarda nada
const botonWhatsApp = (p) => !pideAceptar(p) ? '' : btn('btn-dark', 'pedirPorWhatsApp()', 'Enviar por WhatsApp') + '<p class="small nota-wa">Abre WhatsApp con el mensaje escrito para que te conteste. El PDF se manda aparte.</p>';
const textoWhatsApp = (p) => { const f = fraseAceptar(p), a = db.ajustes; return `Hola, te escribo por el presupuesto nº ${p.numero} de ${p.nombreObra}.\n\n${f[1]}\n\n${f[0]}\n\n${f[2]}${a.nombre ? '\n\n' + a.nombre : ''}`; };
window.pedirPorWhatsApp = () => {
    const p = presuVer; if (!p || !pideAceptar(p) || !manoObraLista(p, 'el mensaje')) return;
    window.open('https://wa.me/?text=' + encodeURIComponent(textoWhatsApp(p)), '_blank', 'noopener');
};

function renderPresupuesto() {
    const p = presuVer, c = clienteActual, e = estadoDe(p), t = totalesDePresupuesto(p), tel = String(c.tel || '').trim();
    const pasos = {
        borrador: btn('btn-primary', 'enviarPresu()', 'PDF y enviar') + botonWhatsApp(p) + botonEnlace(p) + btn('btn-dark', 'abrirFirmaPresu()', 'Que lo firme aquí') + btn('btn-light', "cambiarEstadoPresu('enviado')", 'Ya lo he enviado') + btn('btn-light', 'aceptarPorMensaje()', 'Lo ha confirmado por mensaje'),
        enviado: btn('btn-primary', 'abrirFirmaPresu()', 'Que lo firme aquí') + btn('btn-dark', 'enviarPresu()', 'Enviar el PDF') + botonWhatsApp(p) + botonEnlace(p) + btn('btn-dark', 'aceptarPorMensaje()', 'Lo ha confirmado por mensaje') + btn('btn-dark', 'recordarPresu()', 'Recordárselo por WhatsApp') + btn('btn-light', "cambiarEstadoPresu('rechazado')", 'Lo ha rechazado'),
        aceptado: (p.firma ? btn('btn-primary', 'enviarPresu()', 'Enviar el PDF firmado') : '') + btn(p.firma ? 'btn-dark' : 'btn-primary', 'materialesPresu()', 'Lista de materiales') + btn('btn-dark', 'partePresu()', 'Crear el parte de trabajo') + (p.firma ? '' : btn('btn-light', 'abrirFirmaPresu()', 'Que lo firme aquí')),
        rechazado: btn('btn-primary', 'duplicarPresu()', 'Duplicar'),
        sin: btn('btn-primary', "cambiarEstadoPresu('enviado')", 'Está enviado') + btn('btn-dark', "cambiarEstadoPresu('aceptado')", 'Está aceptado') + botonWhatsApp(p) + btn('btn-dark', 'aceptarPorMensaje()', 'Lo ha confirmado por mensaje') + btn('btn-light', "cambiarEstadoPresu('rechazado')", 'Lo rechazaron')
    }[e];
    const hist = (p.hist || []).slice().reverse().map(h => `<li><b>${esc(h.t)}</b><small>${esc(fechaES(h.f))} · ${hace(h.f)}</small></li>`).join('');
    document.getElementById('presu-cont').innerHTML = `
        <div class="ficha">
            <div class="ficha-a"><span>Nº ${esc(p.numero)} · ${esc(p.fecha)}</span>${chipEstado(p)}</div>
            <h2>${esc(p.nombreObra)}</h2>
            <button class="enlace" onclick="abrirExpediente(${c.id})">${esc(c.nombre)}</button>
            <p class="ficha-total">${fNum(t.total)} €</p>
            <p class="small">${p.iva ? `Base ${fNum(t.base)} € + IVA ${p.iva} %` : 'IVA no incluido'} · ${p.lineas.length === 1 ? '1 partida' : p.lineas.length + ' partidas'}</p>
            ${typeof htmlFaltaMO === 'function' ? htmlFaltaMO(p.lineas) + (p.firma ? '' : htmlPreciosCortos(p.lineas, p.enteros, p.extra)) : ''}${p.firma ? `<p class="firmado">✓ Firmado por ${esc(p.firma.nombre)} el ${fechaHora(p.firma.f)}</p>` : ''}
            <div class="two-btn">${tel ? `<a class="btn btn-light" href="tel:${esc(tel.replace(/[^\d+]/g, ''))}">Llamar</a>${telWhatsApp(tel) ? `<a class="btn btn-light" href="https://wa.me/${telWhatsApp(tel)}" target="_blank" rel="noopener">Escribir</a>` : ''}` : btn('btn-light', `editarCliente(${c.id})`, 'Poner su teléfono')}</div>
        </div>
        ${p.reenviar ? '<div class="notice"><span>⚠ El cliente tiene una versión anterior con este mismo número. Reenvíaselo antes de marcarlo confirmado.</span></div>' : ''}${htmlEnlace(p)}
        <p class="sub">Siguiente paso: ${siguientePaso(p).toLowerCase()}</p>
        <div class="pila">${pasos}</div>
        <p class="sub">Este presupuesto</p>
        <div class="pila">${btn('btn-light', `verPresupuestoGuardado(${p.id})`, 'Abrir y modificar')}
            ${e === 'borrador' || e === 'enviado' || p.firma ? '' : btn('btn-light', 'enviarPresu()', 'Sacar el PDF')}${e === 'rechazado' ? '' : btn('btn-light', 'duplicarPresu()', 'Duplicar')}</div>
        ${e === 'sin' ? '' : `<details class="corregir"><summary>¿Te has equivocado de estado?</summary><div class="seg">${Object.keys(ESTADOS).map(k => `<button class="${k === e ? 'on' : ''}" aria-pressed="${k === e}" onclick="corregirEstadoPresu('${k}')">${ESTADOS[k]}</button>`).join('')}</div></details>`}
        ${hist ? `<p class="sub">Historial</p><ol class="hist">${hist}</ol>` : ''}
        ${p.firma ? '<button class="btn-link-danger" onclick="quitarFirmaPresu()">Quitar la firma</button>' : ''}
        <button class="btn-link-danger" onclick="borrarPresu()">Eliminar este presupuesto</button>`;
}
const guardarYPintar = () => { const bien = guardarTodo(); if (presuVer && clienteActual) { renderPresupuesto(); window.scrollTo(0, 0); } return bien; };
// Un presupuesto firmado solo puede estar aceptado: para pasarlo a otro estado hay que quitar la firma
const sueltaFirma = (e) => { const p = presuVer; if (!p.firma || e === 'aceptado') return true; if (!confirm(`El presupuesto nº ${p.numero} está firmado por ${p.firma.nombre}. Si pasa a «${ESTADOS[e].toLowerCase()}», la firma se quita y no se puede recuperar.\n\n¿Seguir?`)) return false; retirarFirma(p); return true; };
// Modificado después de enviarlo, confirmarlo o firmarlo: el cliente tiene otra versión con el mismo número. Hasta reenviarlo no se puede dar por confirmado
const faltaReenviar = (p) => { if (!p.reenviar) return false; alert(`El cliente tiene otra versión del presupuesto nº ${p.numero}, con el mismo número. Reenvíaselo antes de marcarlo confirmado: toca «PDF y enviar» o, si ya se lo has mandado, «Ya lo he enviado».`); return true; };
// Deja apuntado qué confirmó: fecha y hora, total y huella de lo mismo que lee el cliente. Su mensaje se queda en WhatsApp o en el correo
window.aceptarPorMensaje = async () => {
    const p0 = presuVer, c0 = clienteActual; if (!p0 || p0.firma || faltaReenviar(p0)) return;
    if (p0.lineas.some(l => l.faltaMO)) return alert('Falta la mano de obra en alguna partida y el total no está completo. Ponla y envíaselo antes de darlo por confirmado.');
    const total = totalesDePresupuesto(p0).total;
    if (!confirm(`¿El cliente te ha confirmado el presupuesto nº ${p0.numero}, de ${fNum(total)} €?\n\nGuarda su mensaje.`)) return;
    const papel = papelDe(p0, c0), h = await huellaPapel(p0, c0);
    const c = db.clientes.find(x => x.id === c0.id), p = c && (c.presupuestos || []).find(x => x.id === p0.id);
    if (!p || p.firma || p.reenviar || papelDe(p, c) !== papel) return alert('El presupuesto ha cambiado mientras tanto. Míralo y vuelve a marcarlo.');
    p.acepta = { via: 'mensaje', f: new Date().toISOString(), total, h }; ponerEstado(p, 'aceptado', `Confirmado por mensaje, ${fNum(total)} €`);
    if (presuVer && presuVer.id === p.id) guardarYPintar(); else guardarTodo();
};
window.cambiarEstadoPresu = (e) => { if (e === 'aceptado' && !presuVer.firma && faltaReenviar(presuVer)) return; if (!sueltaFirma(e)) return; ponerEstado(presuVer, e, { enviado: 'Enviado al cliente', aceptado: 'El cliente lo acepta', rechazado: 'El cliente lo rechaza' }[e]); guardarYPintar(); };
window.corregirEstadoPresu = (e) => { if (e === 'aceptado' && !presuVer.firma && faltaReenviar(presuVer)) return; if (!sueltaFirma(e)) return; ponerEstado(presuVer, e, 'Estado corregido a ' + ESTADOS[e].toLowerCase()); guardarYPintar(); };

// El móvil no dice si el PDF se ha mandado o se ha guardado en Archivos: se pregunta antes de pasarlo a enviado. Si se descarga o se cancela, no.
window.trasCompartirPresu = (p, r) => {
    if (r === 'compartido' && ['borrador', 'sin'].includes(estadoDe(p)) && confirm(`¿Le has enviado al cliente el presupuesto nº ${p.numero}?\n\nAceptar: queda como enviado.\nCancelar: solo lo has guardado y sigue como estaba.`)) { ponerEstado(p, 'enviado', 'PDF compartido'); guardarTodo('El PDF sí se ha compartido, pero el presupuesto no ha quedado marcado como enviado.'); }
};
let enviandoPresu = false;
window.enviarPresu = async () => {
    if (enviandoPresu) return; enviandoPresu = true;
    let p = presuVer;
    try { trasCompartirPresu(p, await generarPDF(p, clienteActual)); } finally { enviandoPresu = false; }
    if (presuVer && presuVer.id === p.id) renderPresupuesto();
};
window.recordarPresu = () => {
    const p = presuVer, a = db.ajustes;
    const txt = `Hola, te escribo por el presupuesto nº ${p.numero} de ${p.nombreObra} (${fNum(p.total)} €). ¿Has podido mirarlo? Si tienes alguna duda, dime y lo vemos.${a.nombre ? '\n\n' + a.nombre : ''}`;
    window.open('https://wa.me/' + telWhatsApp(clienteActual.tel) + '?text=' + encodeURIComponent(txt), '_blank', 'noopener');
    apuntarHist(p, 'Recordatorio abierto en WhatsApp'); guardarTodo('El recordatorio no ha quedado apuntado en el historial.'); if (presuVer) renderPresupuesto();
};
window.materialesPresu = () => {
    const p = presuVer;
    verPresupuestoGuardado(p.id);
    if (obraEnCurso.presuId === p.id) abrirListaObra(obraEnCurso.lineas.every(l => l.soloMO));
};
window.partePresu = async () => {
    const p = presuVer;
    await nuevoParte(); cargarDesdePresupuesto(p.id);
};
window.duplicarPresu = () => {
    const o = presuVer, n = JSON.parse(JSON.stringify(o));
    ['hist', 'estado', 'estadoF', 'firma', 'enlace', 'acepta', 'prueba', 'reenviar'].forEach(k => delete n[k]);
    Object.assign(n, { id: Date.now(), numero: tomarNumeroPresu(), aceptado: false, fechaISO: hoyISO(), fecha: fechaES(hoyISO()) });
    ponerEstado(n, 'borrador', 'Copia del nº ' + o.numero);
    clienteActual.presupuestos.push(n);
    if (guardarTodo()) presuVer = n;
    if (presuVer) { renderPresupuesto(); window.scrollTo(0, 0); }
};
window.borrarPresu = () => {
    if (!confirm(`¿Eliminar el presupuesto nº ${presuVer.numero} (${presuVer.nombreObra})? No se puede recuperar.`)) return;
    anularEnlaces([presuVer]); retirarFirma(presuVer);
    clienteActual.presupuestos = clienteActual.presupuestos.filter(x => x !== presuVer);
    if (guardarTodo()) { presuVer = null; volverDePresupuesto(); }
};

// ---------- Empezar sin cliente ----------
// La misma hoja sirve para empezar (todo opcional) y para poner el cliente al sacar el PDF
let trasHojaObra = null;
const elH = (k) => document.getElementById('hobra-' + k);
function abrirHojaObra(alGuardar) {
    const guardar = !!alGuardar; trasHojaObra = alGuardar || null;
    elH('titulo').textContent = guardar ? '¿Para quién es?' : 'Nuevo presupuesto';
    elH('nombre').value = guardar && obraEnCurso.nombre !== SIN_NOMBRE ? obraEnCurso.nombre : '';
    elH('cliente').innerHTML = `<option value="">${guardar ? 'Elige un cliente' : 'Lo pongo al final'}</option><option value="nuevo">+ Cliente nuevo</option>` +
        db.clientes.slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es')).map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('');
    elH('cliente').value = guardar && !db.clientes.length ? 'nuevo' : '';
    elH('cli-nuevo').value = ''; elH('aviso').textContent = '';
    elH('ok').textContent = guardar ? 'Guardar y sacar el PDF' : 'Empezar a medir';
    cambiaClienteHoja();
    document.getElementById('hoja-obra').classList.remove('hidden');
}
const SIN_NOMBRE = 'OBRA SIN NOMBRE';
window.cambiaClienteHoja = () => elH('caja-nuevo').classList.toggle('hidden', elH('cliente').value !== 'nuevo');
window.cerrarHojaObra = () => { document.getElementById('hoja-obra').classList.add('hidden'); const f = trasHojaObra; trasHojaObra = null; if (f) f(false); };
window.aceptarHojaObra = () => {
    const v = elH('cliente').value, nuevo = elH('cli-nuevo').value.trim().toUpperCase(), nombre = elH('nombre').value.trim().toUpperCase();
    if (v === 'nuevo' && !nuevo) { elH('aviso').textContent = 'Escribe el nombre del cliente.'; return; }
    if (trasHojaObra && !v) { elH('aviso').textContent = 'Elige un cliente o crea uno nuevo.'; return; }
    if (!trasHojaObra && !confirmarPerderBorrador()) return;
    let c = v && v !== 'nuevo' ? db.clientes.find(x => String(x.id) === v) : null;
    if (v === 'nuevo') { c = { id: Date.now(), presupuestos: [], notas: '', nombre: nuevo, cif: '', tel: '', dir: '', cp: '' }; db.clientes.push(c); if (!guardarTodo()) { elH('aviso').textContent = 'NO SE HA GUARDADO el cliente. Libera espacio y vuelve a pulsar.'; return; } }
    document.getElementById('hoja-obra').classList.add('hidden');
    clienteActual = c;
    if (trasHojaObra) {
        const f = trasHojaObra; trasHojaObra = null;
        if (nombre) { obraEnCurso.nombre = nombre; document.getElementById('titulo-obra-actual').innerText = nombre; }
        guardarBorrador(); f(true); return;
    }
    obraEnCurso = nuevaObra(nombre || SIN_NOMBRE);
    borrarBorrador(); abrirPantallaTrabajo();
    if (irAMedidorAlEmpezar) { irAMedidorAlEmpezar = false; abrirMedidor('trabajo'); }
};
let irAMedidorAlEmpezar = false;
window.nuevoPresupuesto = (conMedicion) => { irAMedidorAlEmpezar = !!conMedicion; abrirHojaObra(null); };
window.pedirCliente = () => new Promise(ok => abrirHojaObra(ok));

// ---------- Botón «atrás» del móvil ----------
// Primero cierra lo que haya abierto encima; después vuelve a la pantalla de antes; en Inicio, sale de la app.
// Se guardan tantos pasos en el historial como niveles hay abiertos, siempre a raíz de un toque (Chrome ignora los demás).
const CIERRES = [['hoja-firma', () => cerrarFirmaPresu()], ['modal-calc', () => cerrarCalc()], ['modal-guardar', () => document.getElementById('guardar-volver').click()], ['hoja-obra', () => cerrarHojaObra()],
    ['hoja-material', () => cerrarHojaMaterial()], ['hoja-pick-material', () => cerrarPickMaterial()], ['hoja-lista-obra', () => cerrarListaObra()], ['hoja-placas', () => cerrarPlacas()], ['hoja-propia', () => cerrarPropia()], ['hoja-dictado', () => cerrarDictado()], ['hoja-elegir-sistema', () => elegirSistemaCancelar()]];
const abierto = (id) => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden'); };
const encima = () => CIERRES.filter(([id]) => abierto(id));
const pantallaVisible = () => { const p = document.querySelector('[id^="pantalla-"]:not(.hidden)'); return p ? p.id.slice(9) : 'inicio'; };
const nivelAtras = () => encima().length + ({ inicio: 0, clientes: 1, sistemas: 1, ajustes: 1 }[pantallaVisible()] ?? 3);
let pasosAtras = 0, saliendo = false;
function rellenarAtras() {
    const n = nivelAtras();
    while (pasosAtras < n) history.pushState({ presupro: ++pasosAtras }, '');
}
document.addEventListener('click', () => setTimeout(rellenarAtras, 60), true);
window.addEventListener('popstate', (e) => {
    const n = (e.state && e.state.presupro) || 0, atras = n < pasosAtras;
    pasosAtras = n;
    if (saliendo) { saliendo = false; return; }
    if (!atras) return;
    const capas = encima();
    if (capas.length) capas[0][1]();
    else if (pantallaVisible() !== 'inicio') {
        const v = document.querySelector('[id^="pantalla-"]:not(.hidden) .back');
        if (v) v.click(); else irAPantalla('inicio');
    } else if (n > 0) { saliendo = true; history.go(-n); return; }
    rellenarAtras();
});
if (history.state && history.state.presupro) history.replaceState(null, ''); // al recargar se empieza de cero
