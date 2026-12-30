// PresuPro · Dictado: el texto lo escribe el micrófono del teclado del móvil; aquí se lee con reglas fijas, sin IA ni internet
// Enseña la medición que ha entendido y no apunta nada hasta que se confirma. Lo dudoso no se adivina: se dice y no deja añadir
'use strict';

const DIC_N = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29 };
const DIC_D = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 }, DIC_C = { cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400 };
const DIC_TIPO = { tabique: 'm2', trasdosado: 'm2', pared: 'm2', techo: 'techo', cantonera: 'ml' }, DIC_HUECO = ['puerta', 'ventana', 'hueco'];
const DIC_SALAS = { salon: 'SALÓN', comedor: 'COMEDOR', cocina: 'COCINA', bano: 'BAÑO', aseo: 'ASEO', pasillo: 'PASILLO', dormitorio: 'DORMITORIO', habitacion: 'HABITACIÓN', recibidor: 'RECIBIDOR', despacho: 'DESPACHO', lavadero: 'LAVADERO', terraza: 'TERRAZA', garaje: 'GARAJE', trastero: 'TRASTERO' };
const DIC_NADA = ['de', 'del', 'el', 'la', 'los', 'las', 'en', 'menos', 'descontando', 'descontar', 'restando', 'restar', 'quitando', 'quitar'];
const DIC_LARGO = ['largo', 'larga', 'longitud', 'ancho', 'ancha', 'anchura'], DIC_ALTO = ['alto', 'alta', 'altura'];
const singular = (p) => p === 'paredes' ? 'pared' : p.replace(/s$/, '');

// Texto a piezas: {k: 'n' número entero o ya con decimales, 'x' por, '+', ',' separa, 'm', 'cm', 'coma', 'con', 'y', 'medio', 'tipo', 'hueco', 'sala', 'largo', 'alto', '?' lo que no se conoce}
function piezasDictado(texto) {
    const t = texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’´`]/g, "'"), out = [];
    const pal = t.match(/\d+(?:[.,':]\d+)+|\d+|[a-z]+|\+|[×*]|[^\s]/g) || [];
    for (let i = 0; i < pal.length; i++) {
        const p = pal[i], s = singular(p), pon = (k, v) => out.push({ k, v, p });
        if (/^\d/.test(p)) {
            const d = p.match(/^(\d+)[.,':](\d{1,2})$/);
            if (d) pon('n', { n: +(d[1] + '.' + d[2]), dec: true });
            else if (/^0\d{2}$/.test(p)) pon('n', { n: +p / 100, dec: true }); // «070»: cero setenta
            else if (/^\d{1,4}$/.test(p)) pon('n', { n: +p }); else pon('?');
        } else if (p in DIC_C) {
            let n = DIC_C[p]; const q = pal[i + 1];
            if (p !== 'cien' && q in DIC_N && DIC_N[q] > 0) { n += DIC_N[q]; i++; } else if (p !== 'cien' && q in DIC_D) { n += DIC_D[q]; i++; if (pal[i + 1] === 'y' && DIC_N[pal[i + 2]] > 0 && DIC_N[pal[i + 2]] < 10) { n += DIC_N[pal[i + 2]]; i += 2; } }
            pon('n', { n });
        } else if (p in DIC_D) {
            let n = DIC_D[p]; if (pal[i + 1] === 'y' && DIC_N[pal[i + 2]] > 0 && DIC_N[pal[i + 2]] < 10) { n += DIC_N[pal[i + 2]]; i += 2; }
            pon('n', { n });
        } else if (p in DIC_N) pon('n', { n: DIC_N[p] });
        else if (['por', 'x', '×', '*'].includes(p)) pon('x'); else if (p === 'mas' || p === '+') pon('+');
        else if (['m', 'metro', 'metros'].includes(p)) pon('m'); else if (['cm', 'centimetro', 'centimetros'].includes(p)) pon('cm');
        else if (p === 'coma' || p === 'punto') pon('coma'); else if (p === 'con' || p === 'y') pon(p); else if (p === 'medio') pon('medio');
        else if (/^[.,;:]$/.test(p)) pon(',');
        else if (s in DIC_TIPO) pon('tipo', s); else if (DIC_HUECO.includes(s)) pon('hueco', s); else if (p in DIC_SALAS) pon('sala', DIC_SALAS[p]);
        else if (DIC_LARGO.includes(p)) pon('largo'); else if (DIC_ALTO.includes(p)) pon('alto');
        else if (!DIC_NADA.includes(p)) pon('?');
    }
    return out;
}

// Devuelve {filas: [{k, tipo, est, a, b, ts, hs: [{tipo, a, b}]}], mal: [], ojo: []}. Solo vale si no hay nada en «mal»
function leerDictado(texto) {
    const z = piezasDictado(texto), filas = [], mal = [], ojo = [], di = (t) => { if (!mal.includes(t)) mal.push(t); };
    const raras = [...new Set(z.filter(p => p.k === '?').map(p => '«' + p.p + '»'))];
    if (raras.length) { di('No entiendo ' + raras.join(', ') + '. Bórralo o corrígelo.'); return { filas, mal, ojo }; }
    let i = 0, sala = '', que = null, veces = 1;
    const k = (d = 0) => (z[i + d] || {}).k, n = (d = 0) => k(d) === 'n' ? z[i + d].v : null;
    const cuenta = (d = 0) => n(d) && !n(d).dec && (k(d + 1) === 'tipo' || k(d + 1) === 'hueco') && (z[i + d + 1].p !== z[i + d + 1].v || n(d).n === 1); // «dos puertas», «una puerta»
    // Un número: 2,50 · dos cincuenta · dos coma cinco · dos metros cincuenta · dos y medio · setenta centímetros. null si no se entiende
    function numero() {
        if (k() === 'medio') { i++; if (k() !== 'm') return null; i++; return 0.5; }
        const e = n(); if (!e) return null; i++;
        if (k() === 'cm') { i++; return e.dec ? null : e.n / 100; }
        if (e.dec) { if (k() === 'm') i++; return e.n; }
        let coma = false, con = false, m = false;
        if (k() === 'm') { i++; m = true; }
        if (k() === 'y' && k(1) === 'medio') { i += 2; if (k() === 'm') i++; return e.n + 0.5; }
        if (k() === 'coma') { i++; coma = true; if (!n() || n().dec) return null; }
        else if (k() === 'con' && n(1) && !cuenta(1)) { i++; con = true; }
        const d = n();
        if (!d || (!coma && cuenta())) return con ? null : e.n;
        if (d.dec) return null;
        if (d.n === 0 && n(1) && !n(1).dec && n(1).n > 0 && n(1).n < 10 && !cuenta(1)) { const r = e.n + n(1).n / 100; i += 2; fin(); return r; } // dos cero cinco
        if (m && k(1) === 'cm' && d.n > 0 && d.n < 100) { i += 2; return e.n + d.n / 100; }
        if (d.n >= 10 && d.n < 100) { i++; fin(); return e.n + d.n / 100; }
        if (coma && d.n < 10) { i++; fin(); return e.n + d.n / 10; }
        return null;
    }
    const fin = () => { if (k() === 'm') i++; };
    const NUM = 'Hay un número que no entiendo. Prueba así: «dos coma cincuenta».';
    while (i < z.length) {
        const p = z[i];
        if (p.k === ',' || p.k === 'y' || p.k === 'con') { i++; continue; }
        if (p.k === 'sala') { sala = p.v; i++; if (n() && !n().dec && [undefined, ',', 'tipo'].includes(k(1))) { sala += ' ' + n().n; i++; } que = null; continue; }
        if (cuenta()) { veces = n().n; i++; if (veces < 1 || veces > 20) { di('Revisa cuántas hay de «' + z[i].p + '».'); veces = 1; } continue; }
        if (p.k === 'tipo' || p.k === 'hueco') { que = p; i++; if (k() === ',') i++; if (!['n', 'medio', 'largo', 'alto'].includes(k())) { di('Falta la medida de «' + p.p + '».'); } else medir(); continue; }
        if (p.k === 'n' || p.k === 'medio') { if (que) { medir(); continue; } di('Di primero qué es: tabique, trasdosado, pared, techo o cantonera.'); break; }
        di('No entiendo «' + p.p + '» en ese sitio.'); break;
    }
    function medir() {
        const esH = que.k === 'hueco', kk = esH ? 'm2' : DIC_TIPO[que.v], nom = '«' + que.p + '»', cu = veces; veces = 1;
        const ts = []; let b = null, vuelta = false, largo = 0, alto = 0; // largo y alto: 1 dicho antes del «por», 2 después
        const etiquetas = (lado) => { while (k() === 'largo' || k() === 'alto') { if (k() === 'largo') largo = lado; else alto = lado; i++; } };
        const malo = (t) => { di(t); while (i < z.length && !['tipo', 'hueco', 'sala'].includes(k())) i++; };
        etiquetas(1);
        for (;;) { const v = numero(); if (v === null) return malo(NUM); ts.push(v); etiquetas(1); if (k() !== '+') break; i++; }
        if (kk === 'ml') { if (k() === 'x') return malo('La cantonera va por metros lineales: solo el largo.'); }
        else {
            if (k() !== 'x') return malo(k() === 'n' ? NUM : `A ${nom} le falta la segunda medida: di «por» entre las dos.`);
            i++; etiquetas(2); b = numero(); if (b === null) return malo(NUM); etiquetas(2);
            if (k() === '+' || k() === 'x') return malo('En ' + nom + ' hay más medidas de la cuenta.');
            if (kk === 'm2' && largo && largo === alto) return malo('No sé cuál es el largo y cuál el alto en ' + nom + '.');
            vuelta = kk === 'm2' && (alto === 1 || largo === 2);
            if (vuelta) { if (ts.length > 1) return malo('Di primero el largo, con sus tramos, y luego el alto.'); const x = ts[0]; ts[0] = b; b = x; }
        }
        for (let q = 0; q < ts.length; q++) ts[q] = redondear(ts[q]);
        const a = redondear(ts.reduce((x, y) => x + y, 0)); if (b !== null) b = redondear(b);
        if (ts.some(x => !(x > 0)) || (b !== null && !(b > 0))) return malo('En ' + nom + ' hay una medida a cero.');
        const pide = ' Si son centímetros, dilo; si no, prueba «dos coma cincuenta».';
        if (Math.max(...ts) >= 100 || (kk === 'techo' && b >= 100)) return malo(`${fNum(Math.max(a, b || 0))} metros es demasiado para ${nom}.` + pide);
        if (kk === 'm2' && b > 10) return malo(`${fNum(b)} metros de alto es demasiado para ${nom}.` + pide);
        if (esH) {
            const w = filas[filas.length - 1];
            if (!w || w.k !== 'm2') return malo('Di primero la pared y después su ' + que.v + '.');
            for (let q = 0; q < cu; q++) w.hs.push({ tipo: que.v, a, b });
            if (a > w.a || b > w.b || w.hs.reduce((x, h) => x + h.a * h.b, 0) >= w.a * w.b) di(`${nom} no cabe en la pared de ${fNum(w.a)} × ${fNum(w.b)}.`);
            return;
        }
        if (Math.max(a, b || 0) >= 50) ojo.push(`Has dicho ${fNum(Math.max(a, b || 0))} metros. Comprueba que sean metros.`);
        for (let q = 0; q < cu; q++) filas.push({ k: kk, tipo: que.v, est: sala, a, b, ts: ts.length > 1 ? ts.slice() : null, hs: [] });
    }
    if (!filas.length && !mal.length) di('Di qué es y sus medidas. Por ejemplo: «tabique diez por dos cincuenta».');
    if (new Set(filas.filter(f => f.k === 'm2' && f.tipo !== 'pared').map(f => f.tipo)).size > 1) di('Dicta por separado los tabiques y los trasdosados: van al presupuesto en partidas distintas.');
    return { filas, mal, ojo };
}
window.leerDictado = leerDictado;

const elD = (k) => document.getElementById('dic-' + k);
let dictadoVisto = null, dictadoVale = null; // texto de la propuesta que está en pantalla, y sus medidas si se pueden añadir
window.abrirDictado = () => {
    if (medidor.tramos.length) return avisoMedidor('Tienes tramos sin añadir. Añade primero esa medida.');
    avisoMedidor(''); elD('texto').value = ''; document.getElementById('hoja-dictado').classList.remove('hidden'); proponerDictado(); elD('texto').focus();
};
window.cerrarDictado = () => { document.getElementById('hoja-dictado').classList.add('hidden'); elD('texto').blur(); dictadoVisto = dictadoVale = null; };
window.proponerDictado = () => {
    const t = elD('texto').value; dictadoVisto = t; dictadoVale = null; elD('ok').disabled = true; elD('aviso').textContent = '';
    if (!t.trim()) { elD('propuesta').innerHTML = ''; return; }
    const r = leerDictado(t), est = elM('est').value.trim(); r.filas.forEach(f => { f.est = f.est || est; });
    const total = (f) => redondear(redondear(f.b === null ? f.a : f.a * f.b) - f.hs.reduce((x, h) => x + redondear(h.a * h.b), 0));
    const linea = (nom, a, b, ts, menos) => `<div class="med-fila ${menos ? 'es-hueco' : ''}"><span>${nom} ${ts ? `<small>${ts.map(fNum).join(' + ')} =</small> ` : ''}${fNum(a)}${b === null ? '' : ' × ' + fNum(b)}</span><b>${menos ? '− ' : ''}${fNum(b === null ? a : a * b)} ${b === null ? 'ml' : 'm²'}</b></div>`;
    const may = (s) => s[0].toUpperCase() + s.slice(1);
    elD('propuesta').innerHTML = !r.filas.length ? '' : '<p class="sub">He entendido</p>' + r.filas.map(f => `<div class="group med-est"><h3>${esc(f.est || 'Sin estancia')}<span>${fNum(total(f))} ${f.b === null ? 'ml' : 'm²'}</span></h3>${linea(may(f.tipo), f.a, f.b, f.ts)}${f.hs.map(h => linea(may(h.tipo), h.a, h.b, null, true)).join('')}</div>`).join('') +
        (r.filas.some(f => f.tipo === 'tabique' || f.tipo === 'trasdosado') ? '<p class="small">Se apunta como pared, una cara. Si es tabique o trasdosado lo eliges al pasarla al presupuesto.</p>' : '');
    elD('aviso').textContent = r.mal.concat(r.ojo).join(' ');
    if (!r.mal.length) { dictadoVale = r.filas; elD('ok').disabled = false; }
};
window.confirmarDictado = () => {
    if (elD('texto').value !== dictadoVisto) { proponerDictado(); return; } // el teclado ha cambiado el texto: se enseña otra vez antes de apuntar
    const v = dictadoVale; if (!v || !v.length) return;
    let id = Date.now(); const libre = () => { while (medidor.filas.some(x => x.id === id)) id++; return id; };
    v.forEach(f => {
        const w = { id: libre(), k: f.k, est: f.est, a: f.a, b: f.b }; if (f.ts) w.ts = f.ts; medidor.filas.push(w);
        f.hs.forEach(h => medidor.filas.push({ id: libre(), k: 'm2', est: f.est, a: h.a, b: h.b, de: w.id }));
    });
    const ks = [...new Set(v.map(f => f.k))]; if (!ks.includes(medidor.modo)) { medidor.modo = ks[0]; elM('a').value = ''; elM('b').value = ''; }
    cerrarDictado(); guardarMedidor(); renderMedidor();
    const N = { m2: 'Paredes', techo: 'Techo', ml: 'Solo ml' }, otras = ks.filter(x => x !== medidor.modo);
    if (otras.length) avisoMedidor('Lo demás está en ' + otras.map(x => '«' + N[x] + '»').join(' y ') + '.');
};
