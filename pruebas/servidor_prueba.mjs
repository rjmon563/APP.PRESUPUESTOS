// Pasa el servidor de verdad (servidor/firma/worker.js) en este ordenador, con SQLite en memoria en lugar de D1.
// Solo para las pruebas: además de las llamadas normales admite /limites (encender el tope de peticiones), /reloj (adelantar el tiempo), /tabla y /corte (perder la contestación)
import http from 'node:http'; import { DatabaseSync } from 'node:sqlite'; import { readFileSync } from 'node:fs';
import { atender, limpiar } from '../servidor/firma/worker.js';
const s = new DatabaseSync(':memory:'); s.exec(readFileSync(new URL('../servidor/firma/esquema.sql', import.meta.url), 'utf8'));
const DB = { prepare: (sql) => ({ bind: (...v) => ({ first: async () => s.prepare(sql).get(...v) || null, all: async () => ({ results: s.prepare(sql).all(...v) }), run: async () => ({ meta: { changes: Number(s.prepare(sql).run(...v).changes) } }) }) }) };
const env = { DB, ORIGEN: '*', CLAVE_EMPRESA: 'clave-de-prueba-no-real-1234567890' }; let mas = 0, corte = 0, topes = false;
// Los mismos topes que wrangler.toml, sin la ventana de un minuto
const cuenta = new Map();
for (const m of readFileSync(new URL('../servidor/firma/wrangler.toml', import.meta.url), 'utf8').matchAll(/name = "(LIM_\w+)"[^[]*?limit = (\d+)/g)) env[m[1]] = { limit: async ({ key }) => { const n = (cuenta.get(key) || 0) + 1; cuenta.set(key, n); return { success: !topes || n <= Number(m[2]) }; } };
http.createServer(async (q, r) => {
    let b = ''; for await (const x of q) b += x; const u = new URL(q.url, 'http://x');
    const fin = (t) => { r.writeHead(200, { 'Access-Control-Allow-Origin': '*' }); r.end(t); };
    if (u.pathname === '/reloj') { mas += Number(u.searchParams.get('dias')) * 86400000; await limpiar(env, Date.now() + mas); return fin('ok'); }
    if (u.pathname === '/limites') { topes = u.searchParams.get('si') === '1'; cuenta.clear(); return fin('ok'); }
    if (u.pathname === '/tabla') return fin(JSON.stringify(s.prepare('SELECT * FROM enlaces ORDER BY creado').all()));
    if (u.pathname === '/corte') { corte = Number(u.searchParams.get('n')); return fin('ok'); }
    const x = await atender(new Request('http://x/', { method: q.method, headers: q.headers, body: q.method === 'POST' ? b : undefined }), env, Date.now() + mas);
    if (corte > 0 && b.includes('"op":"responder"')) { corte--; return r.destroy(); } // el servidor lo ha guardado, pero la contestación no llega
    r.writeHead(x.status, Object.fromEntries(x.headers)); r.end(Buffer.from(await x.arrayBuffer()));
}).listen(Number(process.argv[2]), () => console.log('listo'));
