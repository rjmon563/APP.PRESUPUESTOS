// PresuPro · Firma del cliente en el móvil: lee el presupuesto, firma con el dedo y queda aceptado
// La imagen va a IndexedDB (medios), como las firmas de los partes, y entra en la copia de seguridad
'use strict';

const claveFirma = (id) => 'firma-presu:' + id;
let lienzo = null, trazando = false, hayTrazo = false, firmandoP = null, cerrandoFirma = false;
const elF = (k) => document.getElementById('hfirma-' + k);
const fechaHora = (iso) => { const d = new Date(iso), z = (n) => String(n).padStart(2, '0'); return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} ${z(d.getHours())}:${z(d.getMinutes())}`; };
window.fechaHora = fechaHora;

function medirLienzo() {
    const c = elF('lienzo'), r = c.getBoundingClientRect(), k = window.devicePixelRatio || 1;
    c.width = Math.round(r.width * k); c.height = Math.round(r.height * k);
    lienzo = c.getContext('2d'); lienzo.setTransform(k, 0, 0, k, 0, 0);
    lienzo.lineWidth = 2.4; lienzo.lineCap = lienzo.lineJoin = 'round'; lienzo.strokeStyle = '#0e2238'; hayTrazo = false;
}
function prepararLienzo() {
    const c = elF('lienzo'); if (c.dataset.listo) return; c.dataset.listo = '1';
    const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('pointerdown', e => { trazando = true; elF('aviso').textContent = ''; try { c.setPointerCapture(e.pointerId); } catch (_) { } lienzo.beginPath(); lienzo.moveTo(...pos(e)); e.preventDefault(); });
    c.addEventListener('pointermove', e => { if (!trazando) return; lienzo.lineTo(...pos(e)); lienzo.stroke(); hayTrazo = true; e.preventDefault(); });
    ['pointerup', 'pointercancel'].forEach(t => c.addEventListener(t, () => { trazando = false; }));
}

window.abrirFirmaPresu = () => {
    if (!manoObraLista(presuVer, 'la firma')) return;
    const p = presuVer, c = clienteActual, t = totalesDePresupuesto(p), cond = db.ajustes.condiciones || ''; firmandoP = p;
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
    prepararLienzo(); medirLienzo();
};
window.borrarTrazo = () => medirLienzo();
window.cerrarFirmaPresu = () => { document.getElementById('hoja-firma').classList.add('hidden'); firmandoP = null; };
window.guardarFirmaPresu = async () => {
    if (cerrandoFirma || !firmandoP) return;
    const p = firmandoP, nombre = elF('nombre').value.trim(), c = elF('lienzo');
    if (!nombre) { elF('aviso').textContent = 'Pon el nombre de quien firma.'; elF('nombre').focus(); return; }
    if (!hayTrazo) { elF('aviso').textContent = 'Falta la firma.'; return; }
    cerrandoFirma = true;
    try {
        await medios.set(claveFirma(p.id), c.toDataURL('image/png')); // primero la imagen: sin ella no se da por firmado
        p.firma = { nombre, f: new Date().toISOString(), ratio: c.width / c.height, cond: db.ajustes.condiciones || '' };
        if (estadoDe(p) === 'aceptado') apuntarHist(p, 'Firmado por ' + nombre); else ponerEstado(p, 'aceptado', 'Firmado por ' + nombre);
        asegurarGuardado(); cerrarFirmaPresu(); renderPresupuesto(); window.scrollTo(0, 0);
    } catch (e) { elF('aviso').textContent = 'No se ha podido guardar la firma: puede que no quede espacio en el móvil.'; }
    finally { cerrandoFirma = false; }
};
// Quita la firma y su imagen. Lo usan el botón, los cambios del presupuesto y el borrado
window.retirarFirma = (p) => { if (!p.firma) return; delete p.firma; medios.del(claveFirma(p.id)); };
window.quitarFirmaPresu = () => {
    if (!confirm('¿Quitar la firma de este presupuesto? No se puede recuperar.')) return;
    retirarFirma(presuVer); apuntarHist(presuVer, 'Firma quitada'); asegurarGuardado(); renderPresupuesto();
};
// Lo que el cliente ha firmado: si cambia algo de esto, la firma ya no vale
window.contenidoFirmado = (p) => JSON.stringify([p.nombreObra, p.fecha, p.iva, p.total, p.lineas.map(l => [l.tarea, l.zona, l.tipo, l.acabado, l.cantidad, l.precio, l.subtotal, detalleMedida(l), notasLinea(l)])]);
window.imagenFirma = (p) => p.firma ? medios.get(claveFirma(p.id)) : Promise.resolve(null);
