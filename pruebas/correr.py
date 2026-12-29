"""Pasa todas las pruebas de la carpeta contra la aplicación y escribe RESULTADOS.md.

    pip install playwright && playwright install chromium
    python3 pruebas/correr.py

Cada archivo abre la aplicación en Chromium con tamaño de móvil, con datos inventados, y no deja salir ninguna petición a internet.
"""
import subprocess, sys, os, re, glob, hashlib, datetime
from concurrent.futures import ThreadPoolExecutor
AQUI = os.path.dirname(os.path.abspath(__file__)); RAIZ = os.path.dirname(AQUI)
def pasa(f):
    r = subprocess.run([sys.executable, f, RAIZ], capture_output=True, text=True, timeout=900)
    casos = re.findall(r'^(BIEN|MAL) +(.*?)$', r.stdout, re.M)
    consola = re.findall(r'^errores de consola: (.*)$', r.stdout, re.M)
    return f, casos, consola[0] if consola else 'NO HA TERMINADO: ' + r.stderr.strip()[-300:]
corto = lambda t: re.split(r' (?=[\[({]|True|False|None)|: ?(?=\[)', t.strip())[0][:150]
if __name__ == '__main__':
    fs = sorted(glob.glob(os.path.join(AQUI, 'v*.py')))
    with ThreadPoolExecutor(2) as ex: res = list(ex.map(pasa, fs))
    version = re.search(r"VERSION = '(\d+)'", open(os.path.join(RAIZ, 'app/app.js'), encoding='utf-8').read())[1]
    bien = sum(e == 'BIEN' for _, c, _ in res for e, _ in c); mal = sum(e == 'MAL' for _, c, _ in res for e, _ in c); rotas = [f for f, _, k in res if k != '[]']
    o = [f'# Resultados de las pruebas, versión {version}', '', f'- Fecha: {datetime.datetime.now():%d/%m/%Y %H:%M}', f'- Casos: **{bien} bien, {mal} mal**', f'- Archivos con errores de consola o sin terminar: {len(rotas)}', '- Navegador: Chromium con tamaño de móvil. **No se ha probado en un iPhone real.**', '- Se repite con `python3 pruebas/correr.py`', '', '## Archivos probados (SHA-256)', '']
    for f in sorted(glob.glob(os.path.join(RAIZ, 'app/*.js')) + [os.path.join(RAIZ, 'app/index.html'), os.path.join(RAIZ, 'app/styles.css'), os.path.join(RAIZ, 'index.html')] + sorted(glob.glob(os.path.join(RAIZ, 'firmar/*'))) + sorted(glob.glob(os.path.join(RAIZ, 'servidor/firma/*')))): o.append(f'- `{os.path.relpath(f, RAIZ)}` {hashlib.sha256(open(f, "rb").read()).hexdigest()}')
    for f, casos, consola in res:
        o += ['', f'## {os.path.basename(f)}', '', f'{len(casos)} casos. Errores de consola: {consola}', ''] + [f'- {e}: {corto(t)}' for e, t in casos]
    o += ['', '## Fallo conocido de una prueba, no de la aplicación', '', '- v51, «B enlace válido: firma una vez»: sale MAL alrededor de 1 de cada 9 veces. La prueba busca «Ana» en la firma cifrada, que es texto al azar, y a veces esas letras salen por casualidad.']
    open(os.path.join(AQUI, 'RESULTADOS.md'), 'w', encoding='utf-8').write('\n'.join(o) + '\n')
    print(f'versión {version}: {bien} bien, {mal} mal, {len(rotas)} archivos con errores')
    for f, casos, consola in res:
        print(os.path.basename(f), len(casos), consola)
        for e, t in casos:
            if e == 'MAL': print('  MAL', t[:600])
    sys.exit(1 if mal or rotas else 0)
