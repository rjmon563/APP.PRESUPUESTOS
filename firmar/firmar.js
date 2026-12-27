// Página donde el cliente ve el presupuesto y lo firma con el dedo. No usa cookies, ni cuentas, ni avisos de uso.
// Lo que se ve sale de la foto congelada al crear el enlace, no de lo que tenga la empresa ahora.
'use strict';
(() => {
    const cont = document.getElementById('cont'), codigo = location.hash.slice(1), ejemplo = codigo === 'ejemplo';
    // Crea elementos con texto, nunca con HTML: nada de lo que venga escrito en el presupuesto se ejecuta
    const h = (t, a, ...hijos) => { const e = document.createElement(t); Object.entries(a || {}).forEach(([k, v]) => { if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }); hijos.flat().forEach(x => { if (x != null && x !== '') e.append(x); }); return e; };
    const pon = (...v) => { cont.replaceChildren(...v.flat().filter(Boolean)); window.scrollTo(0, 0); };
    const fechaHora = (ms) => { const d = new Date(ms), z = (n) => String(n).padStart(2, '0'); return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} a las ${z(d.getHours())}:${z(d.getMinutes())}`; };
    const aviso = (titulo, texto, ...mas) => pon(h('div', { className: 'caja' }, h('h1', {}, titulo), h('p', {}, texto), mas));
    let k = null, foto = null, huella = '', intento = '';

    // Ejemplo: el «servidor» está en esta misma página y desaparece al cerrarla
    const memoria = { estado: 'pendiente' };
    const servidor = {
        ver: async () => ejemplo ? Object.assign({}, memoria) : Cifra.llamar('ver', { id: k.id, prueba: k.prueba }),
        responder: async (tipo, datos) => {
            if (ejemplo) { if (memoria.estado === 'pendiente') Object.assign(memoria, { estado: tipo, claro: datos, respondido: Date.now() }); return Object.assign({ mio: true }, memoria); }
            return Cifra.llamar('responder', { id: k.id, prueba: k.prueba, tipo, intento, respuesta: await Cifra.cerrar(k, 'respuesta', datos) });
        }
    };

    async function empezar() {
        if (ejemplo) { document.getElementById('cinta').hidden = false; foto = window.EJEMPLO_FIRMA; huella = await Cifra.sha(JSON.stringify(foto)); return pintar(); }
        if (!Cifra.vale(codigo)) return aviso('El enlace no está completo', 'Ábrelo otra vez desde el mensaje que te mandaron. Si sigue igual, pide a la empresa uno nuevo.');
        if (!SERVIDOR_FIRMA) return aviso('Este enlace no está disponible', 'Pide a la empresa que te lo mande otra vez.');
        try { k = await Cifra.derivar(codigo); await enseñar(await servidor.ver()); }
        catch (e) { if (e.red) sinConexion(e.limite); else aviso('No se ha podido abrir el presupuesto', 'Pide a la empresa un enlace nuevo. No se ha firmado nada.'); }
    }
    const sinConexion = (lleno) => aviso(lleno ? 'Demasiados intentos seguidos' : 'No hay conexión', lleno ? 'Espera un minuto y vuelve a probar. No se ha firmado nada.' : 'No se ha podido abrir el presupuesto. Comprueba el wifi o los datos y vuelve a probar. No se ha firmado nada.', h('button', { type: 'button', onclick: () => { pon(h('p', { className: 'centro' }, 'Abriendo el presupuesto…')); empezar(); } }, 'Volver a probar'));
    async function enseñar(r) {
        if (r.estado === 'caducado') return aviso('Este enlace ha caducado', 'Los enlaces valen 14 días. Pide a la empresa que te mande uno nuevo.');
        if (r.estado === 'anulado') return aviso('Este enlace ya no vale', 'La empresa lo ha anulado, normalmente porque ha cambiado el presupuesto. Pídele el enlace nuevo.');
        if (r.estado === 'rechazado') return aviso('Ya has contestado a este presupuesto', 'Dijiste que no lo aceptas o que quieres cambios. La empresa te mandará otro enlace si lo cambia.');
        if (r.foto) { foto = await Cifra.abrir(k, 'foto', r.foto); huella = await Cifra.sha(JSON.stringify(foto)); }
        if (r.estado === 'pendiente' && foto) return pintar();
        if (r.estado === 'firmado' && foto) return firmado(await Cifra.abrir(k, 'respuesta', r.respuesta), r.respondido, true);
        aviso('Este enlace no existe o ya se ha borrado', 'Pide a la empresa que te mande uno nuevo.');
    }

    // ---------- El presupuesto ----------
    const fila = (a, b, d) => h('div', { className: 'fila' }, h('span', {}, a, d ? h('small', {}, d) : null), h('span', {}, b));
    const cabecera = () => h('div', { className: 'caja' }, h('p', { className: 'empresa' }, foto.empresa.nombre || 'Presupuesto'), h('h1', {}, 'Presupuesto nº ' + foto.numero), h('p', { className: 'total' }, foto.total),
        h('p', { className: 'gris' }, foto.iva ? 'IVA incluido' : 'IVA no incluido', ' · ' + foto.fecha), detalle());
    const detalle = () => h('details', {}, h('summary', {}, 'Ver presupuesto'),
        h('p', {}, h('b', {}, foto.obra), h('br'), 'Para: ' + [foto.cliente.nombre, foto.cliente.cif, foto.cliente.dir].filter(Boolean).join(' · ')),
        foto.lineas.map(l => fila(l.t, l.s, [`${l.q} × ${l.p}`, l.d].filter(Boolean).join(' · '))),
        foto.ajuste ? fila('Ajuste / redondeo', foto.ajuste) : null, fila('Base imponible', foto.base), fila(foto.iva ? `IVA ${foto.iva} %` : 'IVA no incluido', foto.cuota), fila('TOTAL', foto.total),
        foto.fuera ? h('p', { className: 'cond' }, h('b', {}, 'No incluido: '), foto.fuera) : null, foto.cond ? h('p', { className: 'cond' }, h('b', {}, 'Condiciones'), '\n' + foto.cond) : null,
        h('p', { className: 'gris', style: 'margin-top:12px' }, [foto.empresa.nombre, foto.empresa.cif, foto.empresa.dir, foto.empresa.tel, foto.empresa.email].filter(Boolean).join(' · ')));

    // Aviso de privacidad. BORRADOR hasta que lo revise la gestoría. Al cambiar el texto, cambiar AVISO: va dentro de la respuesta y dice qué texto leyó el cliente
    const AVISO = 'borrador-2026-12-27';
    function privacidad() {
        const e = foto.empresa, contacto = [e.tel, e.email].filter(Boolean).join(' · '), t = (a, b) => h('p', { className: 'legal' }, h('b', {}, a), h('br'), b);
        return h('details', { id: 'privacidad' }, h('summary', {}, 'Qué hacemos con tus datos'),
            t('Quién responde de ellos', [e.nombre, e.cif, e.dir, contacto].filter(Boolean).join(' · ')),
            t('Para qué', 'Para enseñarte este presupuesto, recoger tu respuesta y guardar constancia de ella. Hace falta para preparar el trabajo que has pedido y, si lo aceptas, hacerlo. No se usan para publicidad.'),
            t('Qué datos', 'Los del presupuesto (tu nombre y los datos de contacto y de la obra que salen en él) y los de tu respuesta: nombre, firma dibujada o comentario, fecha y hora.'),
            t('Dónde están', 'El presupuesto y tu respuesta se guardan cifrados en una base de datos de Cloudflare situada en la Unión Europea. La llave va en el enlace que has recibido, así que Cloudflare no puede leerlos. No reenvíes el enlace: quien lo tenga puede abrir el presupuesto.'),
            t('Datos técnicos', 'Esta página está en GitHub Pages y la respuesta la recoge Cloudflare. Como cualquier web, los dos reciben tu dirección IP y datos técnicos de la conexión, y pueden tratarlos fuera de la Unión Europea. La empresa no los recibe.'),
            t('Cuánto tiempo', 'Si no contestas, el enlace caduca a los 14 días y se borra 7 después. Si contestas, se borra de internet a los 30 días de recogerlo la empresa, o a los 90 si no lo recoge. La copia de seguridad de la base de datos puede conservarlo, cifrado, 7 días más. La empresa guarda en su móvil y en sus copias el presupuesto y tu respuesta el tiempo que necesite para el trabajo y para cumplir la ley.'),
            t('Tus derechos', `Puedes pedir ver, corregir, borrar o llevarte tus datos, y oponerte a que se usen o limitarlo${contacto ? ', en ' + contacto : ''}. Si crees que no se ha hecho bien, puedes reclamar a la Agencia Española de Protección de Datos (www.aepd.es).`));
    }

    function lienzo(c, cambio) {
        const g = c.getContext('2d'); let trazos = [], w = 0, alto = 0, dedo = null;
        const raya = (t, desde) => { g.beginPath(); g.moveTo(...t[Math.max(0, desde - 1)]); for (let i = desde; i < t.length; i++) g.lineTo(...t[i]); g.stroke(); };
        const pintarTodo = () => {
            const r = c.getBoundingClientRect(), e = window.devicePixelRatio || 1; if (!r.width) return;
            if (w && (r.width < w || r.height < alto)) { const m = Math.min(r.width / w, r.height / alto); trazos.forEach(t => t.forEach(p => { p[0] *= m; p[1] *= m; })); }
            w = r.width; alto = r.height; c.width = Math.round(w * e); c.height = Math.round(alto * e); g.setTransform(e, 0, 0, e, 0, 0); g.lineWidth = 2.6; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#0e2238'; trazos.forEach(t => raya(t, 0));
        };
        const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
        c.addEventListener('pointerdown', e => { if (dedo !== null || c.dataset.quieto) return; dedo = e.pointerId; try { c.setPointerCapture(dedo); } catch (_) { } if (document.activeElement) document.activeElement.blur(); trazos.push([pos(e)]); e.preventDefault(); cambio(); });
        c.addEventListener('pointermove', e => { if (e.pointerId !== dedo) return; const t = trazos[trazos.length - 1]; t.push(pos(e)); raya(t, t.length - 1); e.preventDefault(); });
        ['pointerup', 'pointercancel'].forEach(n => c.addEventListener(n, e => { if (e.pointerId !== dedo) return; dedo = null; if (trazos.length && trazos[trazos.length - 1].length < 2) trazos.pop(); pintarTodo(); cambio(); }));
        ['touchstart', 'touchmove'].forEach(n => c.addEventListener(n, e => e.preventDefault(), { passive: false })); // que la página no se mueva ni haga zoom al firmar
        new ResizeObserver(() => { const r = c.getBoundingClientRect(); if (Math.abs(r.width - w) > 1 || Math.abs(r.height - alto) > 1) pintarTodo(); }).observe(c);
        const largo = () => trazos.reduce((s, t) => s + t.reduce((a, p, i) => i ? a + Math.hypot(p[0] - t[i - 1][0], p[1] - t[i - 1][1]) : 0, 0), 0);
        const ancho = () => { const v = trazos.flat(); return v.length ? Math.max(...v.map(p => p[0])) - Math.min(...v.map(p => p[0])) : 0; };
        return { vacio: () => !trazos.length, vale: () => largo() >= 60 && ancho() >= 25, borrar: () => { trazos = []; pintarTodo(); cambio(); }, deshacer: () => { trazos.pop(); pintarTodo(); cambio(); }, dibujo: () => ({ firma: c.toDataURL('image/png'), ratio: c.width / c.height }) };
    }

    function pintar() {
        intento = Cifra.azar(32); let enviando = false;
        const nombre = h('input', { type: 'text', id: 'nombre', autocomplete: 'name', maxLength: 120, autocapitalize: 'words' });
        const c = h('canvas', { 'aria-label': 'Firma aquí con el dedo' }), pista = h('span', {}, 'Firma aquí con el dedo'), marca = h('input', { type: 'checkbox', id: 'acepto' }), dice = h('p', { className: 'aviso', role: 'alert', id: 'aviso' });
        const borra = h('button', { type: 'button', id: 'borrar', onclick: () => f.borrar() }, 'Borrar firma'), deshace = h('button', { type: 'button', id: 'deshacer', onclick: () => f.deshacer() }, 'Deshacer último trazo'), firma = h('button', { type: 'button', className: 'grande', id: 'firmar', onclick: () => firmar() }, 'Acepto y firmo');
        const f = lienzo(c, () => { pista.hidden = !f.vacio(); borra.disabled = deshace.disabled = f.vacio(); dice.textContent = ''; });
        borra.disabled = deshace.disabled = true;
        const texto = h('textarea', { id: 'comentario', maxLength: 1000 }), diceNo = h('p', { className: 'aviso', role: 'alert' }), manda = h('button', { type: 'button', id: 'rechazar', onclick: () => rechazar() }, 'Enviar respuesta');
        const quieto = (si) => { enviando = si; [nombre, marca, borra, deshace, firma, texto, manda].forEach(e => { e.disabled = si; }); if (si) c.dataset.quieto = '1'; else { delete c.dataset.quieto; borra.disabled = deshace.disabled = f.vacio(); } firma.textContent = si ? 'Enviando…' : 'Acepto y firmo'; };
        const falta = (t, e) => { dice.textContent = t; if (e) e.focus(); };
        async function manda1(tipo, datos, donde) {
            if (enviando) return; quieto(true); donde.textContent = '';
            let r; try { r = await servidor.responder(tipo, datos); }
            catch (e) { quieto(false); donde.textContent = `No se ha podido confirmar el envío. ${tipo === 'firmado' ? 'Tu firma sigue aquí' : 'Tu respuesta sigue aquí'}: ${e.limite ? 'espera un minuto' : 'comprueba la conexión'} y pulsa otra vez.`; return; } // el reintento lleva el mismo número y no duplica
            if (r.error) { quieto(false); donde.textContent = 'No se ha podido enviar. Pulsa otra vez; si sigue igual, avisa a la empresa.'; return; }
            if (r.estado === 'firmado') return firmado(ejemplo ? r.claro : await Cifra.abrir(k, 'respuesta', r.respuesta), r.respondido, !r.mio);
            if (r.estado === 'rechazado' && r.mio) return aviso('Respuesta enviada', `Le hemos dicho a ${foto.empresa.nombre || 'la empresa'} que no lo aceptas o que quieres cambios. No has firmado nada.`, datos.comentario ? h('p', { className: 'gris' }, '«' + datos.comentario + '»') : null, vista(`No aceptado${datos.comentario ? ': «' + datos.comentario + '»' : ''}`));
            return enseñar(r); // caducado, anulado o contestado desde otro sitio
        }
        function firmar() {
            const n = nombre.value.trim();
            if (n.length < 3) return falta('Escribe tu nombre y apellidos.', nombre);
            if (f.vacio()) return falta('Falta tu firma en el recuadro.');
            if (!f.vale()) return falta('La firma es demasiado corta. Bórrala y firma otra vez.');
            if (!marca.checked) return falta('Marca la casilla para aceptar el presupuesto.', marca);
            return manda1('firmado', Object.assign({ v: 1, nombre: n, h: huella, total: foto.total, aviso: AVISO }, f.dibujo()), dice);
        }
        const rechazar = () => manda1('rechazado', { v: 1, h: huella, aviso: AVISO, comentario: texto.value.trim() }, diceNo);
        pon(cabecera(),
            h('div', { className: 'caja' }, h('h2', {}, 'Si estás de acuerdo, escribe tu nombre, firma con el dedo y pulsa «Acepto y firmo»'),
                h('label', {}, 'Nombre y apellidos', nombre), h('div', { className: 'recuadro' }, c, pista), h('div', { className: 'dos' }, borra, deshace),
                h('label', { className: 'acepto' }, marca, h('span', {}, `Acepto el presupuesto nº ${foto.numero} por ${foto.total}${foto.iva ? ', IVA incluido' : ', IVA no incluido'}`)),
                h('p', { className: 'legal' }, `${foto.empresa.nombre || 'La empresa'} guarda tu nombre, tu firma, la fecha y la hora para dejar constancia de lo que contestas a este presupuesto. Es una firma dibujada, no un certificado digital. No te pediremos DNI, claves ni datos del banco.`), privacidad(), dice, firma),
            h('details', { className: 'caja', style: 'margin-top:0', id: 'no' }, h('summary', {}, 'No lo acepto / quiero cambios'), h('label', {}, '¿Qué cambiarías? (opcional)', texto), diceNo, manda));
    }

    // ---------- Firmado ----------
    // Solo en el ejemplo: lo que vería la empresa en su PresuPro
    const vista = (t) => ejemplo ? h('div', { style: 'margin-top:14px;border-top:1px solid #d3dae1;padding-top:12px' }, h('h2', {}, 'Así lo vería la empresa'), h('p', {}, t), h('button', { type: 'button', onclick: () => location.reload() }, 'Repetir el ejemplo')) : null;
    function firmado(r, cuando, yaEstaba) {
        const copia = h('button', { type: 'button', id: 'copia', disabled: true }, 'Preparando tu copia…'), dice = h('p', { className: 'aviso', role: 'alert' });
        pon(h('div', { className: 'caja' }, h('h1', { className: 'bien' }, yaEstaba ? 'Este presupuesto ya está firmado' : 'Gracias, presupuesto firmado'),
            fila('Presupuesto', 'nº ' + foto.numero), fila('Total aceptado', foto.total), fila('Firmado por', r.nombre), fila('Fecha', fechaHora(cuando)), h('p', { className: 'huella', style: 'margin-top:10px' }, 'Huella del presupuesto: ' + huella), copia, dice,
            h('p', { className: 'legal' }, 'Guarda tu copia: el enlace no la conserva para siempre. Este enlace ya no permite firmar otra vez.'), vista(`Firmado por enlace por ${r.nombre}, ${fechaHora(cuando)}, ${foto.total}. Pasa a «Aceptado».`)));
        const nombre = `Presupuesto_${foto.numero.replace(/[^\w-]/g, '')}_firmado.pdf`;
        const prepara = async () => {
            copia.disabled = true; copia.textContent = 'Preparando tu copia…'; dice.textContent = '';
            try {
                const pdf = new File([await hacerPDF(r, cuando)], nombre, { type: 'application/pdf' });
                copia.textContent = 'Guardar mi copia'; copia.disabled = false;
                copia.onclick = async () => {
                    if (navigator.canShare && navigator.canShare({ files: [pdf] })) { try { await navigator.share({ files: [pdf] }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
                    const u = URL.createObjectURL(pdf), a = h('a', { href: u, download: nombre }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
                };
            } catch (e) { copia.textContent = 'Volver a preparar mi copia'; copia.disabled = false; copia.onclick = prepara; dice.textContent = 'La firma está enviada, pero la copia no se ha podido preparar.'; }
        };
        prepara();
    }
    let libreria = null;
    async function hacerPDF(r, cuando) {
        if (!libreria) libreria = new Promise((ok, ko) => { const s = h('script', { src: '../app/libs/html2pdf.bundle.min.js' }); s.onload = ok; s.onerror = () => { libreria = null; s.remove(); ko(new Error('pdf')); }; document.head.append(s); });
        await libreria;
        // El mismo papel del PDF de la empresa. Se limpia de todo lo que no sea texto, tablas e imágenes incrustadas; además, la página no deja ejecutar nada de fuera
        const doc = new DOMParser().parseFromString(foto.papel, 'text/html');
        doc.querySelectorAll('*').forEach(e => { if (!/^(HTML|HEAD|BODY|DIV|TABLE|THEAD|TBODY|TR|TD|TH|B|BR|SPAN|IMG)$/.test(e.tagName)) return e.remove(); [...e.attributes].forEach(a => { if (!/^(style|colspan)$/.test(a.name) && !(a.name === 'src' && /^data:image\/(png|jpeg);base64,/.test(a.value))) e.removeAttribute(a.name); }); });
        const hoja = document.importNode(doc.body.firstElementChild, true), caja = h('div', { className: 'papel' }, hoja), tabla = hoja.lastElementChild, sitio = tabla.querySelector('td:last-child');
        const an = Math.min(250, 72 * r.ratio), img = h('img', { src: r.firma, style: `display:block;width:${an}px;height:${an / r.ratio}px;margin-top:4px` });
        await img.decode();
        sitio.append(img, h('b', { style: 'color:#0f172a;font-size:10px' }, r.nombre), h('br'), 'Firmado por enlace el ' + fechaHora(cuando), h('br'), h('span', { style: 'font-size:7px;overflow-wrap:anywhere' }, 'Huella: ' + huella.slice(0, 32) + ' ' + huella.slice(32)));
        document.body.append(caja);
        try { return await html2pdf().set({ margin: 10, image: { type: 'jpeg', quality: 0.98 }, html2canvas: { scale: 2, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0 }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }, pagebreak: { mode: ['css', 'legacy'], avoid: 'tr' } }).from(hoja).output('blob'); }
        finally { caja.remove(); }
    }
    window.addEventListener('hashchange', () => location.reload());
    empezar();
})();
