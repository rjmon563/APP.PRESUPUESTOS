// ==========================================
// 1. ESTADO INICIAL Y BASE DE DATOS
// ==========================================
const VERSION = '56';
// Aviso de uso anónimo: nunca puede romper la app
const uso = (e) => { try { registrarUso(e); } catch (x) { } };

// Si el móvil conserva un index.html antiguo, se borra la copia guardada y se recarga limpio (máximo 2 intentos)
(function comprobarVersion() {
    const m = document.querySelector('meta[name="presupro-version"]');
    if (m && m.content === VERSION) return;
    let intentos = 0;
    try { intentos = Number(sessionStorage.getItem('presupro_heal') || 0); } catch (e) { }
    if (intentos >= 2) return;
    try { sessionStorage.setItem('presupro_heal', String(intentos + 1)); } catch (e) { }
    const tareas = [];
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) tareas.push(navigator.serviceWorker.getRegistrations().then(rs => Promise.all(rs.filter(r => r.scope.endsWith('/app/')).map(r => r.unregister()))));
    if (window.caches) tareas.push(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('presupro-app-')).map(k => caches.delete(k)))));
    Promise.all(tareas).catch(() => { }).then(() => location.replace(location.pathname + '?v=' + Date.now()));
})();

// Si algo falla, se ve en pantalla en vez de quedarse la app muda
function mostrarError(msg) {
    let b = document.getElementById('banner-error');
    if (!b) {
        b = document.createElement('div'); b.id = 'banner-error';
        b.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99;background:#bf3b2e;color:#fff;padding:12px 14px;border-radius:12px;font:600 14px/1.3 sans-serif;';
        b.onclick = () => b.remove(); document.body.appendChild(b);
    }
    b.textContent = 'Fallo en la app (versión ' + VERSION + '): ' + msg + ' — toca para cerrar y haz captura';
}
window.addEventListener('error', e => mostrarError(e.message));
window.addEventListener('unhandledrejection', e => mostrarError(String(e.reason && e.reason.message || e.reason)));

const AJUSTES_DEFECTO = {
    nombre: '', tel: '', cif: '', dir: '', cp: '', ciudad: '', email: '', nPresu: 1,
    condiciones: 'Presupuesto válido durante 30 días desde su fecha.\nLos trabajos no incluidos expresamente se presupuestarán aparte.',
    ultimaCopia: null,
    dtoMateriales: 0,
    margenSistemas: null,
    prefParte: '',
    contParte: null
};

// Lee los datos guardados. Devuelve null si están dañados
function leerDatos(txt) {
    let d; try { d = txt ? JSON.parse(txt) : null; } catch (e) { return null; }
    if (d === null) d = {};
    if (typeof d !== 'object' || Array.isArray(d) || (d.clientes && !Array.isArray(d.clientes))) return null;
    d.ajustes = Object.assign({}, AJUSTES_DEFECTO, d.ajustes || {});
    if (!d.agenda) d.agenda = {};
    if (!d.clientes) d.clientes = [];
    if (!Array.isArray(d.materiales)) d.materiales = [];
    if (!Array.isArray(d.sistemas)) d.sistemas = [];
    if (d.ajustes.usadoPresu == null) d.ajustes.usadoPresu = Math.max(0, (Number(d.ajustes.nPresu) || 1) - 1); // hasta aquí, dados por usados
    return d;
}
let ultimoTexto = null; // lo último leído o guardado desde esta ventana
try { ultimoTexto = localStorage.getItem('presupro_v3'); } catch (e) { }
let danadoSinApartar = null; // datos dañados que siguen en presupro_v3: mientras esté puesto no se escribe
let db = leerDatos(ultimoTexto), datosDanados = false;
if (!db) {
    // Dañados: se apartan sin borrarlos, para que lo nuevo no los machaque
    datosDanados = true;
    const k = 'presupro_danado_' + Date.now();
    danadoSinApartar = ultimoTexto;
    try { // primero la copia, y solo si está bien puesta se quita el original
        localStorage.setItem(k, danadoSinApartar);
        if (localStorage.getItem(k) === danadoSinApartar) { localStorage.removeItem('presupro_v3'); ultimoTexto = danadoSinApartar = null; }
    } catch (e) { } // no cabe: se aparta en el otro almacén del móvil al arrancar (apartarDanado). Hasta entonces no se guarda nada encima
    db = leerDatos('');
}

let clienteActual = null;
let obraEnCurso = nuevaObra('');
let calcEstado = {};

function nuevaObra(nombre) {
    return { nombre, lineas: [], iva: 21, fotos: [], presuId: null, fecha: hoyISO(), totalManual: null, extra: Number(db.ajustes.extraLista) || 0 };
}

// Dibujos de línea de cada trabajo
const DIBUJOS = {
    techos: '<path d="M3 5h18M6 5v4M12 5v4M18 5v4M3 9h18v4H3z"/>',
    tabiques: '<path d="M4 4h4v16H4zM16 4h4v16h-4zM8 8h8M8 16h8"/>',
    trasdosados: '<path d="M4 4v16M4 7l3-2M4 12l3-2M4 17l3-2M11 4h3v16h-3zM18 4v16"/>',
    cajones: '<path d="M3 4h18M7 4v13h13V4"/><path d="M7 11h13"/>',
    camaras: '<path d="M4 4h16v16H4zM8 8h8v8H8z"/>',
    tabicas: '<path d="M3 6h9v12h9M12 6h9"/>',
    cantoneras: '<path d="M6 3v15h15M10 3v11h11"/>',
    horas: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    extras: '<path d="M12 5v14M5 12h14"/>'
};
const dibujo = (t) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DIBUJOS[t] || ''}</svg>`;

const CONFIG_MEDIDAS = {
    'techos':     { n: 'Techo',       i: '🏠', pasos: 2, m1: 'Ancho',          m2: 'Largo',       u: 'm²' },
    'tabiques':   { n: 'Tabique',     i: '🧱', pasos: 2, m1: 'Suma de tramos', m2: 'Altura',      u: 'm²', huecos: true },
    'trasdosados': { n: 'Trasdosado', i: '🏗️', pasos: 2, m1: 'Suma de tramos', m2: 'Altura',      u: 'm²', huecos: true },
    'cajones':    { n: 'Cajón',       i: '📦', pasos: 2, m1: 'Suma de tramos', m2: 'Altura/Fondo', u: 'm²' },
    'camaras':    { n: 'Cámara',      i: '🔲', pasos: 2, m1: 'Suma de tramos', m2: 'Altura/Fondo', u: 'm²', huecos: true },
    'tabicas':    { n: 'Tabica',      i: '📐', pasos: 2, m1: 'Suma de tramos', m2: 'Alto/Caída',  u: 'm²' },
    'cantoneras': { n: 'Cantonera',   i: '📏', pasos: 1, m1: 'Metros Totales',                    u: 'ml' },
    'horas':      { n: 'Horas Admin', i: '🕒', pasos: 1, m1: 'Número de Horas',                   u: 'h' },
    // Trabajos añadidos a petición del cliente (desescombro, andamio...): concepto libre, sin zona
    'extras':     { n: 'Extras',      i: '➕', pasos: 1, m1: 'Cantidad',                         u: 'ud', sinZona: true }
};

// Un cajón con sistema en L o en U se mide con largo, fondo y alto; el resto, como dice CONFIG_MEDIDAS
const confCalc = () => {
    const c = CONFIG_MEDIDAS[calcEstado.tipo];
    if (calcEstado.tipo === 'extras' && calcEstado.editandoId) { const v = obraEnCurso.lineas.find(x => x.id === calcEstado.editandoId); if (v && v.unidad) return Object.assign({}, c, { u: v.unidad }); } // un extra guardado conserva su unidad al corregirlo
    if (calcEstado.tipo === 'tabicas' && calcEstado.mod && calcEstado.mod.porMl) return Object.assign({}, c, { u: 'ml' });
    if (calcEstado.mod && calcEstado.mod.porMl) return Object.assign({}, c, { pasos: 1, m1: 'Largo (suma de tramos)', u: 'ml' });
    return calcEstado.sistema && calcEstado.sistema.forma ? Object.assign({}, c, { pasos: 3, m1: 'Largo (suma de tramos)', m2: 'Ancho o fondo', m3: 'Alto o bajada' }) : c;
};
// ---------- Qué se hace (montaje, encintado o los dos) y quién pone el material ----------
// Se elige en la pantalla de la obra y se guarda en cada línea que se mide a partir de ahí
const TIPOS_CON_ALCANCE = ['techos', 'tabiques', 'trasdosados', 'cajones', 'camaras', 'tabicas'];
// Tabica encintada: hasta 0,60 m de alto se cobra por ml; más alta, por m². El alto es la medida menor.
const ALTO_TABICA_ML = 0.6;
const modoPara = (tipo) => {
    const m = obraEnCurso.modo || {}, r = {};
    if (TIPOS_CON_ALCANCE.includes(tipo) && m.alcance) {
        r.alcance = m.alcance;
        if (m.alcance === 'encintado') { if (m.acabado) r.acabado = m.acabado; if (m.acabado === 'Q4' && m.q4) r.q4 = m.q4; if (tipo === 'tabiques' && m.caras !== 'pared') r.caras = m.caras || 'dos'; if (tipo === 'cajones') r.porMl = true; }
    }
    if (m.crit && CONFIG_MEDIDAS[tipo].huecos) r.crit = m.crit;
    if (TIPOS_CON_ALCANCE.includes(tipo) || tipo === 'cantoneras') { if (m.soloMO) r.soloMO = true; r.incluye = true; }
    return r;
};
// Qué incluye cada acabado (sale en el PDF, debajo de la partida)
const TXT_ACABADO = {
    'Q1': 'Cinta y 1 capa de pasta en juntas y tornillos.',
    'Q2': 'Cinta y 2 capas de pasta en juntas y tornillos, con desbarbado entre capas.',
    'Q3-UNE': 'Cinta y 3 capas de pasta en juntas (la última de unos 30 cm, alisada en la zona de junta) y 2 en tornillos, con desbarbado.',
    'Q3-EURO': 'Cinta y 3 capas de pasta en juntas y 2 en tornillos, con desbarbado, y alisado fino de toda la superficie.',
    'Q4': 'Tratamiento de juntas y tornillos como en Q3 y alisado general de toda la superficie, con lijado para nivelar.'
};
const NO_INCLUYE_ENCINTADO = 'El encintado no incluye el lijado fino, la imprimación, los repasos a focos ni la pintura.';

// Huecos: enteros, por tramos o sin descontar. Cada hueco se mira por separado.
// une = UNE 92305 (menos de 5 m² nada, de 5 a 8 la mitad, más de 8 enteros) · tramos = el de algunas constructoras (hasta 4 nada)
const TXT_HUECOS = {
    une: 'menos de 5 m² no se descuentan, de 5 a 8 m² al 50 %, más de 8 m² al 100 %',
    tramos: 'hasta 4 m² no se descuentan, de 4 a 8 m² al 50 %, más de 8 m² al 100 %'
};
const descuentoHueco = (h, crit) => {
    if (crit === 'no') return 0; // se apuntan para el material, no para el cobro
    if (!TXT_HUECOS[crit] || h > 8) return h;
    return (crit === 'une' ? h < 5 : h <= 4) ? 0 : h / 2;
};
const sumaHuecos = (lista, crit) => redondear(lista.reduce((a, h) => a + descuentoHueco(h, crit), 0));

const modoDeLinea = (l) => { const r = {}; ['alcance', 'acabado', 'q4', 'caras', 'soloMO', 'incluye', 'crit', 'porMl'].forEach(k => { if (l[k]) r[k] = l[k]; }); return r; };
// Cada modalidad recuerda su propio precio: el de solo encintado no se mezcla con el de montaje
const claveModo = (m) => m && (m.alcance || m.soloMO) ? [m.alcance || 'completo', m.soloMO ? 'mo' : 'mat', m.caras || '', m.acabado || '', m.porMl ? 'ml' : ''].join(',') : '';
const tituloLinea = (l) => [l.tarea, l.acabado].filter(Boolean).join(' ');
// Qué se da en cada partida, con material o sin él. Las líneas anteriores a la versión 35 no llevan «incluye» y se quedan como estaban
const textoIncluye = (l) => {
    const que = l.tipo === 'cantoneras' ? 'colocación' : l.alcance === 'encintado' ? 'solo encintado' : l.alcance === 'montaje' ? 'solo montaje, sin encintado' : 'montaje y encintado';
    return que + (l.soloMO ? ', sin material: lo pone el cliente' : l.alcance === 'encintado' && l.tipo !== 'cantoneras' ? ', cinta y pasta incluidas' : ', material incluido');
};
const notasLinea = (l) => [
    l.incluye ? textoIncluye(l) : l.alcance === 'montaje' ? 'sin encintado' : '',
    l.alcance === 'encintado' && l.tipo === 'tabiques' ? (l.caras === 'dos' ? '2 caras sumadas' : l.caras === 'una' ? '1 cara' : 'm² de pared, 2 caras incluidas') : '',
    l.crit === 'no' ? 'a cinta corrida, sin descontar huecos' : TXT_HUECOS[l.crit] && l.huecosLista ? `huecos de ${l.huecosLista.map(fNum).join(' + ')} m²: ${TXT_HUECOS[l.crit]}` : '',
    typeof textoPlacas === 'function' ? textoPlacas(l) : '',
    l.soloMO && !l.incluye ? 'solo mano de obra, material a cargo del cliente' : ''
].filter(Boolean).join(' · ');

window.cambiarModo = (campo, valor) => {
    obraEnCurso.modo = Object.assign({}, obraEnCurso.modo, { [campo]: valor });
    guardarBorrador(); renderModo();
};
var modoAbierto = false; // las opciones van plegadas en una línea; se abren para cambiarlas
function renderModo() {
    const c = document.getElementById('modo-trabajo'); if (!c) return;
    const m = obraEnCurso.modo || {};
    const fila = (t, campo, ops) => `<p class="modo-t">${t}</p><div class="seg" role="group" aria-label="${t}">${ops.map(([v, n]) => {
        const on = (m[campo] || '') === v;
        return `<button class="${on ? 'on' : ''}" aria-pressed="${on}" onclick="cambiarModo('${campo}', '${v}')">${n}</button>`;
    }).join('')}</div>`;
    const resumen = [m.alcance === 'encintado' ? 'Solo encintado' : m.alcance === 'montaje' ? 'Solo montaje' : 'Montaje y encintado', m.alcance === 'encintado' ? (m.acabado || '').replace('-', ' ') : '',
        m.soloMO ? 'sin material' : 'con material', { une: 'huecos UNE', tramos: 'huecos 4 y 8 m²', no: 'sin quitar huecos' }[m.crit] || 'huecos enteros'].filter(Boolean).join(' · ');
    c.innerHTML = `<details class="modo" ${modoAbierto ? 'open' : ''} ontoggle="modoAbierto = this.open"><summary><span><small>Vas a medir</small>${resumen}</span><b class="mo-c">Cambiar</b><b class="mo-l">Listo</b></summary>` + fila('Qué hacéis', 'alcance', [['', 'Montaje y encintado'], ['montaje', 'Solo montaje'], ['encintado', 'Solo encintado']]) +
        fila('Material', 'soloMO', [['', 'Con material'], ['si', 'Sin material']]) +
        (m.alcance === 'encintado' ? fila('Acabado', 'acabado', [['', 'Sin Q'], ['Q1', 'Q1'], ['Q2', 'Q2'], ['Q3-UNE', 'Q3 UNE'], ['Q3-EURO', 'Q3 EURO'], ['Q4', 'Q4']]) +
            (TXT_ACABADO[m.acabado] ? `<p class="modo-n">${TXT_ACABADO[m.acabado]}</p>` : '') +
            (m.acabado === 'Q4' ? fila('Grosor del enlucido', 'q4', [['', '0,5 mm'], ['1', '1 mm'], ['2', '2 mm']]) + '<p class="modo-n">Un cubo de 20 kg da, por cara, unos 23, 12 o 6 m².</p>' : '') +
            fila('Tabiques', 'caras', [['', 'Las 2 caras'], ['una', 'Solo 1 cara'], ['pared', 'Por m² de pared']]) +
            '<p class="modo-n">Cajones: por metro lineal. Tabicas: hasta 0,60 m de alto, por metro lineal; más altas, por m². Trasdosados y techos: por m² de una cara.</p>' : '') +
        fila('Puertas y ventanas', 'crit', [['', 'Quitar enteras'], ['une', 'UNE 5 y 8 m²'], ['tramos', 'Tramos 4 y 8 m²'], ['no', 'No quitar']]) +
        (TXT_HUECOS[m.crit] ? `<p class="modo-n">Huecos: ${TXT_HUECOS[m.crit]}. Al medir, separa cada hueco con la tecla +.</p>` : '') + '</details>';
    renderBotones();
}

const desarrolloCajon = (forma, fondo, alto) => redondear(fondo + alto * (forma === 'U' ? 2 : 1));
const detalleMedida = (l) => {
    if (l.m2 === null || l.m2 === undefined) return '';
    if (l.fondo && l.alto && l.sistema && l.sistema.forma) return `${fNum(l.m1)} × (${fNum(l.fondo)} + ${l.sistema.forma === 'U' ? '2 × ' : ''}${fNum(l.alto)})`;
    const med = `${fNum(l.m1)} × ${fNum(l.m2)}${l.huecos ? ` − ${fNum(l.huecos)} m² de huecos` : ''}`;
    return l.caras === 'dos' ? (l.huecos ? `(${med})` : med) + ' × 2' : med;
};

const fNum = (n) => Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }); // 5.050,00
const redondear = (n) => Math.round((Number(n) || 0) * 100) / 100;
const unidadDe = (tipo) => (CONFIG_MEDIDAS[tipo] || {}).u || '';
function hoyISO() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function fechaES(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; }

const ICON = {
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};

// Escapa texto del usuario antes de meterlo en HTML
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Acepta "1.234,56", "1234,56" y "1234.56"
function parseNum(txt) {
    let s = String(txt || '').replace(/[€\s]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
}

// Huella corta de un contenido, para saber si ha cambiado
const huella = (x) => { const s = typeof x === 'string' ? x : JSON.stringify(x); let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 33) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length; };
const textoGuardado = () => { try { return localStorage.getItem('presupro_v3'); } catch (e) { return null; } };

// Guarda y dice si ha podido. Nada se da por hecho (PDF, firma, estado, «Guardado») si devuelve false
let porBorrar = []; // fotos y firmas que se quitan del móvil solo cuando el guardado ha ido bien
const borrarAlGuardar = (k) => porBorrar.push(k);

// Lo que no se ha podido guardar sigue en memoria: se ve arriba, en todas las pantallas, y se puede reintentar o copiar
const sinGuardar = { obra: false, medidor: false, datos: false };
const hayAlgoSinGuardar = () => Object.values(sinGuardar).some(Boolean);
const QUE_FALTA = { obra: 'la medición de la obra', medidor: 'las medidas del medidor', datos: 'los últimos cambios (notas, precios o ajustes)' };
const listaSinGuardar = () => Object.keys(sinGuardar).filter(k => sinGuardar[k]).map(k => QUE_FALTA[k]).join(' ni ');
let pendienteTxt = null; // los datos con esos cambios, para no perderlos si después falla otra cosa
function marcarGuardado(k, bien, callado) {
    const primera = !bien && !hayAlgoSinGuardar();
    if (sinGuardar[k] === !bien) return bien;
    sinGuardar[k] = !bien; pintarSinGuardar();
    if (primera && !callado) alert(`NO SE HA GUARDADO ${QUE_FALTA[k]}: puede que no quede espacio en el móvil.\n\nSigue en pantalla. No cierres la aplicación: en el aviso de arriba puedes reintentarlo o copiarlo.`);
    return bien;
}
function pintarSinGuardar() {
    const el = document.getElementById('sin-guardar'); if (!el) return;
    el.classList.toggle('hidden', !hayAlgoSinGuardar() && !ventanaVieja);
    el.innerHTML = `<span>${ventanaVieja ? '<b>⚠ AQUÍ YA NO SE GUARDA NADA.</b> En otra ventana se ha importado una copia y esta es de antes.' : `<b>⚠ NO SE HA GUARDADO</b> ${listaSinGuardar()}. No cierres la aplicación.`}</span>
        <span class="sg-b">${ventanaVieja ? '<button onclick="recargarVentana()">Recargar</button>' : '<button onclick="reintentarGuardado()">Reintentar</button>'}<button onclick="copiarSinGuardar()">Copiar</button></span>`;
}
window.reintentarGuardado = () => {
    if (sinGuardar.datos) { if (seVe('pantalla-expediente') && clienteActual) guardarNotas(clienteActual.id, document.getElementById('notas-cli').value); else if (seVe('pantalla-calendario') && diaSel) guardarEventoDia(); else asegurarGuardado(true); }
    if (sinGuardar.obra) { borradorParado = null; guardarBorrador(); }
    if (sinGuardar.medidor) guardarMedidor();
    pintarSinGuardar(); renderAvisoBorrador();
    if (hayAlgoSinGuardar()) alert(`Sigue sin guardarse: ${listaSinGuardar()}.\n\nLibera espacio en el móvil o pulsa «Copiar» para llevártelo a otro sitio.`);
};
function textoObra() {
    return ['*' + (obraEnCurso.nombre || 'Medición') + '*'].concat(obraEnCurso.lineas.map(l => `- ${tituloLinea(l)}${l.zona ? ' (' + l.zona + ')' : ''}: ${detalleMedida(l) ? detalleMedida(l) + ' = ' : ''}${fNum(l.cantidad)} ${l.unidad || unidadDe(l.tipo)}${l.faltaMO ? ', precio pendiente' : ` × ${fNum(l.precio)} € = ${fNum(l.subtotal)} €`}`)).join('\n');
}
const copiarTexto = async (t) => {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) { }
    const x = document.createElement('textarea'); x.value = t; x.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(x); x.select();
    let bien = false; try { bien = document.execCommand('copy'); } catch (e) { } x.remove(); return bien;
};
window.copiarSinGuardar = async () => {
    const nota = document.getElementById('nota-dia'), notas = document.getElementById('notas-cli'), t = [];
    if ((sinGuardar.obra || ventanaVieja) && obraEnCurso.lineas.length) t.push(textoObra());
    if ((sinGuardar.medidor || ventanaVieja) && medidor.filas.length) t.push(textoMedicion());
    if (notas && seVe('pantalla-expediente') && notas.value.trim()) t.push('*Notas de ' + (clienteActual ? clienteActual.nombre : 'la obra') + '*\n' + notas.value);
    if (diaSel && seVe('pantalla-calendario') && nota.value.trim()) t.push('*Tajos del ' + diaSel.split('-').reverse().join('/') + '*\n' + nota.value);
    if (!t.length) return alert('No hay textos ni medidas que copiar en esta pantalla. Lo pendiente son precios o ajustes: libera espacio y pulsa «Reintentar».');
    alert(await copiarTexto(t.join('\n\n')) ? 'Copiado. Pégalo en un mensaje o en una nota. Aquí sigue sin guardarse.' : 'No se ha podido copiar. No cierres la aplicación y haz una captura de pantalla.');
};
window.addEventListener('beforeunload', (e) => { if (hayAlgoSinGuardar() || (parteActual && parteSinGuardar)) { e.preventDefault(); e.returnValue = ''; } });

// aviso: true = lo cuenta quien llama · un texto = se dice eso · nada = queda pendiente, con el aviso de arriba
async function apartarDanado() {
    const t = danadoSinApartar; if (t === null) return true;
    try { const k = 'danado:' + Date.now(); await medios.set(k, t); if (await medios.leer(k) !== t) return false; } catch (e) { return false; }
    if (textoGuardado() === t) { quitarSuelto('presupro_v3'); ultimoTexto = null; }
    danadoSinApartar = null; return true;
}
function asegurarGuardado(aviso) {
    if (danadoSinApartar !== null) {
        if (aviso === undefined) marcarGuardado('datos', false); else if (aviso !== true) alert('NO SE HA GUARDADO: los datos dañados siguen en el móvil y no hay sitio para apartarlos. No se escribe encima para no perderlos. Libera espacio, cierra la aplicación y ábrela otra vez.');
        return false;
    }
    if (anticuada()) { if (ventanaVieja && aviso === undefined) marcarGuardado('datos', false, true); else avisarVentanaVieja(); return false; }
    const hay = textoGuardado();
    if (hay && hay !== ultimoTexto) { // otra ventana ha guardado y aquí aún no se había recogido
        alert('PresuPro está abierto en otra ventana y allí se ha guardado algo. Para no pisarlo, este último cambio no se ha guardado aquí. Revísalo y repítelo.');
        recoger(hay); return false;
    }
    const txt = JSON.stringify(db);
    try {
        localStorage.setItem('presupro_v3', txt); ultimoTexto = txt; pendienteTxt = null; marcarGuardado('datos', true);
        if (typeof revisarEnlacesLuego === 'function') revisarEnlacesLuego(); // un enlace para firmar que ya no corresponde al papel se anula
        if (porBorrar.length) { const citados = new Set(mediosCitados(db)); porBorrar.splice(0).forEach(k => { if (!citados.has(k)) medios.del(k); }); }
        return true;
    } catch (e) {
        if (aviso === undefined) { pendienteTxt = txt; marcarGuardado('datos', false); }
        else if (aviso !== true) alert('NO SE HA GUARDADO: puede que no quede espacio en el móvil. ' + aviso);
        return false;
    }
}
// Para lo que se guarda de una vez: si falla, los datos vuelven a como estaban (también el número de presupuesto)
function guardarTodo(aviso) {
    if (asegurarGuardado(aviso || 'Lo que has escrito sigue en pantalla: libera espacio y vuelve a intentarlo.')) return true;
    if (!anticuada() && textoGuardado() === ultimoTexto) cargarDatos(pendienteTxt || (danadoSinApartar === null ? ultimoTexto : ''), true, true);
    return false;
}
// Carga unos datos y vuelve a enganchar lo que está abierto. parteMia: se conserva el parte tal como está escrito aquí
function cargarDatos(txt, parteMia, deMemoria) {
    const d = leerDatos(txt); if (!d) return false;
    if (!deMemoria) ultimoTexto = txt;
    db = d; porBorrar = []; prepararSistemas();
    if (!clienteActual) return true;
    const c = clienteActual = db.clientes.find(x => x.id === clienteActual.id) || null, de = (p) => p && c && (c.presupuestos || []).find(x => x.id === p.id) || null;
    presuVer = de(presuVer); firmandoP = de(firmandoP);
    if (parteActual) {
        const i = c ? (c.partes || (c.partes = [])).findIndex(x => x.id === parteActual.id) : -1;
        if (!c) parteActual = null;
        else if (parteMia) { if (i >= 0) c.partes[i] = parteActual; else c.partes.push(parteActual); }
        else parteActual = c.partes[i] || null;
    }
    return true;
}

// PresuPro abierto en dos ventanas: lo que guarda una se recoge en la otra. Si han tocado lo mismo, se avisa y manda lo ya guardado
const PANTALLAS_CON_TRABAJO = ['pantalla-trabajo', 'pantalla-parte', 'pantalla-medidor', 'pantalla-sistema', 'pantalla-nuevo-cliente', 'pantalla-ajustes', 'modal-calc', 'hoja-obra', 'hoja-firma', 'hoja-material'];
const seVe = (id) => { const el = document.getElementById(id); return !!el && !el.classList.contains('hidden'); };
const trabajando = () => PANTALLAS_CON_TRABAJO.some(seVe);
const CLAVE_IMPORTADO = 'presupro_importado', leerImportado = () => { try { return localStorage.getItem(CLAVE_IMPORTADO); } catch (e) { return null; } }, importadoAlAbrir = leerImportado();
let recargaOtra = 0;
// Hay texto tecleado o una hoja abierta encima: aquí no se recarga la página
function escribiendo() {
    const a = document.activeElement, nota = document.getElementById('nota-dia');
    return hayAlgoSinGuardar() || encima().length > 0 || (!!a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/checkbox|radio|file|button/.test(a.type))) && !!a.value) ||
        (!!diaSel && seVe('pantalla-calendario') && nota.value !== (db.agenda[diaSel] || ''));
}
// En otra ventana se ha importado una copia: todo lo de aquí es de antes y no puede volver a guardarse
let ventanaVieja = false;
const anticuada = () => ventanaVieja || leerImportado() !== importadoAlAbrir;
window.recargarVentana = () => { Object.keys(sinGuardar).forEach(k => { sinGuardar[k] = false; }); parteSinGuardar = false; location.reload(); };
function avisarVentanaVieja() {
    if (!trabajando() && !escribiendo()) return recargarVentana();
    if (confirm('En otra ventana se ha importado una copia de seguridad. Lo que hay en esta es de antes de importar y ya no se puede guardar.\n\nAceptar: se recarga y se pierde lo que tengas escrito aquí.\nCancelar: te quedas para copiarlo; no se guardará.')) return recargarVentana();
    ventanaVieja = true; pintarSinGuardar();
}
function recogerOtraVentana() {
    if (anticuada()) { if (!ventanaVieja) avisarVentanaVieja(); return; }
    const txt = textoGuardado();
    if (!txt || txt === ultimoTexto) return;
    if (trabajando() || escribiendo()) return recoger(txt);
    if (!document.hidden) { clearTimeout(recargaOtra); recargaOtra = setTimeout(() => { if (!trabajando() && !escribiendo()) location.reload(); else recogerOtraVentana(); }, 600); }
}
function recoger(txt) {
    const perdido = sinGuardar.datos, antes = ultimoTexto || '', cli = clienteActual, parte = parteActual, parteTxt = parte && JSON.stringify(parte), firmaba = !!firmandoP;
    if (!cargarDatos(txt, false)) return;
    pendienteTxt = null; marcarGuardado('datos', true);
    if (perdido) alert('En otra ventana se ha guardado algo mientras aquí quedaban cambios sin guardar. Vale lo de allí: revisa tus últimos precios o ajustes y repítelos. Lo que se ve escrito en pantalla sigue ahí.');
    refrescarNotas();
    if (cli && !clienteActual) {
        if (firmaba) cerrarFirmaPresu();
        if (seVe('pantalla-trabajo') || seVe('pantalla-medidor') && obraEnCurso.lineas.length) { obraEnCurso.presuId = null; guardarBorrador(); alert(`En otra ventana se ha borrado el cliente «${cli.nombre}». Tu medición sigue aquí, sin cliente: elige uno al sacar el PDF.`); }
        else { if (typeof cerrarCalc === 'function' && seVe('modal-calc')) cerrarCalc(); irAPantalla('inicio'); alert(`En otra ventana se ha borrado el cliente «${cli.nombre}». Lo que tenías abierto de él se ha cerrado y no se guarda.`); }
        return;
    }
    if (parte) {
        const otro = parteActual;
        if (!otro && !antes.includes('"id":' + parte.id + ',')) { // recién creado aquí: la otra aún no lo conoce
            if (numeroParteUsado(parte.numero, parte)) { if (parte.firma) perderFirmas([parte], 'cambia el número'); parte.numero = numeroParteSiguiente(); document.getElementById('parte-num').value = numeroAlAbrir = parte.numero; } // la otra ventana ha usado el mismo número
            clienteActual.partes.push(parte); parteActual = parte;
        }
        else if (!otro) { abrirExpediente(clienteActual.id); alert(`En otra ventana se ha borrado el parte nº ${parte.numero}. Aquí se ha cerrado.`); }
        else if (JSON.stringify(otro) !== parteTxt) { abrirParte(otro.id); alert(`El parte nº ${otro.numero} se ha cambiado en otra ventana. Aquí tienes lo que se guardó allí: revisa tu último cambio.`); }
        else { clienteActual.partes[clienteActual.partes.indexOf(otro)] = parte; parteActual = parte; }
    }
    if (firmaba) revisarFirmaAbierta();
}
window.addEventListener('storage', (e) => {
    if (e.key === 'presupro_v3' || e.key === CLAVE_IMPORTADO) recogerOtraVentana();
    if (anticuada()) return;
    if (e.key === CLAVE_BORRADOR && seVe('pantalla-inicio')) renderAvisoBorrador();
    if (e.key === CLAVE_MEDIDOR) recogerMedidor();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) recogerOtraVentana(); });

// ---- Borrador de la medición en curso: sobrevive a que el móvil cierre o recargue la app ----
const CLAVE_BORRADOR = 'presupro_borrador';

// Medición y medidor son textos sueltos del móvil. «visto» es lo último que esta ventana leyó o guardó de cada uno:
// si lo que hay es otra cosa, lo ha puesto otra ventana y no se pisa sin preguntar
const visto = {};
const leerSuelto = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
let borradorParado = null; // medición de otra ventana que el usuario no ha querido sustituir: no se pregunta en cada tecla
function guardarBorrador() {
    if (!obraEnCurso || (!obraEnCurso.lineas.length && !obraEnCurso.nombre)) { borrarBorrador(); return true; } // vacía: se quita la nuestra, no la de otra ventana
    if (anticuada()) return marcarGuardado('obra', false, true);
    const hay = leerSuelto(CLAVE_BORRADOR);
    if (hay && hay !== visto[CLAVE_BORRADOR]) {
        let o = null; try { o = JSON.parse(hay).obra; } catch (e) { }
        {
            if (borradorParado === hay) return marcarGuardado('obra', false, true);
            const nl = o && Array.isArray(o.lineas) ? o.lineas.length : -1;
            if (!confirm(`${nl < 0 ? 'En el móvil hay guardada otra medición que no se puede leer' : `En otra ventana hay otra medición sin terminar: «${o.nombre}», ${nl === 0 ? 'todavía sin líneas' : nl === 1 ? '1 línea' : nl + ' líneas'}`}. Solo se puede guardar una.\n\n¿Sustituirla por la de aquí, «${obraEnCurso.nombre}»?\n\nCancelar: esa se queda guardada y la de aquí sigue en pantalla, sin guardar.`)) { borradorParado = hay; return marcarGuardado('obra', false, true); }
        }
    }
    const txt = JSON.stringify({ clienteId: clienteActual ? clienteActual.id : null, obra: obraEnCurso, ts: Date.now() });
    try { localStorage.setItem(CLAVE_BORRADOR, txt); visto[CLAVE_BORRADOR] = txt; borradorParado = null; return marcarGuardado('obra', true); }
    catch (e) { return marcarGuardado('obra', false); }
}

function leerBorrador() {
    try {
        const t = leerSuelto(CLAVE_BORRADOR), b = JSON.parse(t);
        if (!b || !b.obra || !Array.isArray(b.obra.lineas)) return null; // no se puede leer: no cuenta como vista y no se pisará sin preguntar
        visto[CLAVE_BORRADOR] = t;
        if (b.clienteId && !db.clientes.some(c => c.id === b.clienteId)) { b.clienteId = null; b.obra.presuId = null; } // su cliente ya no está: se pone otro al sacar el PDF
        return b;
    } catch (e) { return null; }
}

// Quita la medición guardada, salvo que sea de otra ventana
function borrarBorrador() {
    const hay = leerSuelto(CLAVE_BORRADOR);
    if (hay && hay === visto[CLAVE_BORRADOR]) try { localStorage.removeItem(CLAVE_BORRADOR); } catch (e) { }
    borradorParado = null; marcarGuardado('obra', true);
}

function renderAvisoBorrador() {
    const aviso = document.getElementById('aviso-borrador');
    if (!aviso) return;
    // Sin guardar: se ofrece la que está en memoria, no la que hubiera en el móvil
    const b = sinGuardar.obra ? { clienteId: clienteActual && clienteActual.id, obra: obraEnCurso } : leerBorrador();
    if (!b || (!b.obra.lineas.length && !b.obra.presuId && !b.obra.nombre)) { aviso.innerHTML = ''; return; }
    const cli = db.clientes.find(c => c.id === b.clienteId);
    const n = b.obra.lineas.length;
    aviso.innerHTML = `<div class="notice"><span>Medición sin terminar${sinGuardar.obra ? ' y SIN GUARDAR' : ''}: <b>${esc(b.obra.nombre)}</b> (${cli ? esc(cli.nombre) : 'sin cliente'}, ${n === 1 ? '1 línea' : n + ' líneas'}).</span>
        <span style="display:flex;gap:8px"><button onclick="continuarBorrador()">Seguir</button><button onclick="descartarBorrador()" style="background:#fff;color:var(--ink);border:1px solid #c9b25a">Borrar</button></span></div>`;
}

window.continuarBorrador = () => {
    if (sinGuardar.obra) return abrirPantallaTrabajo();
    const b = leerBorrador();
    if (!b) return renderAvisoBorrador();
    clienteActual = db.clientes.find(c => c.id === b.clienteId) || null;
    obraEnCurso = Object.assign(nuevaObra(''), b.obra);
    abrirPantallaTrabajo();
};

window.descartarBorrador = () => {
    if (!confirm('¿Borrar la medición sin terminar? No se puede recuperar.')) return;
    if (sinGuardar.obra) obraEnCurso = nuevaObra('');
    borrarBorrador(); // también una versión anterior de la nuestra, para que no reaparezca
    renderAvisoBorrador();
};

window.cambiarFechaObra = (v) => { obraEnCurso.fecha = v || hoyISO(); guardarBorrador(); };

window.renombrarObra = () => {
    const n = prompt('Nombre de la obra', obraEnCurso.nombre);
    if (n === null || !n.trim()) return;
    obraEnCurso.nombre = n.trim().toUpperCase();
    document.getElementById('titulo-obra-actual').innerText = obraEnCurso.nombre;
    guardarBorrador();
};

// Totales de una obra o presupuesto: base de líneas, ajuste por total corregido, IVA y total
function calcularTotales(lineas, iva, totalManual) {
    const subtotal = redondear(lineas.reduce((a, b) => a + (b.subtotal || 0), 0));
    let base = subtotal;
    if (totalManual !== null && totalManual !== undefined && Math.abs(totalManual - subtotal * (1 + iva / 100)) > 0.005) {
        base = redondear(totalManual / (1 + iva / 100));
    }
    const ajuste = redondear(base - subtotal);
    const cuotaIva = redondear(base * iva / 100);
    const total = redondear(base + cuotaIva);
    return { subtotal, ajuste, base, cuotaIva, total };
}

// Presupuestos antiguos (guardados antes de esta versión) no tienen base/ajuste
function totalesDePresupuesto(p) {
    if (p.base !== undefined) return { subtotal: p.subtotal != null ? p.subtotal : p.base, ajuste: p.ajuste || 0, base: p.base, cuotaIva: p.cuotaIva, total: p.total };
    const iva = p.iva != null ? p.iva : 21;
    return calcularTotales(p.lineas || [], iva, p.total);
}

// ==========================================
// 2. NAVEGACIÓN
// ==========================================
window.irAPantalla = (id) => {
    document.querySelectorAll('[id^="pantalla-"]').forEach(p => p.classList.add('hidden'));
    const p = document.getElementById(`pantalla-${id}`);
    if (p) p.classList.remove('hidden');
    window.scrollTo(0, 0);

    // Barra de secciones: solo en las pantallas principales (materiales cuenta como Sistemas)
    const pestana = { inicio: 'inicio', clientes: 'clientes', calendario: 'ajustes', sistemas: 'sistemas', materiales: 'sistemas', ajustes: 'ajustes' }[id];
    const barra = document.getElementById('tabbar');
    if (barra) {
        barra.classList.toggle('hidden', !pestana);
        document.body.classList.toggle('con-tabbar', !!pestana);
        barra.querySelectorAll('[data-tab]').forEach(b => {
            if (b.dataset.tab === pestana) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
        });
    }

    if (id === 'inicio') renderInicio();
    if (id === 'clientes') renderListaClientes();
    if (id === 'calendario') renderCalendario();
    if (id === 'sistemas' && typeof renderSistemas === 'function') renderSistemas();
    if (id === 'materiales' && typeof renderMateriales === 'function') renderMateriales();
    if (id === 'ajustes' && typeof renderUso === 'function') renderUso();
    if (id === 'ajustes') { cargarAjustesEnFormulario(); calcularResumenIVA(); }
};

// ==========================================
// 3. LÓGICA DE CALCULADORA
// ==========================================
window.teclear = (n) => {
    const fresco = calcEstado.fresco;
    calcEstado.fresco = false;
    calcEstado.aviso = '';

    if (n === '+') {
        let valorActual = parseFloat(calcEstado.memoria.replace(',', '.')) || 0;
        if (valorActual !== 0) {
            calcEstado.historialSuma.push(valorActual);
            calcEstado.acumulado += valorActual;
            calcEstado.memoria = '';
        }
        actualizarDisplay();
    } else if (n === 'OK') {
        let vF = parseFloat(calcEstado.memoria.replace(',', '.')) || 0;
        let res = redondear(calcEstado.acumulado + vF);
        // Una medida o un precio de 0 daría una línea vacía: se pide un valor antes de seguir
        // Los huecos sí pueden ser 0: OK sin escribir nada = no se descuenta
        const enHuecos = calcEstado.modo === 'medida' && calcEstado.paso > confCalc().pasos;
        if (enHuecos && res >= redondear(calcEstado.v1 * calcEstado.v2)) {
            calcEstado.aviso = 'Los huecos no pueden ocupar toda la pared.';
            actualizarDisplay();
            return;
        }
        const falta = calcEstado.modo === 'precio' ? calcEstado.falta : null; // sistema con materiales pero sin mano de obra
        const ctrl = calcEstado.modo === 'precio' && res > 0 ? calcEstado.ctrl : null, vieja0 = calcEstado.editandoId && obraEnCurso.lineas.find(x => x.id === calcEstado.editandoId);
        let moOK = !!vieja0 && !!vieja0.moOK && vieja0.precio === res, soloMat = false; // moOK: el usuario ha confirmado este precio
        if (ctrl && !moOK) {
            const lm = Object.assign({}, calcEstado.medida, { precio: res }), corto = precioSoloMaterial(lm, ctrl);
            if (corto) {
                if (!confirm(corto.igual ? `${fNum(res)} €/${confCalc().u} es justo el precio del material, y esta partida va sin material.\n\n¿Es el precio de tu trabajo?` : `${fNum(res)} €/${confCalc().u} no pasa del material, que ya son ${fNum(corto.mat)}. Tu mano de obra no estaría cobrada.\n\n¿Es correcto ese precio?`)) { actualizarDisplay(); return; }
                moOK = true;
            } else if (ctrl.faltan && !(ctrl.mo > 0) && !lm.soloMO && lm.alcance !== 'encintado') { // no se puede comprobar: se pregunta una vez por trabajo
                if (moVista(lm, res)) moOK = true;
                else if (confirm(`Faltan precios de materiales y este sistema tiene la mano de obra a 0: no puedo comprobar el precio.\n\n¿${fNum(res)} €/${confCalc().u} ya lleva tu mano de obra?\n\nCancelar: la partida queda pendiente, sin sumar.`)) { moOK = true; apuntarMOVista(lm, res); }
                else soloMat = true;
            }
        }
        if (res <= 0 && !enHuecos && !falta) {
            calcEstado.aviso = calcEstado.modo === 'precio' ? 'Escribe el precio antes de pulsar OK.' : 'Escribe la medida antes de pulsar OK.';
            actualizarDisplay();
            return;
        }
        const sumandos = calcEstado.historialSuma.concat(vF > 0 ? [vF] : []); // cada hueco por separado
        calcEstado.historialSuma = [];
        calcEstado.acumulado = 0;
        if (calcEstado.modo === 'medida') {
            const conf = confCalc();
            if (calcEstado.paso < conf.pasos) {
                if (calcEstado.paso === 1) { calcEstado.v1 = res; calcEstado.tramosLargo = sumandos; } else calcEstado.fondo = res;
                calcEstado.paso++;
                calcEstado.memoria = valorPrevio(calcEstado.paso === 2 ? calcEstado.previo.m2 : calcEstado.previo.alto);
                calcEstado.fresco = calcEstado.memoria !== '';
                abrirCalculadora();
            } else if (conf.huecos && !enHuecos) { // se preguntan siempre: aunque no se descuenten del precio, cuentan para el material
                calcEstado.v2 = res; calcEstado.paso++;
                const ant = (calcEstado.previo.huecosLista || []).slice(), ult = ant.pop();
                calcEstado.historialSuma = ant; calcEstado.acumulado = redondear(ant.reduce((a, h) => a + h, 0));
                calcEstado.memoria = valorPrevio(ult || calcEstado.previo.huecos);
                calcEstado.fresco = calcEstado.memoria !== '';
                abrirCalculadora();
            } else {
                if (enHuecos) { calcEstado.huecosLista = sumandos; calcEstado.huecos = sumaHuecos(sumandos, (calcEstado.mod || {}).crit); calcEstado.totalMetros = redondear(calcEstado.v1 * calcEstado.v2 - calcEstado.huecos); }
                else if (conf.pasos === 3) {
                    calcEstado.alto = res; calcEstado.v2 = desarrolloCajon(calcEstado.sistema.forma, calcEstado.fondo, res);
                    calcEstado.totalMetros = redondear(calcEstado.v1 * calcEstado.v2);
                }
                else if (conf.pasos === 1) { calcEstado.v1 = res; calcEstado.v2 = null; calcEstado.totalMetros = res; }
                else { calcEstado.v2 = res; calcEstado.totalMetros = redondear(calcEstado.v1 * res); }
                if (calcEstado.tipo === 'tabicas' && calcEstado.mod && calcEstado.mod.alcance === 'encintado') {
                    const antes = !!calcEstado.mod.porMl, ml = Math.min(calcEstado.v1, calcEstado.v2) <= ALTO_TABICA_ML;
                    if (ml) { calcEstado.mod.porMl = true; calcEstado.totalMetros = Math.max(calcEstado.v1, calcEstado.v2); } else delete calcEstado.mod.porMl;
                    // Si cambia la unidad, el precio que se propone es el último de esa unidad, no el de la otra
                    if (ml !== antes) calcEstado.previo.precio = precioRecordado('tabicas', calcEstado.tarea, claveModo(calcEstado.mod));
                }
                if (calcEstado.mod && calcEstado.mod.caras === 'dos') calcEstado.totalMetros = redondear(calcEstado.totalMetros * 2);
                calcEstado.modo = 'precio';
                calcEstado.medida = Object.assign({ tipo: calcEstado.tipo, tarea: calcEstado.tarea, m1: calcEstado.v1, m2: calcEstado.v2, fondo: calcEstado.fondo, alto: calcEstado.alto, cantidad: calcEstado.totalMetros, huecos: calcEstado.huecos, huecosLista: calcEstado.huecosLista, sistema: calcEstado.sistema }, calcEstado.mod);
                calcEstado.ctrl = typeof materialDeLinea === 'function' ? materialDeLinea(calcEstado.medida) : null;
                // Sistemas cuyo consumo depende de las medidas (cajones, tabicas): el precio por m² se calcula ahora
                if (calcEstado.precioPorMedidas) {
                    const s = db.sistemas.find(x => x.id === calcEstado.precioPorMedidas);
                    if (s && !calcEstado.sisSinMO) calcEstado.previo.precio = calcSistema(s, { tipo: calcEstado.tipo, m1: calcEstado.v1, m2: calcEstado.v2, fondo: calcEstado.fondo, alto: calcEstado.alto, cantidad: calcEstado.totalMetros }).precio;
                }
                // Sin mano de obra no se propone el precio del sistema. Uno que ya usaste vale solo si pasa del material
                const k = calcEstado.ctrl, md = calcEstado.mod || {}; calcEstado.falta = null;
                if (k && (k.faltan || !(k.mo > 0) || md.alcance || md.soloMO)) {
                    calcEstado.falta = md.soloMO || !(k.mat > 0) && md.alcance === 'encintado' ? { mat: 0, margen: 0 } : { mat: k.mat, margen: k.margen };
                    if (k.faltan && calcEstado.falta.mat > 0) calcEstado.falta.faltan = k.faltan;
                    if (!calcEstado.editandoId && calcEstado.previo.precio && precioSoloMaterial(Object.assign({}, calcEstado.medida, { precio: calcEstado.previo.precio }), k)) calcEstado.previo.precio = null;
                }
                calcEstado.memoria = valorPrevio(calcEstado.previo.precio);
                calcEstado.fresco = calcEstado.memoria !== '';
                abrirCalculadora();
            }
        } else {
            const conf = confCalc();
            const l = {
                id: calcEstado.editandoId || Date.now(), tipo: calcEstado.tipo, tarea: calcEstado.tarea, zona: calcEstado.zona,
                nombre: `${conf.i} ${calcEstado.tarea}${calcEstado.zona ? ' - ' + calcEstado.zona : ''}`,
                m1: calcEstado.v1, m2: calcEstado.v2, unidad: conf.u,
                cantidad: calcEstado.totalMetros, precio: res, subtotal: redondear(calcEstado.totalMetros * res)
            };
            while (!calcEstado.editandoId && obraEnCurso.lineas.some(x => x.id === l.id)) l.id++; // varias líneas en el mismo instante
            Object.assign(l, calcEstado.mod);
            if (calcEstado.falta && !(res > 0)) l.faltaMO = calcEstado.falta;
            if (soloMat) { l.faltaMO = { mat: res, margen: 0 }; l.precio = 0; l.subtotal = 0; }
            if (moOK) l.moOK = true;
            if (calcEstado.alto) { l.fondo = calcEstado.fondo; l.alto = calcEstado.alto; }
            if (calcEstado.huecos > 0) l.huecos = calcEstado.huecos;
            if ((calcEstado.huecosLista || []).length) l.huecosLista = calcEstado.huecosLista;
            const med = calcEstado.huecosMed; if (med && med.length && (!l.huecosLista || l.huecosLista.length === med.length)) l.huecosMed = med;
            if ((calcEstado.tramosLargo || []).length > 1) l.tramos = calcEstado.tramosLargo;
            if (calcEstado.sistema) l.sistema = calcEstado.sistema; // materiales por m² para la lista de materiales
            if (calcEstado.editandoId) {
                const idx = obraEnCurso.lineas.findIndex(x => x.id === calcEstado.editandoId);
                if (idx >= 0) ['placaA', 'placaB', 'alicatado', 'largos'].forEach(k => { if (obraEnCurso.lineas[idx][k]) l[k] = obraEnCurso.lineas[idx][k]; });
                const vieja = idx >= 0 ? obraEnCurso.lineas[idx] : {}; // mismos huecos y mismo largo: siguen valiendo sus medidas
                if (vieja.huecosMed && JSON.stringify(vieja.huecosLista) === JSON.stringify(l.huecosLista)) l.huecosMed = vieja.huecosMed;
                if (vieja.tramos && !l.tramos && vieja.m1 === l.m1) l.tramos = vieja.tramos;
                // El precio sigue llevando dentro lo sumado antes: se apunta para la medida nueva y no se cobra dos veces
                if (vieja.difAplicada && vieja.precio === l.precio && vieja.cantidad > 0) l.difAplicada = Number((vieja.difAplicada * l.cantidad / vieja.cantidad).toFixed(4));
                if (idx >= 0) obraEnCurso.lineas[idx] = l; else obraEnCurso.lineas.push(l);
            } else { obraEnCurso.lineas.push(l); }
            if (calcEstado.deSistema && !calcEstado.editandoId) uso('linea_sistema');
            recordarPrecio(l.tipo, l.tarea, typeof precioBase === 'function' ? precioBase(l) : l.precio, claveModo(l)); // sin lo sumado por esta obra
            obraEnCurso.totalManual = null; // las líneas cambiaron: el total vuelve a ser el calculado
            document.getElementById('modal-calc').classList.add('hidden');
            renderMedidas();
            guardarBorrador();
            if (window.trasGuardarLinea) trasGuardarLinea(l);
        }
    } else if (n === 'DEL') {
        if (calcEstado.memoria !== '') { calcEstado.memoria = ''; }
        else if (calcEstado.historialSuma.length > 0) {
            let ultimoDato = calcEstado.historialSuma.pop();
            calcEstado.acumulado = redondear(calcEstado.acumulado - ultimoDato);
            calcEstado.memoria = ultimoDato.toString().replace('.', ',');
        } else { calcEstado.acumulado = 0; }
        actualizarDisplay();
    } else if (n === '.') {
        if (fresco) calcEstado.memoria = '';
        if (!calcEstado.memoria.includes(',')) calcEstado.memoria += (calcEstado.memoria === '' ? '0,' : ',');
        actualizarDisplay();
    } else {
        if (fresco) calcEstado.memoria = ''; // al editar, la primera tecla sustituye el valor anterior
        calcEstado.memoria += n; actualizarDisplay();
    }
};

const valorPrevio = (v) => (v === null || v === undefined) ? '' : String(v).replace('.', ',');

// Último precio usado por trabajo (p. ej. TABIQUE + MONTAJE) y, si no hay, por tipo de medida
function precioRecordado(tipo, tarea, clave) {
    const p = db.ajustes.ultimosPrecios || {};
    if (clave) { const w = p[tipo + '|' + tarea + '|' + clave]; return w > 0 ? w : p[tipo + '||' + clave] || null; }
    // Cada extra tiene su propio precio: no se ofrece el de otro extra distinto
    const v = p[tipo + '|' + tarea] != null ? p[tipo + '|' + tarea] : (tipo === 'extras' ? null : p[tipo]);
    return v != null && v > 0 ? v : null;
}

function recordarPrecio(tipo, tarea, precio, clave) {
    if (!(precio > 0)) return;
    if (!db.ajustes.ultimosPrecios) db.ajustes.ultimosPrecios = {};
    if (clave) {
        db.ajustes.ultimosPrecios[tipo + '|' + tarea + '|' + clave] = precio;
        db.ajustes.ultimosPrecios[tipo + '||' + clave] = precio;
        asegurarGuardado(); return;
    }
    db.ajustes.ultimosPrecios[tipo + '|' + tarea] = precio;
    if (tipo !== 'extras') db.ajustes.ultimosPrecios[tipo] = precio;
    asegurarGuardado();
}

function actualizarDisplay() {
    let visual = esc(calcEstado.memoria || '0');
    let textoHistorial = calcEstado.acumulado > 0 ? `<span class="calc-acc">Acumulado ${fNum(calcEstado.acumulado)} +</span>` : '';
    const textoPista = (calcEstado.modo === 'precio' && !calcEstado.editandoId) ? (calcEstado.deSistema ? 'Precio de tu sistema. Pulsa OK para mantenerlo.' : 'Último precio que usaste. Pulsa OK para mantenerlo.') : 'Valor anterior. Pulsa OK para mantenerlo.';
    const f = calcEstado.modo === 'precio' && calcEstado.falta;
    let pista = f && !calcEstado.fresco ? `<span class="calc-hint" style="color:#ffc20e;font-weight:700">${!(f.mat > 0) ? ((calcEstado.mod || {}).soloMO ? 'Precio de tu trabajo, sin material.' : 'Tu precio completo, con tu mano de obra.') : `Falta tu mano de obra: solo el material son ${f.faltan ? 'al menos ' : ''}${fNum(f.mat)} €/${confCalc().u}. Escribe tu precio completo.`} Si pulsas OK en blanco, queda pendiente, sin sumar.</span>` : calcEstado.fresco ? `<span class="calc-hint">${textoPista}</span>` : '';
    if (calcEstado.modo === 'medida' && !calcEstado.fresco && calcEstado.paso > confCalc().pasos) pista = '<span class="calc-hint">' + ((calcEstado.mod || {}).crit === 'no' ? 'No se quitan del precio: solo sirven para contar bien el material. Pon los m² de cada una separados con +. Si no hay, pulsa OK.' : TXT_HUECOS[(calcEstado.mod || {}).crit] ? 'Pon los m² de cada hueco separados con +. La app aplica los tramos. Si no hay, pulsa OK.' : 'Si no hay o no los descuentas, pulsa OK. Una puerta de 0,80 × 2,10 son 1,68 m².') + '</span>';
    let aviso = calcEstado.aviso ? `<span class="calc-hint" style="color:#ff8a7a;font-weight:700">${esc(calcEstado.aviso)}</span>` : '';
    document.getElementById('calc-display').innerHTML = textoHistorial + visual + pista + aviso;
}

function abrirCalculadora() {
    const conf = confCalc();
    let titulo;
    if (calcEstado.modo === 'precio') titulo = `PRECIO €/${conf.u} · ${fNum(calcEstado.totalMetros)} ${conf.u}`;
    else if (calcEstado.paso > conf.pasos) titulo = (calcEstado.mod || {}).crit === 'no' ? 'Puertas y ventanas (m²)' : 'Puertas y ventanas a descontar (m²)';
    else if (calcEstado.paso === 3) titulo = `${conf.m3} (${conf.m2}: ${fNum(calcEstado.fondo)})`;
    else titulo = calcEstado.paso === 1 ? conf.m1 : `${conf.m2} (${conf.m1}: ${fNum(calcEstado.v1)})`;
    const ctx = document.getElementById('calc-ctx'); if (ctx) ctx.innerText = [tituloLinea({ tarea: calcEstado.tarea, acabado: (calcEstado.mod || {}).acabado }), calcEstado.zona, (calcEstado.mod || {}).soloMO ? 'sin material' : ''].filter(Boolean).join(' · ');
    document.getElementById('calc-titulo').innerText = titulo;
    actualizarDisplay();
    document.getElementById('modal-calc').classList.remove('hidden');
}

// pre: medidas que vienen del medidor (zona ya sabida; el trabajo se pregunta solo la primera vez)
window.prepararMedida = (t, sis, pre) => {
    // Solo encintado: no hay sistema que elegir, se va directo a los metros
    if (sis === undefined && (obraEnCurso.modo || {}).alcance === 'encintado' && typeof sistemaEncintado === 'function' && (TIPOS_CON_ALCANCE.includes(t) || t === 'cantoneras')) sis = sistemaEncintado(t);
    // Si hay sistemas para este trabajo, se ofrece elegir uno: el precio sale de sus materiales
    if (sis === undefined && typeof sistemasDeTipo === 'function' && typeof elegirSistema === 'function' && (sistemasDeTipo(t).length || partidaDeTipo(t).length)) {
        return elegirSistema(t, (s) => prepararMedida(t, s || null, pre));
    }
    const sinZona = !!CONFIG_MEDIDAS[t].sinZona;
    const zona = sinZona ? '' : pre ? pre.zona : prompt("¿ZONA?", (obraEnCurso.lineas.slice(-1)[0] || {}).zona || "GENERAL"); if (!sinZona && !zona) return;
    const mod = modoPara(t), clave = claveModo(mod);
    const tarea = pre && pre.tarea ? pre.tarea : mod.alcance === 'encintado' ? 'ENCINTADO DE ' + CONFIG_MEDIDAS[t].n : t === 'cantoneras' && (obraEnCurso.modo || {}).alcance === 'encintado' ? 'COLOCACIÓN DE CANTONERAS' : sis ? sis.nombre : t === 'horas' ? prompt("¿CONCEPTO?", "ADMINISTRACIÓN")
        : t === 'extras' ? prompt("¿QUÉ EXTRA? (p. ej. DESESCOMBRO, ANDAMIO)", "")
        : prompt("¿TRABAJO?", "MONTAJE");
    if (!tarea || !tarea.trim()) return;
    const tareaMay = tarea.trim().toUpperCase();
    // Sin todos los precios, el sistema sirve para los materiales y el precio se pone a mano
    const cSis = sis && sis.lineas && typeof calcSistema === 'function' ? calcSistema(sis) : null;
    const sinMO = !!cSis && !cSis.faltan && !clave && cSis.mat > 0 && !(cSis.mo > 0);
    const precioSis = cSis && !cSis.faltan && !clave && !sinMO ? /* el del sistema es con material, montaje y encintado */ cSis.precio : null;
    calcEstado = { mod, tipo: t, paso: 1, v1: 0, v2: null, memoria: '', acumulado: 0, zona: zona.toUpperCase(), tarea: tareaMay, modo: 'medida', editandoId: null, historialSuma: [], previo: { precio: precioSis > 0 ? precioSis : precioRecordado(t, tareaMay, clave) || (mod.alcance === 'encintado' ? precioRecordado(t, 'ENCINTADO DE JUNTAS', clave) : null) }, deSistema: precioSis > 0, sisSinMO: sinMO ? sis.id : null, precioPorMedidas: precioSis > 0 && dependeDeMedidas(sis) ? sis.id : null, sistema: sis && sis.mats ? sis : sis && typeof fotoSistema === 'function' ? fotoSistema(sis) : null, fresco: false };
    abrirCalculadora();
    if (pre) { pre.sis = sis || null; pre.tarea = tareaMay; pre.alAbrir(); }
};

window.editarLinea = (id) => {
    const l = obraEnCurso.lineas.find(x => x.id === id);
    if (!l) return;
    const conf = CONFIG_MEDIDAS[l.tipo];
    // Líneas antiguas no guardaban las medidas parciales: se usa el total y altura 1
    let m1 = l.m1, m2 = l.m2;
    if (m1 === undefined || m1 === null) { m1 = l.cantidad; m2 = conf.pasos === 2 ? 1 : null; }
    const conSis = typeof sistemaDeLinea === 'function' ? sistemaDeLinea(l) : (l.sistema || null);
    const nuevaZona = conf.sinZona ? '' : prompt("¿ZONA?", l.zona); if (nuevaZona === null) return;
    const nuevaTarea = prompt(l.tipo === 'horas' ? "¿CONCEPTO?" : l.tipo === 'extras' ? "¿QUÉ EXTRA?" : "¿TRABAJO?", l.tarea); if (nuevaTarea === null) return;
    calcEstado = {
        tipo: l.tipo, paso: 1, v1: 0, v2: null, memoria: valorPrevio(m1), acumulado: 0,
        zona: conf.sinZona ? '' : (nuevaZona || l.zona).toUpperCase(), tarea: (nuevaTarea || l.tarea).toUpperCase(),
        modo: 'medida', editandoId: id, historialSuma: [], previo: { m2: conSis && conSis.forma ? l.fondo || null : m2, alto: l.alto || null, huecos: l.huecos || null, huecosLista: l.huecosLista || null, precio: l.precio || null }, fresco: true,
        sistema: conSis, mod: modoDeLinea(l)
    };
    abrirCalculadora();
};

window.cerrarCalc = () => { document.getElementById('modal-calc').classList.add('hidden'); if (window.cancelarColaMedidor) cancelarColaMedidor(); };

// ==========================================
// 4. CLIENTES, EXPEDIENTE Y NOTAS
// ==========================================
window.renderListaClientes = () => {
    const cont = document.getElementById('lista-clientes');
    if (!cont) return;
    const hay = db.clientes.length > 0;
    const fab = document.getElementById('fab-cliente');
    if (fab) fab.classList.toggle('hidden', !hay);
    const caja = document.getElementById('buscar-clientes-box');
    if (caja) caja.classList.toggle('hidden', db.clientes.length < 4);
    const q = ((document.getElementById('buscar-clientes') || {}).value || '').trim().toLowerCase();
    const lista = db.clientes.slice().reverse().filter(c => !q || String(c.nombre || '').toLowerCase().includes(q));
    cont.innerHTML = !hay
        ? `<div class="empty-hero">
            <div class="empty-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg></div>
            <h2>Empieza por tu primer cliente</h2>
            <p>Guarda sus datos una vez y haz todos sus presupuestos y partes desde aquí.</p>
            <button class="btn btn-primary btn-ico" onclick="nuevoCliente()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Añadir mi primer cliente</button>
          </div>`
        : !lista.length
        ? '<div class="empty">Ningún cliente se llama así.</div>'
        : lista.map(c => {
            const ps = c.presupuestos || [];
            const suma = ps.reduce((a, p) => a + (Number(p.total) || 0), 0);
            return `<button onclick="abrirExpediente(${c.id})" class="row-client">
                <div><div class="name">${esc(c.nombre)}</div><div class="meta">${ps.length === 1 ? '1 presupuesto' : ps.length + ' presupuestos'}</div></div>
                ${ps.length ? `<div class="amount">${fNum(suma)} €</div>` : ''}
            </button>`;
        }).join('');
};

const CLAVE_RESUMEN_IMPORT = 'presupro_resumen_import';

// Aviso de copia (más de 7 días sin hacerla) y, tras importar, resumen de lo recuperado
function htmlAvisoCopia() {
    let html = '';
    try {
        const r = localStorage.getItem(CLAVE_RESUMEN_IMPORT);
        if (r) html += `<div class="notice"><span>✓ Copia recuperada: ${esc(r)}.</span><button onclick="cerrarResumenImport()">Entendido</button></div>`;
    } catch (e) { }
    const inc = db.ajustes.copiaIncompleta;
    if (inc) html += `<div class="notice aviso-inc"><span><b>⚠ La copia que importaste el ${esc(fechaES(inc.f))} venía incompleta.</b> ${esc(inc.t)} Si tienes otra copia con todo, impórtala.</span><button onclick="cerrarCopiaIncompleta()">Entendido</button></div>`;
    const hayDatos = db.clientes.length > 0;
    const dias = db.ajustes.ultimaCopia ? (Date.now() - db.ajustes.ultimaCopia) / 86400000 : Infinity;
    if (hayDatos && dias > 7) {
        const txt = db.ajustes.ultimaCopia ? `Última copia hace ${Math.floor(dias)} días.` : 'Aún no has hecho ninguna copia.';
        html += `<div class="notice"><span>${txt} Tus datos solo están en este móvil.</span><button onclick="exportarDatos()">Hacer copia</button></div>`;
    }
    return html;
}

window.cerrarCopiaIncompleta = () => { delete db.ajustes.copiaIncompleta; guardarTodo('El aviso seguirá saliendo.'); renderAvisoCopia(); };
window.cerrarResumenImport = () => { try { localStorage.removeItem(CLAVE_RESUMEN_IMPORT); } catch (e) { } renderAvisoCopia(); };

function renderAvisoCopia() {
    const aviso = document.getElementById('aviso-copia');
    if (!aviso) return;
    aviso.innerHTML = htmlAvisoCopia();
}

// El mismo formulario sirve para crear un cliente y para corregir sus datos
let clienteEditando = null, clienteLeido = {}; // lo que había al abrir el formulario: solo se guarda lo que se cambia
const CAMPOS_CLIENTE = { nombre: 'cli-nombre', cif: 'cli-cif', tel: 'cli-tel', dir: 'cli-dir', cp: 'cli-cp' };

function prepararFormularioCliente(c) {
    clienteEditando = c ? c.id : null; clienteLeido = {};
    Object.keys(CAMPOS_CLIENTE).forEach(k => { document.getElementById(CAMPOS_CLIENTE[k]).value = clienteLeido[k] = c ? (c[k] || '') : ''; });
    document.getElementById('titulo-form-cliente').innerText = c ? 'Editar cliente' : 'Nuevo cliente';
    document.getElementById('btn-guardar-cliente').innerText = c ? 'Guardar cambios' : 'Guardar cliente';
}

window.editarCliente = (id) => {
    const c = db.clientes.find(x => x.id === id);
    if (!c) return;
    prepararFormularioCliente(c);
    irAPantalla('nuevo-cliente');
};

window.cancelarFormularioCliente = () => {
    const id = clienteEditando;
    prepararFormularioCliente(null);
    if (id) abrirExpediente(id); else irAPantalla('clientes');
};

window.guardarDatosCliente = () => {
    const v = (k) => document.getElementById(CAMPOS_CLIENTE[k]).value.trim();
    if (!v('nombre')) return alert("Nombre?");
    const datos = { nombre: v('nombre').toUpperCase(), cif: v('cif').toUpperCase(), tel: v('tel'), dir: v('dir').toUpperCase(), cp: v('cp').toUpperCase() };
    const idEditado = clienteEditando;
    const existente = idEditado ? db.clientes.find(x => x.id === idEditado) : null;
    if (idEditado && !existente) return alert('Este cliente se ha borrado en otra ventana. No se ha guardado nada.');
    if (existente) {
        Object.keys(datos).forEach(k => { if (v(k) === String(clienteLeido[k]).trim()) delete datos[k]; }); // lo que no se ha tocado aquí se queda como esté
        const firmados = Object.keys(datos).some(k => datos[k] !== (existente[k] || '')) ? firmadosDe(existente).concat(vivosDe(existente)) : [];
        if (firmados.length && !confirm(avisoFirmas(firmados, 'los datos del cliente'))) return;
        Object.assign(existente, datos); // se modifica el mismo objeto: sus presupuestos y partes no se tocan
        perderFirmas(firmados, 'cambian los datos del cliente');
    } else db.clientes.push(Object.assign({ id: Date.now(), presupuestos: [], notas: "" }, datos));
    if (!guardarTodo()) return; // el formulario sigue abierto con lo escrito
    prepararFormularioCliente(null);
    if (existente) abrirExpediente(existente.id); else irAPantalla('clientes');
};

window.abrirExpediente = (id) => {
    clienteActual = db.clientes.find(x => x.id === id);
    if (!clienteActual) return;
    const historial = (clienteActual.presupuestos || []).slice().sort((a, b) => a.id - b.id);
    if (clienteActual.notas === undefined) clienteActual.notas = "";
    notaBase.cli = clienteActual.notas;

    document.getElementById('ficha-cliente-detalle').innerHTML = `
        <div class="client-head">
            <h2>${esc(clienteActual.nombre)}</h2>
            <p>${esc(clienteActual.dir)} ${esc(clienteActual.cp || '')}</p>
            ${(clienteActual.cif || clienteActual.tel) ? `<p>${[clienteActual.cif && 'NIF ' + esc(clienteActual.cif), clienteActual.tel && 'Tel. ' + esc(clienteActual.tel)].filter(Boolean).join(' · ')}</p>` : ''}
        </div>
        <button class="btn btn-light" style="margin-bottom:14px" onclick="editarCliente(${clienteActual.id})">Editar datos del cliente</button>
        <div class="note">
            <b>Notas de la obra</b>
            <textarea id="notas-cli" oninput="guardarNotas(${clienteActual.id}, this.value)">${esc(clienteActual.notas)}</textarea>
        </div>
        <p class="sub">Presupuestos</p>
        ${historial.reverse().map(p => tarjetaPresu(clienteActual, p, false)).join('') || '<div class="empty" style="padding:18px 0">Todavía no hay presupuestos para este cliente.</div>'}
        ${typeof htmlPartesCliente === 'function' ? htmlPartesCliente(clienteActual) : ''}
        <button onclick="borrarCliente(${clienteActual.id})" class="btn-link-danger">Eliminar cliente y todos sus presupuestos</button>`;
    irAPantalla('expediente');
};

// Notas del cliente y del calendario: se guardan al teclear. notaBase es lo que había al abrirlas
const notaBase = { cli: '', dia: '' };
function mezclarNota(hay, base, mio, el) {
    if (hay === base || hay === mio) return mio;
    if (confirm(`Esta nota se ha cambiado en otra ventana. Allí pone:\n\n«${hay.slice(0, 300)}${hay.length > 300 ? '…' : ''}»\n\nAceptar: se queda solo lo que tienes escrito aquí.\nCancelar: se guardan las dos, una debajo de otra.`)) return mio;
    return el.value = [hay, mio].filter(x => x.trim()).join('\n');
}
window.guardarNotas = (id, t) => {
    const cli = () => db.clientes.find(x => x.id === id); if (!cli()) return;
    const n = mezclarNota(cli().notas || '', notaBase.cli, t, document.getElementById('notas-cli'));
    cli().notas = n; asegurarGuardado(); if (cli() && cli().notas === n) notaBase.cli = n;
};
// Tras recoger lo de otra ventana: lo que no se ha tocado aquí se pone al día y lo tecleado se queda como está
function refrescarNotas() {
    const a = document.getElementById('notas-cli'), b = document.getElementById('nota-dia');
    if (a && clienteActual && seVe('pantalla-expediente')) { const n = clienteActual.notas || ''; if (a.value === notaBase.cli) { a.value = notaBase.cli = n; } else if (a.value !== n) marcarGuardado('datos', false, true); }
    if (diaSel && seVe('pantalla-calendario')) { const n = db.agenda[diaSel] || ''; if (b.value === notaBase.dia) { b.value = notaBase.dia = n; } else if (b.value !== n) marcarGuardado('datos', false, true); renderCalendario(); }
}

// ==========================================
// 5. INICIAR MEDICIÓN
// ==========================================
// Si ya hay una medición sin terminar con líneas, empezar otra la sustituiría: se avisa antes
function confirmarPerderBorrador() {
    if (sinGuardar.obra && obraEnCurso.lineas.length && !confirm(`La medición «${obraEnCurso.nombre}» NO está guardada. Si sigues, se perderá.\n\nPuedes copiarla antes con el botón «Copiar» de arriba. ¿Continuar?`)) return false;
    const b = leerBorrador();
    if (!b || (!b.obra.lineas.length && !b.obra.nombre)) return true;
    return confirm(`Tienes una medición sin terminar (${b.obra.nombre}). Si sigues, se perderá. ¿Continuar?`);
}

window.confirmarNombreObra = () => {
    const v = document.getElementById('input-nombre-obra').value.trim();
    if (!v) return alert("Pon un nombre a la obra");
    if (!confirmarPerderBorrador()) return;
    obraEnCurso = nuevaObra(v.toUpperCase());
    document.getElementById('input-nombre-obra').value = "";
    borrarBorrador();
    abrirPantallaTrabajo();
};

function abrirPantallaTrabajo() {
    document.getElementById('titulo-obra-actual').innerText = obraEnCurso.nombre;
    document.getElementById('fecha-obra').value = obraEnCurso.fecha || hoyISO();
    document.getElementById('aviso-edicion').innerText = obraEnCurso.presuId
        ? `Editando presupuesto nº ${(clienteActual.presupuestos.find(p => p.id === obraEnCurso.presuId) || {}).numero}` : '';
    irAPantalla('trabajo');
    cambiarIVA(obraEnCurso.iva);
    renderBotones();
}

// ==========================================
// 6. RENDER TRABAJO Y GUARDADO
// ==========================================
window.renderMedidas = () => {
    renderModo();
    const cont = document.getElementById('lista-medidas-obra');
    const t = calcularTotales(obraEnCurso.lineas, obraEnCurso.iva, obraEnCurso.totalManual);
    cont.innerHTML = obraEnCurso.lineas.slice().reverse().map(l => {
        const conf = CONFIG_MEDIDAS[l.tipo] || {};
        const u = l.unidad || unidadDe(l.tipo);
        return `<div class="line">
            <b>${esc(tituloLinea(l))}</b>
            <span class="amount">${l.faltaMO ? 'Pendiente' : fNum(l.subtotal) + ' €'}</span>
            <small>${l.zona ? esc(l.zona) + ' · ' : ''}${fNum(l.cantidad)}&nbsp;${u} ${l.faltaMO ? '' : `× ${fNum(l.precio)}&nbsp;€/${u}`}${l.huecos ? ` · descontados ${fNum(l.huecos)}&nbsp;m² de huecos` : ''}${notasLinea(l) ? `<br>${esc(notasLinea(l))}` : ''}</small>
            <div class="line-actions">
                <button onclick="editarLinea(${l.id})" class="mini" aria-label="Editar línea">${ICON.edit}</button>
                <button onclick="borrarLinea(${l.id})" class="mini del" aria-label="Eliminar línea">${ICON.close}</button>
            </div>${typeof htmlFichaLinea === 'function' ? htmlFichaLinea(l) : ''}
        </div>`;
    }).join('') +
        (typeof htmlFaltaMO === 'function' ? htmlFaltaMO(obraEnCurso.lineas) + htmlPreciosCortos(obraEnCurso.lineas, obraEnCurso.enteros, obraEnCurso.extra) : '') +
        (t.subtotal > 0 ? `<div class="total-card">
            <div class="ruler thin" aria-hidden="true"></div>
            <div class="kv"><span>Suma de partidas</span><span>${fNum(t.subtotal)} €</span></div>
            <div id="fila-ajuste" class="kv adj ${t.ajuste ? '' : 'hidden'}"><span>Ajuste / redondeo</span><span id="valor-ajuste">${fNum(t.ajuste)} €</span></div>
            <div class="kv"><span>Base imponible</span><span id="valor-base">${fNum(t.base)} €</span></div>
            <div class="kv"><span>IVA ${obraEnCurso.iva}%</span><span id="valor-iva">${fNum(t.cuotaIva)} €</span></div>
            <p class="total-label">Total. Puedes corregirlo y se ajusta la base.</p>
            <div class="total-row"><input type="text" inputmode="decimal" id="total-editable" oninput="corregirTotal(this.value)" class="total-input" value="${fNum(t.total)}"><span class="eur">€</span></div>
        </div>` : '') +
        (typeof htmlSobrante === 'function' ? htmlSobrante() : '') +
        (typeof htmlMaterialesObra === 'function' ? htmlMaterialesObra() : '');
};

// Al corregir el total se recalculan base, ajuste e IVA para que todo cuadre
window.corregirTotal = (valor) => {
    const n = parseNum(valor);
    obraEnCurso.totalManual = n > 0 ? n : null;
    guardarBorrador();
    const t = calcularTotales(obraEnCurso.lineas, obraEnCurso.iva, obraEnCurso.totalManual);
    document.getElementById('fila-ajuste').classList.toggle('hidden', !t.ajuste);
    document.getElementById('valor-ajuste').innerText = `${fNum(t.ajuste)}€`;
    document.getElementById('valor-base').innerText = `${fNum(t.base)}€`;
    document.getElementById('valor-iva').innerText = `${fNum(t.cuotaIva)}€`;
};

// Pregunta qué hacer al guardar un presupuesto que ya existía: tres botones claros en lugar de Aceptar/Cancelar
// Para saber si un presupuesto ha cambiado desde que se abrió para modificarlo
const huellaPresu = (p) => huella([p.nombreObra, p.fecha, p.iva, p.lineas, p.base, p.total, p.firma ? p.firma.f : ''].concat((p.enteros || []).length ? [p.enteros] : [], p.extra != null ? [{ extra: p.extra }] : []));

// Numeración: un número usado no vuelve a salir, aunque se borre su presupuesto, se importe una copia o se cambie el contador
const numeroDe = (p) => { const n = parseInt(p.numero, 10); return n > 0 ? n : 0; };
const ultimoPresuUsado = (d) => d.clientes.reduce((m, c) => (c.presupuestos || []).reduce((x, p) => Math.max(x, numeroDe(p)), m), Number(d.ajustes.usadoPresu) || 0);
const numeroPresuSiguiente = () => Math.max(Number(db.ajustes.nPresu) || 1, ultimoPresuUsado(db) + 1);
const tomarNumeroPresu = () => { const n = numeroPresuSiguiente(); db.ajustes.usadoPresu = n; db.ajustes.nPresu = n + 1; return n; };

function preguntarGuardado(numero) {
    return new Promise(resolver => {
        const m = document.getElementById('modal-guardar');
        const fin = (r) => { m.classList.add('hidden'); resolver(r); };
        document.getElementById('guardar-texto').textContent = `Estás editando el presupuesto nº ${numero}.`;
        document.getElementById('guardar-sobrescribir').textContent = `Sobrescribir el nº ${numero}`;
        document.getElementById('guardar-nuevo').textContent = `Guardar como nuevo (nº ${numeroPresuSiguiente()})`;
        document.getElementById('guardar-sobrescribir').onclick = () => fin('sobrescribir');
        document.getElementById('guardar-nuevo').onclick = () => fin('nuevo');
        document.getElementById('guardar-volver').onclick = () => fin(null);
        m.onclick = (e) => { if (e.target === m) fin(null); }; // tocar fuera = volver sin guardar
        m.classList.remove('hidden');
    });
}

let guardandoObra = false; // evita crear dos presupuestos si se toca PDF dos veces
window.guardarObraCompleta = async () => {
    if (guardandoObra) return;
    guardandoObra = true;
    try { await guardarObraYPDF(); } finally { guardandoObra = false; }
};

async function guardarObraYPDF() {
    if (obraEnCurso.lineas.length === 0) return alert("Añade medidas");
    if (!clienteActual && !(await pedirCliente())) return; // se empezó sin cliente
    if (!db.ajustes.nombre && !confirm("Aún no has rellenado tus datos fiscales (⚙️). El PDF saldrá sin tus datos. ¿Continuar?")) return;

    const fechaISO = document.getElementById('fecha-obra').value || hoyISO();
    const t = calcularTotales(obraEnCurso.lineas, obraEnCurso.iva, obraEnCurso.totalManual);
    if (!clienteActual.presupuestos) clienteActual.presupuestos = [];

    const presuIdAntes = obraEnCurso.presuId;
    let existente = presuIdAntes ? clienteActual.presupuestos.find(p => p.id === presuIdAntes) || null : null;
    if (presuIdAntes && obraEnCurso.base && (!existente || huellaPresu(existente) !== obraEnCurso.base)) {
        if (!confirm(`${existente ? `El presupuesto nº ${existente.numero} se ha cambiado en otro sitio` : 'Este presupuesto se ha borrado'} después de abrirlo aquí. Para no perder nada, no se guarda encima.\n\n¿Guardar lo tuyo como presupuesto nuevo?`)) return;
        existente = null;
    } else if (existente) {
        const eleccion = await preguntarGuardado(existente.numero);
        if (eleccion === null) return; // volver: no se guarda nada ni se gasta número
        if (eleccion === 'nuevo') existente = null;
    }

    // Un presupuesto nuevo no gasta número si falta mano de obra o si al avisar de los precios decides corregirlos
    if (!existente && !manoObraLista({ lineas: obraEnCurso.lineas, enteros: obraEnCurso.enteros, extra: obraEnCurso.extra }, 'el PDF', true)) { guardarBorrador(); return; }

    const datos = {
        fechaISO, fecha: fechaES(fechaISO), nombreObra: obraEnCurso.nombre, lineas: JSON.parse(JSON.stringify(obraEnCurso.lineas)), enteros: (obraEnCurso.enteros || []).length ? obraEnCurso.enteros.slice() : undefined, extra: Number(obraEnCurso.extra) || 0,
        iva: obraEnCurso.iva, subtotal: t.subtotal, ajuste: t.ajuste, base: t.base, cuotaIva: t.cuotaIva, total: t.total
    };
    let presu;
    // Un presupuesto firmado no se cambia por debajo: si cambia algo, la firma se quita y vuelve a borrador
    const cambia = existente && contenidoFirmado(existente, clienteActual) !== contenidoFirmado(Object.assign({ numero: existente.numero }, datos), clienteActual);
    const pierdeFirma = cambia && existente.firma, enlaceAbierto = cambia && existente.enlace && existente.enlace.estado === 'pendiente';
    // Lo enviado o aceptado sin firma tampoco sigue como estaba si cambia lo que lee el cliente
    const pierdeEstado = cambia && !existente.firma && ['enviado', 'aceptado'].includes(estadoDe(existente));
    if (pierdeFirma && !confirm(`El presupuesto nº ${existente.numero} está firmado por ${existente.firma.nombre}. Si guardas los cambios, la firma se quita y tendrá que firmarlo otra vez.\n\n¿Guardar los cambios?`)) return;
    if ((pierdeEstado || enlaceAbierto) && !confirm(`${pierdeEstado ? (estadoDe(existente) === 'aceptado' ? `El cliente ya había aceptado el presupuesto nº ${existente.numero}. Lo que confirmó no cubre lo que has cambiado.` : `El presupuesto nº ${existente.numero} ya se lo habías enviado: el cliente recibió otra versión con el mismo número.`) + ' Si guardas, vuelve a borrador y tendrás que reenviárselo antes de poder marcarlo confirmado.' : `El presupuesto nº ${existente.numero} tiene un enlace para firmar.`}${enlaceAbierto ? ' El enlace que tiene dejará de valer.' : ''}\n\n¿Guardar los cambios?`)) return;
    if (existente) {
        presu = Object.assign(existente, datos);
        if (pierdeFirma) { retirarFirma(presu); ponerEstado(presu, 'borrador', 'Modificado: se quita la firma. Hay que pedirla otra vez'); presu.reenviar = true; }
        else if (pierdeEstado) { ponerEstado(presu, 'borrador', `Modificado después de ${estadoDe(presu) === 'aceptado' ? 'aceptarlo' : 'enviarlo'}: hay que reenviarlo y pedir la confirmación otra vez`); presu.reenviar = true; }
        else apuntarHist(presu, 'Modificado');
    }
    else {
        presu = Object.assign({ id: Date.now(), numero: tomarNumeroPresu(), aceptado: false }, datos);
        ponerEstado(presu, 'borrador', 'Creado');
        clienteActual.presupuestos.push(presu);
    }
    if (!guardarTodo()) { guardarBorrador(); return; } // sin guardar no hay PDF ni se gasta número: la medición sigue abierta
    if (!existente) uso('presupuesto');
    obraEnCurso.presuId = presu.id; obraEnCurso.base = huellaPresu(presu);
    borrarBorrador(); // ya está guardada en el cliente: el borrador sobra

    const cli = clienteActual;
    trasCompartirPresu(presu, await generarPDF(presu, cli));
    abrirPresupuesto(cli.id, presu.id, 'inicio');
}

// ==========================================
// 7. PDF DEL PRESUPUESTO (plantilla propia, no captura de pantalla)
// ==========================================
function htmlCabeceraEmpresa() {
    const a = db.ajustes, logo = logoEmpresa(), tamLogo = logo ? medidasLogo(logo) : null;
    const lineaDatos = (...v) => v.filter(Boolean).map(esc).join(' · ');
    return `${logo ? `<img src="${logo.url}" style="display:block;width:${tamLogo.w.toFixed(1)}mm;height:${tamLogo.h.toFixed(1)}mm;margin-bottom:8px;">` : ''}
                <div style="font-size:${logo ? 12 : 17}px;font-weight:900;color:#0b3a6e;">${esc(a.nombre || 'TU EMPRESA')}</div>
                <div style="margin-top:4px;line-height:1.5;color:#334155;">
                    ${a.cif ? 'CIF/NIF: ' + esc(a.cif) + '<br>' : ''}${lineaDatos(a.dir)}<br>${lineaDatos(a.cp, a.ciudad)}<br>${lineaDatos(a.tel ? 'Tel. ' + a.tel : '', a.email)}
                </div>`;
}

// Sin firmar ni contestar: se le pide que responda. Una raya para firmar invita a pintar encima del PDF, y eso se puede borrar o mover
const pideAceptar = (p) => !p.firma && !['aceptado', 'rechazado'].includes(estadoDe(p));
// La misma frase en el mensaje y en el PDF
const fraseAceptar = (p) => [`Acepto el presupuesto nº ${p.numero} por ${fNum(totalesDePresupuesto(p).total)} €`, 'Si estás de acuerdo, respóndeme:', 'Si quieres algún cambio, dímelo por aquí.'];
function htmlPresupuesto(p, cli, firmaUrl) {
    const a = db.ajustes, cond = p.firma ? p.firma.cond : a.condiciones; // firmado: las condiciones que leyó el cliente
    const t = totalesDePresupuesto(p);
    const filaDe = (l) => {
        const u = l.unidad || unidadDe(l.tipo);
        const detalle = detalleMedida(l);
        const sub = [l.zona, detalle, notasLinea(l)].filter(Boolean).join(' · ');
        const tipoTxt = l.tipo === 'extras' || /^(ENCINTADO DE (?!JUNTAS)|COLOCACIÓN DE CANTONERAS)/.test(l.tarea) ? '' : ' · ' + esc((CONFIG_MEDIDAS[l.tipo] || {}).n || ''); // los extras ya van bajo su cabecera
        return `<tr>
            <td style="padding:6px 4px;border-bottom:1px solid #e2e8f0;"><b>${esc(tituloLinea(l))}</b>${tipoTxt}${sub ? `<br><span style="color:#64748b;font-size:9px;">${esc(sub)}</span>` : ''}${TXT_ACABADO[l.acabado] ? `<br><span style="color:#334155;font-size:9px;">${TXT_ACABADO[l.acabado]}</span>` : ''}</td>
            <td style="padding:6px 4px;border-bottom:1px solid #e2e8f0;text-align:right;white-space:nowrap;">${fNum(l.cantidad)} ${u}</td>
            <td style="padding:6px 4px;border-bottom:1px solid #e2e8f0;text-align:right;white-space:nowrap;">${fNum(l.precio)} €/${u}</td>
            <td style="padding:6px 4px;border-bottom:1px solid #e2e8f0;text-align:right;white-space:nowrap;"><b>${fNum(l.subtotal)} €</b></td>
        </tr>`;
    };
    // Las partidas de obra primero; los extras, bajo su propia cabecera (todo suma en el mismo total)
    const lineasObra = p.lineas.filter(l => l.tipo !== 'extras'), lineasExtra = p.lineas.filter(l => l.tipo === 'extras');
    const filas = lineasObra.map(filaDe).join('') + (lineasExtra.length
        ? `<tr><td colspan="4" style="padding:8px 4px 4px;background:#f1f5f9;font-size:9px;font-weight:900;letter-spacing:.5px;color:#64748b;">EXTRAS</td></tr>` + lineasExtra.map(filaDe).join('')
        : '');
    const fila = (txt, val, estilo = '') => `<tr><td style="padding:4px;${estilo}">${txt}</td><td style="padding:4px;text-align:right;white-space:nowrap;${estilo}">${val}</td></tr>`;
    const lineaDatos = (...v) => v.filter(Boolean).map(esc).join(' · ');

    return `<div style="font-family:Helvetica,Arial,sans-serif;color:#0f172a;background:#fff;font-size:10px;padding:4mm;width:182mm;">
        <div style="height:6px;background:#ffc20e;margin-bottom:14px;"></div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:18px;"><tr>
            <td style="vertical-align:top;">
                ${htmlCabeceraEmpresa()}
            </td>
            <td style="vertical-align:top;text-align:right;">
                <div style="font-size:20px;font-weight:900;letter-spacing:1px;">PRESUPUESTO</div>
                <div style="margin-top:4px;line-height:1.5;">Nº <b>${esc(p.numero)}</b><br>Fecha: ${esc(p.fecha)}</div>
            </td>
        </tr></table>

        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;"><tr>
            <td style="width:55%;vertical-align:top;background:#f1f5f9;padding:10px;border-radius:6px;">
                <div style="font-size:8px;font-weight:900;color:#64748b;margin-bottom:4px;">CLIENTE</div>
                <b>${esc(cli.nombre)}</b><br>${cli.cif ? 'CIF/NIF: ' + esc(cli.cif) + '<br>' : ''}${lineaDatos(cli.dir, cli.cp)}${cli.tel ? '<br>Tel. ' + esc(cli.tel) : ''}
            </td>
            <td style="width:4%;"></td>
            <td style="vertical-align:top;background:#f1f5f9;padding:10px;border-radius:6px;">
                <div style="font-size:8px;font-weight:900;color:#64748b;margin-bottom:4px;">OBRA</div>
                <b>${esc(p.nombreObra)}</b>
            </td>
        </tr></table>

        <table style="width:100%;border-collapse:collapse;">
            <thead><tr style="background:#0b3a6e;color:#fff;font-size:9px;">
                <th style="padding:6px 4px;text-align:left;">CONCEPTO</th><th style="padding:6px 4px;text-align:right;">CANTIDAD</th>
                <th style="padding:6px 4px;text-align:right;">PRECIO</th><th style="padding:6px 4px;text-align:right;">IMPORTE</th>
            </tr></thead>
            <tbody>${filas}</tbody>
        </table>

        <table style="width:45%;margin-left:55%;margin-top:12px;border-collapse:collapse;">
            ${t.ajuste ? fila('Suma de partidas', fNum(t.subtotal) + ' €') + fila('Ajuste / redondeo', fNum(t.ajuste) + ' €') : ''}
            ${fila('Base imponible', fNum(t.base) + ' €')}
            ${fila(p.iva ? `IVA ${p.iva}%` : 'IVA no incluido', fNum(t.cuotaIva) + ' €')}
            ${fila('<b>TOTAL</b>', '<b>' + fNum(t.total) + ' €</b>', 'font-size:13px;border-top:2px solid #0f172a;padding-top:6px;')}
        </table>

        ${lineasObra.some(l => l.alcance === 'encintado' && l.acabado) ? `<div style="margin-top:18px;font-size:9px;color:#334155;"><b>No incluido:</b> ${NO_INCLUYE_ENCINTADO}</div>` : ''}
        ${cond ? `<div style="margin-top:22px;padding-top:8px;border-top:1px solid #e2e8f0;color:#475569;font-size:8.5px;line-height:1.5;">
            <div style="font-weight:900;margin-bottom:3px;">CONDICIONES</div>${esc(cond).replace(/\n/g, '<br>')}</div>` : ''}

        <table style="width:100%;margin-top:${firmaUrl ? 14 : 36}px;">${firmaUrl ? `<tr><td></td><td></td><td style="height:78px;vertical-align:bottom;text-align:center;"><img src="${firmaUrl}" style="width:${Math.round(Math.min(250, 72 * p.firma.ratio))}px;height:${Math.round(Math.min(250, 72 * p.firma.ratio) / p.firma.ratio)}px;"></td></tr>` : ''}<tr>
            <td style="width:45%;border-top:1px solid #94a3b8;padding-top:4px;font-size:8px;color:#64748b;">Firma empresa</td><td></td>
            ${pideAceptar(p) ? `<td style="width:45%;vertical-align:top;padding-top:4px;font-size:10px;line-height:1.4;color:#0f172a;">${fraseAceptar(p)[1]}<br><b>${esc(fraseAceptar(p)[0])}</b>.<br>${fraseAceptar(p)[2]}</td>` : !p.firma ? `<td style="width:45%;vertical-align:top;padding-top:4px;font-size:10px;color:#0f172a;">${p.acepta ? `Confirmado por mensaje el ${fechaHora(p.acepta.f)}` : ''}</td>` : `<td style="width:45%;border-top:1px solid #94a3b8;padding-top:4px;font-size:8px;color:#64748b;">Conforme cliente${firmaUrl ? `<br><b style="color:#0f172a;">${esc(p.firma.nombre)}</b> · firmado ${p.firma.enlace ? 'por enlace ' : ''}el ${fechaHora(p.firma.f)}${p.firma.enlace ? `<br><span style="font-size:7px;">Huella: ${esc(p.firma.enlace.h.slice(0, 32))} ${esc(p.firma.enlace.h.slice(32))}</span>` : ''}` : ''}</td>`}
        </tr></table>
    </div>`;
}

// Las librerías de PDF viven en libs/ (el service worker las guarda): funcionan sin cobertura
const _scripts = {};
function cargarScript(src) {
    if (!_scripts[src]) _scripts[src] = new Promise((ok, ko) => {
        const s = document.createElement('script');
        s.src = src; s.onload = () => ok();
        s.onerror = () => { delete _scripts[src]; s.remove(); ko(new Error('No se pudo cargar ' + src)); };
        document.head.appendChild(s);
    });
    return _scripts[src];
}

async function generarPDF(presu, cli) {
    if (typeof manoObraLista === 'function' && !manoObraLista(presu, 'el PDF')) return 'cancelado';
    if (!firmaVale(presu, cli)) return 'cancelado';
    const nombreArchivo = `Presupuesto_${presu.numero}_${(cli.nombre || '').replace(/[^A-Za-z0-9]+/g, '_').slice(0, 30)}.pdf`;
    const firmaUrl = await imagenFirma(presu);
    if (presu.firma && !firmaUrl && !confirm('No encuentro la imagen de la firma en este móvil. ¿Sacar el PDF sin ella?')) return 'cancelado';
    return pdfDeHtml(htmlPresupuesto(presu, cli, firmaUrl), nombreArchivo, `Presupuesto ${presu.numero}`, pideAceptar(presu) ? `${fraseAceptar(presu)[1]} ${fraseAceptar(presu)[0]}. ${fraseAceptar(presu)[2]}` : 'Adjunto envío presupuesto.');
}

async function pdfDeHtml(plantilla, nombreArchivo, titulo, texto) {
    try { await cargarScript('libs/html2pdf.bundle.min.js'); }
    catch (e) { alert('Los datos se han guardado, pero no se pudo preparar el PDF. Abre la app una vez con cobertura y vuelve a pulsar PDF.'); return; }
    const opt = { margin: 10, filename: nombreArchivo, image: { type: 'jpeg', quality: 0.98 }, html2canvas: { scale: 2, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0 }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }, pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' } };
    // La plantilla se monta en un contenedor real (tapado por la pantalla) para que html2canvas la dibuje bien
    const contenedor = document.createElement('div');
    contenedor.style.cssText = 'position:fixed;left:0;top:0;z-index:-1;background:#fff;';
    contenedor.innerHTML = plantilla;
    document.body.appendChild(contenedor);
    const html = contenedor.firstElementChild; // se pasa la hoja, no el contenedor posicionado
    window.scrollTo(0, 0);
    try {
        const pdfBlob = await html2pdf().set(opt).from(html).output('blob');
        return await compartirPDF(pdfBlob, nombreArchivo, titulo, texto);
    } catch (e) {
        try { await html2pdf().set(opt).from(html).save(); } catch (e2) { alert('No se pudo generar el PDF'); }
    } finally { contenedor.remove(); }
}

// Abre el menú de compartir del móvil (WhatsApp, correo...) y, si no existe, descarga el PDF
async function compartirPDF(blob, nombre, titulo, texto) {
    const file = new File([blob], nombre, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: titulo, text: texto }); return 'compartido'; }
        catch (e) { if (e && e.name === 'AbortError') return 'cancelado'; }
    }
    descargarBlob(blob, nombre); return 'descargado';
}

function descargarBlob(blob, nombre) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ==========================================
// 8. CALENDARIO
// ==========================================
let fechaCal = new Date();
let diaSel = null;

window.renderCalendario = () => {
    const grid = document.getElementById('calendario-grid');
    const meses = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    document.getElementById('mes-actual').innerText = `${meses[fechaCal.getMonth()]} ${fechaCal.getFullYear()}`;
    const primerDia = new Date(fechaCal.getFullYear(), fechaCal.getMonth(), 1).getDay();
    const diasMes = new Date(fechaCal.getFullYear(), fechaCal.getMonth() + 1, 0).getDate();
    let ajuste = (primerDia === 0 ? 6 : primerDia - 1);
    const hoy = new Date();
    let html = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<div class="cal-h">${d}</div>`).join('');
    for (let i = 0; i < ajuste; i++) html += `<div></div>`;
    for (let d = 1; d <= diasMes; d++) {
        let id = `${fechaCal.getFullYear()}-${fechaCal.getMonth() + 1}-${d}`;
        const esHoy = hoy.getFullYear() === fechaCal.getFullYear() && hoy.getMonth() === fechaCal.getMonth() && hoy.getDate() === d;
        html += `<button onclick="selDia('${id}')" class="cal-d ${db.agenda[id] ? 'has' : ''} ${esHoy ? 'today' : ''}">${d}</button>`;
    }
    grid.innerHTML = html;
};

window.selDia = (id) => {
    diaSel = id;
    document.getElementById('detalle-dia').classList.remove('hidden');
    document.getElementById('fecha-seleccionada').innerText = "Tajos del " + id.split('-').reverse().join('/');
    document.getElementById('nota-dia').value = notaBase.dia = db.agenda[id] || "";
};

window.guardarEventoDia = () => {
    const el = document.getElementById('nota-dia'), t = mezclarNota(db.agenda[diaSel] || '', notaBase.dia, el.value, el);
    if (t.trim() === "") delete db.agenda[diaSel]; else db.agenda[diaSel] = t;
    asegurarGuardado(); // si falla, la nota sigue escrita y queda el aviso arriba
    if ((db.agenda[diaSel] || '') === (t.trim() ? t : '')) notaBase.dia = t;
    renderCalendario();
};

window.cambiarMes = (n) => { fechaCal.setDate(1); fechaCal.setMonth(fechaCal.getMonth() + n); renderCalendario(); };

// ==========================================
// 9. AUXILIARES Y AJUSTES
// ==========================================
// La unidad depende de lo que se vaya a hacer: encintando, el cajón va por ml y la tabica según su alto
const unidadBoton = (k) => { const m = modoPara(k); return m.porMl ? 'ml' : k === 'tabicas' && m.alcance === 'encintado' ? 'ml o m²' : CONFIG_MEDIDAS[k].u; };
window.renderBotones = () => { document.getElementById('botones-trabajo').innerHTML = Object.keys(CONFIG_MEDIDAS).map(k => `<button onclick="prepararMedida('${k}')" class="tile"><span class="ico">${dibujo(k)}</span>${CONFIG_MEDIDAS[k].n}<small>${unidadBoton(k)}</small></button>`).join(''); };
window.borrarLinea = (id) => { if (confirm("¿Eliminar?")) { obraEnCurso.lineas = obraEnCurso.lineas.filter(x => x.id !== id); obraEnCurso.totalManual = null; renderMedidas(); guardarBorrador(); } };
window.cambiarIVA = (valor) => {
    const cambio = valor !== obraEnCurso.iva;
    if (cambio) obraEnCurso.totalManual = null;
    obraEnCurso.iva = valor;
    document.querySelectorAll('.iva-btn').forEach(btn => btn.classList.remove('on'));
    const b = document.getElementById(`btn-iva-${valor}`);
    if (b) b.classList.add('on');
    renderMedidas();
    if (cambio) guardarBorrador();
};

const CAMPOS_AJUSTES = ['nombre', 'cif', 'tel', 'email', 'dir', 'cp', 'ciudad', 'condiciones', 'prefParte'];

let ajustesLeidos = {}; // lo que había al abrir «Mi empresa»: solo se guarda lo que se cambia
function cargarAjustesEnFormulario() {
    CAMPOS_AJUSTES.forEach(c => { const el = document.getElementById(`config-${c}`); if (el) { el.value = db.ajustes[c] || ''; ajustesLeidos[c] = el.value; } });
    renderLogo(); if (typeof pintarFirmaEnlace === 'function') pintarFirmaEnlace();
    document.getElementById('config-extra').value = ajustesLeidos.extra = aTexto(db.ajustes.extraLista || 0);
    document.getElementById('config-nPresu').value = ajustesLeidos.nPresu = numeroPresuSiguiente();
    const ver = document.getElementById('version'); if (ver) ver.innerText = 'Versión ' + VERSION;
    const info = document.getElementById('info-copia');
    if (info) info.innerText = db.ajustes.ultimaCopia ? `Última copia: ${new Date(db.ajustes.ultimaCopia).toLocaleDateString('es-ES')}` : 'Aún no has hecho ninguna copia';
}

const CAMPOS_EN_PDF = ['nombre', 'cif', 'tel', 'email', 'dir', 'cp', 'ciudad']; // los que el cliente ve en el presupuesto
const firmadosDe = (c) => (c.presupuestos || []).concat(c.partes || []).filter(p => p.firma); // presupuestos y partes
const todosFirmados = () => db.clientes.flatMap(firmadosDe);
window.guardarAjustes = () => {
    const cambios = {};
    CAMPOS_AJUSTES.forEach(c => {
        const el = document.getElementById(`config-${c}`);
        if (!el || el.value === ajustesLeidos[c]) return;
        const v = el.value.trim();
        cambios[c] = ['email', 'tel', 'cp', 'condiciones'].includes(c) ? v : v.toUpperCase();
    });
    const n = parseInt(document.getElementById('config-nPresu').value), minimo = ultimoPresuUsado(db) + 1;
    if (n !== ajustesLeidos.nPresu && !(n >= minimo)) {
        document.getElementById('config-nPresu').value = ajustesLeidos.nPresu;
        return alert(`El siguiente nº de presupuesto no puede bajar de ${minimo}: hasta el ${minimo - 1} ya están usados y se repetirían. No se ha guardado nada todavía.`);
    }
    const exTxt = document.getElementById('config-extra').value.trim(), ex = numDec(exTxt);
    if (exTxt !== ajustesLeidos.extra && (!/^\d*([.,]\d+)?$/.test(exTxt) || ex > 100)) return alert('El material de más tiene que ser un número entre 0 y 100. No se ha guardado nada todavía.');
    const cambiado = (c) => cambios[c] !== undefined && cambios[c] !== (db.ajustes[c] || ''), enPdf = CAMPOS_EN_PDF.some(cambiado);
    // Lo firmado guarda las condiciones que leyó el cliente; lo enviado o aceptado sin firma, no
    const firmados = (enPdf ? todosFirmados() : []).concat(enPdf || cambiado('condiciones') ? todosVivos() : []);
    if (firmados.length && !confirm(avisoFirmas(firmados, enPdf ? 'los datos de tu empresa' : 'las condiciones'))) return;
    Object.assign(db.ajustes, cambios);
    if (n !== ajustesLeidos.nPresu) db.ajustes.nPresu = n;
    if (exTxt !== ajustesLeidos.extra) db.ajustes.extraLista = ex;
    perderFirmas(firmados, enPdf ? 'cambian los datos de la empresa' : 'cambian las condiciones');
    if (!guardarTodo()) return; // lo escrito sigue en pantalla
    alert("Guardado"); irAPantalla('inicio');
};

window.nuevoCliente = () => { prepararFormularioCliente(null); irAPantalla('nuevo-cliente'); };
window.borrarCliente = (id) => {
    const c = db.clientes.find(x => x.id === id); if (!c) return;
    const ps = c.presupuestos || [], pt = c.partes || [], pl = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios), y = (v) => v.length < 2 ? v.join('') : v.slice(0, -1).join(', ') + ' y ' + v[v.length - 1];
    const fotos = pt.reduce((a, p) => a + (p.fotos || []).length, 0), firmas = pt.filter(p => p.firma).length + ps.filter(p => p.firma).length;
    const arrastra = [ps.length && pl(ps.length, 'presupuesto', 'presupuestos'), pt.length && pl(pt.length, 'parte', 'partes'), fotos && pl(fotos, 'foto', 'fotos'), firmas && pl(firmas, 'firma', 'firmas')].filter(Boolean);
    if (!confirm(`¿Borrar a ${c.nombre}?\n\n${arrastra.length ? `Se ${arrastra.length === 1 && /^1 /.test(arrastra[0]) ? 'borra' : 'borran'} también ${y(arrastra)}.` : 'No tiene presupuestos ni partes.'}\n\nNo se puede recuperar.`)) return;
    if (typeof anularEnlaces === 'function') anularEnlaces(ps);
    limpiarMediosCliente(c); // las fotos y firmas solo se quitan si el guardado va bien
    db.clientes = db.clientes.filter(x => x.id !== id);
    if (guardarTodo()) irAPantalla('clientes');
};

window.verPresupuestoGuardado = (idPresu) => {
    const p = clienteActual.presupuestos.find(x => x.id === idPresu);
    if (!p) return;
    if (!confirmarPerderBorrador()) return;
    borrarBorrador();
    const t = totalesDePresupuesto(p);
    let fechaISO = p.fechaISO;
    if (!fechaISO && p.fecha) { const m = p.fecha.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) fechaISO = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
    obraEnCurso = {
        nombre: p.nombreObra, lineas: JSON.parse(JSON.stringify(p.lineas)), enteros: (p.enteros || []).slice(), extra: p.extra != null ? p.extra : Number(db.ajustes.extraLista) || 0, iva: p.iva != null ? p.iva : 21, fotos: [],
        presuId: p.id, base: huellaPresu(p), fecha: fechaISO || hoyISO(), totalManual: t.ajuste ? t.total : null
    };
    abrirPantallaTrabajo();
};

// ==========================================
// 10. RESUMEN DE PRESUPUESTOS (no son facturas)
// ==========================================
window.calcularResumenIVA = () => {
    const cont = document.getElementById('resumen-iva-lista');
    if (!cont) return;
    const vacio = () => ({ n: 0, base: 0, iva21: 0, iva10: 0, total: 0 });
    const r = { todos: vacio(), aceptados: vacio() };
    db.clientes.forEach(c => (c.presupuestos || []).forEach(p => {
        if (p.prueba) return; // los de probar la firma no cuentan
        const t = totalesDePresupuesto(p);
        const grupos = p.aceptado ? [r.todos, r.aceptados] : [r.todos];
        grupos.forEach(g => {
            g.n++; g.base += t.base; g.total += t.total;
            if (p.iva === 21) g.iva21 += t.cuotaIva;
            if (p.iva === 10) g.iva10 += t.cuotaIva;
        });
    }));
    const bloque = (titulo, g) => `
        <h4>${titulo} (${g.n})</h4>
        <div class="kv"><span>Base</span><span>${fNum(g.base)} €</span></div>
        <div class="kv"><span>IVA 21%</span><span>${fNum(g.iva21)} €</span></div>
        <div class="kv"><span>IVA 10%</span><span>${fNum(g.iva10)} €</span></div>
        <div class="kv"><span>Total</span><span>${fNum(g.total)} €</span></div>`;
    cont.innerHTML = bloque('Aceptados', r.aceptados) + bloque('Todos los presupuestos', r.todos) +
        `<p class="small">Son importes de presupuestos, no de facturas emitidas. Cuentan como aceptados los que marques así en cada presupuesto.</p>`;
};

// ==========================================
// 11. COPIA DE SEGURIDAD
// ==========================================
// ---- Opiniones: abre WhatsApp con un mensaje ya empezado (versión y tipo de móvil, sin datos personales) ----
const WHATSAPP_OPINIONES = '34615122000';
window.enviarOpinion = () => {
    const ua = navigator.userAgent || '';
    const movil = /iPhone|iPad|iPod/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : 'otro dispositivo';
    const texto = `Hola Antonio, te escribo sobre PresuPro (versión ${VERSION}, ${movil}).\n\nMi opinión:\n`;
    window.open('https://wa.me/' + WHATSAPP_OPINIONES + '?text=' + encodeURIComponent(texto), '_blank', 'noopener');
};

// ---------- Logo de la empresa (sale en presupuestos y partes; va dentro de la copia de seguridad) ----------
const logoEmpresa = () => {
    const l = db.ajustes.logo;
    return l && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(l.url || '') && l.w > 0 && l.h > 0 ? l : null;
};
// Tamaño en mm en la cabecera, sin deformar: los logos cuadrados o verticales pueden ser más altos
const medidasLogo = (l) => { const k = Math.min(60 / l.w, (l.h > l.w * .8 ? 32 : 20) / l.h); return { w: l.w * k, h: l.h * k }; };

function renderLogo() {
    const l = logoEmpresa(), v = document.getElementById('logo-vista'); if (!v) return;
    v.innerHTML = l ? `<img src="${l.url}" alt="Tu logo">` : '<span class="small">Sin logo. En el PDF sale solo tu nombre.</span>';
    document.getElementById('btn-logo').textContent = l ? 'Cambiar logo' : 'Subir logo';
    document.getElementById('btn-logo-quitar').classList.toggle('hidden', !l);
}

window.subirLogo = (event) => {
    const f = event.target.files[0]; event.target.value = '';
    if (!f) return;
    const url = URL.createObjectURL(f), img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); alert('No se ha podido leer esa imagen. Prueba con un PNG o un JPG.'); };
    img.onload = () => {
        const w0 = img.naturalWidth || 600, h0 = img.naturalHeight || 600, k = Math.min(1, 900 / Math.max(w0, h0));
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        // Recorta el margen blanco para que el logo no salga pequeño en el PDF
        const d = g.getImageData(0, 0, c.width, c.height).data; let x1 = c.width, y1 = c.height, x2 = -1, y2 = -1;
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
            const i = (y * c.width + x) * 4;
            if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) { if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; }
        }
        if (x2 < 0) return alert('Esa imagen sale en blanco sobre el papel. Sube la versión del logo para fondo claro.');
        const r = document.createElement('canvas'); r.width = x2 - x1 + 1; r.height = y2 - y1 + 1;
        r.getContext('2d').drawImage(c, x1, y1, r.width, r.height, 0, 0, r.width, r.height);
        const firmados = todosFirmados().concat(todosVivos()); if (firmados.length && !confirm(avisoFirmas(firmados, 'el logo'))) return;
        db.ajustes.logo = { url: r.toDataURL('image/jpeg', .92), w: r.width, h: r.height };
        perderFirmas(firmados, 'cambia el logo'); guardarTodo('El logo no se ha cambiado: sigue el de antes. Libera espacio y súbelo otra vez.'); renderLogo();
    };
    img.src = url;
};
window.quitarLogo = () => {
    const firmados = todosFirmados().concat(todosVivos()); if (!confirm(firmados.length ? avisoFirmas(firmados, 'el logo') : '¿Quitar el logo de tus PDF?')) return;
    delete db.ajustes.logo; perderFirmas(firmados, 'se quita el logo'); guardarTodo('El logo no se ha quitado.'); renderLogo();
};

// Todas las fotos y firmas, o null si no se pueden leer. Se intenta dos veces, la segunda abriendo de nuevo el almacén
async function leerMedios() {
    for (let i = 0; i < 2; i++) try { return await medios.todo(); } catch (e) { medios._db = null; }
    return null;
}
// Sin fotos no se pone «_medios»: así, al importarla, se quedan las que haya en el móvil
const blobCopia = (m) => new Blob([JSON.stringify(Object.assign({}, db, m ? { _medios: m } : {}))], { type: 'application/json' });

// Fotos y firmas que citan los partes y los presupuestos
const mediosCitados = (d) => d.clientes.flatMap(c => (c.partes || []).flatMap(p => (p.fotos || []).map(f => 'foto:' + f.id).concat(p.firma ? [claveFirmaParte(p)] : []))
    .concat((c.presupuestos || []).filter(p => p.firma).map(claveFirma)));

window.exportarDatos = async () => {
    const abiertos = enlacesAbiertos();
    if (abiertos && !confirm(`Esta copia lleva el código y el secreto de ${abiertos === 1 ? '1 enlace para firmar abierto' : abiertos + ' enlaces para firmar abiertos'}. Quien la tenga puede abrir ${abiertos === 1 ? 'ese presupuesto' : 'esos presupuestos'}: guárdala como una llave y no la mandes a nadie.\n\n¿Seguir?`)) return;
    const datosMedios = await leerMedios(), citados = mediosCitados(db), faltan = datosMedios ? citados.filter(k => !datosMedios[k]).length : 0;
    const completa = !!datosMedios && !faltan;
    if (datosMedios && faltan && !confirm(`${faltan === 1 ? 'Falta 1 foto o firma' : `Faltan ${faltan} fotos o firmas`} de ${citados.length} en este móvil.\n\nCierra la aplicación del todo, ábrela y prueba otra vez.\n\n¿Guardar la copia sin ${faltan === 1 ? 'ella' : 'ellas'}? No contará como copia completa y te lo seguiré recordando.`)) return;
    if (!datosMedios && !confirm('No se han podido leer las fotos y las firmas.\n\nCierra la aplicación del todo, ábrela y prueba otra vez.\n\n¿Guardar mientras tanto una copia SIN fotos ni firmas? No contará como copia hecha.')) return;
    const nombre = `PRESUPRO_BACKUP_${completa ? '' : !datosMedios || faltan === citados.length ? 'SIN_FOTOS_' : 'FALTAN_FOTOS_'}${hoyISO()}.json`;
    const blob = blobCopia(datosMedios && Object.keys(datosMedios).length ? datosMedios : null);
    let hecho = false;
    try {
        const file = new File([blob], nombre, { type: 'application/json' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: 'Copia de seguridad PresuPro' });
            hecho = true;
        }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    if (!hecho) descargarBlob(blob, nombre);
    if (!completa) return; // el aviso de copia pendiente sigue saliendo
    db.ajustes.ultimaCopia = Date.now(); delete db.ajustes.copiaIncompleta;
    guardarTodo('El archivo de la copia sí se ha creado, pero no la fecha: el recordatorio seguirá saliendo.');
    renderAvisoCopia();
    if (!document.getElementById('pantalla-ajustes').classList.contains('hidden')) cargarAjustesEnFormulario();
};

// Importar: nunca deja el móvil a medias. Se comprueba el archivo, se descarga una copia de lo actual y las fotos viejas
// solo se borran cuando lo nuevo ya está guardado.
const esObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const copiaValida = (j) => esObj(j) && Array.isArray(j.clientes) && j.clientes.every(c => esObj(c) && c.id != null && typeof c.nombre === 'string' &&
    ['presupuestos', 'partes'].every(k => c[k] === undefined || (Array.isArray(c[k]) && c[k].every(x => esObj(x) && x.id != null))) &&
    (c.presupuestos || []).every(p => Array.isArray(p.lineas) && p.lineas.every(esObj)) && (c.partes || []).every(p => ['lineas', 'fotos'].every(k => p[k] === undefined || (Array.isArray(p[k]) && p[k].every(esObj))))) &&
    ['materiales', 'sistemas'].every(k => j[k] === undefined || (Array.isArray(j[k]) && j[k].every(x => esObj(x) && typeof x.nombre === 'string'))) && ['ajustes', 'agenda', '_medios'].every(k => j[k] == null || esObj(j[k])) && idsLimpios(j);
// Un archivo manipulado no puede colar código: los identificadores solo llevan letras y números, las imágenes son imágenes
// y fuera de los textos que escribe el usuario (que ya se pintan protegidos) no se admiten símbolos de código
const idsLimpios = (x) => !x || typeof x !== 'object' || Object.keys(x).every(k => k === '_medios' || ((/^id$|Id$/.test(k) && x[k] != null) ? typeof x[k] === 'number' || /^[\w-]{1,60}$/.test(x[k]) : idsLimpios(x[k])));
const TEXTOS = new Set(['nombre', 'nombreObra', 'numero', 'n', 'd', 'q', 't', 'tarea', 'zona', 'notas', 'nota', 'obra', 'obs', 'cap', 'firmante', 'fecha', 'cif', 'tel', 'dir', 'cp', 'ciudad', 'email', 'condiciones', 'cond', 'prefParte', 'logo', 'agenda']);
function limpiarCopia(x) {
    Object.keys(x).forEach(k => {
        if (TEXTOS.has(k)) return;
        if (typeof x[k] === 'string') x[k] = x[k].replace(/[<>"'`]/g, ''); else if (x[k] && typeof x[k] === 'object') limpiarCopia(x[k]);
    });
    (x.clientes || []).forEach(c => (c.partes || []).forEach(p => { if (!p.lineas) p.lineas = []; if (!p.fotos) p.fotos = []; }));
}
const soloImagenes = (m) => Object.fromEntries(Object.entries(m).filter(([k, v]) => /^(foto|firma|firma-presu):[\w-]+$/.test(k) && typeof v === 'string' && v.length < 20e6 && /^data:image\/(png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/|webp;base64,UklGR)[\w+/=]*$/.test(v)));
function contarDatos(d, nM) {
    const pl = (n, u, p) => n + ' ' + (n === 1 ? u : p), suma = (k) => d.clientes.reduce((s, c) => s + (c[k] || []).length, 0);
    return [pl(d.clientes.length, 'cliente', 'clientes'), pl(suma('presupuestos'), 'presupuesto', 'presupuestos'), pl(suma('partes'), 'parte', 'partes'), pl(nM, 'foto o firma', 'fotos y firmas')].join(', ');
}
// Repasa la copia entera antes de tocar nada. graves: no se importa. avisos: decide el usuario
const MAX_COPIA_MB = 200, UNIDADES_OK = new Set(['m²', 'ml', 'ud', 'h', 'm2', 'kg']);
function revisarCopia(j, imagenes, descartadas) {
    const graves = [], avisos = [], ids = new Set(), num = (x) => x == null || (typeof x === 'number' && Number.isFinite(x)), raras = new Set(), descuadran = [];
    const nuevoId = (t, x) => { const k = t + x.id; if (ids.has(k)) graves.push(`Hay dos ${t} con el mismo identificador.`); ids.add(k); };
    j.clientes.forEach(c => {
        nuevoId('clientes', c);
        (c.partes || []).forEach(p => nuevoId('partes', p));
        (c.presupuestos || []).forEach(p => {
            nuevoId('presupuestos', p);
            const nº = `nº ${p.numero} (${c.nombre})`;
            if (![p.iva, p.subtotal, p.ajuste, p.base, p.cuotaIva, p.total].every(num) || p.iva < 0 || p.iva > 100 || !p.lineas.every(l => [l.cantidad, l.precio, l.subtotal, l.m1, l.m2].every(num))) return graves.push(`El presupuesto ${nº} lleva importes o medidas que no son números.`);
            p.lineas.forEach(l => { if (l.unidad && !UNIDADES_OK.has(l.unidad)) raras.add(l.unidad); });
            const t = totalesDePresupuesto(p), lejos = (a, b) => Math.abs((a || 0) - (b || 0)) > 0.021;
            if (p.lineas.some(l => !l.faltaMO && l.cantidad != null && l.precio != null && lejos(redondear(l.cantidad * l.precio), l.subtotal)) || lejos(p.lineas.reduce((s, l) => s + (l.subtotal || 0), 0) + (t.ajuste || 0), t.base) || lejos(t.base + t.cuotaIva, t.total)) descuadran.push(nº);
        });
    });
    (j.materiales || []).forEach(m => { nuevoId('materiales', m); if (![m.pvp, m.dto].every(num)) graves.push(`El material «${m.nombre}» lleva un precio que no es un número.`); if (m.unidad && !UNIDADES_OK.has(m.unidad)) raras.add(m.unidad); });
    (j.sistemas || []).forEach(s => { nuevoId('sistemas', s); if (![s.manoObra, s.margen].concat((s.lineas || []).map(l => l.cantidad)).every(num)) graves.push(`El sistema «${s.nombre}» lleva cantidades que no son números.`); });
    if (j.partidas != null) { // partidas propias: la que no valga se queda fuera, sin parar la importación
        const v = Array.isArray(j.partidas) ? j.partidas : [], vistos = new Set();
        j.partidas = v.filter(p => esObj(p) && Number.isSafeInteger(p.id) && p.id > 0 && !vistos.has(p.id) && typeof p.nombre === 'string' && p.nombre.trim() && ['ud', 'ml', 'm²', 'h'].includes(p.unidad) && typeof p.precio === 'number' && p.precio > 0 && p.precio < 1e6 && vistos.add(p.id)).map(p => ({ id: p.id, nombre: p.nombre, unidad: p.unidad, precio: p.precio }));
        if (v.length !== j.partidas.length) avisos.push(`Partidas propias que no valen y no se importan: ${v.length - j.partidas.length}.`);
    }
    revisarDetalle(j, graves, avisos);
    const faltan = mediosCitados(j).filter(k => !imagenes[k]).length;
    const repetidos = (v) => [...new Set(v.filter((x, i) => x && v.indexOf(x) !== i))], rp = repetidos(j.clientes.flatMap(c => (c.presupuestos || []).map(numeroDe))), rt = repetidos(j.clientes.flatMap(c => (c.partes || []).map(p => String(p.numero || '').trim())));
    if (rp.length) avisos.push(`Números de presupuesto repetidos en la copia: ${rp.slice(0, 5).join(', ')}.`);
    if (rt.length) avisos.push(`Números de parte repetidos en la copia: ${rt.slice(0, 5).join(', ')}.`);
    if (descuadran.length) avisos.push(`Los importes no cuadran en: ${descuadran.slice(0, 5).join(', ')}${descuadran.length > 5 ? ` y ${descuadran.length - 5} más` : ''}.`);
    if (raras.size) avisos.push('Unidades desconocidas: ' + [...raras].slice(0, 5).join(', ') + '.');
    if (descartadas) avisos.push(`${descartadas === 1 ? '1 imagen dañada no se importa' : descartadas + ' imágenes dañadas no se importan'}.`);
    if (faltan) avisos.push(`A esta copia le ${faltan === 1 ? 'falta 1 foto o firma' : `faltan ${faltan} fotos o firmas`}: esos documentos quedarán sin ${faltan === 1 ? 'ella' : 'ellas'}. No se usan las de este móvil, porque podrían ser de otro.`);
    return { graves, avisos, faltan };
}
// Tipos, rangos, fechas, firmas e identificadores. Lo que rompería la aplicación o los importes es grave; lo demás se avisa,
// y si se arregla (ajustes fuera de rango, identificadores repetidos) también se dice
function revisarDetalle(j, graves, avisos) {
    const en = (x, a, b) => typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b, op = (x, a, b) => x == null || en(x, a, b), cad = (x) => x == null || typeof x === 'string', idN2 = (x) => typeof x === 'number' && Number.isFinite(x);
    const fecha = (t, iso) => { if (t == null || t === '') return true; if (typeof t !== 'string') return false; const m = (iso ? /^(\d{4})-(\d{2})-(\d{2})/ : /^(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})\/(\d{1,2})\/(\d{4}))/).exec(t); if (!m) return false; const [y, mes, d] = m[1] ? [+m[1], +m[2], +m[3]] : [+m[6], +m[5], +m[4]], x = new Date(y, mes - 1, d); return y >= 2000 && y <= 2100 && x.getMonth() === mes - 1 && x.getDate() === d; };
    const MAX_M = 100000, MAX_E = 1e8, futuro = Date.now() + 86400000;
    const fechasMal = [], estadosMal = [], ivaRaro = [], firmaCambiada = [], firmaVieja = [], firmaSinAceptar = [], sinNombre = [], tiposMal = [], fotosRep = [], ajustesMal = [], uds = new Set();
    let lineasRep = 0; const fotosVistas = new Set();
    const pon = (v, x) => { if (!v.includes(x)) v.push(x); }, mal = (x) => { if (!graves.includes(x)) graves.push(x); };
    const firmaBien = (f) => esObj(f) && typeof f.nombre === 'string' && !!f.nombre.trim() && fecha(f.f, true) && !!f.f && !isNaN(Date.parse(f.f)) && op(f.ratio, 0.05, 50) && cad(f.cond) && cad(f.doc) && (f.k == null || /^[\w-]{1,80}$/.test(f.k));
    const a = j.ajustes = esObj(j.ajustes) ? j.ajustes : {};
    CAMPOS_AJUSTES.forEach(k => { if (!cad(a[k]) || String(a[k] || '').length > 5000) { ajustesMal.push(k); delete a[k]; } });
    [['dtoMateriales', 0, 99.99], ['margenSistemas', 0, 1000], ['extraLista', 0, 100], ['huecoMont', 0, 10], ['huecoVuelta', 0, 1], ['nPresu', 1, 1e7], ['usadoPresu', 0, 1e7], ['ultimaCopia', 0, futuro]].forEach(([k, x, y]) => { if (!op(a[k], x, y)) { ajustesMal.push(k); delete a[k]; } });
    [['contParte', (x) => esObj(x) && en(x.y, 2000, 2100) && en(x.n, 0, 1e6)], ['ultimosPrecios', (x) => esObj(x) && Object.values(x).every(v => op(v, 0, MAX_E))], ['moVista', (x) => esObj(x) && Object.values(x).every(v => op(v, 0, MAX_E))], ['sistemasUsados', (x) => esObj(x) && Object.values(x).every(v => Array.isArray(v) && v.every(cad))], ['copiaIncompleta', (x) => esObj(x) && cad(x.f) && cad(x.t)],
        ['logo', (x) => esObj(x) && /^data:image\/(jpeg|png);base64,(\/9j\/|iVBORw0KGgo)[A-Za-z0-9+/=]*$/.test(x.url || '') && en(x.w, 1, 5000) && en(x.h, 1, 5000)]].forEach(([k, ok]) => { if (a[k] != null && !ok(a[k])) { ajustesMal.push(k); delete a[k]; } });
    Object.keys(j.agenda || {}).forEach(k => { if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(k) || typeof j.agenda[k] !== 'string') { pon(ajustesMal, 'notas del calendario'); delete j.agenda[k]; } });
    j.clientes.forEach(c => {
        if (!idN2(c.id)) mal(`El cliente «${c.nombre}» lleva un identificador que no vale.`);
        ['cif', 'tel', 'dir', 'cp', 'notas'].forEach(k => { if (typeof c[k] === 'number') c[k] = String(c[k]); if (!cad(c[k])) mal(`Los datos del cliente «${c.nombre}» no son textos.`); });
        (c.presupuestos || []).forEach(p => {
            const nº = `nº ${p.numero} (${c.nombre})`, ids = new Set();
            if (!idN2(p.id)) mal(`El presupuesto ${nº} lleva un identificador que no vale.`);
            if (![p.subtotal, p.base, p.cuotaIva, p.total].every(x => op(x, 0, MAX_E)) || !op(p.ajuste, -MAX_E, MAX_E)) mal(`El presupuesto ${nº} lleva importes negativos o imposibles.`);
            if (!cad(p.nombreObra)) mal(`El nombre de obra del presupuesto ${nº} no es un texto.`);
            if (p.iva != null && ![0, 10, 21].includes(p.iva)) ivaRaro.push(nº);
            if (!fecha(p.fechaISO, true) || !fecha(p.fecha) || !fecha(p.estadoF, true)) fechasMal.push(nº);
            if (p.enteros != null && !(Array.isArray(p.enteros) && p.enteros.every(k => typeof k === 'string' && /^[\w-]{1,60}\|\w{1,4}$/.test(k)))) { pon(ajustesMal, 'materiales que se cobran enteros'); delete p.enteros; }
            if (!op(p.extra, 0, 100)) { pon(ajustesMal, 'material de más del presupuesto ' + nº); delete p.extra; }
            const txE = (x) => typeof x === 'string' && /^[\w-]{43}$/.test(x), hx = (x) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x), e = p.enlace;
            if (e != null && !(esObj(e) && txE(e.id) && (e.d == null || txE(e.d)) && cad(e.comentario) && fecha(e.f, true) && (e.estado === 'pendiente' ? txE(e.c) && txE(e.d) && hx(e.h) && cad(e.papel) && en(e.caduca, 0, 1e14) && en(e.total, 0, MAX_E) : ['firmado', 'rechazado', 'anulado', 'caducado', 'viejo', 'error'].includes(e.estado)))) { pon(ajustesMal, 'enlace para firmar del presupuesto ' + nº); delete p.enlace; }
            if (esObj(p.firma) && p.firma.enlace != null && !(esObj(p.firma.enlace) && hx(p.firma.enlace.h) && en(p.firma.enlace.total, 0, MAX_E))) { pon(ajustesMal, 'datos de la firma por enlace del presupuesto ' + nº); delete p.firma.enlace; }
            if (p.acepta != null && !(esObj(p.acepta) && p.acepta.via === 'mensaje' && typeof p.acepta.f === 'string' && !isNaN(Date.parse(p.acepta.f)) && fecha(p.acepta.f, true) && en(p.acepta.total, 0, MAX_E) && hx(p.acepta.h) && estadoDe(p) === 'aceptado')) { pon(ajustesMal, 'aceptación por mensaje del presupuesto ' + nº); delete p.acepta; }
            if (p.reenviar != null && p.reenviar !== true) delete p.reenviar;
            if (p.estado != null && !ESTADOS[p.estado]) { estadosMal.push(nº); delete p.estado; }
            if (p.hist != null && !(Array.isArray(p.hist) && p.hist.every(h => esObj(h) && cad(h.t) && cad(h.f)))) { pon(fechasMal, nº); delete p.hist; }
            p.lineas.forEach(l => {
                if (![l.cantidad, l.m1, l.m2, l.alto, l.fondo, l.huecos].every(x => op(x, 0, MAX_M)) || ![l.precio, l.subtotal, l.difAplicada].every(x => op(x, 0, MAX_E)) || ![l.tramos, l.huecosLista].every(v => v == null || (Array.isArray(v) && v.every(x => en(x, 0, MAX_M)))) || !(l.huecosMed == null || (Array.isArray(l.huecosMed) && l.huecosMed.every(h => esObj(h) && op(h.a, 0, 100)))))
                    mal(`El presupuesto ${nº} lleva medidas o precios negativos o imposibles.`);
                if (![l.tarea, l.zona, l.tipo, l.unidad, l.acabado].every(cad) || (l.sistema != null && !(esObj(l.sistema) && Array.isArray(l.sistema.mats) && l.sistema.mats.every(m => esObj(m) && typeof m.n === 'string' && op(m.c, 0, MAX_M))))) mal(`El presupuesto ${nº} lleva partidas mal formadas.`);
                if (l.tipo && !CONFIG_MEDIDAS[l.tipo]) pon(tiposMal, nº);
                if (l.id != null && !idN2(l.id)) mal(`El presupuesto ${nº} lleva partidas con un identificador que no vale.`);
                if (l.id == null || ids.has(l.id)) { if (l.id != null) lineasRep++; let n = Math.max(0, ...p.lineas.map(x => Number(x.id) || 0)) + 1; l.id = n; }
                ids.add(l.id);
            });
            if (p.firma == null) return;
            if (!firmaBien(p.firma)) return mal(`La firma del presupuesto ${nº} no vale: le falta el nombre, la fecha o está mal formada.`);
            if (Date.parse(p.firma.f) > futuro) pon(fechasMal, nº);
            if (estadoDe(p) !== 'aceptado') firmaSinAceptar.push(nº);
            if (graves.length) return; const que = estadoFirma(p, c, a); if (que === 'cambiada') firmaCambiada.push('presupuesto ' + nº); else if (que === 'vieja') firmaVieja.push('presupuesto ' + nº);
        });
        (c.partes || []).forEach(p => {
            const nº = `${p.numero} (${c.nombre})`;
            if (!idN2(p.id)) mal(`El parte ${nº} lleva un identificador que no vale.`);
            if (!fecha(p.fecha, true)) fechasMal.push('parte ' + nº);
            if (![p.obra, p.obs, p.firmante, p.firmaDoc].every(cad) || !(p.firma == null || typeof p.firma === 'boolean') || !op(p.firmaRatio, 0.05, 50) || !(p.firmaK == null || /^[\w-]{1,80}$/.test(p.firmaK))) mal(`El parte ${nº} está mal formado.`);
            ['obra', 'obs', 'firmante'].forEach(k => { if (p[k] == null) p[k] = ''; });
            (p.lineas || []).forEach(l => { if (typeof l.q === 'number') l.q = String(l.q).replace('.', ','); if (![l.d, l.q, l.u].every(cad)) mal(`El parte ${nº} lleva trabajos mal formados.`); if (/^\s*-/.test(l.q || '')) mal(`El parte ${nº} lleva cantidades negativas.`); if (l.u && !UNIDADES_PARTE.includes(l.u)) uds.add(l.u); ['d', 'q', 'u'].forEach(k => { if (l[k] == null) l[k] = ''; }); });
            (p.fotos || []).forEach(f => {
                if (!/^[\w-]{1,60}$/.test(String(f.id == null ? '' : f.id)) || !cad(f.cap) || !op(f.w, 1, 20000) || !op(f.h, 1, 20000)) return mal(`El parte ${nº} lleva fotos con medidas o identificador que no valen.`);
                if (fotosVistas.has(String(f.id))) pon(fotosRep, nº); fotosVistas.add(String(f.id));
            });
            if (!p.firma) return;
            if (!(p.firmante || '').trim()) sinNombre.push(nº);
            if (graves.length) return; const que = estadoFirmaParte(p, c, a); if (que === 'cambiada') firmaCambiada.push('parte ' + nº); else if (que === 'vieja') firmaVieja.push('parte ' + nº);
        });
    });
    (j.materiales || []).forEach(m => { if (!idN2(m.id) || !op(m.pvp, 0, MAX_E) || !op(m.dto, 0, 100) || !cad(m.unidad)) mal(`El material «${m.nombre}» lleva un precio, un descuento o un identificador que no vale.`); });
    (j.sistemas || []).forEach(s => {
        if (!idN2(s.id) || !op(s.manoObra, 0, MAX_E) || !op(s.margen, 0, 1000) || !cad(s.tipo) || !(s.lineas == null || (Array.isArray(s.lineas) && s.lineas.every(l => esObj(l) && op(l.cantidad, 0, MAX_M)))) || !(s.extras == null || (Array.isArray(s.extras) && s.extras.every(e => esObj(e) && cad(e.nombre) && op(e.importe, 0, MAX_E)))) || !op(s.paso, 0, 10) || !(s.alt == null || (Array.isArray(s.alt) && s.alt.every(x => op(x, 0, 100))))) mal(`El sistema «${s.nombre}» lleva cantidades, precios o medidas que no valen.`);
        if (s.lineas == null) s.lineas = []; if (s.extras == null) s.extras = [];
        if (s.tipo && !CONFIG_MEDIDAS[s.tipo]) pon(tiposMal, `sistema «${s.nombre}»`);
    });
    const di = (v, t) => { if (v.length) avisos.push(`${t}: ${v.slice(0, 5).join(', ')}${v.length > 5 ? ` y ${v.length - 5} más` : ''}.`); };
    di(firmaCambiada, 'Firmas que ya no coinciden con lo firmado. Se importan, pero no saldrán en PDF sin quitarlas');
    di(firmaVieja, 'Firmas antiguas que no se pueden comprobar'); di(firmaSinAceptar, 'Firmados que no constan como aceptados'); di(sinNombre, 'Partes firmados sin el nombre de quien firma');
    di(fechasMal, 'Fechas que no valen o son del futuro'); di(estadosMal, 'Estados desconocidos, que se quitan'); di(ivaRaro, 'IVA distinto de 0, 10 o 21'); di(tiposMal, 'Trabajos de un tipo desconocido'); di([...uds], 'Unidades desconocidas en partes');
    di(fotosRep, 'Fotos con el identificador repetido, en los partes'); di(ajustesMal, 'Ajustes que no valen y no se importan');
    if (lineasRep) avisos.push(`${lineasRep === 1 ? '1 partida tenía' : lineasRep + ' partidas tenían'} el identificador repetido: se le pone otro.`);
}
// La numeración sigue por el más alto: ni se repite lo que trae la copia ni lo que ya se usó en este móvil
function seguirNumeracion(j, aqui) {
    const a = j.ajustes, n = Number.isInteger(a.nPresu) && a.nPresu > 0 ? a.nPresu : 1;
    if (!(Number(a.usadoPresu) >= 0) || a.usadoPresu == null) a.usadoPresu = n - 1;
    a.usadoPresu = Math.max(ultimoPresuUsado(j), ultimoPresuUsado(aqui)); a.nPresu = Math.max(n, a.usadoPresu + 1);
    const x = a.contParte || {}, z = aqui.ajustes.contParte || {};
    if (z.y > (x.y || 0) || z.y === x.y && z.n > x.n) a.contParte = { y: z.y, n: z.n };
}
window.importarDatos = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    if (file.size > MAX_COPIA_MB * 1048576) { event.target.value = ''; return alert(`Ese archivo pasa de ${MAX_COPIA_MB} MB: no parece una copia de PresuPro. No se ha cambiado nada.`); }
    let json; try { json = JSON.parse(await file.text()); } catch (e) { json = null; }
    event.target.value = '';
    if (!copiaValida(json)) return alert('Ese archivo no es una copia de PresuPro o está dañado. No se ha cambiado nada.');
    const traidas = json._medios || {}, nuevos = soloImagenes(traidas), nN = Object.keys(nuevos).length; delete json._medios; limpiarCopia(json);
    const { graves, avisos, faltan } = revisarCopia(json, nuevos, Object.keys(traidas).length - nN);
    if (graves.length) return alert('Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.\n\n• ' + graves.slice(0, 5).join('\n• '));
    if (!(await apartarDanado())) return alert('Los datos dañados siguen en el móvil y no hay sitio para apartarlos. Libera espacio y vuelve a importar. No se ha cambiado nada.');
    const actuales = await leerMedios();
    if (!actuales) return alert('No se han podido leer las fotos y firmas de este móvil, y sin ellas no puedo guardarte antes una copia. No se ha cambiado nada.\n\nCierra la aplicación del todo, ábrela y prueba otra vez.');
    const nA = Object.keys(actuales).length, medicion = leerBorrador();
    const vacia = (d) => { const x = JSON.parse(JSON.stringify(d)); delete x.ajustes.ultimaCopia; delete x.ajustes.consumos34; return JSON.stringify(x); };
    const hay = nA > 0 || vacia(db) !== vacia(leerDatos('')); // clientes, empresa, logo, precios, agenda…
    if (!confirm(`Copia: ${contarDatos(json, nN)}.\n\nSustituye a lo que tienes ahora: ${contarDatos(db, nA)}.${avisos.length ? '\n\n⚠ ' + avisos.join('\n⚠ ') : ''}${medicion && medicion.obra.lineas.length ? `\n\nLa medición sin terminar «${medicion.obra.nombre}» se borrará.` : ''}${hay ? '\n\nAntes se descargará una copia de lo actual.' : ''}\n\n¿Importar?`)) return;
    if (hay) {
        const previa = `PRESUPRO_ANTES_DE_IMPORTAR_${hoyISO()}.json`;
        descargarBlob(blobCopia(actuales), previa);
        await new Promise(r => setTimeout(r, 1000));
        if (!confirm(`Se ha descargado la copia de lo que tenías: ${previa}. Comprueba que está guardada.\n\n¿Sustituir ahora los datos?`)) return alert('No se ha cambiado nada.');
    }
    const antes = textoGuardado();
    if (antes !== ultimoTexto) { recogerOtraVentana(); return alert('Mientras tanto se ha guardado algo en otra ventana. No se ha cambiado nada: vuelve a importar.'); }
    json.ajustes = Object.assign({}, AJUSTES_DEFECTO, json.ajustes || {}); if (!json.agenda) json.agenda = {}; if (!json.materiales) json.materiales = []; if (!json.sistemas) json.sistemas = [];
    seguirNumeracion(json, db);
    const descartadas = Object.keys(traidas).length - nN;
    if (faltan || descartadas) { // la copia no trae todo: queda avisado en la aplicación y no cuenta como copia hecha
        json.ajustes.ultimaCopia = null;
        json.ajustes.copiaIncompleta = { f: hoyISO(), t: [faltan && `${faltan === 1 ? 'Falta 1 foto o firma' : `Faltan ${faltan} fotos o firmas`}.`, descartadas && `${descartadas === 1 ? '1 imagen estaba dañada' : descartadas + ' imágenes estaban dañadas'}.`].filter(Boolean).join(' ') };
    }
    const id = 'i' + Date.now() + Math.floor(Math.random() * 1000); json.ajustes.importId = id;
    const r = await empezarImportacion({ id, viejo: antes, marca: leerImportado(), datos: JSON.stringify(json), medios: nuevos, viejas: Object.keys(actuales), resumen: contarDatos(json, nN) });
    if (r === 'pendiente') { alert('La importación está PENDIENTE DE TERMINAR. Puede haber mezclados datos nuevos con fotos de antes, así que no se puede usar la aplicación hasta acabarla.\n\nNo se ha perdido nada. Al aceptar se vuelve a intentar.'); return recargarVentana(); }
    if (r !== 'hecha') return alert('No se ha podido importar: puede que no quede espacio en el móvil. Sigues con los datos que tenías.');
    recargarVentana();
};

// Datos y fotos están en dos almacenes del móvil y no se pueden cambiar de un solo golpe. Por eso primero se apunta la importación
// entera en un sitio aparte y luego se aplica. Si la aplicación se cierra a mitad, al abrirla se termina antes de enseñar nada
const CLAVE_IMPORTANDO = 'presupro_importando';
async function empezarImportacion(rec) {
    try { localStorage.setItem(CLAVE_IMPORTANDO, Date.now() + '|' + rec.id); await medios.set(CLAVE_IMPORTACION, rec); }
    catch (e) { await medios.del(CLAVE_IMPORTACION); quitarSuelto(CLAVE_IMPORTANDO); return 'anulada'; }
    return aplicarImportacion(rec);
}
const quitarSuelto = (k) => { try { localStorage.removeItem(k); } catch (e) { } };
const olvidarImportacion = async () => { quitarSuelto(CLAVE_IMPORTANDO); await medios.del(CLAVE_IMPORTACION); };
const ponerMarca = (m) => { try { if (m) localStorage.setItem(CLAVE_IMPORTADO, m); else localStorage.removeItem(CLAVE_IMPORTADO); } catch (e) { } };
// Nada de lo que estaba a medias pasa a los datos nuevos. La marca de «importando» se quita la última
const limpiarAMedias = () => [CLAVE_BORRADOR, CLAVE_MEDIDOR, CLAVE_IMPORTANDO].forEach(quitarSuelto);
async function aplicarImportacion(rec) {
    const marca = 'marca' in rec ? rec.marca : importadoAlAbrir; // los de la versión 45 no la llevan: vale la que había al abrir
    const hay = textoGuardado(); let puesta = false;
    try { puesta = JSON.parse(hay).ajustes.importId === rec.id; } catch (e) { }
    if (!puesta) {
        if (hay !== rec.viejo) { await olvidarImportacion(); return 'anulada'; } // se ha guardado otra cosa después: manda lo guardado
        try { localStorage.setItem(CLAVE_IMPORTADO, rec.id); localStorage.setItem('presupro_v3', rec.datos); }
        catch (e) { ponerMarca(marca); await olvidarImportacion(); return 'anulada'; }
    }
    try { await medios.cambiar(rec.viejas, rec.medios); } // fuera las de antes, dentro las de la copia y borrado el apunte: todo o nada
    catch (e) {
        if (textoGuardado() !== rec.datos) return 'pendiente';
        try { if (rec.viejo) localStorage.setItem('presupro_v3', rec.viejo); else localStorage.removeItem('presupro_v3'); } catch (e2) { return 'pendiente'; }
        ponerMarca(marca); // la ventana vuelve a ser la buena y puede guardar
        await olvidarImportacion(); return 'anulada'; // se vuelve a lo de antes, que sigue entero
    }
    limpiarAMedias();
    try { localStorage.setItem(CLAVE_RESUMEN_IMPORT, rec.resumen); } catch (e) { }
    return 'hecha';
}
// Al abrir: si había una importación a medias, se termina. Devuelve true si hay que esperar (se recarga o se queda el aviso)
window.terminarImportacion = async () => {
    if (!leerSuelto(CLAVE_IMPORTANDO)) return false;
    let tapa = document.getElementById('tapa-import');
    if (!tapa) { tapa = document.createElement('div'); tapa.id = 'tapa-import'; tapa.className = 'tapa-import'; document.body.appendChild(tapa); }
    tapa.innerHTML = '<p><b>Terminando de importar tu copia…</b></p>';
    const tope = (p) => Promise.race([p, new Promise((ok, no) => setTimeout(() => no(new Error('tarda')), 60000))]);
    let r = 'pendiente';
    try { const rec = await tope(medios.leer(CLAVE_IMPORTACION)); if (rec) r = await tope(aplicarImportacion(rec)); else {
            // Sin apunte: o se terminó y se cerró justo antes de limpiar, o no llegó a empezar
            const [t, id] = String(leerSuelto(CLAVE_IMPORTANDO) || '').split('|'), puesta = String(db.ajustes.importId || '');
            if (puesta && (id ? puesta === id : Math.abs(Number(puesta.slice(1, 14)) - Number(t)) < 600000)) { limpiarAMedias(); recargarVentana(); return true; }
            if (Date.now() - Number(t) > 600000) quitarSuelto(CLAVE_IMPORTANDO); // reciente: puede estar apuntándola otra ventana
            tapa.remove(); return false;
        } } catch (e) { medios._db = null; }
    if (r === 'pendiente') { tapa.innerHTML = '<p><b>La importación está pendiente de terminar.</b></p><p>Hasta que acabe no se puede usar la aplicación, porque podrían verse datos nuevos con fotos de antes. No se ha perdido nada: la copia está apuntada en el móvil. Libera espacio, cierra la aplicación y ábrela otra vez.</p><button class="btn btn-primary" onclick="terminarImportacion()">Reintentar</button>'; return true; }
    if (r === 'anulada') alert('La importación que estaba a medias no ha entrado. Siguen los datos guardados en el móvil, enteros. Si la necesitas, importa la copia otra vez.');
    recargarVentana(); return true;
};

// ==========================================
// 12. ARRANQUE
// ==========================================
window.onload = async () => {
    if (await terminarImportacion()) return;
    renderInicio();
    if (datosDanados) setTimeout(async () => { const bien = await apartarDanado(); alert('Los datos guardados en este móvil están dañados y no se han podido abrir.\n\n' + (bien ? 'No se han borrado: están apartados. Para recuperar tu trabajo, importa tu última copia en Mi empresa > Importar.' : 'No se han borrado: siguen en su sitio, pero no queda espacio para apartarlos. Hasta que lo haya, aquí no se guarda nada. Libera espacio, cierra la aplicación y ábrela otra vez.')); }, 300);
    try { registrarAbrir(); } catch (e) { }
    if (typeof iniciarFirma === 'function') iniciarFirma();
    // Pide al navegador que no borre los datos automáticamente
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
    if ('serviceWorker' in navigator) {
        // Si se publica una versión nueva, la app se recarga sola una vez para usarla
        let recargando = !navigator.serviceWorker.controller; // primera visita: no hace falta recargar
        // Nunca se recarga en mitad de una medición, un parte o la calculadora: se espera a la próxima vez que se abra
        navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recargando && !trabajando() && !escribiendo()) { recargando = true; location.reload(); } });
        navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => { });
    }
};
