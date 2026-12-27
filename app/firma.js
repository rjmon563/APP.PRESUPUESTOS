// PresuPro · Firma del cliente en el móvil: lee el presupuesto, firma con el dedo y queda aceptado
// La imagen va a IndexedDB (medios), como las firmas de los partes, y entra en la copia de seguridad
'use strict';

// Cada firma tiene su propia imagen (firma.k): un intento que falla no puede pisar ni borrar la que ya vale
const claveFirma = (p) => 'firma-presu:' + (p.firma && p.firma.k || p.id);
let lienzoPresu = null, firmandoP = null, cerrandoFirma = false, docMostrado = ''; // docMostrado: huella de lo que está leyendo el cliente
const elF = (k) => document.getElementById('hfirma-' + k);
const fechaHora = (iso) => { const d = new Date(iso), z = (n) => String(n).padStart(2, '0'); return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} ${z(d.getHours())}:${z(d.getMinutes())}`; };
window.fechaHora = fechaHora;

// Recuadro para firmar con el dedo, el mismo en presupuestos y partes. Guarda los trazos para volver a dibujarlos
// a su tamaño si se gira el móvil, y solo atiende a un dedo (la palma apoyada no pinta)
const TRAZO_MINIMO = 40; // un roce no es una firma
function lienzoFirma(c, { puede, alSoltar }) {
    const g = c.getContext('2d'); let trazos = [], w = 0, h = 0, imagen = null, dedo = null;
    const raya = (t, desde) => { g.beginPath(); g.moveTo(...t[Math.max(0, desde - 1)]); for (let i = desde; i < t.length; i++) g.lineTo(...t[i]); g.stroke(); };
    function pintar() {
        const r = c.getBoundingClientRect(), k = window.devicePixelRatio || 1; if (!r.width) return;
        const e = w ? Math.min(1, r.width / w, r.height / h) : 1;
        if (e < 1) trazos.forEach(t => t.forEach(p => { p[0] *= e; p[1] *= e; }));
        w = r.width; h = r.height; c.width = Math.round(w * k); c.height = Math.round(h * k);
        g.setTransform(k, 0, 0, k, 0, 0); g.lineWidth = 2.4; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#0e2238';
        if (imagen) { const f = Math.min(w / imagen.width, h / imagen.height); g.drawImage(imagen, 0, 0, imagen.width * f, imagen.height * f); }
        trazos.forEach(t => raya(t, 0));
    }
    const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('pointerdown', e => {
        if (dedo !== null || !puede()) return;
        dedo = e.pointerId; try { c.setPointerCapture(dedo); } catch (_) { }
        trazos.push([pos(e)]); raya(trazos[trazos.length - 1], 0); e.preventDefault();
    });
    c.addEventListener('pointermove', e => { if (e.pointerId !== dedo) return; const t = trazos[trazos.length - 1]; if (!t) return; t.push(pos(e)); raya(t, t.length - 1); e.preventDefault(); });
    ['pointerup', 'pointercancel'].forEach(n => c.addEventListener(n, e => { if (e.pointerId !== dedo) return; dedo = null; if (trazos.length && alSoltar) alSoltar(); }));
    const cambio = () => { const r = c.getBoundingClientRect(); if (Math.abs(r.width - w) > 1 || Math.abs(r.height - h) > 1) pintar(); };
    if (window.ResizeObserver) new ResizeObserver(cambio).observe(c); else window.addEventListener('resize', cambio);
    return {
        c, vacio: () => !trazos.length,
        vale: () => trazos.reduce((s, t) => s + t.reduce((a, p, i) => i ? a + Math.hypot(p[0] - t[i - 1][0], p[1] - t[i - 1][1]) : 0, 0), 0) >= TRAZO_MINIMO,
        limpiar: () => { trazos = []; imagen = null; w = 0; pintar(); },
        poner: (im) => { trazos = []; imagen = im; pintar(); }
    };
}

window.abrirFirmaPresu = () => {
    if (!manoObraLista(presuVer, 'la firma')) return;
    const p = presuVer, c = clienteActual, t = totalesDePresupuesto(p), cond = db.ajustes.condiciones || ''; firmandoP = p; docMostrado = docFirma(p, c);
    elF('titulo').textContent = `Presupuesto nº ${p.numero}`;
    elF('texto').innerHTML = `<p><b>${esc(p.nombreObra)}</b><br>${esc(c.nombre)} · ${esc(p.fecha)}</p>` +
        p.lineas.map(l => { const u = l.unidad || unidadDe(l.tipo), n = [l.zona, notasLinea(l), TXT_ACABADO[l.acabado]].filter(Boolean).join(' · '); return `<div class="kv"><span>${esc(tituloLinea(l))}<small>${fNum(l.cantidad)} ${u} × ${fNum(l.precio)} €${n ? ' · ' + esc(n) : ''}</small></span><span>${fNum(l.subtotal)} €</span></div>`; }).join('') +
        (t.ajuste ? `<div class="kv"><span>Ajuste / redondeo</span><span>${fNum(t.ajuste)} €</span></div>` : '') +
        `<div class="kv"><span>Base imponible</span><span>${fNum(t.base)} €</span></div><div class="kv"><span>${p.iva ? `IVA ${p.iva} %` : 'IVA no incluido'}</span><span>${fNum(t.cuotaIva)} €</span></div>` +
        `<div class="kv firma-total"><span>TOTAL</span><span>${fNum(t.total)} €</span></div>` +
        (p.lineas.some(l => l.alcance === 'encintado' && l.acabado) ? `<p class="small"><b>No incluido:</b> ${NO_INCLUYE_ENCINTADO}</p>` : '') +
        (cond ? `<p class="small"><b>Condiciones:</b> ${esc(cond).replace(/\n/g, '<br>')}</p>` : '');
    elF('acepto').textContent = `Acepto este presupuesto por ${fNum(t.total)} €${p.iva ? ', IVA incluido' : ', IVA no incluido'}.`;
    elF('nombre').value = ''; elF('aviso').textContent = '';
    document.getElementById('hoja-firma').classList.remove('hidden');
    document.querySelector('#hoja-firma .sheet').scrollTop = 0;
    if (!lienzoPresu) lienzoPresu = lienzoFirma(elF('lienzo'), { puede: () => { elF('aviso').textContent = ''; return true; } });
    lienzoPresu.limpiar();
};
window.borrarTrazo = () => lienzoPresu.limpiar();
window.cerrarFirmaPresu = () => { document.getElementById('hoja-firma').classList.add('hidden'); firmandoP = null; };
window.guardarFirmaPresu = async () => {
    if (cerrandoFirma || !firmandoP) return;
    let p = firmandoP; const nombre = elF('nombre').value.trim(), c = elF('lienzo');
    if (!nombre) { elF('aviso').textContent = 'Pon el nombre de quien firma.'; elF('nombre').focus(); return; }
    if (!lienzoPresu.vale()) { elF('aviso').textContent = lienzoPresu.vacio() ? 'Falta la firma.' : 'La firma es demasiado corta. Firma otra vez.'; return; }
    if (docFirma(p, clienteActual) !== docMostrado) return revisarFirmaAbierta();
    cerrandoFirma = true;
    try {
        const k = p.id + '-' + Date.now().toString(36), clave = 'firma-presu:' + k;
        await medios.set(clave, c.toDataURL('image/png')); // primero la imagen: sin ella no se da por firmado
        if (!firmandoP) { medios.del(clave); return; } // se ha cerrado mientras tanto por un cambio en otra ventana
        p = firmandoP;
        if (p.firma) borrarAlGuardar(claveFirma(p));
        p.firma = { nombre, f: new Date().toISOString(), ratio: c.width / c.height, cond: db.ajustes.condiciones || '', k, v: 2 };
        p.firma.doc = docDeFirma(p, clienteActual);
        if (estadoDe(p) === 'aceptado') apuntarHist(p, 'Firmado por ' + nombre); else ponerEstado(p, 'aceptado', 'Firmado por ' + nombre);
        if (!guardarTodo('La firma no se ha guardado: el presupuesto sigue sin firmar.')) { medios.del(clave); if (firmandoP) elF('aviso').textContent = 'NO SE HA GUARDADO la firma. Vuelve a pulsar «Aceptar y firmar»; si falla otra vez, libera espacio en el móvil.'; return; }
        cerrarFirmaPresu(); renderPresupuesto(); window.scrollTo(0, 0);
    } catch (e) { elF('aviso').textContent = 'No se ha podido guardar la firma: puede que no quede espacio en el móvil.'; }
    finally { cerrandoFirma = false; }
};
// Quita la firma y su imagen. Lo usan el botón, los cambios del presupuesto y el borrado
window.retirarFirma = (p) => { if (!p.firma) return; borrarAlGuardar(claveFirma(p)); delete p.firma; };
// La lista puede llevar presupuestos y partes de trabajo
const esParte = (p) => p.nombreObra === undefined && Array.isArray(p.fotos);
// Lo enviado o aceptado sin firma tampoco vale si cambia lo que lee el cliente: datos suyos, de la empresa, logo o condiciones
const vivosDe = (c) => (c.presupuestos || []).filter(p => !p.firma && ['enviado', 'aceptado'].includes(estadoDe(p)));
const todosVivos = () => db.clientes.flatMap(vivosDe);
window.avisoFirmas = (todos, que) => {
    const lista = todos.filter(p => p.firma), vivos = todos.filter(p => !p.firma), v1 = vivos.length === 1;
    const sin = !vivos.length ? '' : `${v1 ? `El presupuesto nº ${vivos[0].numero} ya está ${estadoDe(vivos[0])}, sin firma` : `Hay ${vivos.length} presupuestos enviados o aceptados sin firma (nº ${vivos.slice(0, 6).map(p => p.numero).join(', ')}${vivos.length > 6 ? '…' : ''})`}. Si cambias ${que}, ${v1 ? 'vuelve' : 'vuelven'} a borrador y hay que reenviar${v1 ? 'lo' : 'los'} y pedir la confirmación otra vez.`;
    if (!lista.length) return sin + '\n\n¿Cambiarlo?';
    const uno = lista.length === 1 ? lista[0] : null, nom = (p) => (esParte(p) ? 'parte ' : 'presupuesto ') + p.numero;
    return `${uno ? `El ${esParte(uno) ? 'parte' : 'presupuesto'} nº ${uno.numero} está firmado por ${(esParte(uno) ? uno.firmante : uno.firma.nombre) || 'el cliente'}` : `Hay ${lista.length} documentos firmados (${lista.slice(0, 6).map(nom).join(', ')}${lista.length > 6 ? '…' : ''})`}. Si cambias ${que}, ${uno ? 'la firma se quita y tendrá' : 'esas firmas se quitan y tendrán'} que firmarse otra vez.${sin ? '\n\n' + sin : ''}\n\n¿Cambiarlo?`;
};
window.perderFirmas = (lista, motivo) => lista.forEach(p => { if (esParte(p)) return soltarFirmaParte(p); p.reenviar = true; if (!p.firma) return ponerEstado(p, 'borrador', `Hay que reenviarlo y pedir la confirmación otra vez: ${motivo}`); retirarFirma(p); ponerEstado(p, 'borrador', 'Se quita la firma: ' + motivo); });
// Lo que lee el cliente ha cambiado (en otra ventana) mientras firmaba
window.revisarFirmaAbierta = () => {
    if (firmandoP && clienteActual && docFirma(firmandoP, clienteActual) === docMostrado) return;
    const p = firmandoP; cerrarFirmaPresu();
    if (p && clienteActual) abrirPresupuesto(clienteActual.id, p.id); else irAPantalla('inicio');
    alert('Este presupuesto se ha cambiado en otra ventana mientras se firmaba. La firma no se ha guardado: revísalo y que lo firme otra vez.');
};
window.quitarFirmaPresu = () => {
    if (!confirm('¿Quitar la firma de este presupuesto? No se puede recuperar.')) return;
    const porEnlace = presuVer.firma && presuVer.firma.enlace;
    retirarFirma(presuVer); if (porEnlace) ponerEstado(presuVer, 'borrador', 'Se anula la firma por enlace: hay que pedirla otra vez'); else apuntarHist(presuVer, 'Firma quitada');
    guardarYPintar();
};
// Lo que el cliente ha firmado: si cambia algo de esto, la firma ya no vale
// Cubre todo lo que sale en el papel: número, cliente, empresa y logo, además de la obra, las líneas y los importes
const datosFirma = (p, c, a) => { a = a || db.ajustes; const l = a.logo; return [p.numero, ['nombre', 'cif', 'dir', 'cp', 'tel'].map(k => c && c[k] || ''), CAMPOS_EN_PDF.map(k => a[k] || ''), l && l.url ? huella(l.url) : '']; };
const docFirma = (p, c) => huella([contenidoFirmado(p, c), db.ajustes.condiciones || '', p.firma ? p.firma.f : '']);
// v 1: firmas de las versiones 43 y 44. Desde la 45 (v 2) entran también la unidad de cada línea y el desglose de base, ajuste e IVA
window.contenidoFirmado = (p, c, a, v) => {
    const t = totalesDePresupuesto(p), n = (x) => redondear(x);
    return JSON.stringify([datosFirma(p, c, a), p.nombreObra, p.fecha, p.iva, p.total, p.lineas.map(l => [l.tarea, l.zona, l.tipo, l.acabado, l.cantidad, l.precio, l.subtotal, detalleMedida(l), notasLinea(l)].concat(v === 1 ? [] : [l.unidad || unidadDe(l.tipo)]))]
        .concat(v === 1 ? [] : [[n(t.subtotal), n(t.ajuste), n(t.base), n(t.cuotaIva), n(t.total)]]));
};
const docDeFirma = (p, c, a) => p.firma.v === 2 ? huella([contenidoFirmado(p, c, a), p.firma.nombre, p.firma.f, p.firma.cond || '']) : huella(contenidoFirmado(p, c, a, 1));
const estadoFirma = (p, c, a) => !p.firma ? '' : !p.firma.doc ? 'vieja' : p.firma.doc === docDeFirma(p, c, a) ? '' : 'cambiada';
// Puerta de cualquier PDF: una firma que ya no corresponde a lo que se va a imprimir no sale
window.firmaVale = (p, c) => {
    const e = estadoFirma(p, c); if (!e) return true;
    if (e === 'vieja') return confirm(`El presupuesto nº ${p.numero} se firmó antes de la versión 43 y no puedo comprobar que siga igual que cuando se firmó.\n\n¿Sacar el PDF con la firma?`);
    if (confirm(`El presupuesto nº ${p.numero} ha cambiado después de firmarlo ${p.firma.nombre}. No saco el PDF con esa firma.\n\n¿Quitar la firma para poder enviarlo?`)) { perderFirmas([p], 'el documento ha cambiado'); guardarTodo('La firma no se ha quitado.'); }
    return false;
};
window.imagenFirma = (p) => p.firma ? medios.get(claveFirma(p)) : Promise.resolve(null);
