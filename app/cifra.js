// PresuPro · Cifrado de la firma por enlace. Lo usan la aplicación (enlace.js) y la página del cliente (firmar/)
// El enlace lleva un código al azar de 256 bits detrás de #, que el navegador no manda a ningún servidor.
// De ese código salen tres cosas distintas: el identificador, la prueba de que se tiene el enlace y la llave que cifra.
// Al servidor solo llegan el identificador, la huella de la prueba y textos cifrados: no puede leer el presupuesto ni la firma.
'use strict';

// Dirección del servidor de firmas. VACÍA = SIN ACTIVAR: no se crea ni se envía ningún enlace real.
const SERVIDOR_FIRMA = '';
// true = aunque haya servidor, solo se pueden mandar presupuestos de prueba. Se quita cuando la gestoría haya visto el aviso de privacidad y la prueba en iPhone salga bien
const FIRMA_SOLO_PRUEBA = true;

const Cifra = (() => {
    const T = new TextEncoder(), D = new TextDecoder();
    const b64 = (v) => { let s = ''; const u = new Uint8Array(v); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
    const de64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const azar = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));
    const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', T.encode(t)))].map(x => x.toString(16).padStart(2, '0')).join('');
    const vale = (c) => /^[\w-]{43}$/.test(c || '');
    async function derivar(codigo) {
        const k = await crypto.subtle.importKey('raw', de64(codigo), 'HKDF', false, ['deriveBits']);
        const saca = (para) => crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: T.encode('presupro-firma-1'), info: T.encode(para) }, k, 256);
        return { id: b64(await saca('id')), prueba: b64(await saca('prueba')), llave: await crypto.subtle.importKey('raw', await saca('llave'), 'AES-GCM', false, ['encrypt', 'decrypt']) };
    }
    // para: 'foto' o 'respuesta'. Va atado al texto cifrado junto al identificador: no se puede poner uno en el sitio del otro
    const modo = (d, para, iv) => ({ name: 'AES-GCM', iv, additionalData: T.encode(d.id + '|' + para) });
    async function cerrar(d, para, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + '.' + b64(await crypto.subtle.encrypt(modo(d, para, iv), d.llave, T.encode(JSON.stringify(obj)))); }
    async function abrir(d, para, txt) { const [iv, x] = String(txt).split('.'); return JSON.parse(D.decode(await crypto.subtle.decrypt(modo(d, para, de64(iv)), d.llave, de64(x)))); }
    // Una llamada al servidor. Falla con .red = true si no se sabe si ha llegado
    async function llamar(op, datos, clave) {
        const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 20000);
        try {
            const r = await fetch(SERVIDOR_FIRMA, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, clave ? { Authorization: 'Bearer ' + clave } : {}), body: JSON.stringify(Object.assign({ op }, datos)), signal: corte.signal, cache: 'no-store', referrerPolicy: 'no-referrer', credentials: 'omit' });
            const j = await r.json();
            if (r.status >= 500) throw new Error('servidor');
            if (r.status === 429) { const x = new Error('límite'); x.limite = j.error; throw x; }
            return Object.assign({ http: r.status }, j);
        } catch (e) { const x = new Error('sin conexión'); x.red = true; x.limite = e.limite; throw x; } finally { clearTimeout(reloj); }
    }
    return { azar, sha, vale, derivar, cerrar, abrir, llamar };
})();
