// PresuPro · Firma del cliente en el móvil: lee el presupuesto, firma con el dedo y queda aceptado
// La imagen va a IndexedDB (medios), como las firmas de los partes, y entra en la copia de seguridad
'use strict';

const claveFirma = (id) => 'firma-presu:' + id;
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
        await medios.set(claveFirma(p.id), c.toDataURL('image/png')); // primero la imagen: sin ella no se da por firmado
        if (!firmandoP) { medios.del(claveFirma(p.id)); return; } // se ha cerrado mientras tanto por un cambio en otra ventana
        p = firmandoP;
        p.firma = { nombre, f: new Date().toISOString(), ratio: c.width / c.height, cond: db.ajustes.condiciones || '', doc: huella(contenidoFirmado(p, clienteActual)) };
        if (estadoDe(p) === 'aceptado') apuntarHist(p, 'Firmado por ' + nombre); else ponerEstado(p, 'aceptado', 'Firmado por ' + nombre);
        if (!guardarTodo()) { medios.del(claveFirma(p.id)); if (firmandoP) elF('aviso').textContent = 'NO SE HA GUARDADO la firma. Libera espacio en el móvil y vuelve a pulsar «Aceptar y firmar».'; return; }
        cerrarFirmaPresu(); renderPresupuesto(); window.scrollTo(0, 0);
    } catch (e) { elF('aviso').textContent = 'No se ha podido guardar la firma: puede que no quede espacio en el móvil.'; }
    finally { cerrandoFirma = false; }
};
// Quita la firma y su imagen. Lo usan el botón, los cambios del presupuesto y el borrado
window.retirarFirma = (p) => { if (!p.firma) return; delete p.firma; borrarAlGuardar(claveFirma(p.id)); };
window.avisoFirmas = (lista, que) => `${lista.length === 1 ? `El presupuesto nº ${lista[0].numero} está firmado por ${lista[0].firma.nombre}` : `Hay ${lista.length} presupuestos firmados (nº ${lista.slice(0, 6).map(p => p.numero).join(', ')}${lista.length > 6 ? '…' : ''})`}. Si cambias ${que}, ${lista.length === 1 ? 'la firma se quita, vuelve a borrador y tendrá' : 'esas firmas se quitan, vuelven a borrador y tendrán'} que firmarse otra vez.\n\n¿Cambiarlo?`;
window.perderFirmas = (lista, motivo) => lista.forEach(p => { retirarFirma(p); ponerEstado(p, 'borrador', 'Se quita la firma: ' + motivo); });
// Lo que lee el cliente ha cambiado (en otra ventana) mientras firmaba
window.revisarFirmaAbierta = () => {
    if (firmandoP && clienteActual && docFirma(firmandoP, clienteActual) === docMostrado) return;
    const p = firmandoP; cerrarFirmaPresu();
    if (p && clienteActual) abrirPresupuesto(clienteActual.id, p.id); else irAPantalla('inicio');
    alert('Este presupuesto se ha cambiado en otra ventana mientras se firmaba. La firma no se ha guardado: revísalo y que lo firme otra vez.');
};
window.quitarFirmaPresu = () => {
    if (!confirm('¿Quitar la firma de este presupuesto? No se puede recuperar.')) return;
    retirarFirma(presuVer); apuntarHist(presuVer, 'Firma quitada'); guardarYPintar();
};
// Lo que el cliente ha firmado: si cambia algo de esto, la firma ya no vale
// Cubre todo lo que sale en el papel: número, cliente, empresa y logo, además de la obra, las líneas y los importes
const datosFirma = (p, c) => { const a = db.ajustes, l = a.logo; return [p.numero, ['nombre', 'cif', 'dir', 'cp', 'tel'].map(k => c && c[k] || ''), CAMPOS_EN_PDF.map(k => a[k] || ''), l && l.url ? huella(l.url) : '']; };
const docFirma = (p, c) => huella([contenidoFirmado(p, c), db.ajustes.condiciones || '', p.firma ? p.firma.f : '']);
window.contenidoFirmado = (p, c) => JSON.stringify([datosFirma(p, c), p.nombreObra, p.fecha, p.iva, p.total, p.lineas.map(l => [l.tarea, l.zona, l.tipo, l.acabado, l.cantidad, l.precio, l.subtotal, detalleMedida(l), notasLinea(l)])]);
window.imagenFirma = (p) => p.firma ? medios.get(claveFirma(p.id)) : Promise.resolve(null);
