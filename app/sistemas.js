// PresuPro · Materiales y sistemas
// Un sistema (p. ej. tabique doble placa) = lista de materiales por m² + mano de obra + extras + margen.
// El precio del sistema sale solo y se ofrece al medir. Cambiar el precio de un material actualiza todos los sistemas.
'use strict';

let _seqId = 0;
const idN = () => Date.now() * 100 + (_seqId++ % 100);
const uTxt = (u) => u === 'm2' ? 'm²' : u;
const fNum3 = (n) => Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const UNIDADES_MAT = ['m2', 'ml', 'ud', 'kg', 'l'];
const tipoSistemaValido = (t) => !!CONFIG_MEDIDAS[t] && ['m²', 'ml'].includes(CONFIG_MEDIDAS[t].u);
const TIPOS_SISTEMA = () => Object.keys(CONFIG_MEDIDAS).filter(tipoSistemaValido);

// Con un punto solo se entiende como decimal ("0.011"); con coma, como en España ("1.234,56")
function numDec(t) {
    const s = String(t == null ? '' : t).replace(/[€%\s]/g, '');
    if (!s) return 0;
    if (!s.includes(',') && (s.match(/\./g) || []).length === 1) { const n = parseFloat(s); return isNaN(n) ? 0 : n; }
    return parseNum(s);
}
const aTexto = (n) => (n === null || n === undefined || n === '') ? '' : String(n).replace('.', ',');

function asegurarSistemas() {
    if (!Array.isArray(db.materiales)) db.materiales = [];
    if (!Array.isArray(db.sistemas)) db.sistemas = [];
    // La versión 25 no contaba las costillas del fondo en el cajón en L: se corrige en quien ya lo tenga cargado
    db.sistemas.forEach(s => {
        if (s.nombre !== 'Cajón en L · 2 caras vistas (rincón) · placa de 13') return;
        (s.lineas || []).forEach(l => { if (l.por === 'altoL') l.por = 'altoFondo'; });
    });
}

const materialPorId = (id) => db.materiales.find(m => m.id === id);
const dtoDe = (m) => (m.dto === null || m.dto === undefined || m.dto === '') ? (Number(db.ajustes.dtoMateriales) || 0) : (Number(m.dto) || 0);
const netoMaterial = (m) => (Number(m.pvp) || 0) * (1 - dtoDe(m) / 100);

// Un material puede ir por m² (lo normal) o depender de las medidas de la pieza (campo «por»):
// ml = por metro de largo · altoL = por metro de largo y de alto · altoFondo = por metro de largo y (alto + fondo) · altoU = por metro de largo y (2 altos + fondo)
const POR_TXT = { ml: 'por ml de largo', altoL: 'por ml y metro de alto', altoFondo: 'por ml y metro de (alto + fondo)', altoU: 'por ml y metro de (2 altos + fondo)' };
const dependeDeMedidas = (s) => (s.lineas || []).some(l => l.por);
const largoDe = (l) => l.tipo === 'tabicas' ? Math.max(Number(l.m1) || 0, Number(l.m2) || 0) : (Number(l.m1) || Number(l.cantidad) || 0);

// Medida por la que se multiplica el consumo de un material en una línea medida
function baseMedida(por, l) {
    if (!por) {
        if (l.porMl && l.m2) return l.m1 * l.m2; // tabica cobrada por ml: la cinta y la pasta van por sus m² reales
        // El consumo va por m² reales de pared con sus dos caras, aunque se cobre por caras o con los huecos a medias
        const pared = (Number(l.cantidad) || 0) / (l.caras === 'dos' ? 2 : 1);
        const reales = (l.huecosLista || []).reduce((a, h) => a + h, 0);
        return Math.max(0, pared + (l.huecosLista ? (Number(l.huecos) || 0) - reales : 0)) * (l.caras === 'una' ? 0.5 : 1);
    }
    const L = largoDe(l);
    if (por === 'ml') return L;
    // Cajón medido antes sin fondo ni alto: se reparte su desarrollo a partes iguales
    const parte = (Number(l.m2) || 0) / (por === 'altoU' ? 3 : 2), H = Number(l.alto) || parte, A = Number(l.fondo) || parte;
    return L * (por === 'altoU' ? 2 * H + A : por === 'altoFondo' ? H + A : H);
}
// Pieza de referencia para enseñar un precio antes de medir
const REF_CAJON = 0.3, REF_TABICA = 0.5;
const medidaRef = (s) => s.tipo === 'cajones'
    ? { tipo: s.tipo, m1: 1, m2: REF_CAJON * (s.forma === 'U' ? 3 : 2), fondo: REF_CAJON, alto: REF_CAJON, cantidad: REF_CAJON * (s.forma === 'U' ? 3 : 2) }
    : { tipo: '', m1: 1, m2: REF_TABICA, cantidad: REF_TABICA };
const porM2 = (por, med) => por ? baseMedida(por, med) / (Number(med.cantidad) || 1) : 1;

// Sin redondear por el camino (como una hoja de cálculo); solo el precio final se redondea
function calcSistema(s, medidas) {
    const med = medidas || medidaRef(s);
    let mat = 0, faltan = 0;
    (s.lineas || []).forEach(l => {
        const m = materialPorId(l.matId);
        if (!m || !(Number(m.pvp) > 0)) { faltan++; return; } // material borrado o sin precio: el coste sería falso
        mat += (Number(l.cantidad) || 0) * porM2(l.por, med) * netoMaterial(m);
    });
    const extras = (s.extras || []).reduce((a, e) => a + (Number(e.importe) || 0), 0);
    const mo = Number(s.manoObra) || 0;
    const coste = mat + mo + extras;
    const margen = Number(s.margen) || 0;
    const beneficio = coste * margen / 100;
    return { mat, mo, extras, coste, margen, beneficio, faltan, precio: redondear(coste + beneficio) };
}
window.calcSistema = calcSistema;

// ---------- Mano de obra a cero ----------
// Un sistema con todos los materiales valorados y la mano de obra a 0 no da precio: sería presupuestar solo el material
// En lo demás (faltan precios, solo montaje, solo encintado, sin material) el precio lo pone el usuario y se comprueba con lo que se sepa
const soloMaterial = (c) => !c.faltan && c.mat > 0 && !(c.mo > 0);
// El sistema de una línea, aunque luego se haya renombrado: por su identificador, por su nombre o, en líneas antiguas, por llevar los mismos materiales
const sistemaGuardado = (l) => {
    const f = l.sistema; if (!f) return null;
    const v = db.sistemas.filter(s => s.tipo === l.tipo), n = String(f.nombre).toLowerCase(), son = (x) => x.map(m => m.matId || m.id).sort().join();
    return (f.sid && v.find(s => s.id === f.sid)) || v.find(s => s.nombre.toLowerCase() === n) || (!f.sid && f.mats && v.find(s => String(s.ref || '').toLowerCase() === n || son(s.lineas || []) === son(f.mats))) || null;
};
// Material que hay en una unidad de esta medida, con los precios de hoy y el margen. Sale de los materiales guardados en la línea:
// da igual si el sistema se ha renombrado o borrado
function materialDeLinea(l) {
    const s = l.sistema; if (!s || !(s.mats || []).length || l.tipo === 'cantoneras' || !tipoSistemaValido(l.tipo) || !(l.cantidad > 0)) return null;
    const g = sistemaGuardado(l), mo = g ? Number(g.manoObra) || 0 : 0, margen = Number(g ? g.margen : s.margen != null ? s.margen : db.ajustes.margenSistemas != null ? db.ajustes.margenSistemas : 20) || 0; // sin sistema ni margen guardado: el habitual
    if (g && !l.alcance && mismasUnidades(l)) { const c = calcSistema(g, l); if (!c.faltan) return { mat: redondear((c.mat + c.extras) * (1 + margen / 100)), margen, mo, faltan: 0 }; }
    let mat = 0, faltan = 0;
    matsDeLinea(l, s).forEach(m => {
        if (!entraMaterial(l, m, false)) return;
        const neto = precioNeto(m.id, m.u); if (!(neto > 0)) { faltan++; return; }
        mat += m.c * (m.por || l.alcance ? baseMedida(m.por, l) / l.cantidad : 1) * neto;
    });
    return { mat: redondear(mat * (1 + margen / 100)), margen, mo, faltan };
}
// El precio no pasa del material, o es clavado al del material en una partida sin material: falta la mano de obra
function precioSoloMaterial(l, k) {
    if (l.faltaMO || l.moOK || !(l.precio > 0)) return null;
    k = k || materialDeLinea(l); if (!k || !(k.mat > 0)) return null;
    if (l.soloMO) return !k.faltan && Math.abs(l.precio - k.mat) <= 0.005 ? { mat: 0, margen: 0, igual: true } : null;
    return l.precio <= k.mat + 0.005 ? { mat: k.mat, margen: k.margen, faltan: k.faltan } : null;
}
// Con material sin valorar y el sistema sin mano de obra no se puede comprobar: hace falta que el usuario lo confirme una vez
const dudaMO = (l) => {
    if (l.faltaMO || l.moOK || l.soloMO || l.alcance === 'encintado' || !(l.precio > 0)) return false;
    const k = materialDeLinea(l); return !!k && k.faltan > 0 && !(k.mo > 0) && !precioSoloMaterial(l, k) && !moVista(l, l.precio);
};
const claveMO = (l) => l.tipo + '|' + l.tarea + '|' + claveModo(modoDeLinea(l));
const moVista = (l, precio) => { const p = (db.ajustes.moVista || {})[claveMO(l)]; return p > 0 && precio >= p; };
const apuntarMOVista = (l, precio) => { (db.ajustes.moVista || (db.ajustes.moVista = {}))[claveMO(l)] = precio; asegurarGuardado(); };
window.siLlevaMO = (id) => { const l = lineaDe(id); if (!l) return; l.moOK = true; apuntarMOVista(l, l.precio); guardarBorrador(); renderMedidas(); };
const uLinea = (l) => l.unidad || (CONFIG_MEDIDAS[l.tipo] || {}).u || 'm²';
const htmlFaltaLinea = (l) => {
    const f = l.faltaMO || precioSoloMaterial(l);
    if (!f) return !dudaMO(l) ? '' : `<div class="aviso-l aviso-mo"><span><b>⚠ ¿Lleva tu mano de obra?</b> Faltan precios de materiales y el sistema tiene la mano de obra a 0: no puedo comprobarlo.</span>
        <button onclick="siLlevaMO(${l.id})">Sí, ${fNum(l.precio)} €/${uLinea(l)} ya la lleva</button><button onclick="editarLinea(${l.id})">No, corregir el precio</button></div>`;
    if (!(f.mat > 0)) return `<div class="aviso-l aviso-mo"><span><b>⚠ Falta el precio de tu trabajo.</b> ${l.faltaMO ? 'Esta partida no suma.' : 'El precio puesto es justo el del material, y esta partida va sin material.'}</span>
        <button onclick="ponerManoObra(${l.id})">Poner el precio de mi trabajo</button>${l.faltaMO ? '' : `<button onclick="confirmarSinMO(${l.id})">El precio está bien</button>`}</div>`;
    if (f.faltan) return `<div class="aviso-l aviso-mo"><span><b>⚠ Falta mano de obra.</b> ${l.faltaMO ? 'Esta partida no suma.' : `${fNum(l.precio)} €/${uLinea(l)} no pasa del material.`} El material son al menos ${fNum(f.mat)} €/${uLinea(l)}, sin contar ${f.faltan} sin precio.</span>
        <button onclick="ponerPrecioFinal(${l.id})">Poner yo el precio completo</button></div>`;
    return `<div class="aviso-l aviso-mo"><span><b>⚠ Falta mano de obra.</b> ${l.faltaMO ? `Esta partida no suma. Solo el material son ${fNum(f.mat)} €/${uLinea(l)}.` : `${fNum(l.precio)} €/${uLinea(l)} no pasa del material de tu sistema.`}</span>
        <button onclick="ponerManoObra(${l.id})">Poner la mano de obra</button><button onclick="ponerPrecioFinal(${l.id})">Poner yo el precio completo</button><button onclick="confirmarSinMO(${l.id})">Dejarla sin mano de obra</button></div>`;
};
window.htmlFaltaMO = (lineas) => {
    const n = lineas.filter(l => l.faltaMO).length; if (!n) return '';
    return `<p class="total-falta">⚠ El total no está completo: ${n === 1 ? '1 partida no suma' : n + ' partidas no suman'} porque falta la mano de obra.</p>`;
};
function cerrarPrecioLinea(l, precio, sinMO) {
    l.precio = redondear(precio); l.subtotal = redondear(l.cantidad * l.precio); delete l.faltaMO; delete l.difAplicada; if (sinMO) l.moOK = true; else delete l.moOK;
    obraEnCurso.totalManual = null; guardarBorrador(); renderMedidas();
}
const lineaDe = (id) => obraEnCurso.lineas.find(x => x.id === id);
window.ponerManoObra = (id) => {
    const l = lineaDe(id), f = l && (l.faltaMO || precioSoloMaterial(l)); if (!f) return;
    const s = sistemaGuardado(l), u = uLinea(l), t = prompt(!(f.mat > 0) ? `Precio de tu trabajo en €/${u}, sin material.` : `Mano de obra en €/${u}. Se suma al material${f.margen ? ` y lleva tu margen del ${aTexto(f.margen)} %` : ''}.`, s && s.manoObra > 0 ? aTexto(s.manoObra) : ''); if (t === null) return;
    const mo = numDec(t); if (!(mo > 0)) return alert('Escribe un importe mayor que 0.');
    if (s && f.mat > 0 && !l.alcance && !(Number(s.manoObra) > 0) && confirm(`¿Guardar ${fNum(mo)} €/${(CONFIG_MEDIDAS[l.tipo] || {}).u} de mano de obra también en tu sistema «${s.nombre}» para las próximas veces?`)) { s.manoObra = mo; asegurarGuardado(); }
    cerrarPrecioLinea(l, f.mat + mo * (1 + (Number(f.margen) || 0) / 100));
    recordarPrecio(l.tipo, l.tarea, l.precio, claveModo(modoDeLinea(l)));
};
window.ponerPrecioFinal = (id) => {
    const l = lineaDe(id), f = l && (l.faltaMO || precioSoloMaterial(l)); if (!f) return;
    const t = prompt(`Tu precio completo en €/${uLinea(l)}, con material y mano de obra.`, ''); if (t === null) return;
    const p = numDec(t); if (!(p > 0)) return alert('Escribe un precio mayor que 0.');
    const corto = p <= f.mat; if (corto && !confirm(`${fNum(p)} € no pasa del material, que ya son ${fNum(f.mat)}. ¿Es correcto?`)) return;
    cerrarPrecioLinea(l, p, corto || f.faltan > 0); if (f.faltan && !corto) apuntarMOVista(l, p);
    if (!corto) recordarPrecio(l.tipo, l.tarea, l.precio, claveModo(modoDeLinea(l)));
};
window.confirmarSinMO = (id) => {
    const l = lineaDe(id), f = l && (l.faltaMO || precioSoloMaterial(l)); if (!f) return;
    const p = l.faltaMO ? f.mat : l.precio;
    if (f.igual) { if (confirm(`¿${fNum(p)} €/${uLinea(l)} es el precio de tu trabajo, sin material?`)) cerrarPrecioLinea(l, p, true); return; }
    if (confirm(`La partida se queda en ${fNum(p)} €/${uLinea(l)}, solo el material. Tu trabajo no se cobra en ella.\n\n¿Seguro?`)) cerrarPrecioLinea(l, p, true);
};
// ---------- Precio y material real ----------
// Son dos cosas distintas y no se mezclan:
//  · Falta por geometría: lo que la partida gasta de verdad y el precio, que sale de consumos medios, no cuenta. Se puede sumar al precio
//  · Sobrante por comprar entero: lo que queda de cajas, rollos, sacos, placas y barras. Se lo lleva el instalador: es stock y no se cobra,
//    salvo los materiales que marque para cobrar enteros (obra.enteros)
// Ningún precio cambia solo: se marca la partida y el usuario pulsa. l.difAplicada es lo que ya lleva sumado su precio
const nMedida = (n, u) => fNum(n) + ' ' + (u === 'ml' ? 'm' : uTxt(u));
const margenDe = (l) => { const g = sistemaGuardado(l), s = l.sistema || {}; return Number(g ? g.margen : s.margen != null ? s.margen : db.ajustes.margenSistemas) || 0; };
// Precio de un material en la unidad con la que se midió. Si luego se le ha cambiado la unidad, no hay precio que valga
const precioNeto = (id, u) => { const x = materialPorId(id); return x && x.unidad === u ? netoMaterial(x) : 0; };
const mismasUnidades = (l) => ((l.sistema || {}).mats || []).every(m => { const x = materialPorId(m.id); return !x || x.unidad === m.u; });
const gastaMaterial = (l) => !l.soloMO && l.cantidad > 0 && tipoSistemaValido(l.tipo) && !!sistemaDeLinea(l);
// Lo que se compra entero es de toda la obra: una caja sirve para varias partidas y se cuenta una vez
function cuentasObra(lineas, enteros, extra) {
    const v = lineas.filter(gastaMaterial), hay = v.some(l => l.tipo === 'cantoneras'), uso = new Map();
    v.forEach(l => { const s = sistemaDeLinea(l); matsDeLinea(l, s).forEach(m => {
        if (!entraMaterial(l, m, hay)) return;
        const k = m.id + '|' + m.u, x = uso.get(k) || { k, id: m.id, u: m.u, n: m.n, gasto: 0, de: [] }, q = medidaReal(l, s, m).q;
        x.gasto += q; x.de.push({ l, q }); uso.set(k, x);
    }); });
    const cu = { sobras: [], sinPrecio: [], cobrar: new Map(), sinSitio: 0 }, marcados = new Set(enteros || []);
    // La misma compra que enseña la lista, con el «material de más» de esa obra
    calcListaObra(v, extraDe({ extra })).mats.forEach(r => {
        const x = uso.get(r.k); if (!x || !(x.gasto > 0)) return;
        const trae = r.compra, sobra = trae - x.gasto, neto = precioNeto(x.id, x.u); if (!(sobra > 0.005)) return;
        if (!(neto > 0)) { cu.sinPrecio.push(x.n); return; }
        const parte = (de) => { const t = de.reduce((a, y) => a + y.q, 0); return de.map(y => ({ l: y.l, e: sobra * neto * y.q / t * (1 + margenDe(y.l) / 100) })); };
        const cobra = marcados.has(r.k), venta = parte(x.de).reduce((a, y) => a + y.e, 0);
        cu.sobras.push({ k: r.k, n: x.n, u: r.u, sobra, txt: r.f && r.piezas ? `${piezasTxt(r)} de ${formatoTxt(r)}` : nMedida(trae, r.u), coste: sobra * neto, venta, cobra });
        if (!cobra) return;
        // Se cobra entre las partidas que ya tienen precio: ninguna parte se queda en una partida pendiente
        const con = x.de.filter(y => !y.l.faltaMO && y.l.precio > 0); if (!con.length) { cu.sinSitio += venta; return; }
        parte(con).forEach(y => cu.cobrar.set(y.l, (cu.cobrar.get(y.l) || 0) + y.e));
    });
    return cu;
}
// Precio sin lo sumado, y precio con otra cantidad sumada. Siempre se parte del primero: sumar y quitar no acumula céntimos
const precioBase = (l) => l.difAplicada ? Math.floor(Number(((l.precio - l.difAplicada / l.cantidad) * 100).toFixed(4))) / 100 : l.precio;
const precioConDif = (l, eur) => Math.ceil(Number(((precioBase(l) + ((l.difAplicada || 0) + eur) / l.cantidad) * 100).toFixed(4))) / 100;
// eur > 0: al precio le falta · eur < 0: lleva sumado de más
function faltaPrecio(l, cu) {
    if (!gastaMaterial(l) || l.faltaMO || !(l.precio > 0)) return null;
    const det = [], sin = [], s = sistemaDeLinea(l), margen = margenDe(l); let mas = 0, valorados = 0;
    if (l.alcance !== 'encintado' && l.tipo !== 'cantoneras') matsDeLinea(l, s).forEach(m => {
        if (!entraMaterial(l, m, false)) return;
        const real = medidaReal(l, s, m).q, cobra = m.c * (m.por ? baseMedida(m.por, l) : l.cantidad), neto = precioNeto(m.id, m.u);
        if (neto > 0) { mas += (real - cobra) * neto; valorados++; }
        if (real - cobra > 0.005) (neto > 0 ? det : sin).push({ n: m.n, u: m.u, real, cobra });
    });
    const geoTodo = det.length ? redondear(mas * (1 + margen / 100)) : 0, geo = Math.max(0, geoTodo), ent = redondear(cu.cobrar.get(l) || 0), tocan = Math.max(0, redondear(geoTodo + ent)), lleva = l.difAplicada || 0;
    let eur = redondear(tocan - lleva);
    if (eur > 0) { const g = sistemaGuardado(l); if (g && !l.alcance && mismasUnidades(l)) { const c = calcSistema(g, l); if (!c.faltan && c.mo > 0) eur = Math.max(0, redondear(eur - Math.max(0, precioBase(l) - c.precio) * l.cantidad)); } } // tu precio, sin lo sumado, ya cubre todo o parte
    if (eur < 0 && !mismasUnidades(l)) eur = 0; // sin precio en su unidad no se puede decir que sobre
    if (!eur) return sin.length && valorados && !lleva ? { eur: 0, geo: 0, ent: 0, det: [], sin, margen, tocan, lleva } : null;
    const pGeo = Math.max(0, Math.min(eur, redondear(geo - lleva)));
    return { eur, geo: pGeo, ent: eur > 0 ? redondear(eur - pGeo) : 0, det, sin, margen, tocan, lleva };
}
const cuentasAqui = () => cuentasObra(obraEnCurso.lineas, obraEnCurso.enteros, obraEnCurso.extra);
const htmlFaltaPrecio = (l) => {
    const f = faltaPrecio(l, cuentasAqui()); if (!f) return '';
    const uno = (d) => `<br>${esc(d.n)}: la obra pide ${nMedida(d.real, d.u)} y el precio cuenta ${nMedida(d.cobra, d.u)}.`, u = uLinea(l), m = f.margen ? `, con tu margen del ${aTexto(f.margen)} %` : '';
    if (!f.eur) return `<div class="aviso-l"><span>La obra pide más material del que cuenta el precio medio.${f.sin.map(uno).join('')}<br>Ponle precio en «Mis materiales y precios» y te digo cuánto es en euros.</span></div>`;
    const cambio = `<small>de ${fNum(l.precio)} a ${fNum(precioConDif(l, f.eur))} €/${u}</small></button></div>`;
    if (f.eur < 0) return `<div class="aviso-l aviso-dif"><span><b>⚠ Revisa: el precio lleva ${fNum(-f.eur)} € de más.</b> Le sumaste ${fNum(f.lleva)} € y con las partidas de ahora ${f.tocan ? 'tocan ' + fNum(f.tocan) + ' €' : 'no toca nada'}. El sobrante que te llevas no se cobra, y un envase compartido se cobra una sola vez.</span>
        <button onclick="aplicarDiferencia(${l.id})">Quitar ${fNum(-f.eur)} € del precio${cambio}`;
    return `<div class="aviso-l aviso-dif"><span>${f.geo ? `<b>⚠ Falta por geometría: ${fNum(f.geo)} €</b>${m}.${f.det.concat(f.sin).map(uno).join('')}${f.sin.length ? `<br>Sin contar ${f.sin.length === 1 ? 'el material' : 'los ' + f.sin.length + ' materiales'} sin precio.` : ''}` : ''}${f.ent ? `${f.geo ? '<br>' : ''}<b>Material que cobras entero: ${fNum(f.ent)} €</b>${m}.` : ''}</span>
        <button onclick="aplicarDiferencia(${l.id})">Sumar ${fNum(f.eur)} € al precio${cambio}`;
};
window.aplicarDiferencia = (id) => {
    const l = lineaDe(id), f = l && faltaPrecio(l, cuentasAqui()); if (!f || !f.eur) return;
    const p = precioConDif(l, f.eur), d = redondear((l.difAplicada || 0) + f.eur);
    l.precio = p; l.subtotal = redondear(l.cantidad * p); if (d > 0) l.difAplicada = d; else delete l.difAplicada;
    obraEnCurso.totalManual = null; guardarBorrador(); renderMedidas();
};
window.htmlPreciosCortos = (lineas, enteros, extra) => {
    const cu = cuentasObra(lineas, enteros, extra), v = lineas.map(l => faltaPrecio(l, cu)).filter(f => f && f.eur), a = v.filter(f => f.eur > 0), b = v.filter(f => f.eur < 0), suma = (x) => fNum(Math.abs(x.reduce((t, f) => t + f.eur, 0))), n = (x) => x.length === 1 ? '1 partida' : x.length + ' partidas';
    return (a.length ? `<p class="total-falta aviso-dif">⚠ Al precio de ${n(a)} le faltan ${suma(a)} €. Está marcado en cada partida.</p>` : '') +
        (b.length ? `<p class="total-falta aviso-dif">⚠ El precio de ${n(b)} lleva ${suma(b)} € de más. Revísalo en cada partida.</p>` : '');
};
// Lo que te llevas al terminar: solo información. Se puede marcar un material que no vayas a reutilizar, caduque o se quede el cliente
var sobranteAbierto = false;
window.htmlSobrante = () => {
    const cu = cuentasAqui(); if (!cu.sobras.length) return '';
    const t = (v, k) => redondear(v.reduce((a, x) => a + x[k], 0)), mio = cu.sobras.filter(x => !x.cobra), suyo = cu.sobras.filter(x => x.cobra);
    return `<div class="group sobrante"><h3>Sobrante que te llevas: ${fNum(t(mio, 'venta'))} €</h3>
        <p class="small">${mio.length ? `${extraLista() ? `Con el ${aTexto(extraLista())} % de material de más de esta obra. ` : ''}Es tu stock y no se cobra en este presupuesto. A ti te cuesta <b>${fNum(t(mio, 'coste'))} €</b>; con tu margen serían ${fNum(t(mio, 'venta'))} €.` : 'Has marcado todo para cobrarlo entero.'}</p>
        ${suyo.length ? `<p class="small"><b>Marcado para cobrar entero: ${fNum(t(suyo, 'venta'))} €</b> (coste ${fNum(t(suyo, 'coste'))} €). Se suma con el botón de cada partida.${cu.sinSitio > 0.005 ? ` ${fNum(cu.sinSitio)} € esperan a que pongas precio a la partida que lo usa.` : ''}</p>` : ''}
        <details ${sobranteAbierto ? 'open' : ''} ontoggle="sobranteAbierto = this.open"><summary>Ver materiales, o cobrar alguno entero</summary>
        <p class="small">Marca solo lo que no puedas reutilizar, caduque o se quede el cliente.</p>
        ${cu.sobras.map(x => `<label class="check-l"><input type="checkbox" ${x.cobra ? 'checked' : ''} onchange="marcarEntero('${esc(x.k)}', this.checked)"><span>${esc(x.n)}<small>Compras ${esc(x.txt)} y sobran ${nMedida(x.sobra, x.u)}. Coste ${fNum(x.coste)} €, con margen ${fNum(x.venta)} €</small></span></label>`).join('')}
        ${cu.sinPrecio.length ? `<p class="small">Sin contar, porque no tienen precio en la unidad con que se midieron: ${esc(cu.sinPrecio.join(', '))}.</p>` : ''}</details></div>`;
};
window.marcarEntero = (k, si) => {
    const v = (obraEnCurso.enteros || []).filter(x => x !== k); if (si) v.push(k);
    obraEnCurso.enteros = v; guardarBorrador(); renderMedidas();
};

// Puerta única antes del PDF y de la firma. Lo que ya se ha confirmado al guardar no se pregunta dos veces seguidas
let puertaPasada = '';
window.manoObraLista = (p, que, nuevo) => {
    const h = huella(p.lineas); if (puertaPasada === h) { puertaPasada = ''; return true; }
    const lista = (v) => v.map(l => '• ' + tituloLinea(l) + (l.zona ? ' (' + l.zona + ')' : '')).join('\n');
    const faltan = p.lineas.filter(l => l.faltaMO);
    if (faltan.length) { alert(`No saco ${que}: falta la mano de obra y estas partidas no suman.\n\n${lista(faltan)}\n\n${nuevo ? 'No se ha gastado número de presupuesto. La medición sigue abierta: pon la mano de obra y vuelve a pulsar PDF.' : 'El presupuesto está guardado. Toca «Abrir y modificar» y pon la mano de obra.'}`); return false; }
    if (p.firma) return true;
    const cu = cuentasObra(p.lineas, p.enteros, p.extra), dudas = p.lineas.filter(l => precioSoloMaterial(l)), sinVer = p.lineas.filter(dudaMO), cortos = p.lineas.map(l => ({ l, f: faltaPrecio(l, cu) })).filter(x => x.f && x.f.eur);
    if (dudas.length && !confirm(`Revisa antes de sacar ${que}: el precio de estas partidas no pasa del material. Parece que falta la mano de obra.\n\n${lista(dudas)}\n\n¿Seguir de todas formas?`)) return false;
    if (sinVer.length && !confirm(`Revisa antes de sacar ${que}: en estas partidas faltan precios de materiales y no puedo comprobar que lleven tu mano de obra.\n\n${lista(sinVer)}\n\n¿La llevan?`)) return false;
    if (cortos.length && !confirm(`Revisa antes de sacar ${que}: el precio de estas partidas no cuadra con el material de la obra.\n\n${cortos.map(x => '• ' + tituloLinea(x.l) + (x.l.zona ? ' (' + x.l.zona + ')' : '') + (x.f.eur > 0 ? ': faltan ' : ': lleva de más ') + fNum(Math.abs(x.f.eur)) + ' €').join('\n')}\n\nPuedes ajustarlo con el botón de cada partida.\n\n¿Seguir con el precio como está?`)) return false;
    if (nuevo) puertaPasada = h;
    return true;
};
window.sistemasDeTipo = (t) => (db.sistemas || []).filter(s => s.tipo === t);

// ---------- Pantalla: lista de sistemas ----------
window.renderSistemas = () => {
    asegurarSistemas();
    marcarAvisoSistemasVisto();
    const cont = document.getElementById('sistemas-lista');
    if (!cont) return;
    if (!db.sistemas.length) {
        cont.innerHTML = `<h3 class="h-sec">Aún no tienes sistemas</h3>
            <p class="lead">Lo más rápido es partir de los habituales y poner tus precios.</p>
            <button class="btn btn-primary btn-big" onclick="cargarSistemasPartida()">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/></svg>
                <span><b>Cargar sistemas habituales</b><small>Sin precios: pones los tuyos</small></span>
            </button>
            <button class="btn btn-outline" style="margin-top:12px" onclick="cargarEjemploSistemas()">Ver un ejemplo con precios</button>
            <button class="btn-link" style="display:block;margin:6px auto 0" onclick="nuevoSistema()">+ Crear uno desde cero</button>`;
        return;
    }
    cont.innerHTML = db.sistemas.map(s => {
        const c = calcSistema(s), u = (CONFIG_MEDIDAS[s.tipo] || {}).u || 'm²';
        return `<button onclick="abrirSistema(${s.id})" class="row-client">
            <div><div class="name">${esc(s.nombre)}</div><div class="meta">${esc((CONFIG_MEDIDAS[s.tipo] || {}).n || '')}${c.faltan ? ' · ⚠ faltan ' + c.faltan + (c.faltan === 1 ? ' precio' : ' precios') : ' · coste ' + fNum(c.coste) + ' €/' + u}</div>${soloMaterial(c) ? '<div class="falta-mo">⚠ Falta la mano de obra</div>' : ''}</div>
            <div class="amount">${c.faltan || soloMaterial(c) ? '—' : fNum(c.precio) + ' €/' + u}</div></button>`;
    }).join('') + `<button class="btn btn-primary" style="margin-top:14px" onclick="nuevoSistema()">+ Nuevo sistema</button>
        <button class="btn-link" style="display:block;margin:8px auto 0" onclick="cargarSistemasPartida()">+ Añadir los sistemas habituales (sin precios)</button>`;
};

// ---------- Pantalla: materiales ----------
window.renderMateriales = () => {
    asegurarSistemas();
    const inp = document.getElementById('mat-dto');
    if (inp && document.activeElement !== inp) inp.value = aTexto(db.ajustes.dtoMateriales || 0);
    listaMateriales();
};

function listaMateriales() {
    const cont = document.getElementById('materiales-lista');
    if (!cont) return;
    const q = (document.getElementById('mat-buscar') || {}).value || '';
    const lista = db.materiales.filter(m => m.nombre.toLowerCase().includes(q.trim().toLowerCase()))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    if (!db.materiales.length) { cont.innerHTML = '<div class="empty"><b>Sin materiales</b>Añade tu primer material con su precio de tarifa.</div>'; return; }
    if (!lista.length) { cont.innerHTML = '<div class="empty">Ningún material se llama así.</div>'; return; }
    cont.innerHTML = lista.map(m => `<button onclick="editarMaterial(${m.id})" class="row-client">
        <div><div class="name">${esc(m.nombre)}</div><div class="meta">${uTxt(m.unidad)} · ${Number(m.pvp) > 0 ? 'tarifa ' + fNum3(m.pvp) + ' €' : '⚠ pon tu precio'}${m.dto !== null && m.dto !== undefined && m.dto !== '' ? ' · dto. propio ' + aTexto(m.dto) + ' %' : ''}</div></div>
        <div class="amount">${Number(m.pvp) > 0 ? fNum3(netoMaterial(m)) + ' €' : '—'}</div></button>`).join('');
}
window.filtrarMateriales = listaMateriales;

window.cambiarDtoGeneral = (v) => {
    const n = numDec(v);
    db.ajustes.dtoMateriales = n >= 0 && n < 100 ? n : 0;
    asegurarGuardado();
    listaMateriales();
};

// ---------- Hoja: crear / editar un material ----------
let matEd = null;
window.nuevoMaterial = (alGuardar) => abrirHojaMaterial({ id: null, nombre: '', unidad: 'm2', pvp: '', dto: '' }, alGuardar);
window.editarMaterial = (id) => { const m = materialPorId(id); if (m) abrirHojaMaterial(Object.assign({}, m), null); };

function abrirHojaMaterial(m, alGuardar) {
    matEd = { m, alGuardar, base: huella(m) };
    document.getElementById('hoja-material-titulo').textContent = m.id ? 'Editar material' : 'Nuevo material';
    document.getElementById('mat-nombre').value = m.nombre;
    document.getElementById('mat-unidad').innerHTML = UNIDADES_MAT.map(u => `<option value="${u}" ${u === m.unidad ? 'selected' : ''}>${uTxt(u)}</option>`).join('');
    document.getElementById('mat-pvp').value = aTexto(m.pvp);
    document.getElementById('mat-dto-propio').value = aTexto(m.dto);
    document.getElementById('mat-dto-propio').placeholder = 'General (' + aTexto(db.ajustes.dtoMateriales || 0) + ' %)';
    document.getElementById('mat-borrar').classList.toggle('hidden', !m.id);
    document.getElementById('mat-aviso').textContent = '';
    document.getElementById('hoja-material').classList.remove('hidden');
}

window.cerrarHojaMaterial = () => { document.getElementById('hoja-material').classList.add('hidden'); matEd = null; };

// Dónde se usa un material, para no cambiarle la unidad por debajo
function usosMaterial(id) {
    const lleva = (ls) => (ls || []).some(l => l.sistema && (l.sistema.mats || []).some(m => m.id === id)), b = leerBorrador();
    const ss = db.sistemas.filter(s => (s.lineas || []).some(l => l.matId === id)), ps = db.clientes.flatMap(c => c.presupuestos || []).filter(p => lleva(p.lineas)), medida = lleva(obraEnCurso.lineas) || !!b && lleva(b.obra.lineas);
    const v = [ss.length && (ss.length === 1 ? `el sistema «${ss[0].nombre}»` : ss.length + ' sistemas'), ps.length && (ps.length === 1 ? `el presupuesto nº ${ps[0].numero}` : ps.length + ' presupuestos'), medida && 'la medición sin terminar'].filter(Boolean);
    return v.length ? `lo ${v.length > 1 || ss.length > 1 || ps.length > 1 ? 'usan' : 'usa'} ${v.join(', ').replace(/, ([^,]*)$/, ' y $1')}` : '';
}

window.guardarMaterial = () => {
    if (!matEd) return;
    const nombre = document.getElementById('mat-nombre').value.trim();
    const pvp = numDec(document.getElementById('mat-pvp').value);
    const dtoTxt = document.getElementById('mat-dto-propio').value.trim();
    const aviso = (t) => { document.getElementById('mat-aviso').textContent = t; };
    if (!nombre) return aviso('Escribe el nombre del material.');
    if (!(pvp > 0)) return aviso('Escribe el precio de tarifa.');
    const dto = dtoTxt === '' ? null : numDec(dtoTxt);
    if (dto !== null && (dto < 0 || dto >= 100)) return aviso('El descuento debe estar entre 0 y 99.');
    const unidad = document.getElementById('mat-unidad').value;
    let id = matEd.m.id;
    if (id) {
        const m = materialPorId(id);
        if (m && huella(m) !== matEd.base) return aviso('Este material se ha cambiado en otra ventana. Cierra y ábrelo otra vez.');
        const usos = m && unidad !== m.unidad ? usosMaterial(id) : '';
        if (usos) return aviso(`No se puede cambiar la unidad: ${usos}, con sus cantidades en ${uTxt(m.unidad)}. Crea un material nuevo con la unidad ${uTxt(unidad)}.`);
        if (m) { m.nombre = nombre; m.unidad = unidad; m.pvp = pvp; m.dto = dto; }
    } else {
        id = idN();
        db.materiales.push({ id, nombre, unidad, pvp, dto });
    }
    if (!guardarTodo()) return aviso('NO SE HA GUARDADO. Revisa y vuelve a pulsar Guardar.');
    const cb = matEd.alGuardar;
    cerrarHojaMaterial();
    renderMateriales();
    if (cb) cb(id);
    if (!document.getElementById('pantalla-sistemas').classList.contains('hidden')) renderSistemas();
};

window.borrarMaterial = () => {
    if (!matEd || !matEd.m.id) return;
    const usados = db.sistemas.filter(s => (s.lineas || []).some(l => l.matId === matEd.m.id));
    if (usados.length) return alert('No se puede borrar: lo usan ' + usados.map(s => s.nombre).join(', ') + '. Quítalo antes de esos sistemas.');
    if (!confirm('¿Borrar este material?')) return;
    db.materiales = db.materiales.filter(m => m.id !== matEd.m.id);
    if (guardarTodo()) { cerrarHojaMaterial(); renderMateriales(); }
};

// ---------- Editor de un sistema ----------
let sisEd = null, sisBase = ''; // sisBase: cómo estaba al abrirlo
const clonar = (o) => JSON.parse(JSON.stringify(o));
const unidadSis = () => (CONFIG_MEDIDAS[sisEd.tipo] || {}).u || 'm²';

window.nuevoSistema = () => {
    sisEd = { id: null, nombre: '', tipo: 'tabiques', lineas: [], manoObra: 0, extras: [], margen: db.ajustes.margenSistemas != null ? db.ajustes.margenSistemas : 20 };
    irAPantalla('sistema'); renderEditorSistema();
};
window.abrirSistema = (id) => {
    const s = db.sistemas.find(x => x.id === id); if (!s) return;
    sisEd = clonar(s); sisBase = huella(s); irAPantalla('sistema'); renderEditorSistema();
};

// De aquí salen los montantes contados y los avisos de altura: se guardan en el sistema, no dependen de cómo se llame
const llevaMontante = (s) => (s.lineas || []).some(l => { const m = materialPorId(l.matId); return m && /^montante/i.test(nomTec({ n: m.nombre, u: m.unidad, b: l.b })); });
const conGeo = (s) => TIPOS_DE_PIE.includes(s.tipo) || (s.tipo === 'techos' && !!dato(s, 'luz'));
function avisosGeo(s) {
    if (!conGeo(s)) return [];
    const paso = pasoDe(s), nom = pasoDe(s.nombre), r = [];
    if (llevaMontante(s) && !paso) r.push('Sin la separación, los montantes salen por consumo medio: no se cuentan uno a uno y pueden faltar.');
    if (!llevaMontante(s) && paso && !refDe(s)) r.push('Ningún material se reconoce como montante, así que no se cuentan. Su nombre tiene que empezar por «Montante» y llevar el ancho: Montante 48.');
    if (nom && paso && nom !== paso) r.push(`El nombre dice a ${nom * 1000} y la separación puesta es ${paso * 1000}. Vale la puesta aquí.`);
    if (llevaMontante(s) && ['tabiques', 'trasdosados'].includes(s.tipo) && !alturaMax(s)) r.push('Sin la altura máxima no te aviso si la pared es demasiado alta.');
    return r;
}
function htmlGeo(s) {
    if (!conGeo(s)) return '';
    const paso = pasoDe(s), alt = alturaMax(s), luz = dato(s, 'luz'), mult = dato(s, 'mult') || 1;
    const sel = (t, k, v, ops) => `<label class="field"><span>${t}</span><select class="input" onchange="sisGeo('${k}', this.value)">${ops.map(([x, n]) => `<option value="${x}" ${Number(x) === Number(v) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
    return `<div class="group" id="sis-geo"><h3>Montantes y altura</h3><p class="small" style="margin:0 0 6px">Van guardados en el sistema: puedes cambiarle el nombre sin perderlos.</p>
        ${sel('Separación entre montantes', 'paso', paso, [[0, 'Sin indicar'], [0.4, '400 mm'], [0.5, '500 mm'], [0.6, '600 mm']].concat(paso && ![0.4, 0.5, 0.6].includes(paso) ? [[paso, paso * 1000 + ' mm']] : []))}
        ${sel('Montantes en cada posición', 'mult', mult, [[1, 'Uno'], [2, 'Dos (en H, en cajón o doble estructura)']])}
        ${s.tipo === 'tabiques' ? sel('Estructura', 'dob', doble(s), [[1, 'Una'], [2, 'Doble (dos canales en el suelo)']]) : ''}
        ${s.tipo === 'techos' ? `<label class="field"><span>Ancho máximo sin cuelgues (m)</span><input inputmode="decimal" value="${aTexto(luz)}" oninput="sisGeo('luz', this.value)"></label>`
        : `<label class="field"><span>Altura máxima (m), según el fabricante</span><input inputmode="decimal" value="${alt ? aTexto(alt[0]) : ''}" placeholder="Sin indicar" oninput="sisGeo('alt', this.value)"></label>`}
        <div id="sis-geo-aviso"></div></div>`;
}
window.sisGeo = (k, v) => {
    const n = numDec(v);
    if (k === 'alt') { const a = alturaMax(sisEd); sisEd.alt = n > 0 ? (a && a[0] === n ? a.slice() : [n]) : []; }
    else if (k === 'luz') { if (n > 0) sisEd.luz = n; } else sisEd[k] = n;
    pintarAvisoGeo();
};
const pintarAvisoGeo = () => { const el = document.getElementById('sis-geo-aviso'); if (el) el.innerHTML = avisosGeo(sisEd).map(t => `<p class="falta-mo">⚠ ${esc(t)}</p>`).join(''); };

function renderEditorSistema() {
    const u = unidadSis(), ref = refDe(sisEd), dif = cambiosTabla(sisEd);
    document.getElementById('sistema-titulo').textContent = sisEd.id ? 'Editar sistema' : 'Nuevo sistema';
    const lineas = sisEd.lineas.map((l, i) => {
        const m = materialPorId(l.matId);
        if (!m) return `<div class="sl"><div class="sl-name"><b>Material borrado</b></div><span></span><span></span><button class="mini del" aria-label="Quitar" onclick="sisQuitarLinea(${i})">${ICON.trash}</button></div>`;
        return `<div class="sl"><div class="sl-name"><b>${esc(m.nombre)}</b><small>${uTxt(m.unidad)}${l.por ? ' ' + POR_TXT[l.por] : ''} · ${Number(m.pvp) > 0 ? 'neto ' + fNum3(netoMaterial(m)) + ' €' : '⚠ sin precio'}</small></div>
            <input class="input" inputmode="decimal" aria-label="Cantidad de ${esc(m.nombre)} por ${u}" value="${aTexto(l.cantidad)}" oninput="sisLinea(${i}, this.value)">
            <span class="sl-cost" id="slc-${i}">${fNum((Number(l.cantidad) || 0) * porM2(l.por, medidaRef(sisEd)) * netoMaterial(m))} €</span>
            <button class="mini del" aria-label="Quitar" onclick="sisQuitarLinea(${i})">${ICON.trash}</button></div>`;
    }).join('');
    const extras = sisEd.extras.map((e, i) => `<div class="sl ex"><input class="input" type="text" placeholder="Extra (p. ej. retirada de runa)" value="${esc(e.nombre)}" oninput="sisExtra(${i}, 'nombre', this.value)">
        <input class="input" inputmode="decimal" placeholder="€/${u}" aria-label="Importe del extra por ${u}" value="${aTexto(e.importe)}" oninput="sisExtra(${i}, 'importe', this.value)">
        <button class="mini del" aria-label="Quitar extra" onclick="sisQuitarExtra(${i})">${ICON.trash}</button></div>`).join('');
    document.getElementById('sistema-form').innerHTML = `
        <label class="field"><span>Nombre del sistema</span><input id="sis-nombre" type="text" value="${esc(sisEd.nombre)}" placeholder="p. ej. Tabique 74/48 doble placa" oninput="sisEd_set('nombre', this.value)"></label>
        <label class="field"><span>Se ofrece al medir en</span><select id="sis-tipo" class="input" onchange="sisEd_set('tipo', this.value); renderEditorSistema()">
            ${TIPOS_SISTEMA().map(t => `<option value="${t}" ${t === sisEd.tipo ? 'selected' : ''}>${CONFIG_MEDIDAS[t].n} (€/${CONFIG_MEDIDAS[t].u})</option>`).join('')}</select></label>
        <div class="group"><h3>${dependeDeMedidas(sisEd) ? 'Materiales' : 'Materiales por ' + u}</h3>${dependeDeMedidas(sisEd) ? '<p class="small" style="margin:0 0 6px">Por m², salvo donde se indica.</p>' : ''}
            ${ref && ref.fuente ? `<p class="small" style="margin:0 0 6px">Consumos: ${esc(ref.fuente)}.${ref.nota ? ' ' + esc(ref.nota) : ''}</p>` : ''}
            ${dif.length ? `<details class="small"><summary>Consumos distintos a los de la tabla (${dif.length})</summary>${dif.map(esc).join('<br>')}<br><button class="btn-link" onclick="sisPonerTabla()">Poner los de la tabla</button></details>` : ''}
            ${lineas || '<p class="small">Añade los materiales y cuánto entra de cada uno por ' + u + '.</p>'}
            <button class="btn btn-light" style="margin-top:10px" onclick="sisElegirMaterial()">+ Añadir material</button></div>
        ${htmlGeo(sisEd)}
        <div class="group"><h3>Mano de obra y extras</h3>
            ${sisEd.horas ? `<p class="small-p" style="margin-top:0">Referencia: ${aTexto(sisEd.horas)} h de trabajo por ${u} (oficial + ayudante). Multiplícalo por tu coste por hora.</p>` : ''}
            <label class="field"><span>Mano de obra (€/${u})</span><input inputmode="decimal" value="${aTexto(sisEd.manoObra || '')}" placeholder="0" oninput="sisEd_set('manoObra', numDec(this.value))"></label>
            ${extras}
            <button class="btn btn-light" onclick="sisAddExtra()">+ Añadir extra (runa, acopio…)</button></div>
        <label class="field"><span>Margen de beneficio sobre el coste (%)</span><input inputmode="decimal" value="${aTexto(sisEd.margen)}" oninput="sisEd_set('margen', numDec(this.value))"></label>
        <div class="total-card" id="sis-resumen"></div>
        <button class="btn btn-primary" style="margin-top:18px" onclick="guardarSistema()">Guardar sistema</button>
        ${sisEd.id ? '<button class="btn btn-light" style="margin-top:10px" onclick="duplicarSistema()">Duplicar</button><button class="btn-link-danger" onclick="borrarSistema()">Borrar este sistema</button>' : ''}`;
    actualizarResumenSis(); pintarAvisoGeo();
}
window.renderEditorSistema = renderEditorSistema;

window.sisEd_set = (campo, v) => { sisEd[campo] = v; actualizarResumenSis(); if (campo === 'nombre') pintarAvisoGeo(); };

function actualizarResumenSis() {
    const el = document.getElementById('sis-resumen'); if (!el) return;
    const c = calcSistema(sisEd), u = unidadSis();
    sisEd.lineas.forEach((l, i) => { const s = document.getElementById('slc-' + i), m = materialPorId(l.matId); if (s && m) s.textContent = fNum((Number(l.cantidad) || 0) * porM2(l.por, medidaRef(sisEd)) * netoMaterial(m)) + ' €'; });
    el.innerHTML = `<div class="ruler thin" aria-hidden="true"></div>
        ${c.faltan ? `<div class="kv adj"><span>⚠ Faltan ${c.faltan} ${c.faltan === 1 ? 'precio' : 'precios'} de materiales: este precio no es real</span></div>` : ''}
        ${soloMaterial(c) ? '<p class="falta-mo">⚠ Falta la mano de obra. Este precio es solo el material: no se aplicará al medir hasta que la pongas.</p>' : ''}
        <div class="kv"><span>Materiales</span><span>${fNum(c.mat)} €</span></div>
        <div class="kv"><span>Mano de obra</span><span>${fNum(c.mo)} €</span></div>
        <div class="kv"><span>Extras</span><span>${fNum(c.extras)} €</span></div>
        <div class="kv"><span>Tu coste</span><span>${fNum(c.coste)} €</span></div>
        <div class="kv adj"><span>Margen ${aTexto(c.margen)} %</span><span>+ ${fNum(c.beneficio)} €</span></div>
        <p class="total-label">${soloMaterial(c) ? 'Solo material, sin mano de obra, por' : 'Precio al cliente por'} ${u}${dependeDeMedidas(sisEd) ? (sisEd.tipo === 'cajones' ? ' en un cajón de 0,30 × 0,30. Al medir se calcula con tus medidas.' : ' en una pieza de 0,50 de alto. Al medir se calcula con tus medidas.') : ''}</p>
        <div class="total-row"><span class="total-input" style="border:0">${fNum(c.precio)}</span><span class="eur">€/${u}</span></div>`;
}

window.sisLinea = (i, v) => { sisEd.lineas[i].cantidad = numDec(v); actualizarResumenSis(); };
window.sisQuitarLinea = (i) => { sisEd.lineas.splice(i, 1); renderEditorSistema(); };
window.sisExtra = (i, campo, v) => { sisEd.extras[i][campo] = campo === 'importe' ? numDec(v) : v; actualizarResumenSis(); };
window.sisAddExtra = () => { sisEd.extras.push({ nombre: '', importe: 0 }); renderEditorSistema(); };
window.sisQuitarExtra = (i) => { sisEd.extras.splice(i, 1); renderEditorSistema(); };

// Elegir un material de la lista (o crear uno nuevo sin salir del sistema)
window.sisElegirMaterial = () => {
    document.getElementById('pick-mat-buscar').value = '';
    listaPickMaterial();
    document.getElementById('hoja-pick-material').classList.remove('hidden');
};
window.cerrarPickMaterial = () => document.getElementById('hoja-pick-material').classList.add('hidden');
window.listaPickMaterial = () => {
    const q = document.getElementById('pick-mat-buscar').value.trim().toLowerCase();
    const l = db.materiales.filter(m => m.nombre.toLowerCase().includes(q)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    document.getElementById('pick-mat-lista').innerHTML = l.map(m => `<button class="btn btn-light" style="text-align:left;padding:12px 14px;font-size:16px" onclick="sisAnadirMaterial(${m.id})">${esc(m.nombre)} <small style="color:var(--muted)">· ${uTxt(m.unidad)} · ${fNum3(netoMaterial(m))} €</small></button>`).join('')
        || '<p class="small">No hay ningún material con ese nombre.</p>';
};
window.sisAnadirMaterial = (id) => {
    cerrarPickMaterial();
    if (!sisEd.lineas.some(l => l.matId === id)) sisEd.lineas.push({ matId: id, cantidad: 1 });
    renderEditorSistema();
};
window.sisNuevoMaterial = () => { cerrarPickMaterial(); nuevoMaterial((id) => sisAnadirMaterial(id)); };

window.guardarSistema = () => {
    const nombre = (sisEd.nombre || '').trim();
    if (!nombre) { alert('Ponle un nombre al sistema.'); return; }
    if (!sisEd.lineas.length && !(Number(sisEd.manoObra) > 0)) { alert('Añade al menos un material o la mano de obra.'); return; }
    const s = clonar(sisEd); s.nombre = nombre;
    if (conGeo(s) && llevaMontante(s) && !pasoDe(s) && !confirm('Este sistema lleva montantes y no tiene puesta la separación: no se contarán uno a uno y pueden faltar.\n\n¿Guardarlo así?')) return;
    completarSistema(s); if (s.tab && ordenada(s.tab) !== ordenada(consumosDe(s))) s.tab = 0; // consumos cambiados a mano: las correcciones de la tabla no lo tocan
    s.extras = s.extras.filter(e => (e.nombre || '').trim() || Number(e.importe) > 0);
    const nuevo = !s.id;
    if (s.id) { const i = db.sistemas.findIndex(x => x.id === s.id); if (i >= 0 && huella(db.sistemas[i]) !== sisBase) return alert('Este sistema se ha cambiado en otra ventana. Para no pisarlo no se ha guardado: pulsa «Duplicar» para guardar lo tuyo como copia, o sal y ábrelo otra vez.'); if (i >= 0) db.sistemas[i] = s; else db.sistemas.push(s); }
    else { s.id = idN(); db.sistemas.push(s); }
    db.ajustes.margenSistemas = Number(s.margen) || 0;
    if (!guardarTodo()) return; // el editor sigue abierto con lo escrito
    if (nuevo) uso('sistema');
    irAPantalla('sistemas');
};
window.duplicarSistema = () => {
    const s = clonar(sisEd); s.id = idN(); s.nombre = (s.nombre || 'Sistema') + ' (copia)'; completarSistema(s);
    db.sistemas.push(s); if (!guardarTodo()) return; sisEd = clonar(s); sisBase = huella(s); renderEditorSistema(); window.scrollTo(0, 0);
};
window.borrarSistema = () => {
    if (!confirm('¿Borrar este sistema? Los presupuestos ya hechos no cambian.')) return;
    db.sistemas = db.sistemas.filter(s => s.id !== sisEd.id); if (guardarTodo()) irAPantalla('sistemas');
};

// ---------- Al medir: elegir sistema ----------
const grupoSistema = (n) => {
    const s = habitualDe(n) || habitualDe((db.sistemas.find(x => x.nombre === n) || {}).ref); if (!s) return 'Tuyos';
    n = s.nombre;
    if (s.tipo === 'tabiques') return /2x/.test(n) ? 'Doble estructura' : / en H /.test(n) ? 'Montantes en H' : /3 placas/.test(n) ? 'Tres placas por cara' : /2 placas/.test(n) ? 'Dos placas por cara' : 'Una placa por cara';
    if (s.tipo === 'techos') return s.luz ? 'Sin cuelgues, de pared a pared' : /doble estructura|Sierra/.test(n) ? 'Colgado, doble estructura' : 'Colgado o con maestra';
    if (s.tipo === 'trasdosados') return /autoportante/.test(n) ? 'Autoportante, con montante' : 'Anclado o pegado al muro';
    return 'Más';
};
window.elegirSistema = (tipo, cb) => {
    const l = sistemasDeTipo(tipo), u = CONFIG_MEDIDAS[tipo].u, p = partidaDeTipo(tipo);
    const boton = (s) => {
        const c = calcSistema(s);
        const nota = claveModo(modoPara(tipo)) ? 'tu precio, a mano' : c.faltan ? 'precio a mano' : soloMaterial(c) ? '⚠ falta la mano de obra' : dependeDeMedidas(s) ? 'precio según medidas' : fNum(c.precio) + ' €/' + u;
        return `<button class="btn ${c.faltan || soloMaterial(c) ? 'btn-light' : 'btn-dark'} btn-sis" onclick="elegirSistemaOk(${s.id})">${esc(s.nombre)}<small>${nota}</small></button>`;
    };
    // Primero los últimos que has usado en este trabajo; el resto, plegado. Los habituales que aún no tiene se añaden solos al elegirlos
    const usados = (db.ajustes.sistemasUsados || {})[tipo] || [], puesto = (n) => { const i = usados.indexOf(n); return i < 0 ? 99 : i; };
    const todos = l.map(s => ({ n: s.nombre, h: boton(s) })).concat(p.map(x => ({ n: x.nombre, h: `<button class="btn btn-light btn-sis" onclick="elegirPartida(${PARTIDA_SISTEMAS.indexOf(x)})">${esc(x.nombre)}<small>precio a mano</small></button>` })))
        .map((x, i) => Object.assign(x, { i })).sort((a, b) => puesto(a.n) - puesto(b.n) || a.i - b.i);
    // Los plegados van por grupos: son muchos para una sola lista
    const porGrupos = (v) => { const g = {}; v.forEach(x => { const k = grupoSistema(x.n); (g[k] = g[k] || []).push(x.h); }); const orden = ['Una placa por cara', 'Dos placas por cara', 'Tres placas por cara'], pos = (k) => { const i = orden.indexOf(k); return i < 0 ? 9 : i; }, ks = Object.keys(g).sort((a, b) => pos(a) - pos(b)); return ks.map(k => (ks.length > 1 ? `<p class="grupo-sis">${k}</p>` : '') + g[k].join('')).join(''); };
    const A_LA_VISTA = 3, corte = todos.length > A_LA_VISTA + 1 ? A_LA_VISTA : todos.length;
    window._elegirSisTipo = tipo;
    document.getElementById('elegir-sis-lista').innerHTML = todos.slice(0, corte).map(x => x.h).join('') +
        (todos.length > corte ? `<details class="mas-sis"><summary>Ver ${todos.length - corte} más</summary><div style="display:grid;gap:8px">${porGrupos(todos.slice(corte))}</div></details>` : '') +
        (!todos.length ? '<p class="small">Aún no tienes sistemas para este trabajo. Créalo en Sistemas, abajo en la pantalla de inicio.</p>' : '');
    window._elegirSisCb = cb;
    document.getElementById('hoja-elegir-sistema').classList.remove('hidden');
};
window.elegirSistemaOk = (id) => {
    document.getElementById('hoja-elegir-sistema').classList.add('hidden');
    const cb = window._elegirSisCb; window._elegirSisCb = null;
    const s = id === null ? null : db.sistemas.find(s => s.id === id) || null;
    if (s) { // se recuerda para ofrecerlo el primero la próxima vez
        const u = db.ajustes.sistemasUsados || (db.ajustes.sistemasUsados = {}), t = window._elegirSisTipo;
        u[t] = [s.nombre].concat((u[t] || []).filter(n => n !== s.nombre)).slice(0, 5); asegurarGuardado();
    }
    if (cb) cb(s);
};
window.elegirPartida = (i) => { const s = anadirPartida(PARTIDA_SISTEMAS[i]); if (guardarTodo()) elegirSistemaOk(s.id); };
window.elegirSistemaOtro = () => elegirSistemaOk(null);
window.elegirSistemaCancelar = () => { document.getElementById('hoja-elegir-sistema').classList.add('hidden'); window._elegirSisCb = null; };

// ---------- Ejemplo de partida: dos sistemas con precios de tarifa y un 10 % de descuento ----------
window.cargarEjemploSistemas = () => {
    asegurarSistemas();
    if (!db.ajustes.dtoMateriales) db.ajustes.dtoMateriales = 10;
    const busca = (n) => db.materiales.find(m => m.nombre.toLowerCase() === n.toLowerCase());
    const mat = (nombre, unidad, pvp) => { let m = busca(nombre); if (!m) { m = { id: idN(), nombre, unidad, pvp, dto: null }; db.materiales.push(m); } return m.id; };
    const placa = mat('Placa estándar BA 13 mm', 'm2', 4.01), tc47 = mat('Perfil techo TC 47 mm', 'ml', 1.87), angL = mat('Perfil L galvanizado 30x30 mm', 'ml', 1.52),
        pm = mat('Tornillo PM 3,5x25 mm', 'ud', 0.011), cc = mat('Tornillo chapa-chapa', 'ud', 0.0185), pasta = mat('Pasta de juntas CE 78 lenta 24 h', 'kg', 1.60),
        cinta = mat('Cinta de juntas', 'ml', 0.047), lana = mat('Lana mineral Drywall 37 · 50 mm (Isover)', 'm2', 3.21), varios = mat('Varios (accesorios, cuelgues, varilla…)', 'ud', 0.65),
        canal = mat('Canal R 48', 'ml', 1.87), mont = mat('Montante M 48', 'ml', 2.23), banda = mat('Banda estanca 48 mm', 'ml', 0.278);
    const margen = db.ajustes.margenSistemas != null ? db.ajustes.margenSistemas : 20;
    db.sistemas.push({ id: idN(), nombre: 'Techo continuo 1 placa 13 mm + lana', tipo: 'techos', manoObra: 0, extras: [], margen, lineas: [
        { matId: placa, cantidad: 1.05 }, { matId: tc47, cantidad: 2 }, { matId: angL, cantidad: 0.9 }, { matId: pm, cantidad: 10 }, { matId: cc, cantidad: 3 },
        { matId: pasta, cantidad: 0.3 }, { matId: cinta, cantidad: 1 }, { matId: lana, cantidad: 1 }, { matId: varios, cantidad: 1 }] });
    db.sistemas.push({ id: idN(), nombre: 'Tabique 74/48 e=400 placa 13 mm + lana', tipo: 'tabiques', manoObra: 0, extras: [], margen, lineas: [
        { matId: placa, cantidad: 2.1 }, { matId: canal, cantidad: 0.9 }, { matId: mont, cantidad: 3 }, { matId: pm, cantidad: 40 }, { matId: cc, cantidad: 6 },
        { matId: pasta, cantidad: 0.66 }, { matId: cinta, cantidad: 2.8 }, { matId: banda, cantidad: 1 }, { matId: lana, cantidad: 1 }] });
    const bien = guardarTodo(); renderSistemas(); if (!bien) return;
    alert('Son dos ejemplos con precios de tarifa SOLO DE MATERIAL. No llevan mano de obra.\n\nAbre cada uno y pon la tuya: hasta entonces su precio no se aplica al medir.');
};
// Sistemas de partida: nombres genéricos y cantidades por m² basadas en los descompuestos publicados por el fabricante. Sin precios.
const PARTIDA_MATERIALES = {
    placa15: ['Placa estándar 15 mm', 'm2'],
    mont48: ['Montante 48/35', 'ml'],
    canal48: ['Canal 48/30', 'ml'],
    pasta: ['Pasta de juntas', 'kg'],
    pm25: ['Tornillo PM 3,5x25', 'ud'],
    mm: ['Tornillo chapa-chapa 3,5x9,5', 'ud'],
    cinta: ['Cinta de juntas', 'ml'],
    estanca48: ['Banda estanca 48 mm', 'ml'],
    lana: ['Lana mineral', 'm2'],
    mont70: ['Montante 70/35', 'ml'],
    canal70: ['Canal 70/30', 'ml'],
    estanca70: ['Banda estanca 70 mm', 'ml'],
    mont90: ['Montante 90', 'ml'],
    canal90: ['Canal 90', 'ml'],
    placa13: ['Placa estándar 13 mm', 'm2'],
    pm35: ['Tornillo PM 3,5x35', 'ud'],
    agarre: ['Pasta de agarre', 'kg'],
    maestra: ['Maestra 82x16', 'ml'],
    perfilt45: ['Perfil de techo T-45', 'ml'],
    clip: ['Canal clip de techo', 'ml'],
    horq: ['Horquilla de techo T-45', 'ud'],
    empalme: ['Pieza de empalme T-45', 'ud'],
    varilla: ['Varilla roscada M6 de 1 m', 'ud'],
    angular: ['Angular L 30', 'ml'],
    ph45: ['Perfil PH-45', 'ml'],
    fij: ['Fijaciones (tacos y clavos)', 'ud'],
    omega: ['Maestra omega 80/16', 'ml'],
    cd60: ['Maestra CD 60/27', 'ml'],
    perfu30: ['Perfil U 30/30 perimetral', 'ml'],
    cuelgue: ['Cuelgue combinado', 'ud'],
    caballete: ['Caballete de maestra', 'ud'],
    conector: ['Conector de maestra CD', 'ud'],
    f47: ['Maestra F-47', 'ml'],
    empalmef47: ['Empalme de maestra F-47', 'ud'],
    guardavivos: ['Guardavivos (cantonera)', 'ml'],
    pm55: ['Tornillo PM 3,5x55', 'ud'],
    anclaje: ['Anclaje directo', 'ud'],
    poli: ['Pieza polivalente PL', 'ud'],
    cruz: ['Cruceta de maestra (empalme en cruz)', 'ud'],
    sierra: ['Perfil Sierra', 'ml'],
    ln11: ['Tornillo LN 3,5x11', 'ud'],
    remache: ['Remache montante-canal', 'ud'],
    canal4850: ['Canal 48/50', 'ml'],
    canal7050: ['Canal 70/50', 'ml'],
    canal9050: ['Canal 90/50', 'ml'],
};
const PARTIDA_SISTEMAS = [
    { nombre: 'Tabique sencillo 48/35 a 400 · 1 placa de 15 por cara + lana', tipo: 'tabiques', horas: 0.5, lineas: [['placa15', 2.1], ['mont48', 3.5], ['canal48', 0.95], ['pasta', 0.92], ['pm25', 42.0], ['mm', 3.0], ['cinta', 3], ['estanca48', 1.72], ['lana', 1.05], ['fij', 1.6]] },
    { nombre: 'Tabique sencillo 70/35 a 400 · 1 placa de 15 por cara + lana', tipo: 'tabiques', horas: 0.5, lineas: [['placa15', 2.1], ['mont70', 3.5], ['canal70', 0.95], ['pasta', 0.92], ['pm25', 42.0], ['mm', 3.0], ['cinta', 3], ['estanca70', 1.72], ['lana', 1.05], ['fij', 1.6]] },
    { nombre: 'Tabique sencillo 90 a 400 · 1 placa de 15 por cara + lana', tipo: 'tabiques', horas: 0.5, lineas: [['placa15', 2.1], ['mont90', 3.5], ['canal90', 0.95], ['pasta', 0.92], ['pm25', 42.0], ['mm', 3.0], ['cinta', 3], ['estanca48', 3.44], ['lana', 1.05], ['fij', 1.6]] },
    { nombre: 'Tabique doble 48/35 a 400 · 2 placas de 13 por cara + lana', tipo: 'tabiques', horas: 0.7, lineas: [['placa13', 4.2], ['mont48', 3.5], ['canal48', 0.95], ['pasta', 0.92], ['pm25', 21.0], ['pm35', 42.0], ['mm', 3.0], ['cinta', 3], ['estanca48', 1.72], ['lana', 1.05], ['fij', 1.6]] },
    { nombre: 'Trasdosado autoportante 48/35 a 400 · 1 placa de 15 + lana', tipo: 'trasdosados', horas: 0.56, lineas: [['placa15', 1.05], ['mont48', 3.5], ['canal48', 0.95], ['pasta', 0.46], ['pm25', 21.0], ['mm', 3.0], ['cinta', 1.5], ['estanca48', 1.72], ['lana', 1.05], ['fij', 1.6]] },
    { nombre: 'Trasdosado directo · 1 placa de 15 con pasta de agarre', tipo: 'trasdosados', horas: 0.3, lineas: [['placa15', 1.05], ['pasta', 0.46], ['agarre', 5.25], ['cinta', 1.5]] },
    { nombre: 'Trasdosado semidirecto con maestras 82x16 a 400 · 1 placa de 15', tipo: 'trasdosados', horas: 0.4, lineas: [['placa15', 1.05], ['maestra', 3.33], ['pasta', 0.46], ['pm25', 21.0], ['cinta', 1.5]] },
    { nombre: 'Techo continuo con maestras 82x16 a 400 · 1 placa de 13', tipo: 'techos', horas: 0.4, lineas: [['placa13', 1.05], ['maestra', 3.33], ['pasta', 0.46], ['pm25', 17.0], ['cinta', 1.5]] },
    { nombre: 'Techo suspendido T-45 a 400 · 1 placa de 13', tipo: 'techos', horas: 0.52, lineas: [['placa13', 1.05], ['perfilt45', 2.63], ['clip', 0.7], ['horq', 2.39], ['empalme', 0.88], ['pasta', 0.46], ['pm25', 17.0], ['cinta', 1.5], ['estanca48', 0.7], ['varilla', 2.39]] },
    { nombre: 'Techo suspendido T-45 a 400 · 1 placa de 13 + lana', tipo: 'techos', horas: 0.52, lineas: [['placa13', 1.05], ['perfilt45', 2.63], ['clip', 0.7], ['horq', 2.39], ['empalme', 0.88], ['pasta', 0.46], ['pm25', 17.0], ['cinta', 1.5], ['estanca48', 0.7], ['varilla', 2.39], ['lana', 1.05]] },
    { nombre: 'Techo suspendido doble estructura PH-45 + T-45 a 400 · 1 placa de 13', tipo: 'techos', horas: 0.64, lineas: [['placa13', 1.05], ['angular', 0.7], ['perfilt45', 2.63], ['ph45', 0.95], ['empalme', 0.88], ['pasta', 0.46], ['pm25', 24.0], ['cinta', 1.5], ['estanca48', 0.7], ['varilla', 1.12]] },
    { nombre: 'Tabique sencillo 48/35 a 600 · 1 placa de 15 por cara + lana', tipo: 'tabiques', horas: 0.5, lineas: [['placa15', 2.1], ['mont48', 2.0], ['canal48', 0.7], ['pasta', 0.92], ['pm25', 29.0], ['cinta', 3], ['estanca48', 1.0], ['lana', 1.0], ['fij', 1.6]] },
    { nombre: 'Tabique sencillo 70/35 a 600 · 1 placa de 15 por cara + lana', tipo: 'tabiques', horas: 0.5, lineas: [['placa15', 2.1], ['mont70', 2.0], ['canal70', 0.7], ['pasta', 0.92], ['pm25', 29.0], ['cinta', 3], ['estanca70', 1.0], ['lana', 1.0], ['fij', 1.6]] },
    { nombre: 'Tabique doble 48/35 a 600 · 2 placas de 13 por cara + lana', tipo: 'tabiques', horas: 0.7, lineas: [['placa13', 4.2], ['mont48', 2.0], ['canal48', 0.7], ['pasta', 0.92], ['pm25', 13.0], ['pm35', 29.0], ['cinta', 3], ['estanca48', 1.0], ['lana', 1.0], ['fij', 1.6]] },
    { nombre: 'Trasdosado con maestra omega 80/16 a 600 · 1 placa de 15', tipo: 'trasdosados', horas: 0.4, lineas: [['placa15', 1.05], ['omega', 2.0], ['pasta', 0.46], ['agarre', 2.0], ['pm25', 14.0], ['cinta', 1.5], ['fij', 9.0]] },
    { nombre: 'Trasdosado con maestra omega 80/16 a 400 · 1 placa de 15', tipo: 'trasdosados', horas: 0.4, lineas: [['placa15', 1.05], ['omega', 2.75], ['pasta', 0.46], ['agarre', 2.0], ['pm25', 18.0], ['cinta', 1.5], ['fij', 12.0]] },
    { nombre: 'Techo suspendido maestra CD 60/27 · 1 placa de 13', tipo: 'techos', horas: 0.52, lineas: [['placa13', 1.05], ['cd60', 3.2], ['perfu30', 0.4], ['pm25', 17.0], ['cuelgue', 1.2], ['varilla', 1.2], ['conector', 0.6], ['caballete', 2.3], ['pasta', 0.46], ['cinta', 1.5], ['estanca48', 0.33], ['fij', 2.0]] },
    { nombre: 'Techo suspendido maestra F-47 · 1 placa de 13', tipo: 'techos', horas: 0.52, lineas: [['placa13', 1.05], ['f47', 1.9], ['perfu30', 0.4], ['pm25', 12.0], ['cuelgue', 1.2], ['empalmef47', 0.6], ['varilla', 1.2], ['pasta', 0.46], ['cinta', 1.5], ['estanca48', 0.33], ['fij', 2.0]] },
    // Cajones, cámaras y tabicas: rendimientos de obra, tomando el valor alto de cada intervalo; la merma de placa ya va incluida
    { nombre: 'Cajón en L · 2 caras vistas (rincón) · placa de 13', tipo: 'cajones', forma: 'L', lineas: [['placa13', 1.15], ['canal48', 2, 'ml'], ['mont48', 1.7, 'altoFondo'], ['guardavivos', 1, 'ml'], ['cinta', 2, 'ml'], ['pasta', 0.65, 'ml'], ['pm25', 22, 'ml'], ['mm', 8, 'ml'], ['fij', 4, 'ml']] },
    { nombre: 'Cajón en L sin costillas en el fondo (atornillado a foseado o viga) · placa de 13', tipo: 'cajones', forma: 'L', lineas: [['placa13', 1.15], ['canal48', 2, 'ml'], ['mont48', 1.7, 'altoL'], ['guardavivos', 1, 'ml'], ['cinta', 2, 'ml'], ['pasta', 0.65, 'ml'], ['pm25', 22, 'ml'], ['mm', 8, 'ml'], ['fij', 4, 'ml']] },
    { nombre: 'Cajón en U · 3 caras vistas (centro del techo) · placa de 13', tipo: 'cajones', forma: 'U', lineas: [['placa13', 1.15], ['canal48', 4, 'ml'], ['mont48', 1.7, 'altoU'], ['guardavivos', 2, 'ml'], ['cinta', 3, 'ml'], ['pasta', 0.95, 'ml'], ['pm25', 32, 'ml'], ['mm', 12, 'ml'], ['fij', 5, 'ml']] },
    { nombre: 'Cámara 48/35 a 600 · 1 placa de 15 + lana', tipo: 'camaras', lineas: [['placa15', 1.05], ['mont48', 1.85], ['canal48', 1], ['cinta', 1.5], ['pasta', 0.46], ['pm25', 16], ['mm', 4], ['fij', 1.5], ['lana', 1.05]] },
    { nombre: 'Cámara 48/35 a 600 · 1 placa de 15 sin lana', tipo: 'camaras', lineas: [['placa15', 1.05], ['mont48', 1.85], ['canal48', 1], ['cinta', 1.5], ['pasta', 0.46], ['pm25', 16], ['mm', 4], ['fij', 1.5]] },
    { nombre: 'Cámara 48/35 a 600 · 2 placas de 13 + lana', tipo: 'camaras', lineas: [['placa13', 2.1], ['mont48', 1.85], ['canal48', 1], ['cinta', 1.5], ['pasta', 0.46], ['pm25', 16], ['pm35', 16], ['mm', 4], ['fij', 1.5], ['lana', 1.05]] },
    // En tabicas, canal y tacos van por metro de largo: por m² se quedarían cortos en piezas de poca altura
    { nombre: 'Tabica 1 cara · placa de 13', tipo: 'tabicas', lineas: [['placa13', 1.1], ['canal48', 2, 'ml'], ['mont48', 1.85], ['guardavivos', 1, 'ml'], ['cinta', 1.8], ['pasta', 0.5], ['pm25', 18], ['mm', 6], ['fij', 2, 'ml']] },
    { nombre: 'Tabica 2 caras · placa de 13', tipo: 'tabicas', lineas: [['placa13', 2.2], ['canal48', 2, 'ml'], ['mont48', 1.85], ['guardavivos', 2, 'ml'], ['cinta', 3.6], ['pasta', 1], ['pm25', 36], ['mm', 6], ['fij', 2, 'ml']] },
    // Versión 33: consumos de las hojas técnicas de Knauf y del manual de Pladur (sin los de resistencia al fuego)
    // mult = montantes por posición · alt = altura máxima [normal, en H] · luz = ancho máximo sin cuelgues
    { nombre: 'Tabique doble 70/35 a 600 · 2 placas de 13 por cara + lana', tipo: 'tabiques', lineas: [['placa13', 4.2], ['mont70', 2], ['canal70', 0.7], ['pasta', 0.92], ['pm25', 13], ['pm35', 29], ['cinta', 3], ['estanca70', 1.2], ['lana', 1], ['fij', 1.6]], fuente: 'Knauf W11.es (09/2026), W112.es. Cinta, según tus tablas' },
    { nombre: 'Tabique triple 48/35 a 600 · 3 placas de 13 por cara + lana', tipo: 'tabiques', lineas: [['placa13', 6.3], ['mont48', 2], ['canal48', 0.7], ['pasta', 0.92], ['pm25', 13], ['pm35', 13], ['pm55', 29], ['cinta', 3], ['estanca48', 1.2], ['lana', 1], ['fij', 1.6]], alt: [3.4, 4.05], fuente: 'Knauf W11.es (09/2026), W113.es. Cinta, según tus tablas' },
    { nombre: 'Tabique triple 70/35 a 600 · 3 placas de 13 por cara + lana', tipo: 'tabiques', lineas: [['placa13', 6.3], ['mont70', 2], ['canal70', 0.7], ['pasta', 0.92], ['pm25', 13], ['pm35', 13], ['pm55', 29], ['cinta', 3], ['estanca70', 1.2], ['lana', 1], ['fij', 1.6]], alt: [4.3, 5.1], fuente: 'Knauf W11.es (09/2026), W113.es. Cinta, según tus tablas' },
    { nombre: 'Tabique de doble estructura 2x48/35 a 600 · 2 placas de 13 por cara + lana', tipo: 'tabiques', lineas: [['placa13', 4.2], ['mont48', 4], ['canal48', 1.4], ['pasta', 0.92], ['pm25', 13], ['pm35', 29], ['cinta', 3], ['estanca48', 2.4], ['lana', 2], ['fij', 3.2]], mult: 2, alt: [2.55, 3.05], fuente: 'Knauf W11.es (09/2026), W115.es. Cinta, según tus tablas' },
    { nombre: 'Tabique técnico 2x70/35 arriostrado a 600 · 2 placas de 13 por cara + lana', tipo: 'tabiques', lineas: [['placa13', 4.2], ['mont70', 4], ['canal70', 1.4], ['pasta', 0.92], ['pm25', 17], ['pm35', 29], ['cinta', 3], ['estanca70', 2.4], ['lana', 2], ['fij', 3.2]], mult: 2, alt: [4.95], nota: 'Incluye las cartelas. Para bloques de sanitario, Knauf pide el montante de 70 en cajón: ese refuerzo no está contado.', fuente: 'Knauf W11.es (09/2026), W116.es. Cinta, según tus tablas' },
    { nombre: 'Tabique sencillo 48/35 en H a 600 · 1 placa de 15 por cara + lana', tipo: 'tabiques', lineas: [['placa15', 2.1], ['mont48', 4.66], ['canal48', 0.95], ['pasta', 0.92], ['pm25', 30], ['mm', 18], ['cinta', 3], ['estanca48', 1.72], ['lana', 1.05], ['fij', 1.6]], mult: 2, alt: [3.0], fuente: 'Manual Técnico Pladur, tabique sencillo reforzado. Fijaciones, según tus tablas' },
    { nombre: 'Tabique sencillo 48/35 en H a 400 · 1 placa de 15 por cara + lana', tipo: 'tabiques', lineas: [['placa15', 2.1], ['mont48', 7], ['canal48', 0.95], ['pasta', 0.92], ['pm25', 42], ['mm', 26], ['cinta', 3], ['estanca48', 1.72], ['lana', 1.05], ['fij', 1.6]], mult: 2, alt: [3.35], fuente: 'Manual Técnico Pladur, tabique sencillo reforzado. Fijaciones, según tus tablas' },
    { nombre: 'Tabique sencillo 70/35 en H a 600 · 1 placa de 15 por cara + lana', tipo: 'tabiques', lineas: [['placa15', 2.1], ['mont70', 4.66], ['canal70', 0.95], ['pasta', 0.92], ['pm25', 30], ['mm', 18], ['cinta', 3], ['estanca70', 1.72], ['lana', 1.05], ['fij', 1.6]], mult: 2, alt: [3.8], fuente: 'Manual Técnico Pladur, tabique sencillo reforzado. Fijaciones, según tus tablas' },
    { nombre: 'Tabique sencillo 70/35 en H a 400 · 1 placa de 15 por cara + lana', tipo: 'tabiques', lineas: [['placa15', 2.1], ['mont70', 7], ['canal70', 0.95], ['pasta', 0.92], ['pm25', 42], ['mm', 26], ['cinta', 3], ['estanca70', 1.72], ['lana', 1.05], ['fij', 1.6]], mult: 2, alt: [4.2], fuente: 'Manual Técnico Pladur, tabique sencillo reforzado. Fijaciones, según tus tablas' },
    { nombre: 'Trasdosado autoportante 48/35 a 600 · 1 placa de 15 + lana', tipo: 'trasdosados', lineas: [['placa15', 1.05], ['mont48', 2], ['canal48', 0.7], ['pasta', 0.46], ['pm25', 14], ['cinta', 1.5], ['estanca48', 1.2], ['lana', 1], ['fij', 2.7]], alt: [2.15, 2.55], fuente: 'Knauf W62.es (11/2026), W625.es' },
    { nombre: 'Trasdosado autoportante 70/35 a 600 · 1 placa de 15 + lana', tipo: 'trasdosados', lineas: [['placa15', 1.05], ['mont70', 2], ['canal70', 0.7], ['pasta', 0.46], ['pm25', 14], ['cinta', 1.5], ['estanca70', 1.2], ['lana', 1], ['fij', 2.7]], alt: [2.7, 3.2], fuente: 'Knauf W62.es (11/2026), W625.es' },
    { nombre: 'Trasdosado autoportante 48/35 a 600 · 2 placas de 13 + lana', tipo: 'trasdosados', lineas: [['placa13', 2.1], ['mont48', 2], ['canal48', 0.7], ['pasta', 0.46], ['pm25', 6], ['pm35', 14], ['cinta', 1.5], ['estanca48', 1.2], ['lana', 1], ['fij', 2.7]], alt: [2.55, 3.05], fuente: 'Knauf W62.es (11/2026), W626.es' },
    { nombre: 'Trasdosado autoportante 70/35 a 600 · 2 placas de 13 + lana', tipo: 'trasdosados', lineas: [['placa13', 2.1], ['mont70', 2], ['canal70', 0.7], ['pasta', 0.46], ['pm25', 6], ['pm35', 14], ['cinta', 1.5], ['estanca70', 1.2], ['lana', 1], ['fij', 2.7]], alt: [3.2, 3.8], fuente: 'Knauf W62.es (11/2026), W626.es' },
    { nombre: 'Trasdosado con maestra CD 60/27 y anclaje directo a 600 · 1 placa de 15', tipo: 'trasdosados', lineas: [['placa15', 1.05], ['cd60', 2], ['perfu30', 0.7], ['anclaje', 0.7], ['ln11', 1.5], ['pasta', 0.46], ['pm25', 14], ['cinta', 1.5], ['estanca48', 0.8], ['fij', 1.6]], nota: 'Anclado al muro cada 1,50 m como máximo.', fuente: 'Knauf W62.es (11/2026), W623.es' },
    { nombre: 'Trasdosado T-45 con pieza polivalente a 600 · 1 placa de 15 + lana', tipo: 'trasdosados', lineas: [['placa15', 1.05], ['perfilt45', 1.55], ['clip', 1.73], ['poli', 1.03], ['pasta', 0.46], ['pm25', 15], ['mm', 5], ['cinta', 1.5], ['estanca48', 1.72], ['lana', 1.05]], nota: 'Pieza polivalente cada 1,20 m como máximo. Los tacos no están contados: el manual no los da.', fuente: 'Manual Técnico Pladur, trasdosado T-45 + PL' },
    { nombre: 'Trasdosado T-45 con pieza polivalente a 400 · 1 placa de 15 + lana', tipo: 'trasdosados', lineas: [['placa15', 1.05], ['perfilt45', 2.72], ['clip', 1.73], ['poli', 1.7], ['pasta', 0.46], ['pm25', 21], ['mm', 6], ['cinta', 1.5], ['estanca48', 1.72], ['lana', 1.05]], nota: 'Pieza polivalente cada 1,30 m como máximo. Los tacos no están contados: el manual no los da.', fuente: 'Manual Técnico Pladur, trasdosado T-45 + PL' },
    { nombre: 'Trasdosado T-45 con pieza polivalente a 600 · 2 placas de 13 + lana', tipo: 'trasdosados', lineas: [['placa13', 2.1], ['perfilt45', 1.55], ['clip', 1.73], ['poli', 0.91], ['pasta', 0.46], ['pm25', 8], ['pm35', 15], ['mm', 5], ['cinta', 1.5], ['estanca48', 1.72], ['lana', 1.05]], nota: 'Pieza polivalente cada 1,20 m como máximo. Los tacos no están contados: el manual no los da.', fuente: 'Manual Técnico Pladur, trasdosado T-45 + PL' },
    { nombre: 'Trasdosado T-45 con pieza polivalente a 400 · 2 placas de 13 + lana', tipo: 'trasdosados', lineas: [['placa13', 2.1], ['perfilt45', 2.72], ['clip', 1.73], ['poli', 1.51], ['pasta', 0.46], ['pm25', 11], ['pm35', 21], ['mm', 6], ['cinta', 1.5], ['estanca48', 1.72], ['lana', 1.05]], nota: 'Pieza polivalente cada 1,30 m como máximo. Los tacos no están contados: el manual no los da.', fuente: 'Manual Técnico Pladur, trasdosado T-45 + PL' },
    { nombre: 'Techo suspendido T-45 a 600 · 1 placa de 15', tipo: 'techos', lineas: [['placa15', 1.05], ['perfilt45', 1.75], ['clip', 0.7], ['horq', 1.75], ['empalme', 0.58], ['pasta', 0.46], ['pm25', 13], ['cinta', 1.5], ['estanca48', 0.7], ['varilla', 1.75]], nota: 'Cuelgues cada 1,00 m como máximo. Los tacos no están contados: el manual no los da.', fuente: 'Manual Técnico Pladur, techo T-45' },
    { nombre: 'Techo suspendido T-45 a 500 · 1 placa de 13', tipo: 'techos', lineas: [['placa13', 1.05], ['perfilt45', 2.1], ['clip', 0.7], ['horq', 1.91], ['empalme', 0.7], ['pasta', 0.46], ['pm25', 15], ['cinta', 1.5], ['estanca48', 0.7], ['varilla', 1.91]], nota: 'Cuelgues cada 1,10 m como máximo. Los tacos no están contados: el manual no los da.', fuente: 'Manual Técnico Pladur, techo T-45' },
    { nombre: 'Techo suspendido T-45 a 600 · 2 placas de 13', tipo: 'techos', lineas: [['placa13', 2.1], ['perfilt45', 1.75], ['clip', 0.7], ['horq', 2.19], ['empalme', 0.58], ['pasta', 0.46], ['pm25', 7], ['pm35', 13], ['cinta', 1.5], ['estanca48', 0.7], ['varilla', 2.19]], nota: 'Cuelgues cada 0,80 m como máximo. Los tacos no están contados: el manual no los da.', fuente: 'Manual Técnico Pladur, techo T-45' },
    { nombre: 'Techo suspendido T-45 a 500 · 2 placas de 13', tipo: 'techos', lineas: [['placa13', 2.1], ['perfilt45', 2.1], ['clip', 0.7], ['horq', 2.33], ['empalme', 0.7], ['pasta', 0.46], ['pm25', 8], ['pm35', 15], ['cinta', 1.5], ['estanca48', 0.7], ['varilla', 2.33]], nota: 'Cuelgues cada 0,90 m como máximo. Los tacos no están contados: el manual no los da.', fuente: 'Manual Técnico Pladur, techo T-45' },
    { nombre: 'Techo suspendido T-45 a 400 · 2 placas de 13', tipo: 'techos', lineas: [['placa13', 2.1], ['perfilt45', 2.63], ['clip', 0.7], ['horq', 2.92], ['empalme', 0.88], ['pasta', 0.46], ['pm25', 9], ['pm35', 17], ['cinta', 1.5], ['estanca48', 0.7], ['varilla', 2.92]], nota: 'Cuelgues cada 0,90 m como máximo. Los tacos no están contados: el manual no los da.', fuente: 'Manual Técnico Pladur, techo T-45' },
    { nombre: 'Techo de doble estructura CD 60/27 al mismo nivel a 500 · 1 placa de 13', tipo: 'techos', lineas: [['placa13', 1.05], ['cd60', 2.7], ['perfu30', 0.4], ['estanca48', 0.4], ['conector', 0.2], ['cruz', 1.5], ['cuelgue', 0.9], ['varilla', 0.9], ['fij', 1.6], ['pasta', 0.46], ['pm25', 15], ['cinta', 1.5]], nota: 'Cuelgues cada 0,90 m y primarios cada 1,20 m.', fuente: 'Knauf D11.es (10/2026), D113.es' },
    { nombre: 'Techo con perfil Sierra y CD 60/27 a 500 · 1 placa de 13', tipo: 'techos', lineas: [['placa13', 1.05], ['cd60', 2.1], ['sierra', 1], ['perfu30', 0.32], ['canal48', 0.2], ['estanca48', 0.4], ['conector', 0.4], ['ln11', 1.2], ['varilla', 1.2], ['fij', 1.9], ['pasta', 0.46], ['pm25', 15], ['cinta', 1.5]], nota: 'Cuelgues cada 0,90 m.', fuente: 'Knauf D11.es (10/2026), D114.es' },
    { nombre: 'Techo con perfil Sierra y CD 60/27 a 600 · 2 placas de 13', tipo: 'techos', lineas: [['placa13', 2.1], ['cd60', 1.8], ['sierra', 1.1], ['perfu30', 0.33], ['canal48', 0.2], ['estanca48', 0.4], ['conector', 0.4], ['ln11', 1.3], ['varilla', 1.7], ['fij', 2.4], ['pasta', 0.46], ['pm25', 7], ['pm35', 12], ['cinta', 1.5]], nota: 'Cuelgues cada 0,70 m.', fuente: 'Knauf D11.es (10/2026), D114.es' },
    { nombre: 'Techo sin cuelgues, montante 48/35 a 500 · 1 placa de 13', tipo: 'techos', lineas: [['placa13', 1.05], ['mont48', 1.9], ['canal4850', 0.8], ['remache', 1.8], ['fij', 1.5], ['pasta', 0.46], ['pm25', 13], ['cinta', 1.5]], luz: 2.05, nota: 'Montantes de una pieza de pared a pared: no se pueden empalmar. La pared tiene que aguantar el techo. En zona húmeda, montantes a 400.', fuente: 'Knauf D13.es (11/2025), D131.es' },
    { nombre: 'Techo sin cuelgues, montante 70/35 a 500 · 1 placa de 13', tipo: 'techos', lineas: [['placa13', 1.05], ['mont70', 1.9], ['canal7050', 0.8], ['remache', 1.8], ['fij', 1.5], ['pasta', 0.46], ['pm25', 13], ['cinta', 1.5]], luz: 2.6, nota: 'Montantes de una pieza de pared a pared: no se pueden empalmar. La pared tiene que aguantar el techo. En zona húmeda, montantes a 400.', fuente: 'Knauf D13.es (11/2025), D131.es' },
    { nombre: 'Techo sin cuelgues, montante 90 a 500 · 1 placa de 13', tipo: 'techos', lineas: [['placa13', 1.05], ['mont90', 1.9], ['canal9050', 0.8], ['remache', 1.8], ['fij', 1.5], ['pasta', 0.46], ['pm25', 13], ['cinta', 1.5]], luz: 3.0, nota: 'Montantes de una pieza de pared a pared: no se pueden empalmar. La pared tiene que aguantar el techo. En zona húmeda, montantes a 400.', fuente: 'Knauf D13.es (11/2025), D131.es' },
    { nombre: 'Techo sin cuelgues, montante doble 48/35 a 400 · 2 placas de 13', tipo: 'techos', lineas: [['placa13', 2.1], ['mont48', 4.8], ['canal4850', 0.8], ['mm', 4], ['remache', 4.2], ['fij', 1.5], ['pasta', 0.46], ['pm25', 10], ['pm35', 18], ['cinta', 1.5]], mult: 2, luz: 2.3, nota: 'Montantes de una pieza de pared a pared: no se pueden empalmar. La pared tiene que aguantar el techo. En zona húmeda, montantes a 400.', fuente: 'Knauf D13.es (11/2025), D131.es' },
    { nombre: 'Techo sin cuelgues, montante doble 70/35 a 400 · 2 placas de 13', tipo: 'techos', lineas: [['placa13', 2.1], ['mont70', 4.8], ['canal7050', 0.8], ['mm', 4], ['remache', 4.2], ['fij', 1.5], ['pasta', 0.46], ['pm25', 10], ['pm35', 18], ['cinta', 1.5]], mult: 2, luz: 2.9, nota: 'Montantes de una pieza de pared a pared: no se pueden empalmar. La pared tiene que aguantar el techo. En zona húmeda, montantes a 400.', fuente: 'Knauf D13.es (11/2025), D131.es' },
    { nombre: 'Techo sin cuelgues, montante doble 90 a 400 · 2 placas de 13', tipo: 'techos', lineas: [['placa13', 2.1], ['mont90', 4.8], ['canal9050', 0.8], ['mm', 4], ['remache', 4.2], ['fij', 1.5], ['pasta', 0.46], ['pm25', 10], ['pm35', 18], ['cinta', 1.5]], mult: 2, luz: 3.35, nota: 'Montantes de una pieza de pared a pared: no se pueden empalmar. La pared tiene que aguantar el techo. En zona húmeda, montantes a 400.', fuente: 'Knauf D13.es (11/2025), D131.es' }
];

// Versión 34: todos los sistemas llevan un 5 % de más en placa, y la cinta y la pasta van por m² de cara vista, con una o más placas.
// Se corrige una vez en quien ya los tenga cargados; lo que haya cambiado a mano se respeta.
const CINTA_ANTES = [0.9, 1.3, 1.5, 1.6, 1.65, 1.7, 1.89, 2.6, 3.15, 3.2, 3.78, 6.3], PASTA_ANTES = [0.2, 0.3, 0.36, 0.4, 0.42, 0.423, 0.45, 0.5, 0.6, 0.72, 0.8, 0.81, 0.84, 0.9, 1, 1.1, 1.22];
function igualarConsumos() {
    if (db.ajustes.consumos34) return; db.ajustes.consumos34 = true;
    db.sistemas.forEach(s => {
        const p = PARTIDA_SISTEMAS.find(x => x.nombre.toLowerCase() === String(s.nombre).toLowerCase()), pl = p && p.lineas.find(l => /^placa1/.test(l[0])); if (!pl) return;
        if (['tabiques', 'trasdosados', 'techos', 'camaras'].includes(p.tipo)) (s.lineas || []).forEach(l => {
            const m = db.materiales.find(x => x.id === l.matId), c = Number(l.cantidad), nuevo = (k) => p.lineas.find(y => y[0] === k)[1]; if (!m || l.por) return;
            if (/^cinta de/i.test(m.nombre) && CINTA_ANTES.includes(c)) l.cantidad = nuevo('cinta');
            else if (/^pasta de juntas/i.test(m.nombre) && PASTA_ANTES.includes(c)) l.cantidad = nuevo('pasta');
        });
        const capas = Math.round(pl[1] / 1.05); if (Math.abs(pl[1] - capas * 1.05) > 0.001) return;
        (s.lineas || []).forEach(l => { const m = db.materiales.find(x => x.id === l.matId), c = Number(l.cantidad); if (m && /^placa est/i.test(m.nombre) && (c === capas || (capas === 4 && c === 4.1))) l.cantidad = pl[1]; });
    });
}

const tieneSistema = (nombre) => db.sistemas.some(s => s.nombre.toLowerCase() === nombre.toLowerCase());
window.partidaDeTipo = (t) => PARTIDA_SISTEMAS.filter(p => p.tipo === t && !tieneSistema(p.nombre));

// Añade un sistema habitual con sus materiales (sin precio). Si un material ya existe con el mismo nombre, se reutiliza.
const materialPartida = (k) => db.materiales.find(x => x.nombre.toLowerCase() === PARTIDA_MATERIALES[k][0].toLowerCase());
function idDePartida(k) {
    const [nombre, unidad] = PARTIDA_MATERIALES[k];
    let m = materialPartida(k);
    if (!m) { m = { id: idN(), nombre, unidad, pvp: 0, dto: null }; db.materiales.push(m); }
    return m.id;
}
function anadirPartida(p) {
    const margen = db.ajustes.margenSistemas != null ? db.ajustes.margenSistemas : 20;
    const s = { id: idN(), nombre: p.nombre, tipo: p.tipo, horas: p.horas, manoObra: 0, extras: [], margen, lineas: p.lineas.map(([k, q, por]) => Object.assign({ matId: idDePartida(k), cantidad: q }, por ? { por } : {})) };
    if (p.forma) s.forma = p.forma;
    ['mult', 'alt', 'luz'].forEach(k => { if (p[k]) s[k] = p[k]; });
    db.sistemas.push(s); completarSistema(s);
    return s;
}

// ---------- Datos propios de cada sistema y correcciones de la tabla ----------
// paso: separación de montantes · alt: altura máxima · mult: montantes por posición · dob: estructuras · luz: ancho sin cuelgues
// ref: sistema habitual del que sale, aunque se renombre · tab y geo0: lo que decía la tabla al cargarlo (0 = consumos cambiados a mano)
const CLAVES_GEO = ['paso', 'alt', 'mult', 'dob', 'luz'];
const geoDe = (p) => ({ paso: pasoDe(p.nombre), alt: alturaMax({ nombre: p.nombre, alt: p.alt }) || undefined, mult: p.mult || 1, dob: /\b2x\d/i.test(p.nombre) ? 2 : 1, luz: p.luz });
const ordenada = (v) => JSON.stringify(v.map(x => [x[0], Number(x[1])].concat(x[2] ? [x[2]] : [])).sort((a, b) => a[0] < b[0] ? -1 : 1));
const consumosDe = (s) => (s.lineas || []).map(l => { const m = materialPorId(l.matId), n = String(m ? m.nombre : '').toLowerCase(), k = l.k || Object.keys(PARTIDA_MATERIALES).find(x => PARTIDA_MATERIALES[x][0].toLowerCase() === n); return [k || '?' + l.matId, l.cantidad, l.por]; });
const refDe = (s) => s.ref ? habitualDe(s.ref) : habitualDe(s.nombre);
function completarSistema(s) {
    const p = refDe(s);
    if (p && !s.ref) s.ref = p.nombre;
    if (s.paso == null) { const v = pasoDe(s.nombre); if (v || p) s.paso = v; }
    if (s.dob == null) s.dob = doble(s);
    if (s.alt == null) { const v = alturaMax(s) || (p && alturaMax(p)); if (v) s.alt = v.slice(); }
    if (p) ['mult', 'luz'].forEach(k => { if (s[k] == null && p[k]) s[k] = p[k]; });
    (s.lineas || []).forEach(l => { const m = materialPorId(l.matId); if (m && formatoDe(m.nombre, m.unidad)) l.b = m.nombre; });
    if (!p) return;
    const mios = ordenada(consumosDe(s)), hoy = ordenada(p.lineas);
    // Cargado antes de la versión 44: si coincide con la tabla de entonces, no está cambiado a mano (hasta el 29/10 no llevaba fijaciones)
    if (s.tab === undefined) s.tab = mios === hoy || mios === ordenada(p.lineas.filter(x => x[0] !== 'fij')) ? consumosDe(s).map(x => x.filter(y => y !== undefined)) : 0;
    if (s.tab) { (s.lineas || []).forEach((l, i) => { if (!l.k) { const k = consumosDe(s)[i][0]; if (k[0] !== '?') l.k = k; } }); }
    const g = geoDe(p); if (!s.geo0) s.geo0 = g;
    CLAVES_GEO.forEach(k => { const a = JSON.stringify(s.geo0[k]); if (a !== JSON.stringify(g[k]) && JSON.stringify(s[k]) === a) s[k] = clonarGeo(g[k]); });
    s.geo0 = g;
    if (!s.tab || ordenada(s.tab) !== mios || mios === hoy) return;
    // Un material nuevo sin precio dejaría el sistema sin precio: entonces no se cambia solo, se avisa en el editor
    const nuevos = p.lineas.filter(x => !s.lineas.some(l => l.k === x[0])), sinPrecio = nuevos.some(x => !(Number((materialPartida(x[0]) || {}).pvp) > 0));
    if (sinPrecio && !calcSistema(s).faltan) return;
    ponerTabla(s, p);
}
const clonarGeo = (v) => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
// Pone los consumos de la tabla. Ni los precios, ni la mano de obra, ni el margen se tocan
function ponerTabla(s, p) {
    const de = consumosDe(s);
    s.lineas = p.lineas.map(([k, q, por]) => { const i = de.findIndex(x => x[0] === k), v = i >= 0 ? s.lineas[i] : { matId: idDePartida(k) }, l = { matId: v.matId, k, cantidad: q }, m = materialPorId(v.matId); if (por) l.por = por; if (m && formatoDe(m.nombre, m.unidad)) l.b = m.nombre; else if (v.b) l.b = v.b; return l; });
    s.tab = p.lineas.map(x => x.slice());
}
// Diferencias entre los consumos de un sistema y la tabla de hoy, para enseñarlas en el editor
function cambiosTabla(s) {
    const p = refDe(s); if (!p) return [];
    const mios = consumosDe(s), n = (k) => PARTIDA_MATERIALES[k] ? PARTIDA_MATERIALES[k][0] : 'otro material';
    return p.lineas.filter(x => { const m = mios.find(y => y[0] === x[0]); return !m || Number(m[1]) !== x[1] || (m[2] || '') !== (x[2] || ''); }).map(x => { const m = mios.find(y => y[0] === x[0]); return `${n(x[0])}: ${m ? 'tienes ' + aTexto(m[1]) + ' y la tabla dice ' : 'la tabla lleva '}${aTexto(x[1])}`; });
}
window.sisPonerTabla = () => { const p = refDe(sisEd); if (p && confirm('Se ponen los consumos de la tabla en este sistema. Tus precios, la mano de obra y el margen no cambian.\n\n¿Seguir?')) { ponerTabla(sisEd, p); renderEditorSistema(); } };
window.prepararSistemas = () => { asegurarSistemas(); igualarConsumos(); db.sistemas.forEach(completarSistema); };

// Añade todos los sistemas habituales que falten. No toca lo que ya tienes.
window.cargarSistemasPartida = () => {
    asegurarSistemas();
    const faltan = PARTIDA_SISTEMAS.filter(p => !tieneSistema(p.nombre)), nuevos = faltan.length;
    faltan.forEach(anadirPartida);
    const bien = guardarTodo(); renderSistemas(); if (!bien) return;
    alert(nuevos ? 'Cargados ' + nuevos + ' sistemas. Ahora pon el precio de cada material en «Mis materiales y precios»: hasta entonces los sistemas no calculan precio.' : 'Ya tenías todos los sistemas de partida.');
};

// Aviso en el inicio para quien aún no ha entrado en Sistemas
const CLAVE_AVISO_SISTEMAS = 'presupro_aviso_sistemas';
function marcarAvisoSistemasVisto() { try { localStorage.setItem(CLAVE_AVISO_SISTEMAS, '1'); } catch (e) { } }
window.renderAvisoSistemas = () => {
    const el = document.getElementById('aviso-sistemas'); if (!el) return;
    let visto = false; try { visto = localStorage.getItem(CLAVE_AVISO_SISTEMAS) === '1'; } catch (e) { }
    el.innerHTML = (visto || db.sistemas.length) ? '' : `<div class="notice"><span><b>Nuevo:</b> calcula tu precio por m² con tus materiales.</span>
        <span style="display:flex;gap:8px"><button onclick="irAPantalla('sistemas')">Verlo</button><button aria-label="Cerrar aviso" onclick="cerrarAvisoSistemas()" style="background:#fff;color:var(--ink);border:1px solid #c9b25a">✕</button></span></div>`;
};
window.cerrarAvisoSistemas = () => { marcarAvisoSistemasVisto(); renderAvisoSistemas(); };

// ---------- Lista de materiales de la obra (para pedir al almacén, sin precios) ----------
// Al medir se guarda en la línea una foto de los consumos: si luego cambias o borras el sistema, la lista no cambia.
window.fotoSistema = (s) => ({
    nombre: s.nombre, sid: s.id, margen: Number(s.margen) || 0, forma: s.tipo === 'cajones' ? s.forma : undefined, paso: s.paso, dob: s.dob, mult: s.mult, alt: s.alt, luz: s.luz,
    mats: (s.lineas || []).map(l => { const m = materialPorId(l.matId); return m ? { id: m.id, n: m.nombre, u: m.unidad, c: Number(l.cantidad) || 0, por: l.por, b: l.b } : null; }).filter(Boolean)
});

// Solo encintado: por m² de cara, 1,5 m de cinta y 0,46 kg de pasta (Q2, ficha Pladur LU), igual en todos. El tabique lleva dos caras.
// Cajones, por ml. Tabicas, algo más por m²: son tiras estrechas.
// Los guardavivos no entran: las cantoneras se miden aparte.
const CONSUMO_ENCINTADO = { tabiques: [3, 0.92], trasdosados: [1.5, 0.46], techos: [1.5, 0.46], camaras: [1.5, 0.46], tabicas: [1.8, 0.5], cajones: [2, 0.65, 'ml'] };
window.sistemaEncintado = (tipo) => {
    const c = CONSUMO_ENCINTADO[tipo]; if (!c) return null;
    const mat = (k, q) => {
        const [n, u] = PARTIDA_MATERIALES[k], igual = (x) => x.nombre.trim().toLowerCase();
        const m = db.materiales.find(x => x.unidad === u && igual(x) === n.toLowerCase()) || db.materiales.find(x => x.unidad === u && igual(x).startsWith(n.toLowerCase()));
        return { id: m ? m.id : k, n: m ? m.nombre : n, u, c: q, por: c[2] };
    };
    return { nombre: 'Encintado', mats: [mat('cinta', c[0]), mat('pasta', c[1])] };
};

// Las líneas anteriores a la versión 20 no tienen foto: se busca el sistema por su nombre y tipo
window.sistemaDeLinea = (l) => {
    if (l.sistema) return l.sistema;
    const s = db.sistemas.find(x => x.tipo === l.tipo && x.nombre.trim().toUpperCase() === String(l.tarea || '').trim().toUpperCase());
    if (s) return fotoSistema(s);
    if (l.tipo !== 'cantoneras') return null;
    const gv = db.materiales.find(m => m.unidad === 'ml' && m.nombre === PARTIDA_MATERIALES.guardavivos[0]);
    return { nombre: 'Cantonera', mats: [{ id: gv ? gv.id : 'guardavivos', n: PARTIDA_MATERIALES.guardavivos[0], u: 'ml', c: 1 }] };
};

// Cómo se compra cada material (largos de placa y perfil, contenido de cajas, rollos y sacos), según catálogo.
// Se reconoce por el nombre y la unidad del material; lo que no se reconoce sale en su unidad (m², ml, kg…).
const LARGOS_PLACA = [2, 2.5, 2.6, 2.7, 2.8, 3], ANCHO_PLACA = 1.2;
const TIPOS_DE_PIE = ['tabiques', 'trasdosados', 'camaras']; // placa y montante van de pie: cuenta la altura
const LARGOS_MONTANTE = { 48: [2.4, 2.5, 2.6, 2.8, 3, 3.5, 4], 70: [2.6, 3, 3.5, 4], 90: [3, 3.5, 4, 4.2], 100: [3, 4] };
// Lanas: [nombre, m² por envase, envase]. Si el nombre del material no dice tipo y grosor, se elige en la lista.
const LANAS = [
    ['Vidrio 45 mm', 9, 'rollo'], ['Vidrio 50 mm', 9, 'rollo'], ['Vidrio 70 mm', 6, 'rollo'], ['Vidrio 80 mm', 9, 'rollo'],
    ['Roca 40 mm', 9.72, 'paquete'], ['Roca 50 mm', 8.1, 'paquete'], ['Roca 70 mm', 4.86, 'paquete'], ['Roca 100 mm', 3.24, 'paquete']
];
const lanaPorNombre = (n) => {
    const tipo = /vidrio/i.test(n) ? 'Vidrio' : /roca/i.test(n) ? 'Roca' : '', mm = (n.match(/(\d+)\s?mm/i) || [])[1];
    return LANAS.findIndex(x => x[0] === tipo + ' ' + mm + ' mm') + 1; // 0 = no se sabe
};
const alturaDe = (l) => TIPOS_DE_PIE.includes(l.tipo) ? (Number(l.m2) || 0) : 0;

// Largos que hay en catálogo para cada placa: el que se propone sale de aquí (a mano se puede elegir cualquiera)
function largosPropuestosPlaca(n) {
    const de15 = /\b15\b/.test(n);
    if (/omnia|habito|diamant|multiuso/i.test(n)) return [2.5, 2.6];
    if (/dureza|phoni|fon\b|ac[uú]stic/i.test(n)) return de15 ? [2.6] : [2.6, 3];
    if (/h1|hidr[oó]f|impregn|verde/i.test(n)) return de15 ? [2.6, 3] : [2, 2.5, 2.6, 3];
    if (/fuego|ign[ií]f|ppf|rosa|\bdf\b/i.test(n)) return de15 ? [2.6, 3] : [2.5, 2.6, 3];
    return de15 ? [2.5, 2.6, 3] : LARGOS_PLACA;
}

function formatoDe(n, u) {
    const pieza = (largos, extra) => Object.assign({ largos, prop: largos, ancho: 1, dePie: false, uno: 'unidad', varios: 'unidades' }, extra);
    const envase = (cant, uno, varios) => ({ cant, uno, varios });
    let m;
    if (u === 'm2' && /^lana/i.test(n)) return { lana: true };
    if (u === 'm2' && /placa/i.test(n)) return pieza(LARGOS_PLACA, { prop: largosPropuestosPlaca(n), ancho: ANCHO_PLACA, dePie: true, uno: 'placa', varios: 'placas', defecto: 2.5 });
    if (u === 'ml') {
        if (/^guardavivos/i.test(n)) return pieza([2.5, 3], { defecto: 3 });
        if ((m = n.match(/^montante\D*(48|70|90|100)\b/i))) return pieza(LARGOS_MONTANTE[m[1]], { dePie: true, defecto: 3 });
        if (/^canal\s*(r|c|u)?[\s-]*(48|70|90|100)\b/i.test(n)) return pieza([3]);
        if (/\b(t-?45|tc[\s-]?4[67]|f-?530|f-?47|cd\s?60)\b/i.test(n)) return pieza(/cd\s?60/i.test(n) ? [3, 4] : [3, 4, 5.3]);
        if (/\bph-?45\b/i.test(n)) return pieza([3, 4]);
        if (/^(angular|perfil)\s+l\b/i.test(n) || /^perfil u\s?30\b/i.test(n) || /\bud\s?28\b/i.test(n) || /omega|82\s?x\s?16/i.test(n) || /^canal.*(clip|perimetral)/i.test(n)) return pieza([3]);
        if (/^cinta de (juntas|papel)/i.test(n)) return envase(150, 'rollo', 'rollos');
        if (/^banda (estanca|ac[uú]stica)/i.test(n)) return envase(30, 'rollo', 'rollos');
    }
    if (u === 'kg' && /^pasta/i.test(n)) {
        if (/hidr[oó]f|r[aá]pid|\b1\s?h\b/i.test(n)) return envase(5, 'saco', 'sacos');
        return /list[ao]|acabado|cubo|enlucido/i.test(n) ? envase(20, 'cubo', 'cubos') : envase(20, 'saco', 'sacos');
    }
    if (u === 'ud') {
        if (/^tornillo/i.test(n)) return envase(/x\s?(45|55)\b/i.test(n) ? 500 : 1000, 'caja', 'cajas');
        if (/^(fijaciones|taco clavo)/i.test(n)) return envase(200, 'caja', 'cajas');
        if (/^(horquilla|cuelgue|caballete|conector|(pieza de )?empalme)/i.test(n)) return envase(100, 'caja', 'cajas');
    }
    return null;
}
window.formatoDe = formatoDe;

// Piezas (con decimales) para cubrir unos metros: de pie, el recorte que sobra por arriba no se aprovecha
function piezasPara(metros, altura, largo) {
    if (!(altura > 0) || altura > largo) return metros / largo;
    return metros / (altura * Math.floor(largo / altura + 1e-6));
}

// ---------- Datos del sistema para contar montantes y avisar ----------
const habitualDe = (nombre) => PARTIDA_SISTEMAS.find(p => p.nombre.toLowerCase() === String(nombre || '').toLowerCase());
// Separación, altura y conteo van guardados en el sistema. El nombre solo se mira en las medidas de antes de la versión 44
const pasoDe = (s) => { if (s && typeof s === 'object') { if (s.paso != null) return s.paso; s = s.nombre; } const m = / a (400|500|600)\b/i.exec(s || ''); return m ? Number(m[1]) / 1000 : 0; };
const dato = (s, k) => s && s[k] != null ? s[k] : (habitualDe(s && s.nombre) || {})[k];
const doble = (s) => dato(s, 'dob') || (/\b2x\d/i.test(s.nombre) ? 2 : 1); // estructuras seguidas: 1 o 2
// Un material renombrado sigue contando como lo que es (b = su nombre de catálogo)
const nomTec = (m) => m.b && !formatoDe(m.n, m.u) ? m.b : m.n;
// Largos de cada pared (o techo) cuando se ha medido sumando varios: se cuentan por separado
const panos = (l) => { const a = Number(l.m1) || 0, t = l.tramos || []; return t.length > 1 && Math.abs(t.reduce((x, y) => x + y, 0) - a) < 0.02 ? t : [a]; };
// Altura máxima de tabique [montante normal, montantes en H]: Knauf W11.es 01/2021, págs. 3 y 4. Trasdosado suelto: W62.es 11/2026
const ALTURAS = {
    1: { 48: { 600: [2.6, 3], 400: [2.8, 3.35] }, 70: { 600: [3.2, 3.8], 400: [3.55, 4.2] }, 90: { 600: [3.75, 4.45], 400: [4.15, 4.9] } },
    2: { 48: { 600: [3.05, 3.65], 400: [3.4, 4] }, 70: { 600: [3.85, 4.6], 400: [4.25, 5.05] }, 90: { 600: [4.5, 5.35], 400: [4.95, 5.9] } }
};
const alturaMax = (s) => {
    const a = dato(s, 'alt'), n = (s && s.nombre) || ''; if (a) return a[0] ? a : null;
    if (/^Trasdosado autoportante 48\/35 a 400 · 1 placa de 15/i.test(n)) return [2.35, 2.8];
    const m = /^Tabique (?:sencillo|doble) (48|70|90)\b.* a (400|600)\b.*?(\d) placas? de/i.exec(n);
    return m && ALTURAS[m[3]] ? ALTURAS[m[3]][m[1]][m[2]] : null;
};
// Refuerzo de cada hueco, ajustable en la lista de materiales: montantes por hueco y lo que dobla el canal a cada lado del dintel
const ajusteHueco = () => { const a = db.ajustes, n = Number(a.huecoMont), v = Number(a.huecoVuelta); return { mont: a.huecoMont != null && n >= 0 ? n : 2, vuelta: a.huecoVuelta != null && v >= 0 ? v : 0.2 }; };
const cuentaHuecos = (l) => TIPOS_DE_PIE.includes(l.tipo) && l.alcance !== 'encintado' && !!l.sistema && l.sistema.mats.some(m => /^(montante|canal)/i.test(nomTec(m)));
// Huecos con su ancho y tipo. Si solo se saben los m², se toma el lado del cuadrado y se cuenta dintel y antepecho: que sobre y no falte
const medidasHuecos = (l) => {
    const med = l.huecosMed || [], li = l.huecosLista || [];
    return Array.from({ length: Math.max(li.length, med.length) }, (_, i) => med[i] && med[i].a > 0 ? { a: med[i].a, t: med[i].t } : { a: Math.sqrt(li[i] || 1), t: (med[i] || {}).t, est: true });
};
// Canal y perimetral por largo real. Devuelve null si no hay medidas o la pieza no va por el borde
function canalReal(l, s, n) {
    const a = Number(l.m1) || 0, b = Number(l.m2) || 0; if (!(a > 0 && b > 0)) return null;
    const perfilBorde = /^(angular|perfil (l|u|ud)\b|canal.*(clip|perimetral))/i.test(n), canal = /^canal\b/i.test(n);
    if (l.tipo === 'techos') {
        if (dato(s, 'luz')) return canal ? { recto: 2 * Math.max(a, b), din: 0 } : null; // sin cuelgues: canal en las dos paredes donde apoyan los montantes
        if (!perfilBorde) return null;
        return { recto: panos(l).reduce( // varios techos sumados: cada uno con su perímetro
            (x, y) => x + 2 * (y + b), 0), din: 0 };
    }
    if (!TIPOS_DE_PIE.includes(l.tipo) || !(canal || perfilBorde)) return null;
    const k = doble(s), aj = ajusteHueco();
    const din = canal && !perfilBorde ? k * medidasHuecos(l).reduce((x, h) => x + (h.est && !h.t || h.t === 'v' ? 2 : 1) * (h.a + 2 * aj.vuelta), 0) : 0;
    return { recto: 2 * k * a, din };
}
// Montantes contados uno a uno en cada pared: reparto, el del final y 2 por hueco. En una esquina, cada pared lleva el suyo
function montantesContados(l, s) {
    const paso = pasoDe(s), a = Number(l.m1) || 0, b = Number(l.m2) || 0; if (!paso || !(a > 0 && b > 0)) return null;
    const k = dato(s, 'mult') || 1, luz = dato(s, 'luz');
    if (l.tipo === 'techos') return luz ? { n: k * (Math.ceil(Math.max(a, b) / paso - 1e-6) + 1), h: Math.min(a, b) } : null; // enteros de pared a pared
    if (!TIPOS_DE_PIE.includes(l.tipo)) return null;
    return { n: k * (panos(l).reduce((x, y) => x + Math.ceil(y / paso - 1e-6) + 1, 0) + ajusteHueco().mont * medidasHuecos(l).length), h: b };
}
// Tiras de placa de 1,20 en cada pared. El recorte de una cara se aprovecha en otra de la misma pared, no en la de al lado
function tirasPlaca(l, m) {
    const b = Number(l.m2) || 0, hojas = Math.round(m.c / 1.05); // caras por capas; el 5 % de más no cuenta
    if (!TIPOS_DE_PIE.includes(l.tipo) || l.alcance === 'encintado' || !(l.m1 > 0 && b > 0 && hojas > 0) || m.u !== 'm2' || !/^placa/i.test(nomTec(m))) return 0;
    const tiras = panos(l).reduce((x, a) => { const ent = Math.floor(a / ANCHO_PLACA + 1e-6), r = a - ent * ANCHO_PLACA; return x + ent * hojas + (r > 0.01 ? Math.ceil(hojas / Math.floor(ANCHO_PLACA / r + 1e-6)) : 0); }, 0);
    return Math.max(0, tiras - (l.huecosLista || []).reduce((x, h) => x + h, 0) * hojas / (ANCHO_PLACA * b));
}
// Lo que pide un material en una medida: por consumo medio y por medidas reales. Vale el que pida más
function medidaReal(l, s, m) {
    const n = nomTec(m), medio = m.c * baseMedida(m.por, l), cr = m.u === 'ml' && !m.por ? canalReal(l, s, n) : null, mt = /^montante/i.test(n) ? montantesContados(l, s) : null, ti = tirasPlaca(l, m);
    return { medio, cr, mt, ti, q: Math.max(medio, cr ? cr.recto + cr.din : mt ? mt.n * mt.h : ti * ANCHO_PLACA * l.m2 || 0) };
}

// ---------- Tipo de placa: en tabiques, cada cara la suya ----------
const PLACAS = { h1: 'hidrófuga (verde, H1)', df: 'ignífuga (rosa, DF)', acu: 'acústica', dur: 'alta dureza', multi: 'multiuso (Habito, Diamant, Omnia)' };
const grosorPlaca = (m) => { const g = /^placa est[aá]ndar\D*?(13|15)\s?mm/i.exec(nomTec(m)); return m.u === 'm2' && g ? g[1] : ''; };
// El mismo material aunque se guardara con el nombre de antes: «hidrófuga (H1)», «cortafuego (DF)»
const nombrePlaca = (n) => n.toLowerCase().replace(/cortafuegos?/, 'ignífuga').replace(/\s*\([^)]*\)/g, '').trim();
const matsConPlacas = (l, s) => {
    const a = l.placaA || '', b = l.tipo === 'tabiques' ? l.placaB || '' : a; if (!a && !b) return s.mats;
    return s.mats.flatMap(m => {
        const g = grosorPlaca(m); if (!g) return [m];
        return (a === b ? [[a, 1]] : [[a, 0.5], [b, 0.5]]).map(([p, parte]) => {
            if (!p) return Object.assign({}, m, { c: m.c * parte });
            const n = `Placa ${PLACAS[p]} ${g} mm`, x = db.materiales.find(y => y.unidad === 'm2' && nombrePlaca(y.nombre) === nombrePlaca(n)), id = x ? x.id : 'placa-' + p + g;
            return Object.assign({}, m, { id, n, c: m.c * parte, largo: (l.largos || {})[id + '|m2'] });
        });
    });
};
const textoPlacas = (l) => {
    const a = l.placaA || '', b = l.placaB || ''; if (l.alcance === 'encintado') return '';
    if (l.tipo !== 'tabiques' || a === b) return a ? 'placa ' + PLACAS[a] : '';
    return [a, b].filter(Boolean).map(p => 'placa ' + PLACAS[p] + ' en una cara').join(' y ');
};
window.textoPlacas = textoPlacas;

// Avisos de una línea: altura, luz sin cuelgues y alicatado. Solo se ven en pantalla, nunca en el PDF
window.avisosLinea = (l) => {
    const s = l.sistema, r = []; if (!s || l.alcance === 'encintado' || !(l.m1 > 0 && l.m2 > 0)) return r;
    const de = (ok, val) => PARTIDA_SISTEMAS.filter(p => p.tipo === l.tipo && ok(p)).sort((x, y) => val(x) - val(y)).slice(0, 2).map(p => ({ n: p.nombre, hasta: val(p) }));
    const hojas = s.mats.reduce((x, m) => x + (grosorPlaca(m) ? m.c / 1.05 : 0), 0), una = Math.round(hojas) === (l.tipo === 'tabiques' ? 2 : 1), lejos = pasoDe(s) > 0.4, alic = l.tipo === 'tabiques' && l.alicatado;
    const mx = l.tipo === 'tabiques' || l.tipo === 'trasdosados' ? alturaMax(s) : null;
    if (mx && l.m2 > mx[0]) {
        const op = de(p => { const y = alturaMax(p); return y && l.m2 <= y[0] && !(alic && / 1 placa de/.test(p.nombre) && pasoDe(p.nombre) > 0.4); }, p => alturaMax(p)[0]);
        r.push({ t: `Mide ${fNum(l.m2)} m de alto y, según Knauf, ${l.tipo === 'trasdosados' ? 'sin anclar al muro' : 'este sistema'} llega a ${fNum(mx[0])} m.` + (l.tipo === 'trasdosados' ? ` Ánclalo cada ${fNum(mx[0])} m como máximo${op.length ? ' o cambia a:' : '.'}` : op.length ? ' Llegan:' : ' Ninguno de la lista llega: consulta al fabricante.'), op });
    }
    const luz = dato(s, 'luz'), ancho = Math.min(l.m1, l.m2);
    if (l.tipo === 'techos' && luz && ancho > luz) {
        const op = de(p => p.luz >= ancho, p => p.luz);
        r.push({ t: `Sin cuelgues, este montante salva ${fNum(luz)} m según Knauf y aquí hay ${fNum(ancho)} m.` + (op.length ? ' Llegan:' : ' Ninguno llega: cuélgalo del forjado.'), op });
    }
    if (alic) {
        const n4 = habitualDe(s.nombre.replace(/ a 600\b/i, ' a 400'));
        if (una && lejos) r.push({ t: 'Va alicatado: con una placa por cara, Knauf pide montantes a 400.', op: n4 ? [{ n: n4.nombre }] : [] });
        r.push({ t: 'Knauf limita el azulejo a 30 × 30 cm y menos de 30 kg/m². Si es mayor, consulta al fabricante.', op: [] });
    }
    return r;
};
const llevaPlaca = (l) => !!l.sistema && l.alcance !== 'encintado' && l.sistema.mats.some(grosorPlaca);
window.htmlFichaLinea = (l) => {
    const av = avisosLinea(l).map(a => `<div class="aviso-l"><span>⚠ ${esc(a.t)}</span>${a.op.map(o => `<button onclick="cambiarSistemaLinea(${l.id}, ${PARTIDA_SISTEMAS.findIndex(p => p.nombre === o.n)})">${esc(o.n)}${o.hasta ? `<small>hasta ${fNum(o.hasta)} m</small>` : ''}</button>`).join('')}</div>`).join('');
    const sinAncho = cuentaHuecos(l) ? medidasHuecos(l).filter(h => h.est).length : 0;
    const avH = sinAncho ? `<div class="aviso-l"><span>${sinAncho === 1 ? 'Un hueco sin ancho' : sinAncho + ' huecos sin ancho'}: el canal del dintel va calculado a ojo, por arriba.</span><button onclick="abrirPlacas(${l.id})">Poner el ancho</button></div>` : '';
    return htmlFaltaLinea(l) + htmlFaltaPrecio(l) + (llevaPlaca(l) ? `<button class="btn-placa" onclick="abrirPlacas(${l.id})">${['Tipo de placa', cuentaHuecos(l) && medidasHuecos(l).length ? 'huecos' : '', l.tipo === 'tabiques' ? 'alicatado' : ''].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' y $1')}</button>` : '') + av + avH;
};
// Cambia el sistema de una línea ya medida. El precio lo pone siempre el usuario: no se toca
window.cambiarSistemaLinea = (id, i) => {
    const l = obraEnCurso.lineas.find(x => x.id === id), p = PARTIDA_SISTEMAS[i]; if (!l || !p) return;
    const s = db.sistemas.find(x => x.tipo === p.tipo && x.nombre.toLowerCase() === p.nombre.toLowerCase()) || anadirPartida(p), viejo = l.sistema.nombre;
    if (String(l.tarea).toUpperCase() === viejo.toUpperCase()) { l.tarea = s.nombre.toUpperCase(); l.nombre = `${(CONFIG_MEDIDAS[l.tipo] || {}).i || ''} ${l.tarea}${l.zona ? ' - ' + l.zona : ''}`; }
    l.sistema = fotoSistema(s); limpiarPlacas(l);
    delete l.moOK; // lo ya sumado al precio sigue apuntado: si con el sistema nuevo toca otra cantidad, se avisa
    if (l.faltaMO && l.faltaMO.mat > 0) { const k = materialDeLinea(l); if (k) l.faltaMO = { mat: k.mat, margen: k.margen, faltan: k.faltan }; }
    asegurarGuardado(); guardarBorrador(); renderMedidas();
    if (!l.faltaMO) alert(`Sistema cambiado. El precio sigue en ${fNum(l.precio)} €/${l.unidad || unidadDe(l.tipo)}: revísalo.`);
};
// La multiuso solo está en 13 mm
const limpiarPlacas = (l) => { if (l.sistema.mats.some(m => grosorPlaca(m) === '15')) ['placaA', 'placaB'].forEach(k => { if (l[k] === 'multi') delete l[k]; }); };
let lineaPlacas = null;
window.abrirPlacas = (id) => {
    const l = obraEnCurso.lineas.find(x => x.id === id); if (!l) return; lineaPlacas = id;
    const de15 = l.sistema.mats.some(m => grosorPlaca(m) === '15'), dos = l.tipo === 'tabiques';
    const sel = (k, t) => `<label class="field"><span>${t}</span><select class="input" onchange="cambiarPlaca('${k}', this.value)"><option value="">Estándar</option>${Object.keys(PLACAS).filter(p => p !== 'multi' || !de15).map(p => `<option value="${p}" ${l[k] === p ? 'selected' : ''}>${PLACAS[p][0].toUpperCase() + PLACAS[p].slice(1)}</option>`).join('')}</select></label>`;
    document.getElementById('hoja-placas-cont').innerHTML = sel('placaA', dos ? 'Placa, cara 1' : 'Placa') + (dos ? sel('placaB', 'Placa, cara 2') +
        `<label class="field check-l"><input type="checkbox" ${l.alicatado ? 'checked' : ''} onchange="cambiarPlaca('alicatado', this.checked)"><span>Va alicatado</span></label>` : '') +
        (cuentaHuecos(l) && medidasHuecos(l).length ? '<p class="modo-t">Puertas y ventanas</p><p class="small">Para contar el canal: dintel en todas y antepecho en las ventanas. No cambia los m² que cobras.</p>' + medidasHuecos(l).map((h, i) => `<div class="hueco-l"><span>${(l.huecosLista || [])[i] ? fNum(l.huecosLista[i]) + ' m²' : 'Hueco ' + (i + 1)}</span><select class="input" aria-label="Tipo del hueco ${i + 1}" onchange="cambiarHueco(${i}, 't', this.value)"><option value="p" ${h.t === 'p' ? 'selected' : ''}>Puerta</option><option value="v" ${h.t === 'v' ? 'selected' : ''}>Ventana</option></select><input class="input" inputmode="decimal" aria-label="Ancho del hueco ${i + 1} en metros" placeholder="Ancho (m)" value="${h.est ? '' : aTexto(h.a)}" onchange="cambiarHueco(${i}, 'a', this.value)"></div>`).join('') : '');
    document.getElementById('hoja-placas').classList.remove('hidden');
};
window.cambiarPlaca = (k, v) => {
    const l = obraEnCurso.lineas.find(x => x.id === lineaPlacas); if (!l) return;
    if (v) l[k] = v; else delete l[k];
    guardarBorrador();
};
window.cambiarHueco = (i, k, v) => {
    const l = obraEnCurso.lineas.find(x => x.id === lineaPlacas); if (!l) return;
    const m = medidasHuecos(l).map(h => ({ a: h.est ? 0 : h.a, t: h.t || 'p' }));
    if (k === 't') m[i].t = v; else { const n = numDec(v); m[i].a = n > 0 && n <= 12 ? n : 0; }
    l.huecosMed = m; guardarBorrador();
};
window.cerrarPlacas = () => { document.getElementById('hoja-placas').classList.add('hidden'); lineaPlacas = null; renderMedidas(); };

// El «material de más» es de cada obra. El de Mi empresa solo se propone en las nuevas y en las guardadas antes de la versión 48
const extraDe = (o) => o && o.extra != null ? Number(o.extra) || 0 : Number(db.ajustes.extraLista) || 0;
const extraLista = () => extraDe(obraEnCurso);

// Materiales que entran según lo que se hace en la línea
const esDeEncintado = (n) => /^(cinta de|pasta(?! de agarre)|guardavivos)/i.test(n);
// Cajón por ml: solo cuentan los consumos por metro. Si las cantoneras se miden aparte, el guardavivos no se cuenta dos veces.
const entraMaterial = (l, m, hayCantoneras) => !(l.porMl && !m.por && !l.m2) && !(hayCantoneras && l.alcance === 'encintado' && /^guardavivos/i.test(nomTec(m))) && (!l.alcance || esDeEncintado(nomTec(m)) === (l.alcance === 'encintado'));

// Acabado Q4: además de las juntas, enlucido a toda la placa. 1,7 kg por m² y mm de grosor (Knauf, hoja K497a.de)
const KG_ENLUCIDO = 1.7;
const enlucidoQ4 = (l) => {
    if (l.alcance !== 'encintado' || l.acabado !== 'Q4') return [];
    const n = 'Pasta de enlucido Q4', x = db.materiales.find(y => y.unidad === 'kg' && y.nombre.toLowerCase() === n.toLowerCase());
    return [{ id: x ? x.id : 'enlucidoq4', n, u: 'kg', c: KG_ENLUCIDO * (Number(l.q4) || 0.5) * (l.tipo === 'tabiques' ? 2 : 1) }];
};

// Pasta de juntas según el acabado: 0,38 · 0,46 · 0,50 kg por m² de cara (Pladur LU). Sin acabado, como Q2
const PASTA_Q = { 'Q1': 0.38, 'Q2': 0.46, 'Q3-UNE': 0.5, 'Q3-EURO': 0.5, 'Q4': 0.5 };
const matsDeLinea = (l, s) => matsConPlacas(l, s).map(m => l.alcance === 'encintado' && PASTA_Q[l.acabado] && /^pasta de juntas/i.test(nomTec(m)) ? Object.assign({}, m, { c: m.c * PASTA_Q[l.acabado] / 0.46 }) : m).concat(enlucidoQ4(l));

// Peso aproximado de lo que se compra, con las fichas de Pladur: kg por m² de placa [13 mm, 15 mm] y kg por metro de perfil
const KG_PLACA = [[/omnia|habito|diamant|multiuso/i, [12.6, 15.1]], [/dureza/i, [11.5, 13.5]], [/ac[uú]stic|fon\b/i, [12.4, 0]], [/fuego|ign[ií]f|\bdf\b/i, [10.3, 12.5]], [/est[aá]ndar|h1|hidr[oó]f/i, [8.7, 10.8]]];
const KG_PERFIL = [[/^montante\D*48/i, .57], [/^montante\D*70/i, .68], [/^montante\D*90/i, .86], [/^montante\D*100/i, .9], [/^canal\D*48\/30/i, .45], [/^canal\D*70\/30/i, .55], [/^canal\D*90$/i, .75], [/^canal.*clip/i, .3], [/82\s?x\s?16/i, .51], [/\bt-?45/i, .44], [/ph-?45/i, .57]];
const PIEZA_MENUDA = /^(cinta|banda|tornillo|fijaciones|horquilla|pieza|cuelgue|caballete|conector|empalme|cruceta|remache|anclaje|guardavivos|varilla)/i;
function pesoLista(mats) {
    let kg = 0; const sin = [];
    mats.map(m => Object.assign({}, m, { n: m.t || m.n, nombre: m.n })).forEach(m => {
        if (PIEZA_MENUDA.test(m.n)) return;
        let k = 0;
        if (m.u === 'm2' && /^placa/i.test(m.n)) { const g = /\b(12,5|13|15)\b/.exec(m.n), x = KG_PLACA.find(y => y[0].test(m.n)); k = g && x ? x[1][g[1] === '15' ? 1 : 0] : 0; }
        else if (m.u === 'ml') { const x = KG_PERFIL.find(y => y[0].test(m.n)); k = x ? x[1] : 0; }
        else if (m.u === 'kg') k = 1;
        if (!k) { sin.push(m.nombre); return; }
        kg += k * (!m.f ? m.q : m.f.cant ? m.piezas * m.f.cant : m.piezas * m.largo * m.f.ancho);
    });
    return { kg: Math.ceil(kg / 5) * 5, sin };
}
const txtPeso = (mats) => { const p = pesoLista(mats); return p.kg ? `Peso aproximado: ${numES(p.kg)} kg. No cuenta ${['tornillos ni piezas pequeñas'].concat(p.sin.map(n => n.toLowerCase())).join(', ni ')}.` : ''; };

const textoCanal = (c) => [`${fNum(c.recto)} m ${c.techo ? 'de borde' : 'de suelo y techo'}`, c.din ? `${fNum(c.din)} m de dinteles y antepechos` : '', c.medio > 0.1 ? `${fNum(c.medio)} m más por consumo medio` : ''].filter(Boolean).join(' + ');

function calcListaObra(lineas, extra) {
    const mapa = new Map(), sin = [], hayCantoneras = (lineas || []).some(l => l.tipo === 'cantoneras');
    (lineas || []).forEach(l => {
        if (!tipoSistemaValido(l.tipo)) return; // horas y extras no llevan materiales
        const s = sistemaDeLinea(l);
        if (!s || !s.mats.length) { sin.push(l); return; }
        matsDeLinea(l, s).forEach(m => {
            if (!entraMaterial(l, m, hayCantoneras)) return;
            const k = m.id + '|' + m.u, x = mapa.get(k) || { k, n: m.n, t: nomTec(m), u: m.u, q: 0, mas: 0, usos: [], largo: 0 };
            const real = medidaReal(l, s, m), { medio, cr, mt, ti } = real, q = cr ? real.q : medio;
            x.mas += real.q - q; // lo que añade contar por piezas, para el coste
            if (cr) { const c = x.canal || (x.canal = { recto: 0, din: 0, medio: 0, techo: l.tipo === 'techos' }); c.recto += cr.recto; c.din += cr.din; c.medio += Math.max(0, q - cr.recto - cr.din); }
            x.q += q; x.usos.push({ q, h: mt ? mt.h : alturaDe(l), n: mt ? mt.n : ti, paredes: panos(l).length });
            if (mt && l.tipo === 'techos') x.enteros = true;
            if (m.largo) x.largo = m.largo; // largo elegido a mano
            mapa.set(k, x);
        });
    });
    // Siempre hacia arriba: más vale que sobre que volver al almacén
    const arriba = (n) => Math.ceil(Number((n * (1 + extra / 100)).toFixed(4)));
    const mats = [...mapa.values()].map(x => {
        const r = { k: x.k, n: x.n, t: x.t, u: x.u, q: arriba(x.q + x.mas), neto: x.q * (1 + extra / 100), mas: x.mas * (1 + extra / 100) }, f = formatoDe(x.t, x.u);
        if (x.canal) r.como = textoCanal(x.canal);
        if (!f) return r;
        if (f.lana) {
            r.lana = x.largo || lanaPorNombre(x.t);
            const e = LANAS[r.lana - 1];
            if (e) { r.f = { cant: e[1], uno: e[2], varios: e[2] + 's', lana: e[0] }; r.piezas = arriba(x.q / e[1]); }
            return r;
        }
        r.f = f;
        if (f.cant) { r.piezas = arriba(x.q / f.cant); return r; }
        const alt = f.dePie ? Math.max(...x.usos.map(o => o.h)) : 0;
        r.largo = f.largos.includes(x.largo) ? x.largo
            : alt > 0 ? f.prop.find(L => L >= alt) || f.prop[f.prop.length - 1] : f.defecto || f.prop[0];
        const porConsumo = (o, L) => piezasPara(o.q / f.ancho, f.dePie ? o.h : 0, L);
        // Contados uno a uno o por consumo medio: vale el que pida más
        const piezas = (L) => arriba(x.usos.reduce((a, o) => a + Math.max(porConsumo(o, L), !o.n ? 0 : o.h <= L ? o.n / Math.floor(L / o.h + 1e-6) : o.n * o.h / L), 0));
        if (x.enteros && !f.largos.includes(x.largo)) r.largo = f.largos.filter(L => L >= alt).sort((a, b) => piezas(a) * a - piezas(b) * b || a - b)[0] || r.largo;
        r.piezas = piezas(r.largo);
        if (x.usos.some(o => o.n)) {
            r.medio = arriba(x.usos.reduce((a, o) => a + porConsumo(o, r.largo), 0));
            if (/^montante/i.test(x.t)) r.contados = x.usos.reduce((a, o) => a + o.n, 0);
            const np = x.usos.reduce((a, o) => a + o.paredes, 0), en = np === 1 ? 'en la pared' : `en ${np} paredes, una a una`;
            if (r.piezas > r.medio && !x.enteros) r.como = r.contados ? `${r.contados} montantes contados ${en}` : `tiras de placa contadas ${en}`;
        }
        return r;
    }).map(r => Object.assign(r, { compra: r.f && r.piezas ? r.piezas * (r.f.cant || r.largo * r.f.ancho) : r.q })) // lo que se compra: envases o piezas enteras, o la cantidad que pide la lista
        .filter(x => x.q > 0).sort((a, b) => a.n.localeCompare(b.n, 'es'));
    return { mats, sin };
}
window.calcListaObra = calcListaObra;

// Materiales de la obra a la vista mientras se mide, debajo del total
const CLAVE_MAT_CERRADO = 'presupro_mat_cerrado';
window.recordarMaterialesAbierto = (abierto) => { try { localStorage.setItem(CLAVE_MAT_CERRADO, abierto ? '0' : '1'); } catch (e) { } };
window.htmlMaterialesObra = () => {
    if (!obraEnCurso.lineas.some(l => tipoSistemaValido(l.tipo))) return '';
    const propias = obraEnCurso.lineas.filter(l => !l.soloMO), ajenas = obraEnCurso.lineas.filter(l => l.soloMO);
    let cerrado = false; try { cerrado = localStorage.getItem(CLAVE_MAT_CERRADO) === '1'; } catch (e) { }
    const formato = (m) => m.f ? (m.f.cant ? numES(m.f.cant) + ' ' + uTxt(m.u) : medidaPieza(m.f, m.largo)) : '';
    // Coste con los precios del usuario: solo en pantalla, nunca en el PDF ni en la lista que se envía
    const bloque = (lineas, cliente) => {
    const r = calcListaObra(lineas, extraLista());
    if (!r.mats.length && !r.sin.length) return '';
    let coste = 0, sinPrecio = 0;
    r.mats.forEach(m => { const x = db.materiales.find(y => y.id + '|' + y.unidad === m.k); if (x && Number(x.pvp) > 0) coste += m.compra * netoMaterial(x); else sinPrecio++; });
    const pie = !r.mats.length ? '' : (txtPeso(r.mats) ? `<p class="small">${esc(txtPeso(r.mats))}</p>` : '') + (coste > 0 && !cliente ? `<p class="small">Coste de esta compra con tus precios: <b>${fNum(coste)} €</b>${sinPrecio ? `, sin contar ${sinPrecio} sin precio` : ''}. Sin IVA; solo lo ves tú.</p>` : '') +
        '<button class="btn btn-dark" style="margin-top:12px" onclick="abrirListaObra(' + !!cliente + ')">' + (cliente ? 'Enviar esta lista al cliente' : 'Ajustar y enviar la lista') + '</button>';
    const sin = r.sin.map(l => `<div class="kv lista-mat"><span>⚠ ${esc(l.tarea)}<small>${esc([(CONFIG_MEDIDAS[l.tipo] || {}).n, l.zona].filter(Boolean).join(' · '))} · sin materiales</small></span><button class="btn-elegir" onclick="asignarSistema(${l.id})">Elegir sistema</button></div>`).join('');
    return (cliente ? '<h4 class="mat-cli">Los pone el cliente</h4>' : '') + r.mats.map(m => `<div class="kv lista-mat"><span>${esc(m.n)}${m.f ? `<small>de ${formato(m)}</small>` : ''}</span><span>${m.f ? piezasTxt(m) : numES(m.q) + ' ' + uTxt(m.u)}</span></div>`).join('') + sin + pie;
    };
    const cuerpo = bloque(propias, false) + bloque(ajenas, true);
    if (!cuerpo) return '';
    const conQ = obraEnCurso.lineas.filter(l => l.acabado), q4 = conQ.filter(l => l.acabado === 'Q4');
    const avisoQ = (conQ.length ? '<p class="small">Cinta: 1,5 m por m² de cara. Pasta de juntas, según el acabado: de 0,38 a 0,50 kg por m² de cara.</p>' : '') +
        (q4.length ? `<p class="small">Q4: se suma el enlucido a toda la placa, 1,7 kg por m² y mm según Knauf.${q4.some(l => l.porMl && !l.m2) ? ' En los cajones por ml no entra: faltan sus medidas.' : ''}</p>` : '');
    return `<details class="group mat-obra" ${cerrado ? '' : 'open'} ontoggle="window.recordarMaterialesAbierto && recordarMaterialesAbierto(this.open)"><summary>Materiales que hacen falta</summary>
        ${cuerpo}${avisoQ}</details>`;
};

// Pone sistema a una línea ya medida (o de un presupuesto antiguo) sin tocar su precio
window.asignarSistema = (id) => {
    const l = obraEnCurso.lineas.find(x => x.id === id); if (!l) return;
    elegirSistema(l.tipo, (s) => { if (!s) return; l.sistema = fotoSistema(s); limpiarPlacas(l); guardarBorrador(); renderMedidas(); });
};

const numES = (n) => n.toLocaleString('es-ES');
const medidaPieza = (f, L) => fNum(L) + (f.ancho === 1 ? ' m' : ' × 1,20 m');
const formatoTxt = (m) => (m.f.lana ? m.f.lana.toLowerCase() + ', ' : '') + (m.f.cant ? numES(m.f.cant) + ' ' + uTxt(m.u) : medidaPieza(m.f, m.largo));
const piezasTxt = (m) => numES(m.piezas) + ' ' + (m.piezas === 1 ? m.f.uno : m.f.varios);

// El largo elegido se guarda en las líneas de esta obra
window.cambiarLargo = (k, v) => {
    const L = Number(v);
    obraEnCurso.lineas.forEach(l => {
        const s = tipoSistemaValido(l.tipo) ? sistemaDeLinea(l) : null;
        if (!s) return;
        if (!s.mats.some(m => m.id + '|' + m.u === k)) { if (matsConPlacas(l, s).some(m => m.id + '|' + m.u === k)) l.largos = Object.assign({}, l.largos, { [k]: L }); return; }
        l.sistema = JSON.parse(JSON.stringify(s));
        l.sistema.mats.forEach(m => { if (m.id + '|' + m.u === k) m.largo = L; });
    });
    guardarBorrador(); renderListaObra();
};

function filaListaObra(m) {
    const total = numES(m.q) + ' ' + uTxt(m.u);
    if (m.lana !== undefined) return `<div class="kv lista-mat"><span>${esc(m.n)}<select class="input" aria-label="Formato de ${esc(m.n)}" onchange="cambiarLargo('${m.k}', this.value)">${m.lana ? '' : '<option value="0" selected>Elige tipo y grosor</option>'}${LANAS.map((x, i) => `<option value="${i + 1}" ${i + 1 === m.lana ? 'selected' : ''}>${x[0]}</option>`).join('')}</select></span><span>${m.f ? piezasTxt(m) + '<small>' + total + '</small>' : total}</span></div>`;
    if (!m.f) return `<div class="kv lista-mat"><span>${esc(m.n)}</span><span>${total}</span></div>`;
    const formato = (!m.f.cant && m.f.largos.length > 1
        ? `<select class="input" aria-label="Largo de ${esc(m.n)}" onchange="cambiarLargo('${m.k}', this.value)">${m.f.largos.map(L => `<option value="${L}" ${L === m.largo ? 'selected' : ''}>${medidaPieza(m.f, L)}</option>`).join('')}</select>`
        : `<small>de ${formatoTxt(m)}</small>`) + (m.como ? `<small>${esc(m.como)}</small>` : '');
    return `<div class="kv lista-mat"><span>${esc(m.n)}${formato}</span><span>${piezasTxt(m)}<small>${total}</small></span></div>`;
}

// La lista abierta puede ser la propia o la del material que pone el cliente
let listaCliente = false;
const lineasLista = () => obraEnCurso.lineas.filter(l => !!l.soloMO === listaCliente);

function renderListaObra() {
    const r = calcListaObra(lineasLista(), extraLista());
    document.getElementById('lista-obra-cont').innerHTML = r.mats.map(filaListaObra).join('') + (txtPeso(r.mats) ? `<p class="small" style="margin-top:12px">${esc(txtPeso(r.mats))}</p>` : '') +
        (r.sin.length ? `<p class="small" style="margin-top:12px">⚠ No incluye, porque se midieron sin sistema: ${r.sin.map(l => esc(l.tarea) + (l.zona ? ' (' + esc(l.zona) + ')' : '')).join(', ')}.</p>` : '');
}

function textoListaObra() {
    const r = calcListaObra(lineasLista(), extraLista()), a = db.ajustes;
    return [listaCliente ? '*Materiales a cargo del cliente*' : '*Lista de materiales*', 'Obra: ' + obraEnCurso.nombre, '']
        .concat(r.mats.map(m => `- ${m.n}: ` + (m.f ? `${piezasTxt(m)} de ${formatoTxt(m)}` + (m.f.cant ? ` (${numES(m.q)} ${uTxt(m.u)})` : '') : `${numES(m.q)} ${uTxt(m.u)}`)))
        .concat(pesoLista(r.mats).kg ? ['', 'Peso aproximado: ' + numES(pesoLista(r.mats).kg) + ' kg'] : [])
        .concat(a.nombre ? ['', a.nombre + (a.tel ? ' · ' + a.tel : '')] : []).join('\n');
}
window.textoListaObra = textoListaObra;

window.abrirListaObra = (cliente) => {
    listaCliente = !!cliente;
    document.getElementById('lista-obra-titulo').textContent = listaCliente ? 'Materiales que pone el cliente' : 'Lista de materiales';
    document.getElementById('lista-obra-extra').value = extraLista() ? aTexto(extraLista()) : '';
    document.getElementById('lista-obra-copiar').textContent = 'Copiar texto';
    const aj = ajusteHueco(), hayH = lineasLista().some(l => cuentaHuecos(l) && medidasHuecos(l).length);
    document.getElementById('lista-obra-huecos').classList.toggle('hidden', !hayH);
    document.getElementById('lista-obra-mont').value = aTexto(aj.mont); document.getElementById('lista-obra-vuelta').value = aTexto(redondear(aj.vuelta * 100));
    renderListaObra();
    document.getElementById('hoja-lista-obra').classList.remove('hidden');
};
window.cerrarListaObra = () => { document.getElementById('hoja-lista-obra').classList.add('hidden'); renderMedidas(); };
window.cambiarExtraLista = (v) => {
    const n = numDec(v);
    obraEnCurso.extra = n >= 0 && n <= 100 ? n : 0;
    guardarBorrador(); renderListaObra();
};
window.cambiarRefuerzo = (k, v) => {
    const n = numDec(v); if (!String(v).trim() || !(n >= 0) || n > (k === 'huecoMont' ? 10 : 100)) return;
    db.ajustes[k] = k === 'huecoMont' ? Math.round(n) : redondear(n / 100);
    asegurarGuardado(); renderListaObra();
};
window.enviarListaObra = () => window.open('https://wa.me/?text=' + encodeURIComponent(textoListaObra()), '_blank', 'noopener');
window.copiarListaObra = async () => {
    const b = document.getElementById('lista-obra-copiar');
    try { await navigator.clipboard.writeText(textoListaObra()); b.textContent = '✓ Copiado'; }
    catch (e) { b.textContent = 'No se pudo copiar'; }
};

prepararSistemas();
