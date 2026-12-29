// PresuPro · Partidas propias: extras con tu precio, guardados para meterlos en un presupuesto sin escribirlos otra vez
// Van en db.partidas, junto al resto de datos y en la copia de seguridad. En el presupuesto entran como un extra normal: no calculan materiales
'use strict';

const UNIDADES_PROPIAS = ['ud', 'ml', 'm²', 'h'];
const misPartidas = () => Array.isArray(db.partidas) ? db.partidas : [];
const elP = (k) => document.getElementById('hpropia-' + k);
let propiaAbierta = null, propiaModo = '';

function renderMisPartidas() {
    const caja = document.getElementById('mis-partidas'); if (!caja) return;
    const v = misPartidas();
    caja.innerHTML = '<p class="sub">Mis partidas</p>' + (v.length ? '' : '<p class="small">Guarda aquí tus extras con su precio (cantonera, cajón, retirada, horas…) y mételos sin escribirlos otra vez.</p>') +
        v.map(p => `<div class="propia"><button class="propia-mas" onclick="usarPropia(${p.id})"><b>${esc(p.nombre)}</b><span>${fNum(p.precio)} €/${esc(p.unidad)}</span></button><button class="propia-ed" onclick="editarPropia(${p.id})">Editar</button></div>`).join('') +
        '<button class="btn btn-light" onclick="editarPropia()">+ Guardar una partida nueva</button>';
}
const pintarBotones = window.renderBotones;
window.renderBotones = () => { pintarBotones(); renderMisPartidas(); };

const buscarPropia = (id) => { const p = misPartidas().find(x => x.id === id); if (!p) { alert('Esa partida ya no está.'); renderMisPartidas(); } return p; };
function abrirPropia(modo, p) {
    propiaModo = modo; propiaAbierta = p ? p.id : null;
    const usar = modo === 'usar';
    elP('titulo').textContent = usar ? p.nombre : p ? 'Editar partida' : 'Partida nueva';
    elP('caja-editar').classList.toggle('hidden', usar); elP('caja-usar').classList.toggle('hidden', !usar); elP('borrar').classList.toggle('hidden', usar || !p);
    elP('nombre').value = p ? p.nombre : ''; elP('unidad').value = p ? p.unidad : 'ud';
    elP('precio').value = elP('precio-usar').value = p ? String(p.precio).replace('.', ',') : ''; elP('cantidad').value = '1';
    elP('lab-cantidad').textContent = 'Cantidad' + (p ? ' (' + p.unidad + ')' : '');
    elP('ok').textContent = usar ? 'Añadir al presupuesto' : 'Guardar'; elP('aviso').textContent = '';
    document.getElementById('hoja-propia').classList.remove('hidden');
    sumaPropia(); if (usar) { elP('cantidad').focus(); elP('cantidad').select(); }
}
window.usarPropia = (id) => { const p = buscarPropia(id); if (p) abrirPropia('usar', p); };
window.editarPropia = (id) => { if (id === undefined) return abrirPropia('editar', null); const p = buscarPropia(id); if (p) abrirPropia('editar', p); };
window.cerrarPropia = () => { document.getElementById('hoja-propia').classList.add('hidden'); propiaAbierta = null; propiaModo = ''; };
window.sumaPropia = () => { const n = numDec(elP('cantidad').value), e = numDec(elP('precio-usar').value); elP('total').textContent = propiaModo === 'usar' && n > 0 && e > 0 ? `${fNum(redondear(redondear(n) * redondear(e)))} €` : ''; };
window.aceptarPropia = () => {
    const mal = (t) => { elP('aviso').textContent = t; }, MAX = 1e6;
    if (propiaModo === 'usar') {
        const p = buscarPropia(propiaAbierta); if (!p) return cerrarPropia();
        const n = redondear(numDec(elP('cantidad').value)), e = redondear(numDec(elP('precio-usar').value));
        if (!(n > 0 && n < MAX)) return mal('Pon la cantidad.');
        if (!(e > 0 && e < MAX)) return mal('Pon el precio.');
        const l = { id: Date.now(), tipo: 'extras', tarea: p.nombre, zona: '', nombre: `${CONFIG_MEDIDAS.extras.i} ${p.nombre}`, m1: n, m2: null, unidad: p.unidad, cantidad: n, precio: e, subtotal: redondear(n * e) };
        while (obraEnCurso.lineas.some(x => x.id === l.id)) l.id++;
        obraEnCurso.lineas.push(l); obraEnCurso.totalManual = null;
        cerrarPropia(); renderMedidas(); guardarBorrador(); return;
    }
    const nombre = elP('nombre').value.trim().toUpperCase(), precio = redondear(numDec(elP('precio').value)), unidad = elP('unidad').value;
    if (!nombre) return mal('Pon el nombre.');
    if (!(precio > 0 && precio < MAX)) return mal('Pon tu precio.');
    if (misPartidas().some(x => x.id !== propiaAbierta && x.nombre === nombre && x.unidad === unidad)) return mal('Ya tienes una partida con ese nombre y esa unidad.');
    const v = misPartidas().slice(), i = v.findIndex(x => x.id === propiaAbierta);
    if (i >= 0) v[i] = Object.assign({}, v[i], { nombre, unidad, precio }); else v.push({ id: idN(), nombre, unidad, precio });
    db.partidas = v;
    if (!guardarTodo()) return mal('No se ha guardado. Libera espacio y vuelve a tocar Guardar.');
    cerrarPropia(); renderMisPartidas();
};
window.borrarPropia = () => {
    const p = buscarPropia(propiaAbierta); if (!p) return cerrarPropia();
    if (!confirm(`¿Quitar «${p.nombre}» de tus partidas? Los presupuestos que ya la llevan no cambian.`)) return;
    db.partidas = misPartidas().filter(x => x.id !== p.id);
    if (!guardarTodo()) { elP('aviso').textContent = 'No se ha podido quitar.'; return; }
    cerrarPropia(); renderMisPartidas();
};
