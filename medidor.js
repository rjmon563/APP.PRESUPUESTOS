// PresuPro · Medidor: apuntar medidas a pie de obra, con metro o con láser, y pasarlas al presupuesto
// Se guarda en el móvil según se escribe: si se cierra la app, la medición sigue ahí.
'use strict';

const CLAVE_MEDIDOR = 'presupro_medidor';
let medidor = { uni: 'm', modo: 'm2', filas: [] }; // fila: {id, est, a, b} · hueco: {id, est, a, b, de: id de la pared}
try { const g = JSON.parse(localStorage.getItem(CLAVE_MEDIDOR)); if (g && Array.isArray(g.filas)) medidor = g; } catch (e) { }
let medidorDesde = 'inicio', colaMedidor = null;
const guardarMedidor = () => { try { localStorage.setItem(CLAVE_MEDIDOR, JSON.stringify(medidor)); } catch (e) { } };
const elM = (k) => document.getElementById('med-' + k);

// Vale 3,45 · 3.456 · «3.456 m»: el láser y el teclado del móvil no escriben igual. Se redondea al centímetro.
function leerMedida(t) {
    const n = parseFloat(String(t || '').replace(/[^\d.,]/g, '').replace(',', '.'));
    return n > 0 ? redondear(medidor.uni === 'cm' ? n / 100 : n) : 0;
}
const esM2 = () => medidor.modo === 'm2';
const paredes = () => medidor.filas.filter(f => !f.de);
const huecosDe = (ids) => medidor.filas.filter(f => f.de && ids.includes(f.de));

// Una línea de presupuesto por estancia y alto: los largos se suman
function gruposMedidor() {
    const mapa = new Map();
    paredes().forEach(f => {
        const k = f.est.toUpperCase() + '|' + (esM2() ? f.b : ''), g = mapa.get(k) || { est: f.est, b: esM2() ? f.b : null, largos: [], ids: [] };
        g.largos.push(f.a); g.ids.push(f.id); mapa.set(k, g);
    });
    return [...mapa.values()].map(g => {
        g.largo = redondear(g.largos.reduce((x, y) => x + y, 0));
        g.huecos = huecosDe(g.ids).map(h => redondear(h.a * h.b));
        g.bruto = g.b ? redondear(g.largo * g.b) : g.largo;
        g.total = redondear(g.bruto - g.huecos.reduce((x, y) => x + y, 0));
        return g;
    });
}
window.gruposMedidor = gruposMedidor;

window.abrirMedidor = (desde) => { medidorDesde = desde; irAPantalla('medidor'); renderMedidor(); };
window.volverDeMedidor = () => { if (medidorDesde === 'trabajo') { irAPantalla('trabajo'); renderMedidas(); } else irAPantalla('inicio'); };

function renderMedidor() {
    const m2 = esM2(), seg = (t, k, ops) => `<div class="seg" role="group" aria-label="${t}">${ops.map(([v, n]) => `<button class="${medidor[k] === v ? 'on' : ''}" aria-pressed="${medidor[k] === v}" onclick="opcionMedidor('${k}','${v}')">${n}</button>`).join('')}</div>`;
    elM('opciones').innerHTML = seg('Qué mides', 'modo', [['m2', 'm² (largo × alto)'], ['ml', 'ml (solo largo)']]) + seg('Unidad', 'uni', [['m', 'Metros'], ['cm', 'Centímetros']]);
    elM('lab-a').textContent = 'Largo (' + medidor.uni + ')'; elM('lab-b').textContent = 'Alto o ancho (' + medidor.uni + ')';
    elM('caja-b').classList.toggle('hidden', !m2);
    elM('hueco').classList.toggle('hidden', !m2 || !paredes().length);
    renderListaMedidor();
}
function renderListaMedidor() {
    const m2 = esM2(), u = m2 ? 'm²' : 'ml', gr = gruposMedidor(), total = redondear(gr.reduce((a, g) => a + g.total, 0));
    const fila = (f) => `<div class="med-fila ${f.de ? 'es-hueco' : ''}"><span>${f.de ? 'Hueco ' : ''}${fNum(f.a)}${m2 ? ' × ' + fNum(f.b) : ''}</span><b>${f.de ? '− ' : ''}${fNum(m2 ? f.a * f.b : f.a)} ${u}</b><button class="mini del" aria-label="Borrar ${fNum(f.a)}" onclick="borrarMedida(${f.id})">${ICON.close}</button></div>`;
    const ests = [...new Set(paredes().map(f => f.est.toUpperCase()))];
    elM('lista').innerHTML = ests.map(e => {
        const suyas = paredes().filter(f => f.est.toUpperCase() === e), t = redondear(gr.filter(g => g.est.toUpperCase() === e).reduce((a, g) => a + g.total, 0));
        return `<div class="group med-est"><h3>${esc(suyas[0].est || 'Sin estancia')}<span>${fNum(t)} ${u}</span></h3>${suyas.map(f => fila(f) + huecosDe([f.id]).map(fila).join('')).join('')}</div>`;
    }).join('');
    const n = paredes().length;
    elM('total').innerHTML = !n ? '' : `<div class="total-card"><div class="ruler thin" aria-hidden="true"></div>
        <div class="kv"><span>${n === 1 ? '1 medida' : n + ' medidas'}</span><span>${m2 ? 'una cara' : ''}</span></div><p class="med-total">${fNum(total)} ${u}</p></div>`;
    elM('acciones').innerHTML = !n ? '' : (medidorDesde === 'trabajo' ? htmlPasar() : '<button class="btn btn-primary" onclick="nuevoPresupuesto(true)">Hacer un presupuesto con esto</button><p class="small">Si la obra ya está empezada, ábrela y entra aquí desde ella. La medición se queda guardada.</p>') +
        '<button class="btn btn-light" onclick="enviarMedicion()">Enviar la medición por WhatsApp</button><button class="btn-link-danger" onclick="vaciarMedidor()">Borrar todo y empezar de nuevo</button>';
}
function htmlPasar() {
    const m = obraEnCurso.modo || {}, hayHuecos = medidor.filas.some(f => f.de), enc = m.alcance === 'encintado';
    const tipos = esM2() ? ['techos', 'tabiques', 'trasdosados', 'camaras', 'tabicas'].filter(t => !hayHuecos || CONFIG_MEDIDAS[t].huecos) : ['tabiques', 'trasdosados', 'cajones', 'cantoneras', 'camaras', 'tabicas'];
    const modo = [enc ? 'solo encintado' : m.alcance === 'montaje' ? 'solo montaje' : 'montaje y encintado', enc ? m.acabado : '', m.soloMO ? 'solo mano de obra' : ''].filter(Boolean).join(' · ');
    return `<p class="sub">Pasar al presupuesto como</p><div class="tiles">${tipos.map(t => `<button class="tile" onclick="pasarMedicion('${t}')"><span class="ico">${dibujo(t)}</span>${CONFIG_MEDIDAS[t].n}</button>`).join('')}</div>
        <p class="small">Va como: ${esc(modo)}. Se cambia en la pantalla de la obra.${hayHuecos ? ' Techos y tabicas no salen porque no descuentan huecos.' : ''}</p>`;
}

const avisoMedidor = (t) => { elM('aviso').textContent = t; };
window.opcionMedidor = (k, v) => {
    if (medidor[k] === v) return;
    if (k === 'modo' && medidor.filas.length && !confirm('Hay medidas apuntadas. ¿Borrarlas y empezar otra medición?')) return;
    if (k === 'modo') medidor.filas = [];
    medidor[k] = v; elM('a').value = ''; elM('b').value = ''; avisoMedidor('');
    guardarMedidor(); renderMedidor();
};
window.anadirMedida = (hueco) => {
    const a = leerMedida(elM('a').value), b = esM2() ? leerMedida(elM('b').value) : null;
    if (!a) { avisoMedidor('Escribe el largo.'); elM('a').focus(); return; }
    if (esM2() && !b) { if (elM('b').value.trim()) avisoMedidor('Revisa el alto.'); elM('b').focus(); return; }
    const pared = paredes().slice(-1)[0];
    if (hueco) {
        const libre = pared.a * pared.b - huecosDe([pared.id]).reduce((x, h) => x + h.a * h.b, 0);
        if (a * b >= libre) return avisoMedidor(`El hueco no cabe en la última pared (${fNum(pared.a)} × ${fNum(pared.b)}).`);
    }
    const f = { id: Date.now(), est: hueco ? pared.est : elM('est').value.trim(), a, b };
    while (medidor.filas.some(x => x.id === f.id)) f.id++;
    if (hueco) f.de = pared.id;
    medidor.filas.push(f); guardarMedidor();
    avisoMedidor(medidor.uni === 'm' && Math.max(a, b || 0) >= 50 ? `Has apuntado ${fNum(Math.max(a, b || 0))} metros. Si eran centímetros, bórrala y cambia la unidad.` : '');
    elM('a').value = '';
    if (hueco) elM('b').value = String(medidor.uni === 'cm' ? redondear(pared.b * 100) : pared.b).replace('.', ','); // vuelve el alto de la pared
    renderMedidor(); elM('a').focus();
};
window.borrarMedida = (id) => {
    medidor.filas = medidor.filas.filter(f => f.id !== id && f.de !== id); // con la pared se van sus huecos
    guardarMedidor(); renderMedidor();
};
window.vaciarMedidor = () => {
    if (!confirm('¿Borrar toda la medición?')) return;
    medidor.filas = []; guardarMedidor(); avisoMedidor(''); elM('est').value = ''; elM('a').value = ''; elM('b').value = ''; renderMedidor();
};

window.textoMedicion = () => {
    const u = esM2() ? 'm²' : 'ml', gr = gruposMedidor(), out = ['*Medición* ' + fechaES(hoyISO())];
    [...new Set(paredes().map(f => f.est.toUpperCase()))].forEach(e => {
        out.push('', '*' + (e || 'SIN ESTANCIA') + '*');
        paredes().filter(f => f.est.toUpperCase() === e).forEach(f => {
            out.push('- ' + fNum(f.a) + (esM2() ? ' × ' + fNum(f.b) + ' = ' + fNum(f.a * f.b) : '') + ' ' + u);
            huecosDe([f.id]).forEach(h => out.push('  hueco ' + fNum(h.a) + ' × ' + fNum(h.b) + ' = −' + fNum(h.a * h.b) + ' ' + u));
        });
    });
    return out.concat('', '*Total: ' + fNum(redondear(gr.reduce((a, g) => a + g.total, 0))) + ' ' + u + '*').join('\n');
};
window.enviarMedicion = () => { window.open('https://wa.me/?text=' + encodeURIComponent(textoMedicion()), '_blank'); };

// ---------- Pasar al presupuesto ----------
// Se usa la misma calculadora de siempre, rellenando las medidas: así valen todas sus reglas (caras, huecos, tabicas, precios)
window.pasarMedicion = (tipo) => {
    const grupos = gruposMedidor(); if (!grupos.length) return;
    const pre = { grupos, i: 0, n: 0, precio: 0, zona: grupos[0].est || 'GENERAL' };
    pre.alAbrir = () => { colaMedidor = pre; rellenarGrupo(pre); };
    prepararMedida(tipo, undefined, pre);
};
function meterMedida(lista) {
    calcEstado.historialSuma = []; calcEstado.acumulado = 0;
    lista.forEach((v, i) => { calcEstado.memoria = String(v).replace('.', ','); teclear(i < lista.length - 1 ? '+' : 'OK'); });
}
function rellenarGrupo(c) {
    const g = c.grupos[c.i], pasos = confCalc().pasos;
    meterMedida(g.largos);
    if (pasos === 2 && g.b) {
        meterMedida([g.b]);
        if (calcEstado.modo === 'medida') { if (g.huecos.length) meterMedida(g.huecos); else { calcEstado.memoria = ''; teclear('OK'); } }
    }
    // El precio se escribe una vez: vale para el resto de estancias si van en la misma unidad
    if (calcEstado.modo === 'precio' && c.precio > 0 && c.u === confCalc().u && !calcEstado.precioPorMedidas) { calcEstado.memoria = String(c.precio).replace('.', ','); teclear('OK'); }
}
window.trasGuardarLinea = (l) => {
    const c = colaMedidor; if (!c) return;
    const ids = c.grupos[c.i].ids;
    medidor.filas = medidor.filas.filter(f => !ids.includes(f.id) && !ids.includes(f.de)); guardarMedidor(); // lo ya pasado sale del medidor
    c.precio = l.precio; c.u = l.unidad; c.i++; c.n++;
    if (c.i < c.grupos.length) { c.zona = c.grupos[c.i].est || 'GENERAL'; prepararMedida(l.tipo, c.sis, c); return; }
    colaMedidor = null; irAPantalla('trabajo');
};
window.cancelarColaMedidor = () => { if (!colaMedidor) return; colaMedidor = null; renderMedidor(); };
