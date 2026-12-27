// ==========================================
// PARTES DE TRABAJO (ALBARANES): sin precios, con fotos y firma del cliente
// Módulo independiente: usa db, clienteActual, esc, fechaES, hoyISO, irAPantalla... de app.js
// ==========================================
const CLAVE_IMPORTACION = 'importacion'; // apunte de una importación a medias: no es una foto ni una firma
const UNIDADES_PARTE = ['m²', 'ml', 'ud', 'h'];

// Fotos y firmas se guardan en IndexedDB (localStorage se queda corto con fotos)
const medios = {
    _db: null,
    abrir() {
        if (!this._db) this._db = new Promise((res, rej) => {
            const r = indexedDB.open('presupro_medios', 1);
            r.onupgradeneeded = () => r.result.createObjectStore('kv');
            r.onsuccess = () => res(r.result); r.onerror = () => { this._db = null; rej(r.error); }; // si falla, la próxima vez se vuelve a intentar
        });
        return this._db;
    },
    async set(k, v) {
        const d = await this.abrir();
        return new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error); });
    },
    async get(k) {
        try {
            const d = await this.abrir();
            return await new Promise(res => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); });
        } catch (e) { return null; }
    },
    // Como get, pero si no se puede leer lo dice
    async leer(k) { const d = await this.abrir(); return new Promise((res, rej) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); }); },
    async del(k) {
        try { const d = await this.abrir(); await new Promise(res => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = () => res(); t.onerror = () => res(); }); } catch (e) { }
    },
    async todo() {
        const d = await this.abrir();
        return new Promise((res, rej) => {
            const out = {}; const q = d.transaction('kv').objectStore('kv').openCursor();
            q.onsuccess = e => { const c = e.target.result; if (c) { if (/^(foto|firma)/.test(c.key)) out[c.key] = c.value; c.continue(); } else res(out); };
            q.onerror = () => rej(q.error); // a medias no vale: quien lo pide tiene que saberlo
        });
    },
    // Todo en una sola operación: o entran todas o ninguna
    async anadir(obj) {
        const d = await this.abrir();
        return new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'), s = t.objectStore('kv'); Object.keys(obj).forEach(k => s.put(obj[k], k)); t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error); });
    },
    // Quita unas, pone otras y borra el apunte de la importación, en una sola operación
    async cambiar(viejas, obj) {
        const d = await this.abrir();
        return new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'), s = t.objectStore('kv'); viejas.concat(CLAVE_IMPORTACION).forEach(k => s.delete(k)); Object.keys(obj).forEach(k => s.put(obj[k], k)); t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error); });
    },
    async vaciar() {
        try { const d = await this.abrir(); await new Promise(res => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').clear(); t.oncomplete = () => res(); t.onerror = () => res(); }); } catch (e) { }
    }
};

let parteActual = null;   // registro del parte que se está editando (vive dentro de clienteActual.partes)
let parteFotos = [];      // fotos en memoria: { id, url, cap, w, h }
let parteCarga = Promise.resolve(); // carga de fotos y firma del parte abierto (el PDF espera a que termine)
let fotosEnProceso = 0;   // fotos que se están reduciendo y guardando: el PDF espera a que terminen
let lienzoParte = null;    // recuadro de la firma (ver lienzoFirma en firma.js)
let parteSinGuardar = false;
let numeroAlAbrir = '';   // para no dejar un número repetido o ya usado al cambiarlo a mano
let firmaCerrada = false; // el parte ya estaba firmado al abrirlo: no se puede firmar encima

const parteTieneContenido = p =>
    (p.lineas || []).some(l => (l.d || '').trim() || String(l.q || '').trim()) ||
    (p.obs || '').trim() || (p.obra || '').trim() || (p.fotos || []).length > 0 || !!p.firma;

function numeroParteSiguiente() {
    const y = new Date().getFullYear();
    const c = db.ajustes.contParte || {};
    // Vale el mayor entre el contador y los partes que ya hay este año: así nunca se repite un número
    const usados = db.clientes.flatMap(x => x.partes || []).map(p => /(\d{4})-(\d+)$/.exec(String(p.numero || '').trim())).filter(m => m && +m[1] === y).map(m => +m[2]);
    const n = Math.max(c.y === y ? c.n || 0 : 0, ...usados) + 1;
    const pref = (db.ajustes.prefParte || '').trim();
    return (pref ? pref + '-' : '') + y + '-' + String(n).padStart(3, '0');
}

// Un número de parte vale si no lo tiene otro parte ni queda por debajo de los ya usados este año
const deParte = (t) => /(\d{4})-(\d+)$/.exec(String(t || '').trim());
function numeroParteUsado(num, p) {
    const t = String(num || '').trim(), m = deParte(t), c = db.ajustes.contParte || {};
    if (db.clientes.some(x => (x.partes || []).some(o => o !== p && o.id !== p.id && (String(o.numero || '').trim() === t || m && deParte(o.numero) && deParte(o.numero)[1] === m[1] && +deParte(o.numero)[2] === +m[2])))) return 'ya lo tiene otro parte';
    return m && c.y === +m[1] && +m[2] <= (c.n || 0) ? 'ya se ha usado' : '';
}
// Al dejar el campo. Mientras se escribe no se toca nada ni se mueve el contador
window.revisarNumeroParte = () => {
    const p = parteActual; if (!p) return true;
    const t = String(p.numero || '').trim(); if (t === numeroAlAbrir) return true;
    const por = t ? numeroParteUsado(t, p) : 'está vacío';
    if (por) { p.numero = numeroAlAbrir; document.getElementById('parte-num').value = numeroAlAbrir; guardarParte(); alert(`El nº de parte ${t} ${por}. Se queda el ${numeroAlAbrir}.`); return false; }
    numeroAlAbrir = t; guardarParte(); return true;
};

// Mantiene el contador al día cuando se guarda un parte (también si se edita el número a mano)
function registrarContador(numero) {
    const m = /(\d{4})-(\d+)$/.exec(String(numero || '').trim());
    if (!m) return;
    const y = +m[1], n = +m[2], c = db.ajustes.contParte || {};
    if (y !== new Date().getFullYear()) return; // editar un parte de otro año no toca la numeración de este
    if (c.y !== y || n > (c.n || 0)) db.ajustes.contParte = { y, n };
}

// Lo que ha firmado el cliente no se cambia por debajo: o se deja como está o se quita la firma
function puedeCambiarParte() {
    if (!parteActual.firma) return true;
    if (!confirm('Este parte está firmado por el cliente. Si lo cambias, la firma se quita y tendrá que firmarlo otra vez.\n\n¿Cambiarlo?')) return false;
    return quitarFirmaParte(); // si no se ha podido quitar, tampoco se cambia nada
}

// Cada firma tiene su propia imagen: un intento que falla no puede pisar ni borrar la de otra ventana
const claveFirmaParte = (p) => 'firma:' + (p.firmaK || p.id);
// Lo que el cliente firma en el parte: todo lo que sale en el papel, con su cliente, tu empresa y el logo
const contenidoParte = (p, c, a) => { const t = (x) => String(x == null ? '' : x).trim(); return JSON.stringify([t(p.numero), datosFirma({}, c, a).slice(1), t(p.fecha), t(p.obra), (p.lineas || []).filter(l => t(l.d) || t(l.q)).map(l => [t(l.d), t(l.q), t(l.u)]), t(p.obs), t(p.firmante), (p.fotos || []).map(f => [String(f.id), t(f.cap)])]); };
const estadoFirmaParte = (p, c, a) => !p.firma ? '' : !p.firmaDoc ? 'vieja' : p.firmaDoc === huella(contenidoParte(p, c, a)) ? '' : 'cambiada';

function guardarParte() {
    if (!parteActual) return false;
    if (parteTieneContenido(parteActual) && parteActual.numero === numeroAlAbrir) registrarContador(parteActual.numero);
    const p = parteActual, bien = asegurarGuardado(true);
    if (parteActual === p) {
        if (!bien) estadoParte('⚠ SIN GUARDAR: puede que no quede espacio en el móvil. No cierres el parte: libera espacio y toca PDF para reintentarlo.', true);
        else if (parteSinGuardar) estadoParte('Guardado.');
    }
    parteSinGuardar = !bien; return bien;
}

// ---------- Lista dentro de la ficha del cliente ----------
window.htmlPartesCliente = (cli) => {
    const partes = cli.partes || [];
    return `<p class="sub">Partes de trabajo</p>
        <button class="btn btn-light" onclick="nuevoParte()">Nuevo parte de trabajo</button>
        <div style="margin-top:10px">${partes.slice().reverse().map(pt => `
            <div class="presu">
                <button onclick="abrirParte(${pt.id})" class="presu-main">
                    <div><b>Nº ${esc(pt.numero)}${pt.obra ? ' · ' + esc(pt.obra) : ''}</b>
                    <small>${esc(fechaES(pt.fecha))} · ${(pt.fotos || []).length} ${(pt.fotos || []).length === 1 ? 'foto' : 'fotos'}${pt.firma ? ' · <span class="tag-ok">Firmado</span>' : ''}</small></div>
                </button>
                <button onclick="borrarParte(${pt.id})" aria-label="Eliminar parte" class="sq del">${ICON.trash}</button>
            </div>`).join('') || '<div class="empty" style="padding:14px 0 4px">Aún no hay partes de este cliente.</div>'}</div>`;
};

window.limpiarMediosCliente = (cli) => {
    (cli.partes || []).forEach(p => { (p.fotos || []).forEach(f => borrarAlGuardar('foto:' + f.id)); if (p.firma) borrarAlGuardar(claveFirmaParte(p)); });
    (cli.presupuestos || []).forEach(p => { if (p.firma) borrarAlGuardar(claveFirma(p)); });
};

window.borrarParte = (id) => {
    if (!confirm('¿Eliminar este parte con sus fotos y su firma?')) return;
    const p = (clienteActual.partes || []).find(x => x.id === id);
    if (p) limpiarMediosCliente({ partes: [p] });
    clienteActual.partes = (clienteActual.partes || []).filter(x => x.id !== id);
    guardarTodo('El parte no se ha borrado.'); if (clienteActual) abrirExpediente(clienteActual.id);
};

// ---------- Abrir / crear / cerrar ----------
window.nuevoParte = async () => {
    const p = { id: Date.now(), numero: numeroParteSiguiente(), fecha: hoyISO(), obra: '', lineas: [{ d: '', q: '', u: 'm²' }], obs: '', firmante: '', fotos: [], firma: false };
    if (!clienteActual.partes) clienteActual.partes = [];
    clienteActual.partes.push(p);
    uso('parte_nuevo');
    await abrirParte(p.id);
};

window.abrirParte = async (id) => {
    parteActual = (clienteActual.partes || []).find(x => x.id === id);
    if (!parteActual) return;
    parteFotos = [];
    irAPantalla('parte');
    document.getElementById('parte-cliente').innerText = clienteActual.nombre;
    document.getElementById('parte-num').value = parteActual.numero;
    document.getElementById('parte-fecha').value = parteActual.fecha || hoyISO();
    document.getElementById('parte-obra').value = parteActual.obra || '';
    document.getElementById('parte-obs').value = parteActual.obs || '';
    document.getElementById('parte-firmante').value = parteActual.firmante || '';
    estadoParte('');
    renderLineasParte();
    renderFotosParte();
    // Selector para traer los trabajos de un presupuesto del mismo cliente
    const ps = clienteActual.presupuestos || [];
    const box = document.getElementById('parte-presu-box');
    box.classList.toggle('hidden', ps.length === 0);
    document.getElementById('parte-presu').innerHTML = '<option value="">Elegir presupuesto…</option>' +
        ps.slice().reverse().map(p => `<option value="${p.id}">Nº ${esc(p.numero)} · ${esc(p.nombreObra)}</option>`).join('');
    firmaCerrada = !!parteActual.firma; numeroAlAbrir = String(parteActual.numero || '').trim(); parteSinGuardar = false; lienzoParte.limpiar();
    const actual = parteActual;
    parteCarga = (async () => {
        for (const f of actual.fotos || []) {
            const url = await medios.get('foto:' + f.id);
            if (url && parteActual === actual) parteFotos.push({ id: f.id, url, cap: f.cap || '', w: f.w, h: f.h });
        }
        if (parteActual === actual) renderFotosParte();
        if (actual.firma) {
            const u = await medios.get(claveFirmaParte(actual));
            if (u && parteActual === actual) {
                const im = new Image();
                im.onload = () => { if (parteActual === actual && actual.firma) lienzoParte.poner(im); };
                im.src = u;
            }
        }
    })().catch(() => { });
    await parteCarga;
};

window.cerrarParte = () => {
    revisarNumeroParte();
    const vacio = parteActual && !parteTieneContenido(parteActual);
    if (vacio) clienteActual.partes = clienteActual.partes.filter(x => x.id !== parteActual.id); // parte vacío: no se guarda
    if (!asegurarGuardado(true)) {
        if (!parteActual || !clienteActual) return; // cerrado por un cambio en otra ventana
        if (!vacio && !confirm('NO SE HA GUARDADO lo último de este parte: puede que no quede espacio en el móvil.\n\n¿Salir y perderlo?')) return;
        cargarDatos(ultimoTexto, false);
    }
    parteActual = null;
    if (clienteActual) abrirExpediente(clienteActual.id); else irAPantalla('inicio');
};

window.editarCampoParte = (campo, valor) => {
    if (!parteActual) return;
    if (!puedeCambiarParte()) { document.getElementById(CAMPOS_PARTE[campo]).value = parteActual[campo] || ''; return; }
    parteActual[campo] = campo === 'numero' ? valor.trim() : valor;
    guardarParte();
};

const CAMPOS_PARTE = { firmante: 'parte-firmante', numero: 'parte-num', fecha: 'parte-fecha', obra: 'parte-obra', obs: 'parte-obs' };

function estadoParte(txt, err) {
    const s = document.getElementById('parte-estado');
    s.textContent = txt; s.style.color = err ? 'var(--danger)' : 'var(--muted)';
}

// ---------- Trabajos realizados ----------
function renderLineasParte() {
    const box = document.getElementById('parte-lineas'); box.textContent = '';
    parteActual.lineas.forEach((l, i) => {
        const r = document.createElement('div'); r.className = 'plinea';
        const d = document.createElement('input'); d.className = 'input p-desc'; d.placeholder = 'Descripción del trabajo'; d.value = l.d; d.setAttribute('aria-label', 'Descripción');
        const q = document.createElement('input'); q.className = 'input'; q.inputMode = 'decimal'; q.placeholder = 'Cantidad'; q.value = l.q; q.setAttribute('aria-label', 'Cantidad');
        const u = document.createElement('select'); u.className = 'input'; u.setAttribute('aria-label', 'Unidad');
        UNIDADES_PARTE.forEach(x => { const o = document.createElement('option'); o.textContent = x; u.appendChild(o); }); u.value = l.u;
        const x = document.createElement('button'); x.type = 'button'; x.className = 'mini del'; x.innerHTML = ICON.close; x.setAttribute('aria-label', 'Quitar trabajo');
        d.oninput = () => { if (!puedeCambiarParte()) { d.value = l.d; return; } l.d = d.value; guardarParte(); };
        q.oninput = () => { if (!puedeCambiarParte()) { q.value = l.q; return; } l.q = q.value; guardarParte(); };
        u.onchange = () => { if (!puedeCambiarParte()) { u.value = l.u; return; } l.u = u.value; guardarParte(); };
        x.onclick = () => { if (!puedeCambiarParte()) return; parteActual.lineas.splice(i, 1); if (!parteActual.lineas.length) parteActual.lineas.push({ d: '', q: '', u: 'm²' }); renderLineasParte(); guardarParte(); };
        r.append(d, q, u, x); box.appendChild(r);
    });
}

window.anadirLineaParte = () => {
    if (!puedeCambiarParte()) return;
    parteActual.lineas.push({ d: '', q: '', u: 'm²' });
    renderLineasParte();
    const inputs = document.querySelectorAll('#parte-lineas .p-desc');
    if (inputs.length) inputs[inputs.length - 1].focus();
};

// Trae las partidas de un presupuesto (sin precios). Las cantidades son las presupuestadas: hay que ajustarlas a lo realmente hecho
window.cargarDesdePresupuesto = (idPresu) => {
    const sel = document.getElementById('parte-presu');
    const p = (clienteActual.presupuestos || []).find(x => String(x.id) === String(idPresu));
    if (!p) return;
    if (!puedeCambiarParte()) { sel.value = ''; return; }
    const nuevas = (p.lineas || []).map(l => ({ d: [tituloLinea(l), l.soloMO ? 'sin material' : '', l.zona].filter(Boolean).join(' · '), q: String(l.cantidad).replace('.', ','), u: UNIDADES_PARTE.includes(l.unidad) ? l.unidad : 'ud' }));
    const vacio = parteActual.lineas.length === 1 && !parteActual.lineas[0].d.trim() && !String(parteActual.lineas[0].q).trim();
    parteActual.lineas = vacio ? nuevas : parteActual.lineas.concat(nuevas);
    if (!parteActual.obra.trim()) { parteActual.obra = p.nombreObra; document.getElementById('parte-obra').value = p.nombreObra; }
    renderLineasParte(); guardarParte(); sel.value = '';
    estadoParte('Cantidades del presupuesto. Ajústalas a lo realmente hecho.');
};

// ---------- Fotos ----------
function renderFotosParte() {
    const box = document.getElementById('parte-fotos'); box.textContent = '';
    parteFotos.forEach((p, i) => {
        const c = document.createElement('div'); c.className = 'foto';
        const im = document.createElement('img'); im.src = p.url; im.alt = 'Foto ' + (i + 1);
        const x = document.createElement('button'); x.type = 'button'; x.className = 'mini del'; x.innerHTML = ICON.close; x.setAttribute('aria-label', 'Quitar foto');
        x.onclick = () => {
            if (!puedeCambiarParte()) return;
            parteFotos.splice(i, 1);
            parteActual.fotos = parteActual.fotos.filter(f => f.id !== p.id);
            borrarAlGuardar('foto:' + p.id); guardarParte(); renderFotosParte();
        };
        const t = document.createElement('input'); t.placeholder = 'Pie de foto'; t.value = p.cap; t.setAttribute('aria-label', 'Pie de foto');
        t.oninput = () => { if (!puedeCambiarParte()) { t.value = p.cap; return; } p.cap = t.value; const f = parteActual.fotos.find(f => f.id === p.id); if (f) f.cap = t.value; guardarParte(); };
        c.append(im, x, t); box.appendChild(c);
    });
}

window.anadirFotosParte = (files) => {
    files = [...files]; // el campo se vacía al volver: se copia la lista antes
    if (!files.length || !puedeCambiarParte()) return;
    files.forEach(f => {
        if (!f.type.startsWith('image/')) return;
        const url = URL.createObjectURL(f), img = new Image();
        fotosEnProceso++;
        img.onload = async () => {
            try {
                const max = 1280, k = Math.min(1, max / Math.max(img.width, img.height));
                const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
                const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
                URL.revokeObjectURL(url);
                if (!parteActual) return;
                const id = Date.now() + '_' + Math.floor(Math.random() * 1000);
                const dataUrl = c.toDataURL('image/jpeg', .8);
                try { await medios.set('foto:' + id, dataUrl); }
                catch (e) { return estadoParte('No se ha podido guardar la foto en el móvil.', true); }
                parteFotos.push({ id, url: dataUrl, cap: '', w: c.width, h: c.height });
                parteActual.fotos.push({ id, cap: '', w: c.width, h: c.height });
                guardarParte(); renderFotosParte();
            } finally { fotosEnProceso--; }
        };
        img.onerror = () => { fotosEnProceso--; URL.revokeObjectURL(url); estadoParte('No se ha podido leer esa foto. Prueba con JPG o PNG.', true); };
        img.src = url;
    });
};

// ---------- Firma ----------
function iniciarFirma() {
    lienzoParte = lienzoFirma(document.getElementById('firma-canvas'), {
        puede: () => {
            if (firmaCerrada) { estadoParte('Este parte ya está firmado. Para firmarlo otra vez, toca «Borrar firma».'); return false; }
            if (parteActual && !(parteActual.firmante || '').trim()) { estadoParte('Antes de firmar, escribe el nombre de quien firma.', true); return false; }
            return true;
        },
        alSoltar: guardarFirma
    });
}

function guardarFirma() {
    const p = parteActual; if (!p) return;
    if (!lienzoParte.vale()) return estadoParte('La firma es demasiado corta. Firma otra vez.', true);
    estadoParte('');
    const c = lienzoParte.c, ratio = c.width / c.height, img = c.toDataURL('image/png');
    // Primero la imagen: sin ella no se da por firmado. El PDF espera a que termine (parteCarga)
    const k = p.id + '-' + Date.now().toString(36), doc = huella(contenidoParte(p, clienteActual));
    parteCarga = parteCarga.then(() => medios.set('firma:' + k, img)).then(() => {
        const antes = { firma: p.firma, firmaK: p.firmaK, firmaRatio: p.firmaRatio, firmaDoc: p.firmaDoc };
        if (p.firma) borrarAlGuardar(claveFirmaParte(p)); // otro trazo de la misma firma: vale la imagen nueva
        Object.assign(p, { firma: true, firmaK: k, firmaRatio: ratio, firmaDoc: doc });
        if (asegurarGuardado(true)) return;
        Object.assign(p, antes); medios.del('firma:' + k); throw new Error('sin guardar'); // solo se quita la imagen de este intento
    }).catch(() => {
        if (parteActual === p) { lienzoParte.limpiar(); estadoParte('NO SE HA GUARDADO la firma. Libera espacio en el móvil y que firme otra vez.', true); }
    });
    guardarParte();
}

const soltarFirmaParte = (p) => { if (p.firma) borrarAlGuardar(claveFirmaParte(p)); p.firma = false; delete p.firmaK; delete p.firmaDoc; };
// Devuelve false si no se ha podido guardar: entonces la firma sigue puesta, igual que en el móvil
function quitarFirmaParte() {
    const p = parteActual; if (!p) { lienzoParte.limpiar(); firmaCerrada = false; return true; }
    const habia = p.firma, clave = claveFirmaParte(p), antes = { firmaK: p.firmaK, firmaDoc: p.firmaDoc }, sin = parteSinGuardar;
    estadoParte(''); soltarFirmaParte(p);
    if (!guardarParte() && habia) {
        if (parteActual !== p) return false; // se ha cambiado en otra ventana: ya se ve lo de allí
        p.firma = true; Object.keys(antes).forEach(k => { if (antes[k] !== undefined) p[k] = antes[k]; });
        porBorrar = porBorrar.filter(k => k !== clave); parteSinGuardar = sin;
        estadoParte('LA FIRMA NO SE HA QUITADO: no se ha podido guardar. El parte sigue firmado y sin cambios. Libera espacio en el móvil y repítelo.', true);
        return false;
    }
    lienzoParte.limpiar(); firmaCerrada = false;
    parteCarga = parteCarga.then(() => { if (!p.firma) return; soltarFirmaParte(p); if (parteActual === p) guardarParte(); else asegurarGuardado(); }); // por si aún se estaba guardando
    return true;
}
window.limpiarFirma = () => { if (!firmaCerrada || confirm('¿Borrar la firma del cliente? No se puede recuperar.')) quitarFirmaParte(); };

// ---------- PDF (jsPDF, texto vectorial: pesa poco aunque lleve muchas fotos) ----------
function buildParteBlob(p, cli, fotos, firmaUrl) {
    const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const a = db.ajustes, W = 210, M = 16, CW = W - 2 * M;
    let y = M;
    const need = h => { if (y + h > 297 - M) { doc.addPage(); y = M; } };
    const v = t => String(t == null ? '' : t).trim();

    doc.setFillColor(255, 194, 14); doc.rect(0, 0, W, 5, 'F');
    y = M + 3;
    const logo = logoEmpresa(); let bajar = 0;
    if (logo) {
        const t = medidasLogo(logo);
        doc.addImage(logo.url, logo.url.startsWith('data:image/png') ? 'PNG' : 'JPEG', M, y, t.w, t.h);
        bajar = t.h + 1;
    }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(logo ? 11 : 18); doc.setTextColor(11, 58, 110);
    doc.text(v(a.nombre) || 'Albarán', M, y + 5 + bajar);
    doc.setFontSize(13); doc.setTextColor(20);
    doc.text('ALBARÁN Nº ' + v(p.numero), W - M, y + 5, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90);
    const emp = [v(a.cif) && 'NIF ' + v(a.cif), v(a.dir), [v(a.cp), v(a.ciudad)].filter(Boolean).join(' '), [v(a.tel), v(a.email)].filter(Boolean).join(' · ')].filter(Boolean);
    let ey = y + (logo ? 10 : 11) + bajar; emp.forEach(t => { doc.text(t, M, ey); ey += 4.2; });
    doc.text('Fecha: ' + fechaES(p.fecha), W - M, y + 11, { align: 'right' });
    y = Math.max(ey, y + 15) + 2; doc.setDrawColor(30); doc.setLineWidth(.6); doc.line(M, y, W - M, y); y += 7;

    doc.setTextColor(20); doc.setFontSize(10);
    [['Cliente', v(cli.nombre)], ['NIF', v(cli.cif)], ['Obra', v(p.obra)], ['Teléfono', v(cli.tel)]].forEach(([k, t]) => {
        if (!t) return; doc.setFont('helvetica', 'bold'); doc.text(k + ':', M, y); doc.setFont('helvetica', 'normal');
        const w = doc.splitTextToSize(t, CW - 24); doc.text(w, M + 24, y); y += w.length * 4.8 + 1;
    });
    y += 4;

    const xq = W - M - 22, xu = W - M;
    doc.setFillColor(11, 58, 110); doc.rect(M, y - 4.5, CW, 7, 'F'); doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
    doc.text('TRABAJOS REALIZADOS', M + 2, y); doc.text('CANT.', xq, y, { align: 'right' }); doc.text('UD.', xu - 2, y, { align: 'right' }); y += 7;
    doc.setTextColor(20); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setLineWidth(.15); doc.setDrawColor(190);
    (p.lineas || []).filter(l => v(l.d) || v(l.q)).forEach(l => {
        const w = doc.splitTextToSize(v(l.d) || '-', CW - 50), h = w.length * 4.8 + 3; need(h);
        doc.text(w, M + 2, y);
        if (v(l.q)) { doc.text(v(l.q), xq, y, { align: 'right' }); doc.text(v(l.u), xu - 2, y, { align: 'right' }); }
        y += h - 2.5; doc.line(M, y, W - M, y); y += 5;
    });
    if (v(p.obs)) {
        y += 2; const w = doc.splitTextToSize(v(p.obs), CW); need(w.length * 4.8 + 8);
        doc.setFont('helvetica', 'bold'); doc.text('Observaciones', M, y); y += 5; doc.setFont('helvetica', 'normal'); doc.text(w, M, y); y += w.length * 4.8 + 2;
    }
    y += 6; need(44);
    doc.setFont('helvetica', 'bold'); doc.text('Conforme del cliente', M, y); y += 3;
    doc.setDrawColor(150); doc.rect(M, y, 80, 30);
    if (firmaUrl) {
        const r = p.firmaRatio || 3; let sw = 78, sh = sw / r; if (sh > 28) { sh = 28; sw = sh * r; }
        doc.addImage(firmaUrl, 'PNG', M + 1 + (78 - sw) / 2, y + 1 + (28 - sh) / 2, sw, sh);
    }
    y += 35; doc.setFont('helvetica', 'normal'); doc.setFontSize(9); if (v(p.firmante)) doc.text(v(p.firmante), M, y);

    if (fotos.length) {
        doc.addPage(); y = M; doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(11, 58, 110);
        doc.text('Fotos de los trabajos · Albarán ' + v(p.numero), M, y + 3); y += 10;
        doc.setTextColor(20);
        const gap = 6, cw = (CW - gap) / 2, maxH = 105; let col = 0, rowH = 0;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
        fotos.forEach(f => {
            let w = cw, h = w * f.h / f.w; if (h > maxH) { h = maxH; w = h * f.w / f.h; }
            const cap = v(f.cap) ? doc.splitTextToSize(v(f.cap), cw) : [], ch = h + cap.length * 4 + 4;
            if (col === 0 && y + ch > 297 - M) { doc.addPage(); y = M; }
            if (col === 1 && y + ch > 297 - M) { doc.addPage(); y = M; col = 0; rowH = 0; }
            const x = M + col * (cw + gap);
            doc.addImage(f.url, 'JPEG', x + (cw - w) / 2, y, w, h, undefined, 'FAST');
            if (cap.length) doc.text(cap, x, y + h + 4);
            rowH = Math.max(rowH, ch);
            if (col === 1) { y += rowH + 4; col = 0; rowH = 0; } else col = 1;
        });
    }
    return doc.output('blob');
}

window.generarPartePDF = async () => {
    if (!parteActual) return;
    if (!parteTieneContenido(parteActual)) return estadoParte('Añade al menos un trabajo, una foto o la firma.', true);
    if (!revisarNumeroParte()) return;
    const boton = document.getElementById('parte-pdf'); boton.disabled = true; estadoParte('Preparando el PDF…');
    try {
        // El PDF no sale hasta que las fotos del parte estén cargadas y las recién hechas, guardadas (máx. 20 s)
        const limite = Date.now() + 20000;
        if (fotosEnProceso > 0 || parteFotos.length < (parteActual.fotos || []).length) estadoParte('Esperando a las fotos…');
        await parteCarga;
        while (fotosEnProceso > 0 && Date.now() < limite) await new Promise(r => setTimeout(r, 100));
        if (fotosEnProceso > 0) return estadoParte('Las fotos tardan en guardarse. Espera un momento y vuelve a pulsar PDF.', true);
        // Si alguna foto ya no está en el móvil, el PDF sale igualmente (con las que hay) y se avisa
        const perdidas = Math.max(0, (parteActual.fotos || []).length - parteFotos.length);
        try { await cargarScript('libs/jspdf.umd.min.js'); }
        catch (e) { return estadoParte('No se ha podido cargar el generador de PDF. Abre la app una vez con cobertura y vuelve a intentarlo.', true); }
        if (!guardarParte()) return;
        const porque = estadoFirmaParte(parteActual, clienteActual);
        if (porque === 'cambiada') {
            if (confirm(`El parte nº ${parteActual.numero} ha cambiado después de firmarlo ${parteActual.firmante || 'el cliente'}. No saco el PDF con esa firma.\n\n¿Quitar la firma para que lo firme otra vez?`) && !quitarFirmaParte()) return;
            return estadoParte('');
        }
        if (porque === 'vieja' && !confirm(`El parte nº ${parteActual.numero} se firmó antes de la versión 45 y no puedo comprobar que siga igual que cuando se firmó.\n\n¿Sacar el PDF con la firma?`)) return estadoParte('');
        const firmaUrl = parteActual.firma ? await medios.get(claveFirmaParte(parteActual)) : null;
        if (parteActual.firma && !firmaUrl && !confirm('Este parte consta como firmado, pero no encuentro la imagen de la firma en este móvil. ¿Sacar el PDF sin ella?')) return estadoParte('');
        const blob = buildParteBlob(parteActual, clienteActual, parteFotos, firmaUrl);
        const nombre = 'Albaran_' + String(parteActual.numero).replace(/[^\w-]+/g, '_') + '_' + String(clienteActual.nombre || '').replace(/[^A-Za-z0-9]+/g, '_').slice(0, 30) + '.pdf';
        const emp = (db.ajustes.nombre || '').trim();
        const texto = 'Hola, te envío el albarán nº ' + parteActual.numero + ' de los trabajos realizados' + (parteActual.obra.trim() ? ' en ' + parteActual.obra.trim() : '') + '.' + (emp ? ' ' + emp : '');
        const r = await compartirPDF(blob, nombre, 'Albarán ' + parteActual.numero, texto);
        if (r !== 'cancelado') uso('parte_pdf');
        const aviso = perdidas ? ` Ojo: ${perdidas === 1 ? '1 foto no se ha podido recuperar' : perdidas + ' fotos no se han podido recuperar'} del móvil y no sale en el PDF.` : '';
        estadoParte((r === 'compartido' ? 'PDF compartido.' : r === 'cancelado' ? 'Envío cancelado. El parte sigue aquí.' : 'PDF descargado. Adjúntalo en WhatsApp o en el correo.') + aviso, !!perdidas);
    } catch (e) { estadoParte('No se ha podido crear el PDF' + (e && e.message ? ': ' + e.message : '.'), true); }
    finally { boton.disabled = false; }
};
