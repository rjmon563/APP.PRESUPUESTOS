// PresuPro · Medidor: apuntar medidas a pie de obra, con metro o con láser, y pasarlas al presupuesto
// Se guarda en el móvil según se escribe: si se cierra la app, la medición sigue ahí.
'use strict';

const CLAVE_MEDIDOR = 'presupro_medidor';
// fila: {id, k, est, a, b, ts} · k: 'm2' paredes, 'techo' o 'ml' · ts: tramos seguidos que suman a · hueco: {…, de: id de la pared}
let medidor = { uni: 'm', modo: 'm2', filas: [], tramos: [] };
visto[CLAVE_MEDIDOR] = leerSuelto(CLAVE_MEDIDOR);
try { const g = JSON.parse(visto[CLAVE_MEDIDOR]); if (g && Array.isArray(g.filas)) medidor = g; } catch (e) { }
if (!Array.isArray(medidor.tramos)) medidor.tramos = [];
medidor.filas.forEach(f => { if (!f.k) f.k = medidor.modo; });
let medidorDesde = 'inicio', colaMedidor = null;
function guardarMedidor() {
    if (anticuada()) return marcarGuardado('medidor', false, true);
    ensenarAvisosMedidor();
    const hay = leerSuelto(CLAVE_MEDIDOR);
    if (hay && hay !== visto[CLAVE_MEDIDOR]) { const t = juntarMedidor(hay); if (t) alert(t); }
    const txt = JSON.stringify(medidor);
    try { localStorage.setItem(CLAVE_MEDIDOR, txt); visto[CLAVE_MEDIDOR] = txt; return marcarGuardado('medidor', true); }
    catch (e) { return marcarGuardado('medidor', false); }
}
// Dos ventanas midiendo a la vez: entran las medidas nuevas de la otra y salen las que allí se han borrado o pasado al presupuesto.
// Las apuntadas aquí se quedan. Devuelve qué ha cambiado, para decirlo
function juntarMedidor(txt) {
    const filasDe = (t) => { try { const g = JSON.parse(t); return g && Array.isArray(g.filas) ? g.filas : []; } catch (e) { return []; } };
    const base = new Set(filasDe(visto[CLAVE_MEDIDOR]).map(f => f.id)), otras = filasDe(txt), alli = new Set(otras.map(f => f.id)), aqui = new Set(medidor.filas.map(f => f.id));
    const objDe = (t) => { try { return JSON.parse(t) || {}; } catch (e) { return {}; } }, b0 = objDe(visto[CLAVE_MEDIDOR]), o = objDe(txt), notas = [];
    const nuevas = otras.filter(f => !aqui.has(f.id) && !base.has(f.id)), fuera = medidor.filas.filter(f => base.has(f.id) && !alli.has(f.id));
    visto[CLAVE_MEDIDOR] = txt;
    // Tramos, pestaña y unidad: si aquí no hay nada empezado, se toma lo de allí; si lo hay, se queda lo de aquí y se dice qué había allí
    const js = JSON.stringify, tO = Array.isArray(o.tramos) ? o.tramos.filter(x => x > 0) : [], cambia = (k) => o[k] && o[k] !== (b0[k] || (k === 'uni' ? 'm' : 'm2')) && o[k] !== medidor[k];
    const tramosAlli = js(tO) !== js(b0.tramos || []) && js(tO) !== js(medidor.tramos), libre = js(medidor.tramos) === js(b0.tramos || []) && !elM('a').value.trim() && !elM('b').value.trim();
    if (libre) {
        if (tramosAlli) { medidor.tramos = tO; notas.push(tO.length ? `Los tramos sin añadir de allí (${tO.map(fNum).join(' + ')}) pasan aquí.` : 'Los tramos sin añadir ya se han usado allí.'); }
        if (['m2', 'techo', 'ml'].includes(o.modo) && cambia('modo')) { medidor.modo = o.modo; notas.push('Aquí se abre la misma pestaña que allí.'); }
        if (['m', 'cm'].includes(o.uni) && cambia('uni')) { medidor.uni = o.uni; notas.push(`La unidad pasa a ${o.uni === 'cm' ? 'centímetros' : 'metros'}, como allí.`); }
    } else {
        if (tramosAlli && tO.length) notas.push(`Allí había tramos sin añadir: ${tO.map(fNum).join(' + ')}. Aquí se quedan los tuyos: apúntalos si los necesitas.`);
        if (cambia('uni') || (o.uni && o.uni !== medidor.uni && (notas.length || nuevas.length))) notas.push(`Ojo: allí se mide en ${o.uni === 'cm' ? 'centímetros' : 'metros'} y aquí en ${medidor.uni === 'cm' ? 'centímetros' : 'metros'}.`);
        if (cambia('modo')) notas.push('Allí está abierta otra pestaña; aquí sigues en la tuya.');
    }
    const resto = notas.length ? ' ' + notas.join(' ') : '';
    if (!nuevas.length && !fuera.length) return resto && 'Se está midiendo también en otra ventana.' + resto;
    medidor.filas = medidor.filas.filter(f => !fuera.includes(f)).concat(nuevas.map(f => Object.assign({ k: 'm2' }, f)));
    medidor.filas = medidor.filas.filter(f => !f.de || medidor.filas.some(x => x.id === f.de));
    const n = (v, a, b) => v.length === 1 ? a : v.length + ' ' + b;
    return `Se está midiendo también en otra ventana. ${[nuevas.length && `De allí ${n(nuevas, 'entra 1 medida', 'medidas entran')}`, fuera.length && `${n(fuera, 'sale 1 medida', 'medidas salen')} porque allí se ${fuera.length === 1 ? 'ha' : 'han'} borrado o pasado al presupuesto`].filter(Boolean).join(' y ')}. Las de aquí siguen todas: revísalas.` + resto;
}
let avisosMedidor = []; // lo que ha cambiado en la otra ventana sin que se viera aquí: se enseña al abrir el medidor o antes de guardar encima
window.recogerMedidor = () => {
    const txt = leerSuelto(CLAVE_MEDIDOR); if (!txt || txt === visto[CLAVE_MEDIDOR]) return;
    const t = juntarMedidor(txt); if (!t) return;
    const aLaVista = seVe('pantalla-medidor') && !document.hidden;
    if (!aLaVista && !avisosMedidor.includes(t)) avisosMedidor.push(t);
    if (seVe('pantalla-medidor')) { renderMedidor(); avisoMedidor(t); }
};
function ensenarAvisosMedidor() {
    if (!avisosMedidor.length || document.hidden) return;
    const t = avisosMedidor.join('\n\n'); avisosMedidor = []; alert(t);
}
document.addEventListener('visibilitychange', () => { if (document.hidden || anticuada()) return; recogerMedidor(); if (seVe('pantalla-medidor')) ensenarAvisosMedidor(); });
const elM = (k) => document.getElementById('med-' + k);

// Vale 3,45 · 3.456 · «3.456 m»: el láser y el teclado del móvil no escriben igual. Se redondea al centímetro.
function leerMedida(t) {
    const n = parseFloat(String(t || '').replace(/[^\d.,]/g, '').replace(',', '.'));
    return n > 0 ? redondear(medidor.uni === 'cm' ? n / 100 : n) : 0;
}
// Con el botón + del campo o escribiendo «1,20+3+0,50»
const leerTramos = (t) => String(t || '').split('+').map(leerMedida).filter(n => n > 0);
const sumaTramos = (l) => redondear(l.reduce((x, y) => x + y, 0));
const esM2 = () => medidor.modo !== 'ml', esTecho = () => medidor.modo === 'techo';
// Paredes, techo y metros lineales conviven: se ve y se pasa al presupuesto lo de la pestaña elegida
const paredes = () => medidor.filas.filter(f => !f.de && f.k === medidor.modo);
const huecosDe = (ids) => medidor.filas.filter(f => f.de && ids.includes(f.de));

// Una línea de presupuesto por estancia y alto: los largos se suman
function gruposMedidor() {
    const mapa = new Map();
    paredes().forEach(f => {
        const k = f.est.toUpperCase() + '|' + (esM2() ? f.b : ''), g = mapa.get(k) || { est: f.est, b: esM2() ? f.b : null, largos: [], ids: [] };
        g.largos.push(...(f.ts || [f.a])); g.ids.push(f.id); mapa.set(k, g);
    });
    return [...mapa.values()].map(g => {
        g.largo = redondear(g.largos.reduce((x, y) => x + y, 0));
        g.huecos = huecosDe(g.ids).map(h => redondear(h.a * h.b));
        g.huecosMed = huecosDe(g.ids).map(h => ({ a: h.a, t: h.b >= 1.9 ? 'p' : 'v' })); // alto de puerta o de ventana
        g.bruto = g.b ? redondear(g.largo * g.b) : g.largo;
        g.total = redondear(g.bruto - g.huecos.reduce((x, y) => x + y, 0));
        return g;
    });
}
window.gruposMedidor = gruposMedidor;

window.abrirMedidor = (desde) => { medidorDesde = desde; irAPantalla('medidor'); renderMedidor(); ensenarAvisosMedidor(); };
window.volverDeMedidor = () => { if (medidorDesde === 'trabajo') { irAPantalla('trabajo'); renderMedidas(); } else irAPantalla('inicio'); };

function renderMedidor() {
    const m2 = esM2(), seg = (t, k, ops) => `<div class="seg" role="group" aria-label="${t}">${ops.map(([v, n]) => `<button class="${medidor[k] === v ? 'on' : ''}" aria-pressed="${medidor[k] === v}" onclick="opcionMedidor('${k}','${v}')">${n}</button>`).join('')}</div>`;
    elM('opciones').innerHTML = seg('Qué mides', 'modo', [['m2', 'Paredes'], ['techo', 'Techo'], ['ml', 'Solo ml']]) + seg('Unidad', 'uni', [['m', 'Metros'], ['cm', 'Centímetros']]);
    elM('lab-a').textContent = 'Largo (' + medidor.uni + ')'; elM('lab-b').textContent = (esTecho() ? 'Ancho' : 'Alto') + ' (' + medidor.uni + ')';
    elM('anadir').textContent = esTecho() ? 'Añadir techo' : m2 ? 'Añadir pared' : 'Añadir medida';
    renderTramos();
    elM('caja-b').classList.toggle('hidden', !m2);
    elM('hueco').classList.toggle('hidden', medidor.modo !== 'm2' || !paredes().length);
    renderListaMedidor();
}
// Tramos que se van sumando antes de poner el alto: 1,20 + 3,00 + 0,50 = 4,70
function renderTramos() {
    const t = medidor.tramos;
    elM('tramos').innerHTML = !t.length ? '' : t.map((n, i) => `<button type="button" class="tramo" aria-label="Quitar ${fNum(n)}" onclick="quitarTramo(${i})">${fNum(n)}${ICON.close}</button>`).join('<span>+</span>') + `<b>= ${fNum(sumaTramos(t))} m</b>`;
}
window.sumarTramo = () => {
    const n = leerTramos(elM('a').value); elM('a').focus();
    if (!n.length) return avisoMedidor('Escribe el tramo y pulsa +.');
    medidor.tramos.push(...n); elM('a').value = ''; avisoMedidor(''); guardarMedidor(); renderTramos();
};
window.quitarTramo = (i) => { medidor.tramos.splice(i, 1); guardarMedidor(); renderTramos(); };

function renderListaMedidor() {
    const m2 = esM2(), u = m2 ? 'm²' : 'ml', gr = gruposMedidor(), total = redondear(gr.reduce((a, g) => a + g.total, 0));
    const fila = (f) => `<div class="med-fila ${f.de ? 'es-hueco' : ''}"><span>${f.de ? 'Hueco ' : ''}${f.ts ? `<small>${f.ts.map(fNum).join(' + ')} =</small> ` : ''}${fNum(f.a)}${m2 ? ' × ' + fNum(f.b) : ''}</span><b>${f.de ? '− ' : ''}${fNum(m2 ? f.a * f.b : f.a)} ${u}</b><button class="mini del" aria-label="Borrar ${fNum(f.a)}" onclick="borrarMedida(${f.id})">${ICON.close}</button></div>`;
    const ests = [...new Set(paredes().map(f => f.est.toUpperCase()))];
    elM('lista').innerHTML = ests.map(e => {
        const suyas = paredes().filter(f => f.est.toUpperCase() === e), t = redondear(gr.filter(g => g.est.toUpperCase() === e).reduce((a, g) => a + g.total, 0));
        return `<div class="group med-est"><h3>${esc(suyas[0].est || 'Sin estancia')}<span>${fNum(t)} ${u}</span></h3>${suyas.map(f => fila(f) + huecosDe([f.id]).map(fila).join('')).join('')}</div>`;
    }).join('');
    const n = paredes().length;
    elM('total').innerHTML = !n ? '' : `<div class="total-card"><div class="ruler thin" aria-hidden="true"></div>
        <div class="kv"><span>${n === 1 ? '1 medida' : n + ' medidas'}</span><span>${medidor.modo === 'm2' ? 'una cara' : ''}</span></div><p class="med-total">${fNum(total)} ${u}</p></div>`;
    elM('acciones').innerHTML = !n ? '' : (medidorDesde === 'trabajo' ? htmlPasar() : '<button class="btn btn-primary" onclick="nuevoPresupuesto(true)">Hacer un presupuesto con esto</button><p class="small">Si la obra ya está empezada, ábrela y entra aquí desde ella. La medición se queda guardada.</p>') +
        '<button class="btn btn-light" onclick="enviarMedicion()">Enviar la medición por WhatsApp</button><button class="btn-link-danger" onclick="vaciarMedidor()">Borrar estas medidas</button>';
}
function htmlPasar() {
    const m = obraEnCurso.modo || {}, hayHuecos = huecosDe(paredes().map(f => f.id)).length > 0, enc = m.alcance === 'encintado';
    const tipos = esTecho() ? ['techos'] : esM2() ? ['tabiques', 'trasdosados', 'camaras', 'tabicas'].filter(t => !hayHuecos || CONFIG_MEDIDAS[t].huecos) : ['tabiques', 'trasdosados', 'cajones', 'cantoneras', 'camaras', 'tabicas'];
    const modo = [enc ? 'solo encintado' : m.alcance === 'montaje' ? 'solo montaje' : 'montaje y encintado', enc ? m.acabado : '', m.soloMO ? 'sin material' : 'con material'].filter(Boolean).join(' · ');
    return `<p class="sub">Pasar al presupuesto como</p><div class="tiles">${tipos.map(t => `<button class="tile" onclick="pasarMedicion('${t}')"><span class="ico">${dibujo(t)}</span>${CONFIG_MEDIDAS[t].n}</button>`).join('')}</div>
        <p class="small">Va como: ${esc(modo)}. Se cambia en la pantalla de la obra.${hayHuecos ? ' Tabica no sale porque no descuenta huecos.' : ''}</p>`;
}

const avisoMedidor = (t) => { elM('aviso').textContent = t; };
window.opcionMedidor = (k, v) => {
    if (medidor[k] === v) return;
    if (medidor.tramos.length && k === 'modo') medidor.tramos = [];
    medidor[k] = v; elM('a').value = ''; elM('b').value = ''; avisoMedidor('');
    guardarMedidor(); renderMedidor();
};
window.anadirMedida = (hueco) => {
    if (hueco && medidor.tramos.length) return avisoMedidor('Tienes tramos sin añadir. Añade primero esa pared.');
    const ts = medidor.tramos.concat(leerTramos(elM('a').value)), a = sumaTramos(ts), b = esM2() ? leerMedida(elM('b').value) : null;
    if (!a) { avisoMedidor('Escribe el largo.'); elM('a').focus(); return; }
    if (esM2() && !b) { if (elM('b').value.trim()) avisoMedidor(esTecho() ? 'Revisa el ancho.' : 'Revisa el alto.'); else avisoMedidor(esTecho() ? 'Falta el ancho.' : 'Falta el alto.'); elM('b').focus(); return; }
    const pared = paredes().slice(-1)[0];
    if (hueco) {
        const libre = pared.a * pared.b - huecosDe([pared.id]).reduce((x, h) => x + h.a * h.b, 0);
        if (a * b >= libre) return avisoMedidor(`El hueco no cabe en la última pared (${fNum(pared.a)} × ${fNum(pared.b)}).`);
    }
    const f = { id: Date.now(), k: medidor.modo, est: hueco ? pared.est : elM('est').value.trim(), a, b };
    while (medidor.filas.some(x => x.id === f.id)) f.id++;
    if (hueco) f.de = pared.id; else if (ts.length > 1) f.ts = ts;
    medidor.tramos = [];
    medidor.filas.push(f); guardarMedidor();
    avisoMedidor(medidor.uni === 'm' && Math.max(...ts, b || 0) >= 50 ? `Has apuntado ${fNum(Math.max(...ts, b || 0))} metros. Si eran centímetros, bórrala y cambia la unidad.` : '');
    elM('a').value = ''; if (esTecho()) elM('b').value = ''; // cada techo tiene su ancho; el alto de las paredes se mantiene
    if (hueco) elM('b').value = String(medidor.uni === 'cm' ? redondear(pared.b * 100) : pared.b).replace('.', ','); // vuelve el alto de la pared
    renderMedidor(); elM('a').focus();
};
window.borrarMedida = (id) => {
    medidor.filas = medidor.filas.filter(f => f.id !== id && f.de !== id); // con la pared se van sus huecos
    guardarMedidor(); renderMedidor();
};
window.vaciarMedidor = () => {
    if (!confirm('¿Borrar estas medidas?')) return;
    medidor.filas = medidor.filas.filter(f => f.k !== medidor.modo); medidor.tramos = []; guardarMedidor(); avisoMedidor(''); elM('est').value = ''; elM('a').value = ''; elM('b').value = ''; renderMedidor();
};

// Va todo lo medido: paredes, techos y metros lineales, cada cosa con su total
window.textoMedicion = () => {
    const out = ['*Medición* ' + fechaES(hoyISO())], antes = medidor.modo;
    [['m2', 'PAREDES (una cara)'], ['techo', 'TECHOS'], ['ml', 'METROS LINEALES']].forEach(([k, titulo]) => {
        medidor.modo = k; const u = esM2() ? 'm²' : 'ml'; if (!paredes().length) return;
        out.push('', '*' + titulo + '*');
        [...new Set(paredes().map(f => f.est.toUpperCase()))].forEach(e => {
            if (e) out.push(e);
            paredes().filter(f => f.est.toUpperCase() === e).forEach(f => {
                out.push('- ' + (f.ts ? (esM2() ? '(' : '') + f.ts.map(fNum).join(' + ') + (esM2() ? ')' : ' = ' + fNum(f.a)) : fNum(f.a)) + (esM2() ? ' × ' + fNum(f.b) + ' = ' + fNum(f.a * f.b) : '') + ' ' + u);
                huecosDe([f.id]).forEach(h => out.push('  hueco ' + fNum(h.a) + ' × ' + fNum(h.b) + ' = −' + fNum(h.a * h.b) + ' ' + u));
            });
        });
        out.push('*Total: ' + fNum(redondear(gruposMedidor().reduce((a, g) => a + g.total, 0))) + ' ' + u + '*');
    });
    medidor.modo = antes;
    return out.join('\n');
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
    if (g.huecosMed && g.huecosMed.length) calcEstado.huecosMed = g.huecosMed;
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
