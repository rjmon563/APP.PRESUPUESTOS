// PresuPro · Obras con precios del cliente
// La constructora manda las partidas con medición y precio. Aquí se apunta lo hecho "a origen" (todo lo hecho hasta hoy)
// y la app resta lo ya facturado para saber cuánto toca facturar ahora.
'use strict';

let contrataAct = null; // obra abierta
let partidaEd = null;   // partida en edición
const UDS_PARTIDA = ['m²', 'ml', 'ud', 'h', 'PA'];

const precioPartida = (p) => redondear((p.m ? Number(p.pm) || 0 : 0) + (p.c ? Number(p.pc) || 0 : 0));
const laHago = (p) => precioPartida(p) > 0;
const ultimaCert = (o) => o.certs.length ? o.certs[o.certs.length - 1] : null;
const hechoAntes = (o, p) => { const c = ultimaCert(o); return c ? Number(c.hechos[p.id]) || 0 : 0; };
const pasado = (p) => redondear((Number(p.hecho) || 0) - (Number(p.med) || 0));

function totalesContrata(o) {
    const mias = o.partidas.filter(laHago), suma = (k) => redondear(mias.reduce((a, p) => a + redondear((Number(p[k]) || 0) * precioPartida(p)), 0));
    const c = ultimaCert(o), origen = suma('hecho'), anterior = c ? c.origen : 0, base = redondear(origen - anterior), iva = redondear(base * o.iva / 100);
    return { contratado: suma('med'), origen, anterior, base, iva, total: redondear(base + iva) };
}
window.totalesContrata = totalesContrata;

// ---------- En la ficha del cliente ----------
window.htmlContratas = (c) => `<p class="sub">Obras con precios del cliente</p>
    ${(c.contratas || []).slice().reverse().map(o => {
        const t = totalesContrata(o);
        return `<div class="presu"><button class="presu-main" onclick="abrirContrata(${o.id})">
            <div><b>${esc(o.nombre)}</b><small>${o.ref ? esc(o.ref) + ' · ' : ''}${o.partidas.length === 1 ? '1 partida' : o.partidas.length + ' partidas'}${t.base > 0 ? ' · por facturar ' + fNum(t.base) + ' €' : ''}</small></div>
            <div class="amount">${fNum(t.contratado)} €</div></button></div>`;
    }).join('')}
    <button class="btn btn-light" onclick="nuevaContrata()">Nueva obra con precios del cliente</button>`;

window.nuevaContrata = () => {
    const nombre = prompt('¿Nombre de la obra?', ''); if (!nombre || !nombre.trim()) return;
    if (!clienteActual.contratas) clienteActual.contratas = [];
    const o = { id: Date.now(), nombre: nombre.trim().toUpperCase(), ref: '', iva: 21, hago: 'c', partidas: [], certs: [] };
    clienteActual.contratas.push(o); asegurarGuardado(); abrirContrata(o.id);
};
window.abrirContrata = (id) => {
    contrataAct = (clienteActual.contratas || []).find(o => o.id === id); if (!contrataAct) return;
    renderContrata(); irAPantalla('contrata');
};
window.volverDeContrata = () => abrirExpediente(clienteActual.id);
window.renombrarContrata = () => {
    const n = prompt('Nombre de la obra', contrataAct.nombre); if (n === null) return;
    const r = prompt('Referencia del cliente (opcional)', contrataAct.ref); if (n.trim()) contrataAct.nombre = n.trim().toUpperCase();
    if (r !== null) contrataAct.ref = r.trim();
    asegurarGuardado(); renderContrata();
};
window.borrarContrata = () => {
    if (!confirm('¿Eliminar esta obra, con sus partidas y mediciones?')) return;
    clienteActual.contratas = clienteActual.contratas.filter(o => o !== contrataAct); contrataAct = null;
    asegurarGuardado(); volverDeContrata();
};

// ---------- Pantalla de la obra ----------
const segC = (titulo, ops, val, fn) => `<p class="modo-t">${titulo}</p><div class="seg" role="group" aria-label="${titulo}">${ops.map(([v, n]) => `<button class="${v === val ? 'on' : ''}" aria-pressed="${v === val}" onclick="${fn}('${v}')">${n}</button>`).join('')}</div>`;

const estadoPartida = (o, p) => {
    if (!laHago(p)) return 'No la haces tú: no suma.';
    const ant = hechoAntes(o, p), ahora = redondear((Number(p.hecho) || 0) - ant), exc = pasado(p);
    return [ant ? `Ya facturado: ${fNum(ant)} ${esc(p.u)}` : '', `Ahora: <b>${fNum(ahora)} ${esc(p.u)} · ${fNum(redondear(redondear((Number(p.hecho) || 0) * precioPartida(p)) - redondear(ant * precioPartida(p))))} €</b>`].filter(Boolean).join(' · ') +
        (ahora < 0 ? '<span class="aviso-exc">Es menos de lo que ya facturaste. Revísalo.</span>' : '') +
        (exc > 0 ? `<span class="aviso-exc">Te pasas ${fNum(exc)} ${esc(p.u)} de lo contratado. Pide que te lo aprueben por escrito.</span>` : '');
};
const htmlTotalesContrata = (o) => {
    const t = totalesContrata(o);
    return `<div class="ruler thin" aria-hidden="true"></div>
        <div class="kv"><span>Contratado</span><span>${fNum(t.contratado)} €</span></div>
        <div class="kv"><span>Hecho a origen</span><span>${fNum(t.origen)} €</span></div>
        <div class="kv"><span>Ya facturado</span><span>− ${fNum(t.anterior)} €</span></div>
        <div class="kv"><span>${o.iva ? 'IVA ' + o.iva + '%' : 'Sin IVA'}</span><span>${fNum(t.iva)} €</span></div>
        <p class="cont-l">Toca facturar ahora${o.iva ? ` (base ${fNum(t.base)} €)` : ''}</p><p class="cont-t">${fNum(t.total)} €</p>`;
};

function renderContrata() {
    const o = contrataAct;
    document.getElementById('contrata-cont').innerHTML = `
        <h2 class="work-title" onclick="renombrarContrata()">${esc(o.nombre)}</h2>
        <p class="small">${esc(clienteActual.nombre)}${o.ref ? ' · ' + esc(o.ref) : ''} · <button class="enlace" onclick="renombrarContrata()">Cambiar nombre o referencia</button></p>
        ${segC('Lo que hacéis en esta obra', [['c', 'Solo encintado'], ['m', 'Solo montaje'], ['mc', 'Todo']], o.hago, 'cambiarHago')}
        ${segC('IVA', [['21', '21%'], ['10', '10%'], ['0', 'Sin IVA']], String(o.iva), 'cambiarIvaContrata')}
        ${o.partidas.map(p => `<div class="line partida ${laHago(p) ? '' : 'no-hago'}">
            <b>${esc(p.t)}</b>
            <small>Contratado: ${fNum(p.med)} ${esc(p.u)}${laHago(p) ? ` × ${fNum(precioPartida(p))} € (${[p.m && p.pm > 0 ? 'montaje' : '', p.c && p.pc > 0 ? 'cinta' : ''].filter(Boolean).join(' + ')})` : ''}</small>
            ${laHago(p) ? `<label class="hecho"><span>Hecho hasta hoy (${esc(p.u)})</span><input type="text" inputmode="decimal" value="${aTexto(p.hecho || '')}" placeholder="0" oninput="cambiarHecho(${p.id}, this.value)"></label>` : ''}
            <small id="est-${p.id}">${estadoPartida(o, p)}</small>
            <div class="line-actions"><button class="mini" aria-label="Editar partida" onclick="editarPartida(${p.id})">${ICON.edit}</button><button class="mini del" aria-label="Eliminar partida" onclick="borrarPartida(${p.id})">${ICON.close}</button></div>
        </div>`).join('') || '<div class="empty">Copia aquí las partidas del documento de tu cliente, con su medición y su precio.</div>'}
        <button class="btn ${o.partidas.length ? 'btn-light' : 'btn-primary'}" onclick="editarPartida(0)">Añadir partida</button>
        ${o.partidas.length ? `<div id="contrata-total" class="total-card">${htmlTotalesContrata(o)}</div>
        <button class="btn btn-primary" style="margin-top:14px" onclick="cerrarMedicion()">Cerrar medición y sacar PDF</button>` : ''}
        ${o.certs.length ? `<p class="sub">Mediciones cerradas</p>${o.certs.slice().reverse().map((c, i) => `<div class="presu">
            <button class="presu-main" onclick="pdfMedicion(${c.id})"><div><b>Medición nº ${c.n}</b><small>${esc(c.fecha)} · a origen ${fNum(c.origen)} €</small></div><div class="amount">${fNum(c.total)} €</div></button>
            <button class="sq pdf" aria-label="PDF de la medición ${c.n}" onclick="pdfMedicion(${c.id})">PDF</button>
            ${i === 0 ? `<button class="sq del" aria-label="Eliminar la medición ${c.n}" onclick="borrarMedicion(${c.id})">${ICON.trash}</button>` : ''}</div>`).join('')}` : ''}
        <button class="btn-link-danger" onclick="borrarContrata()">Eliminar esta obra</button>`;
}

window.cambiarHago = (v) => {
    contrataAct.hago = v;
    contrataAct.partidas.forEach(p => { p.m = v.includes('m'); p.c = v.includes('c'); });
    asegurarGuardado(); renderContrata();
};
window.cambiarIvaContrata = (v) => { contrataAct.iva = Number(v); asegurarGuardado(); renderContrata(); };
window.cambiarHecho = (id, v) => {
    const p = contrataAct.partidas.find(x => x.id === id); if (!p) return;
    const n = numDec(v); p.hecho = n > 0 ? n : 0;
    asegurarGuardado();
    document.getElementById('est-' + id).innerHTML = estadoPartida(contrataAct, p);
    document.getElementById('contrata-total').innerHTML = htmlTotalesContrata(contrataAct);
};

// ---------- Partidas ----------
const elP = (k) => document.getElementById('partida-' + k);
window.editarPartida = (id) => {
    const p = contrataAct.partidas.find(x => x.id === id);
    partidaEd = p || null;
    document.getElementById('partida-titulo').textContent = p ? 'Editar partida' : 'Nueva partida';
    elP('t').value = p ? p.t : ''; elP('u').value = p ? p.u : 'm²';
    ['med', 'pm', 'pc'].forEach(k => { elP(k).value = p ? aTexto(p[k]) : ''; });
    elP('m').checked = p ? p.m : contrataAct.hago.includes('m'); elP('c').checked = p ? p.c : contrataAct.hago.includes('c');
    elP('aviso').textContent = '';
    elP('otra').classList.toggle('hidden', !!p);
    document.getElementById('hoja-partida').classList.remove('hidden');
};
window.cerrarPartida = () => { document.getElementById('hoja-partida').classList.add('hidden'); partidaEd = null; renderContrata(); };
window.guardarPartida = (otra) => {
    const t = elP('t').value.trim(), num = (k) => { const n = numDec(elP(k).value); return n > 0 ? n : 0; };
    const d = { t, u: elP('u').value, med: num('med'), pm: num('pm'), pc: num('pc'), m: elP('m').checked, c: elP('c').checked };
    if (!t) { elP('aviso').textContent = 'Escribe el concepto.'; return; }
    if (!d.pm && !d.pc) { elP('aviso').textContent = 'Pon el precio de montaje, el de cinta o los dos.'; return; }
    if (partidaEd) Object.assign(partidaEd, d);
    else contrataAct.partidas.push(Object.assign({ id: Date.now() * 1000 + Math.floor(Math.random() * 1000), hecho: 0 }, d));
    asegurarGuardado();
    if (otra) { renderContrata(); editarPartida(0); elP('t').focus(); } else cerrarPartida();
};
window.borrarPartida = (id) => {
    const p = contrataAct.partidas.find(x => x.id === id); if (!p) return;
    if (contrataAct.certs.some(c => Number(c.hechos[id]) > 0)) return alert('Esta partida ya está en una medición cerrada y no se puede borrar.');
    if (!confirm('¿Eliminar esta partida?')) return;
    contrataAct.partidas = contrataAct.partidas.filter(x => x !== p); asegurarGuardado(); renderContrata();
};

// ---------- Mediciones a origen ----------
let cerrandoMedicion = false;
window.cerrarMedicion = async () => {
    const o = contrataAct, t = totalesContrata(o); if (cerrandoMedicion) return;
    if (t.base === 0) return alert('No hay nada nuevo que facturar desde la última medición.');
    if (t.base < 0 && !confirm('El total a origen es menor que lo ya facturado. ¿Cerrar la medición igualmente?')) return;
    const exc = o.partidas.filter(p => laHago(p) && pasado(p) > 0).length;
    if (exc && !confirm(`${exc === 1 ? 'Hay 1 partida que pasa' : 'Hay ' + exc + ' partidas que pasan'} de lo contratado. ¿Cerrar la medición igualmente?`)) return;
    const c = {
        id: Date.now(), n: (ultimaCert(o) ? ultimaCert(o).n : 0) + 1, fecha: fechaES(hoyISO()), iva: o.iva, origen: t.origen, anterior: t.anterior, base: t.base, cuota: t.iva, total: t.total,
        hechos: Object.fromEntries(o.partidas.filter(laHago).map(p => [p.id, Number(p.hecho) || 0])),
        lineas: o.partidas.filter(p => laHago(p) && (p.hecho > 0 || hechoAntes(o, p) > 0)).map(p => ({ t: p.t, u: p.u, q: Number(p.hecho) || 0, ant: hechoAntes(o, p), pr: precioPartida(p), q1: [p.m && p.pm > 0 ? 'Montaje' : '', p.c && p.pc > 0 ? 'Encintado' : ''].filter(Boolean).join(' y ').replace('y E', 'y e') }))
    };
    o.certs.push(c); asegurarGuardado(); renderContrata();
    await pdfMedicion(c.id);
};
window.borrarMedicion = (id) => {
    if (!confirm('¿Eliminar la última medición? Lo que tenía volverá a salir como pendiente de facturar.')) return;
    contrataAct.certs = contrataAct.certs.filter(c => c.id !== id); asegurarGuardado(); renderContrata();
};
window.pdfMedicion = async (id) => {
    const c = contrataAct.certs.find(x => x.id === id); if (!c || cerrandoMedicion) return;
    cerrandoMedicion = true;
    try { await pdfDeHtml(htmlMedicion(contrataAct, c, clienteActual), `Medicion_${c.n}_${contrataAct.nombre.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 30)}.pdf`, 'Medición ' + c.n, 'Adjunto medición a origen.'); }
    finally { cerrandoMedicion = false; }
};

function htmlMedicion(o, c, cli) {
    const td = 'padding:6px 4px;border-bottom:1px solid #e2e8f0;', der = td + 'text-align:right;white-space:nowrap;', th = (t, d) => `<th style="padding:6px 4px;text-align:${d ? 'right' : 'left'};">${t}</th>`;
    const fila = (a, b, e = '') => `<tr><td style="padding:4px;${e}">${a}</td><td style="padding:4px;text-align:right;white-space:nowrap;${e}">${b}</td></tr>`;
    const datos = (...v) => v.filter(Boolean).map(esc).join(' · ');
    return `<div style="font-family:Helvetica,Arial,sans-serif;color:#0f172a;background:#fff;font-size:10px;padding:4mm;width:182mm;">
        <div style="height:6px;background:#ffc20e;margin-bottom:14px;"></div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:18px;"><tr>
            <td style="vertical-align:top;">${htmlCabeceraEmpresa()}</td>
            <td style="vertical-align:top;text-align:right;"><div style="font-size:18px;font-weight:900;">MEDICIÓN A ORIGEN</div><div style="margin-top:4px;line-height:1.5;">Nº <b>${c.n}</b><br>Fecha: ${esc(c.fecha)}</div></td>
        </tr></table>
        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;"><tr>
            <td style="width:50%;vertical-align:top;background:#f1f5f9;padding:10px;"><div style="font-size:8px;font-weight:900;color:#64748b;margin-bottom:4px;">CLIENTE</div><b>${esc(cli.nombre)}</b><br>${cli.cif ? 'CIF/NIF: ' + esc(cli.cif) + '<br>' : ''}${datos(cli.dir, cli.cp)}</td>
            <td style="width:3%"></td>
            <td style="vertical-align:top;background:#f1f5f9;padding:10px;"><div style="font-size:8px;font-weight:900;color:#64748b;margin-bottom:4px;">OBRA</div><b>${esc(o.nombre)}</b>${o.ref ? '<br>Ref. ' + esc(o.ref) : ''}</td>
        </tr></table>
        <table style="width:100%;border-collapse:collapse;"><thead><tr style="background:#0b3a6e;color:#fff;font-size:8px;">${th('CONCEPTO')}${th('A ORIGEN', 1)}${th('ANTERIOR', 1)}${th('ACTUAL', 1)}${th('PRECIO', 1)}${th('IMPORTE A ORIGEN', 1)}</tr></thead><tbody>
            ${c.lineas.map(l => `<tr><td style="${td}">${esc(l.t)}<br><span style="color:#64748b;font-size:9px;">${esc(l.q1)}</span></td><td style="${der}">${fNum(l.q)} ${esc(l.u)}</td><td style="${der}">${fNum(l.ant)}</td><td style="${der}">${fNum(redondear(l.q - l.ant))}</td><td style="${der}">${fNum(l.pr)} €</td><td style="${der}"><b>${fNum(redondear(l.q * l.pr))} €</b></td></tr>`).join('')}
        </tbody></table>
        <table style="width:50%;margin:14px 0 0 auto;border-collapse:collapse;">
            ${fila('Total a origen', fNum(c.origen) + ' €')}${fila('Medición anterior', '− ' + fNum(c.anterior) + ' €')}${fila('Importe de esta medición', fNum(c.base) + ' €', 'font-weight:900;')}
            ${c.iva ? fila('IVA ' + c.iva + '%', fNum(c.cuota) + ' €') : fila('IVA no incluido', '')}${fila('TOTAL', fNum(c.total) + ' €', 'font-size:13px;font-weight:900;border-top:2px solid #0f172a;')}
        </table>
        <div style="margin-top:22px;font-size:8.5px;color:#475569;">Este documento es una medición de trabajos, no una factura.</div>
        <table style="width:100%;margin-top:40px;border-collapse:collapse;"><tr><td style="width:45%;border-top:1px solid #94a3b8;padding-top:4px;font-size:8px;color:#64748b;">Firma empresa</td><td></td><td style="width:45%;border-top:1px solid #94a3b8;padding-top:4px;font-size:8px;color:#64748b;">Conforme cliente</td></tr></table>
    </div>`;
}
