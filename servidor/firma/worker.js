// PresuPro · Servidor de la firma por enlace (Cloudflare Workers + D1). PREPARADO, SIN DESPLEGAR.
// Guarda textos cifrados que no puede leer: la llave va en el enlace, detrás de #, y nunca llega aquí.
// Todo es POST con JSON en el cuerpo, para que ni identificadores ni pruebas queden en direcciones ni registros.
const DIA = 86400000;
const PLAZOS = { caduca: 14 * DIA, trasCaducar: 7 * DIA, sinRecoger: 90 * DIA, recogido: 30 * DIA, anulado: 7 * DIA };
const MAX_FOTO = 1000000, MAX_RESPUESTA = 600000;
const MAX_DIA = 50; // enlaces nuevos en 24 horas: si se filtra la clave, no se puede llenar la base
// Límites por minuto (wrangler.toml). Son aproximados y cada centro de Cloudflare cuenta por su lado
const LIMITE = { crear: 'LIM_CREAR', recoger: 'LIM_EMPRESA', anular: 'LIM_EMPRESA', recogido: 'LIM_EMPRESA', ver: 'LIM_VER', responder: 'LIM_RESPONDER' };
const CLAVE_BUENA = /^[\w-]{32,200}$/;
const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(t))))].map(x => x.toString(16).padStart(2, '0')).join('');
const b64 = (x) => typeof x === 'string' && /^[\w-]{43}$/.test(x), hex = (x) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x), cifrado = (x, max) => typeof x === 'string' && x.length <= max && /^[\w-]{16}\.[\w-]+$/.test(x);
const estadoDe = (f, ahora) => f.estado === 'pendiente' && ahora >= f.caduca ? 'caducado' : f.estado;

export async function atender(req, env, ahora) {
    const origen = env.ORIGEN, cab = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': origen, 'Vary': 'Origin' };
    const di = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: cab });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: Object.assign({ 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400' }, cab) });
    if (req.method !== 'POST') return di({ error: 'metodo' }, 405);
    if (Number(req.headers.get('Content-Length')) > MAX_FOTO + 2000) return di({ error: 'grande' }, 413);
    let d; try { d = await req.json(); } catch (e) { return di({ error: 'datos' }, 400); }
    if (!d || typeof d !== 'object' || !Object.hasOwn(LIMITE, d.op)) return di({ error: 'datos' }, 400);
    // La IP solo se usa para contar, resumida y sin guardarla en la base ni en registros
    const lim = env[LIMITE[d.op]], pasa = async (k) => (await lim.limit({ key: d.op + ':' + (await sha(k)).slice(0, 32) })).success;
    if (!await pasa('ip:' + (req.headers.get('CF-Connecting-IP') || '')) || (d.op === 'responder' && b64(d.id) && !await pasa('enlace:' + d.id))) return di({ error: 'limite' }, 429);
    const db = env.DB, uno = (sql, ...v) => db.prepare(sql).bind(...v).first(), haz = async (sql, ...v) => (await db.prepare(sql).bind(...v).run()).meta.changes;
    const fila = (id) => uno('SELECT * FROM enlaces WHERE id = ? AND borrar > ?', id, ahora);

    if (d.op === 'crear') { // solo la empresa, con su clave
        const c = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
        if (!CLAVE_BUENA.test(env.CLAVE_EMPRESA || '') || await sha(c) !== await sha(env.CLAVE_EMPRESA)) return di({ error: 'clave' }, 401);
        if (!b64(d.id) || !hex(d.pruebaH) || !hex(d.duenoH) || !cifrado(d.foto, MAX_FOTO)) return di({ error: 'datos' }, 400);
        if ((await uno('SELECT COUNT(*) AS n FROM enlaces WHERE creado > ?', ahora - DIA)).n >= MAX_DIA && !await fila(d.id)) return di({ error: 'dia' }, 429);
        const caduca = ahora + PLAZOS.caduca;
        const n = await haz("INSERT INTO enlaces (id, prueba_h, dueno_h, estado, creado, caduca, borrar, foto) VALUES (?, ?, ?, 'pendiente', ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING", d.id, d.pruebaH, d.duenoH, ahora, caduca, caduca + PLAZOS.trasCaducar, d.foto);
        if (n) return di({ ok: true, caduca });
        const f = await fila(d.id); // reintento de la misma creación
        return f && f.dueno_h === d.duenoH ? di({ ok: true, caduca: f.caduca }) : di({ error: 'repetido' }, 409);
    }
    if (d.op === 'recoger') { // la empresa pregunta por los suyos
        const v = (Array.isArray(d.enlaces) ? d.enlaces : []).filter(x => x && b64(x.id) && typeof x.dueno === 'string').slice(0, 50); if (!v.length) return di({ enlaces: [] });
        const fs = (await db.prepare(`SELECT id, dueno_h, estado, caduca, respuesta, respondido FROM enlaces WHERE borrar > ? AND id IN (${v.map(() => '?').join(',')})`).bind(ahora, ...v.map(x => x.id)).all()).results, sal = [];
        for (const x of v) { const f = fs.find(y => y.id === x.id); sal.push(f && f.dueno_h === await sha(x.dueno) ? { id: x.id, estado: estadoDe(f, ahora), respuesta: f.respuesta || undefined, respondido: f.respondido || undefined } : { id: x.id, estado: 'nada' }); }
        return di({ enlaces: sal });
    }
    if (!b64(d.id)) return di({ estado: 'nada' }, 404);
    const f = await fila(d.id);
    if (d.op === 'anular' || d.op === 'recogido') {
        if (!f || f.dueno_h !== await sha(d.dueno)) return di({ estado: 'nada' }, 404);
        if (d.op === 'recogido') { await haz("UPDATE enlaces SET borrar = MIN(borrar, ?) WHERE id = ? AND estado IN ('firmado', 'rechazado')", ahora + PLAZOS.recogido, d.id); return di({ ok: true }); }
        // Anular borra el contenido en el momento. Lo ya contestado solo se anula si se pide a propósito
        const n = await haz(`UPDATE enlaces SET estado = 'anulado', foto = '', respuesta = NULL, borrar = ? WHERE id = ? ${d.forzar === true ? '' : "AND estado = 'pendiente'"}`, ahora + PLAZOS.anulado, d.id);
        return di({ estado: n ? 'anulado' : (await fila(d.id) || { estado: 'nada' }).estado });
    }
    // Lo que sigue lo hace el cliente: hace falta la prueba, que solo sale del enlace completo
    if (!f || typeof d.prueba !== 'string' || f.prueba_h !== await sha(d.prueba)) return di({ estado: 'nada' }, 404);
    const cuenta = (x) => { const e = estadoDe(x, ahora); return Object.assign({ estado: e, caduca: x.caduca }, e === 'pendiente' ? { foto: x.foto } : e === 'firmado' ? { foto: x.foto, respuesta: x.respuesta, respondido: x.respondido } : {}); };
    if (d.op === 'ver') return di(cuenta(f));
    if (d.op === 'responder') {
        if (!['firmado', 'rechazado'].includes(d.tipo) || !b64(d.intento) || !cifrado(d.respuesta, MAX_RESPUESTA)) return di({ error: 'datos' }, 400);
        // Un solo paso: o lo cambia de pendiente a contestado, o no cambia nada
        const n = await haz("UPDATE enlaces SET estado = ?, respuesta = ?, intento = ?, respondido = ?, borrar = ? WHERE id = ? AND estado = 'pendiente' AND caduca > ?", d.tipo, d.respuesta, d.intento, ahora, ahora + PLAZOS.sinRecoger, d.id, ahora);
        const y = await fila(d.id); if (!y) return di({ estado: 'nada' }, 404);
        return di(Object.assign(cuenta(y), { mio: !!n || (y.intento === d.intento && y.estado === d.tipo) })); // mio: es esta misma respuesta, aunque se perdiera la contestación
    }
}
export const limpiar = (env, ahora) => env.DB.prepare('DELETE FROM enlaces WHERE borrar <= ?').bind(ahora).run();
export default {
    async fetch(req, env) { try { return await atender(req, env, Date.now()); } catch (e) { return new Response('{"error":"servidor"}', { status: 500, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': env.ORIGEN } }); } },
    async scheduled(ev, env) { await limpiar(env, Date.now()); }
};
