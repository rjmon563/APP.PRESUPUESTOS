import asyncio,subprocess,sys,json,os
from playwright.async_api import async_playwright
D=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs("/tmp/presupro-pruebas",exist_ok=True)
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
SEED="""(png)=>{const L=[{id:11,tipo:'tabiques',tarea:'TABIQUE',cantidad:10,precio:20,subtotal:200,m1:4,m2:2.5,unidad:'m²'}];
db.ajustes.nombre='BCN PRUEBA';db.clientes=[{id:1,nombre:'Ana "la" d\\'Obra <x>',notas:'n',presupuestos:[{id:5,numero:1,aceptado:false,estado:'enviado',nombreObra:'PISO',fecha:'26/12/2026',fechaISO:'2026-12-26',lineas:L,iva:21,subtotal:200,ajuste:0,base:200,cuotaIva:42,total:242}],partes:[{id:7,numero:'2026-001',fecha:'2026-12-26',obra:'X',lineas:[{d:'Tabique',q:'10',u:'m²'}],obs:'',firmante:'Ana',fotos:[{id:'1_2',cap:'',w:1,h:1}],firma:true,firmaRatio:2.2}]}];asegurarGuardado();return medios.set('firma:7',png).then(()=>medios.set('foto:1_2',png))}"""
async def main():
    s=subprocess.Popen([sys.executable,"-m","http.server","8952","-d",D],stdout=-3,stderr=-3);await asyncio.sleep(1);U="http://localhost:8952/"
    try:
      async with async_playwright() as p:
        b=await p.chromium.launch(args=['--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests']);errores=[]
        async def ctx(w=390,h=844):
            c=await b.new_context(viewport={"width":w,"height":h},has_touch=True,device_scale_factor=2,service_workers="block",accept_downloads=True)
            await c.route("**/*",lambda r:r.continue_() if r.request.url.startswith((U,"blob:","data:")) else r.abort());return c
        async def pag(c=None,ruta="app/",init=None,reloj=None,seed=True):
            c=c or await ctx();g=await c.new_page();g.dlg=[];g.si=True;g.dl=[]
            async def d(x): g.dlg.append(x.message[:900]);await (x.accept() if g.si else x.dismiss())
            g.on("dialog",d);g.on("pageerror",lambda e:errores.append(str(e)[:200]));g.on("download",lambda x:g.dl.append(x))
            if reloj: await g.clock.set_fixed_time(reloj)
            await g.add_init_script("navigator.canShare=undefined")
            if init: await g.add_init_script(init)
            await g.goto(U+ruta);await g.wait_for_timeout(500)
            if seed: await g.evaluate(SEED,PNG)
            return g
        async def abrir(g): await g.evaluate("()=>{clienteActual=db.clientes[0];return abrirParte(7)}");await g.wait_for_timeout(250)
        async def trazo(g,sel,pts):
            c=g.locator(sel);await c.scroll_into_view_if_needed();q=await c.bounding_box()
            await g.mouse.move(q['x']+pts[0][0],q['y']+pts[0][1]);await g.mouse.down()
            for x,y in pts[1:]: await g.mouse.move(q['x']+x,q['y']+y,steps=4)
            await g.mouse.up();await g.wait_for_timeout(250)
        def ok(n,v,x=""): print(("BIEN  " if v else "MAL   ")+n,x if not v or x else "")

        async def pr(n,f):
            try: await f()
            except Exception as e: print("MAL   ",n,"ERROR",str(e)[:600])
        LLENO="()=>{const o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='presupro_v3')throw new DOMException('x','QuotaExceededError');return o.call(this,k,v)}}"

        LEER="JSON.parse(localStorage.presupro_v3)"
        # Mide con las teclas de verdad. pre: precios de materiales y mano de obra
        MED="""()=>{window.prompt=(t,d)=>window.__pr!==undefined&&!/ZONA/.test(t)?window.__pr:(d||'GENERAL');
          window.T=(v)=>{for(const c of String(v)) teclear(c===','?'.':c)};window.pon=(n,pvp)=>{const m=db.materiales.find(x=>x.nombre===n);m.pvp=pvp;m.dto=0};
          window.sis=(n,mo,pr)=>{const p=PARTIDA_SISTEMAS.find(x=>x.nombre===n);const s=db.sistemas.find(x=>x.nombre===n)||anadirPartida(p);s.manoObra=mo;s.margen=20;s.lineas.forEach(l=>{const m=materialPorId(l.matId);if(pr!==null){m.pvp=(pr||{})[m.nombre]??1;m.dto=0}});asegurarGuardado();return s};
          window.obra=(modo)=>{clienteActual=db.clientes[0];obraEnCurso=nuevaObra('OBRA');obraEnCurso.modo=modo||{};abrirPantallaTrabajo();window.__pdf=0;window.generarPDF=async(p)=>{if(!manoObraLista(p,'el PDF'))return 'cancelado';window.__pdf++;return 'cancelado'}};
          window.mide=(s,a,b,hs,precio)=>{prepararMedida(s.tipo,s);T(a);teclear('OK');T(b);teclear('OK');if(calcEstado.modo==='medida'){if(hs)T(hs);teclear('OK')}
            window.__sug=calcEstado.memoria;if(precio!==undefined){teclear('DEL');T(precio)}teclear('OK');return obraEnCurso.lineas[obraEnCurso.lineas.length-1]};
          window.lista=(ls)=>Object.fromEntries(calcListaObra(ls||obraEnCurso.lineas,0).mats.map(m=>[m.n,[m.q,m.piezas||0,m.contados||0,m.como||'']]))}"""
        T600='Tabique sencillo 48/35 a 600 · 1 placa de 15 por cara + lana'; T45='Techo suspendido T-45 a 400 · 1 placa de 13'
        async def nuevo(prep=None):
            g=await pag();await g.evaluate(MED)
            if prep: await g.evaluate(prep)
            g.dlg.clear();return g

        LL="(ks)=>{window.__o=window.__o||Storage.prototype.setItem;window.__ks=ks;Storage.prototype.setItem=function(k,v){if((window.__ks||[]).includes(k))throw new DOMException('x','QuotaExceededError');return window.__o.call(this,k,v)}}"
        TODO=['presupro_v3','presupro_borrador','presupro_medidor']
        B="document.getElementById('sin-guardar')"
        VIS=B+".classList.contains('hidden')?'':"+B+".innerText"
        async def dos():
            c=await ctx();a=await pag(c);z=await pag(c,seed=False);await z.wait_for_timeout(900);await a.evaluate(MED);await z.evaluate(MED);a.dlg.clear();z.dlg.clear();return a,z
        L1="JSON.parse(JSON.stringify(db.clientes[0].presupuestos[0].lineas))"
        MIDE="(n)=>{clienteActual=db.clientes[0];obraEnCurso=nuevaObra(n);obraEnCurso.lineas="+L1+";abrirPantallaTrabajo();renderMedidas();return guardarBorrador()}"
        MM="(a)=>{document.getElementById('med-a').value=a;document.getElementById('med-b').value='2,5';anadirMedida()}"

        LL="(ks)=>{window.__o=window.__o||Storage.prototype.setItem;window.__ks=ks;Storage.prototype.setItem=function(k,v){if((window.__ks||[]).some(x=>k.startsWith(x)))throw new DOMException('x','QuotaExceededError');return window.__o.call(this,k,v)}}"
        async def dos():
            c=await ctx();a=await pag(c);z=await pag(c,seed=False);await z.wait_for_timeout(900);await a.evaluate(MED);await z.evaluate(MED);a.dlg.clear();z.dlg.clear();return a,z
        # precios del ejemplo que trae la aplicación; fijaciones a 0,10 y mano de obra a 20, puestas para la prueba
        PR={'Placa estándar 15 mm':4.01,'Montante 48/35':2.23,'Canal 48/30':1.87,'Pasta de juntas':1.6,'Tornillo PM 3,5x25':.011,'Cinta de juntas':.047,'Banda estanca 48 mm':.278,'Lana mineral':3.21,'Fijaciones (tacos y clavos)':.1}
        EJ="""([n,p])=>{const s=sis(n,20,p);obra();window.taб=()=>{const l=mide(s,'10','2,5','1,54');l.huecosMed=[{a:.7,t:'p'}];renderMedidas();return l};taб();
          window.F=(i)=>faltaPrecio(obraEnCurso.lineas[i||0],cuentasAqui());window.S=()=>{const v=cuentasAqui().sobras,t=(f,k)=>redondear(v.filter(f).reduce((a,x)=>a+x[k],0));return {llevas:t(x=>!x.cobra,'venta'),coste:t(x=>!x.cobra,'coste'),cobras:t(x=>x.cobra,'venta')}};
          window.lleva=()=>redondear(obraEnCurso.lineas.reduce((a,l)=>a+(l.difAplicada||0),0));window.todos=()=>cuentasAqui().sobras.forEach(x=>marcarEntero(x.k,true));window.aplica=()=>obraEnCurso.lineas.forEach(l=>aplicarDiferencia(l.id))}""".replace('taб','tab10')
        async def ej():
            g=await nuevo();await g.evaluate(EJ,[T600,PR]);g.dlg.clear();return g
        SH="Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});Object.defineProperty(navigator,'share',{value:async(x)=>{window.__sh=(window.__sh||[]).concat(x.files[0].name+'|'+x.files[0].size);window.__t=x.text;if(window.__no)throw new DOMException('x',window.__no)},configurable:true})"
        BT="[...document.querySelectorAll('#presu-cont .pila')].map(d=>[...d.querySelectorAll('button')].map(b=>b.innerText.trim()))"
        async def ve(est):
            g=await pag();await g.evaluate("()=>{"+SH+"}");await g.evaluate("(e)=>{const p=db.clientes[0].presupuestos[0];ponerEstado(p,e,'x');asegurarGuardado();abrirPresupuesto(1,5,'inicio')}",est);g.dlg.clear();return g
        EST="JSON.parse(localStorage.presupro_v3).clientes[0].presupuestos[0].estado"
        async def comparte(g,t):
            await g.get_by_role("button",name=t,exact=True).click()
            for _ in range(60):
                await g.wait_for_timeout(200)
                if await g.evaluate("(window.__sh||[]).length")>0: break
            await g.wait_for_timeout(400)
        S="http://localhost:8962/";CL='clave-de-prueba-no-real-1234567890'
        import urllib.request
        nodo=subprocess.Popen(["node","--no-warnings",os.path.join(D,"pruebas/servidor_prueba.mjs"),"8962"],stdout=subprocess.PIPE);nodo.stdout.readline()
        def srv(r): return urllib.request.urlopen(S+r).read().decode()
        def tabla(): return json.loads(srv("tabla"))
        # La dirección del servidor va vacía en lo publicado: aquí se pone la de pruebas al vuelo, sin tocar los archivos
        async def ctx2(w=390,h=844,activo=True,solo='false'):
            c=await b.new_context(viewport={"width":w,"height":h},has_touch=w<700,device_scale_factor=2,service_workers="block",accept_downloads=True)
            async def f(r):
                u=r.request.url
                if activo and '/cifra.js' in u: return await r.fulfill(content_type="text/javascript",body=open(D+"/app/cifra.js",encoding="utf-8").read().replace("const SERVIDOR_FIRMA = ''","const SERVIDOR_FIRMA = '"+S+"'").replace('const FIRMA_SOLO_PRUEBA = true','const FIRMA_SOLO_PRUEBA = '+solo))
                if activo and u.split('#')[0].endswith('/firmar/'): return await r.fulfill(content_type="text/html",body=open(D+"/firmar/index.html",encoding="utf-8").read().replace("connect-src 'none'","connect-src "+S))
                await (r.continue_() if u.startswith((U,S,"blob:","data:")) else r.abort())
            await c.route("**/*",f);return c
        VP=lambda sel:f"document.querySelector('{sel}')"
        async def emp(est='borrador',c=None,seed=True):
            g=await pag(c or await ctx2(),init=f"try{{localStorage.setItem('presupro_firma_clave','{CL}')}}catch(e){{}}",seed=seed)
            if seed: await g.evaluate("(e)=>{db.ajustes.tel='600111222';const p=db.clientes[0].presupuestos[0];ponerEstado(p,e,'x');asegurarGuardado();abrirPresupuesto(1,5,'inicio')}",est)
            else: await g.evaluate("abrirPresupuesto(1,5,'inicio')")
            await g.wait_for_timeout(200);g.dlg.clear();return g
        P="db.clientes[0].presupuestos[0]"
        async def crear(g):
            await g.get_by_role("button",name="Enviar para firmar",exact=True).click();await g.wait_for_function(P+".enlace&&"+P+".enlace.estado==='pendiente'");await g.wait_for_timeout(100);return await g.evaluate("paginaFirma("+P+".enlace.c)")
        async def hasta(q,x,s=15): # la página no deja evaluar textos (CSP): se mira cada poco
            for _ in range(s*10):
                if await q.evaluate(x): return
                await q.wait_for_timeout(100)
            raise Exception('no llega: '+x)
        async def cli(url,w=390,h=844,c=None):
            c=c or await ctx2(w,h);q=await c.new_page();q.dl=[];q.on("download",lambda x:q.dl.append(x));q.on("pageerror",lambda e:errores.append('cliente '+str(e)[:200]));q.on("console",lambda m:errores.append('csp '+m.text[:200]) if 'Content Security' in m.text else None)
            await q.add_init_script("navigator.canShare=undefined");await q.goto(url);await hasta(q,"!document.getElementById('cont').innerText.includes('Abriendo')");return q
        TR=[(40,60),(120,130),(190,50),(280,120)]
        async def firma(q,nombre="Ana Pérez",tr=TR,casilla=True,pulsa=True):
            if nombre is not None: await q.fill("#nombre",nombre)
            if tr: await trazo(q,".recuadro canvas",tr)
            if casilla: await q.check("#acepto")
            if pulsa: await q.click("#firmar");await q.wait_for_timeout(500)
        TX="document.getElementById('cont').innerText"
        async def recoge(g): await g.evaluate("recogerEnlaces()");await g.wait_for_timeout(250)
        EN=P+".enlace.estado"
        HI="("+P+".hist||[]).map(h=>h.t).join(' | ')"
        CAMBIA="""async(pr)=>{window.generarPDF=async()=>'cancelado';window.preguntarGuardado=async()=>'sobrescribir';verPresupuestoGuardado(5);if(pr){const l=obraEnCurso.lineas[0];l.precio=pr;l.subtotal=redondear(l.cantidad*pr)}else obraEnCurso.extra=(obraEnCurso.extra||0)+7;await guardarObraYPDF()}"""

        async def cli_guarda(g,campo,v):
            await g.evaluate("editarCliente(1)");await g.wait_for_timeout(150);await g.evaluate("([c,v])=>{document.getElementById(c).value=v;guardarDatosCliente()}",[campo,v]);await g.wait_for_timeout(250)
        async def emp_guarda(g,campo,v):
            await g.evaluate("irAPantalla('ajustes')");await g.evaluate("([c,v])=>{document.getElementById('config-'+c).value=v;guardarAjustes()}",[campo,v]);await g.wait_for_timeout(250)
        async def p1():
            # antiabuso, contra el servidor de verdad
            import urllib.error,secrets,hashlib,re
            async def op(o,clave=None):
                q=urllib.request.Request(S,data=json.dumps(o).encode(),headers={'Content-Type':'application/json',**({'Authorization':'Bearer '+clave} if clave else {})})
                try:
                    with urllib.request.urlopen(q) as r: return r.status,json.loads(r.read())
                except urllib.error.HTTPError as e: return e.code,json.loads(e.read())
            nuevo=lambda:{'op':'crear','id':secrets.token_urlsafe(32),'pruebaH':hashlib.sha256(b'p').hexdigest(),'duenoH':hashlib.sha256(b'd').hexdigest(),'foto':'a'*16+'.bbbb'}
            i=secrets.token_urlsafe(32)
            async def tanda(n,o,clave=None):
                srv("limites?si=1");return [(await op(o() if callable(o) else o,clave))[0] for _ in range(n)]
            v=await tanda(7,nuevo,CL);ok("1 crear enlaces: 5 por minuto y luego se corta",v==[200]*5+[429]*2,v)
            v=await tanda(7,nuevo,'x'*40);ok("1 probar claves al azar también se corta",v==[401]*5+[429]*2,v)
            v=await tanda(42,{'op':'ver','id':i,'prueba':'x'});ok("1 ver: 40 por minuto, más que crear",v==[404]*40+[429]*2,v[-4:])
            v=await tanda(12,{'op':'responder','id':i,'prueba':'x'});ok("1 firmar: 10 por minuto",v==[404]*10+[429]*2,v)
            srv("limites?si=0");n=len(tabla());v=[(await op(nuevo(),CL)) for _ in range(51-n)];ok("1 con la clave filtrada, como mucho 50 enlaces nuevos al día",all(x[0]==200 for x in v[:-1]) and v[-1]==(429,{'error':'dia'}) and len(tabla())==50,(len(v),v[-1]));srv("reloj?dias=30")
            ok("1 una operación inventada no hace nada",(await op({'op':'constructor','id':i}))[0]==400)
            w=open(D+"/servidor/firma/worker.js",encoding="utf-8").read();y=open(D+"/servidor/firma/wrangler.toml",encoding="utf-8").read();ok("2 el servidor no escribe registros y los de Cloudflare van apagados",'console.' not in w and w.count('CF-Connecting-IP')==1 and y.count('enabled = false')==2 and 'invocation_logs = false' in y and 'enabled = true' not in y and 'preview_urls = false' in y)
            ok("2 el servidor solo exporta funciones: con otra cosa Cloudflare no lo arranca",re.findall(r'^export (?!async function|default)(.*)',w,re.M)==['const limpiar = (env, ahora) => env.DB.prepare(\'DELETE FROM enlaces WHERE borrar <= ?\').bind(ahora).run();'])
            h=open(D+"/firmar/index.html",encoding="utf-8").read();c=open(D+"/app/cifra.js",encoding="utf-8").read();d=re.search(r"SERVIDOR_FIRMA = '([^']*)'",c)[1];ok("2 la página solo puede conectar con la dirección del servidor; hoy, con ninguna",("connect-src "+(d.rstrip('/') if d else "'none'")+";") in h and '*' not in h.split('Content-Security-Policy')[1].split('>')[0],d)
            g=await emp();u=await crear(g);srv("limites?si=1")
            for _ in range(41): await op({'op':'ver','id':i,'prueba':'x'})
            q=await cli(u);ok("1 el cliente ve «demasiados intentos», no que el enlace no existe",'Demasiados intentos' in await q.evaluate(TX),await q.evaluate(TX));srv("limites?si=0");await q.click("text=Volver a probar");await hasta(q,"!!document.getElementById('firmar')");ok("1   y al volver a probar, se abre",True)
            g=await emp();srv("limites?si=1")
            for _ in range(5): await op(nuevo(),CL)
            await g.evaluate("enviarParaFirmar()");ok("1 la empresa ve que hay demasiados seguidos",any('demasiados seguidos' in x for x in g.dlg) and await g.evaluate("!"+P+".enlace"),g.dlg);srv("limites?si=0")
            for v,b1 in(('corta-123',False),('con espacios '*4,False),('a'*32,True)):
                g=await emp();await g.evaluate("irAPantalla('ajustes')");await g.fill("#firma-clave",v);await g.evaluate("guardarClaveFirma()");r=await g.evaluate("claveFirmaEmpresa()");ok(f"1 clave de {len(v)} caracteres: {'vale' if b1 else 'no vale'}",(r==v)==b1,(r,g.dlg))
            g=await emp('enviado');u=await crear(g);await g.evaluate("irAPantalla('ajustes')");await g.evaluate("()=>{navigator.clipboard.writeText=async(t)=>{window.__c=t}}");a=await g.evaluate("claveFirmaEmpresa()");await g.evaluate("nuevaClaveFirma()");r=await g.evaluate("[claveFirmaEmpresa(),window.__c]");ok("1 «Crear una clave nueva»: 43 caracteres al azar, guardada y copiada",len(r[0])==43 and r[0]==r[1] and r[0]!=a and any('No la mandes por ningún chat' in x for x in g.dlg),g.dlg);q=await cli(u);await firma(q);await g.evaluate("abrirPresupuesto(1,5,'inicio')");await g.wait_for_timeout(500);ok("1 al cambiar la clave, el enlace ya enviado se firma y se recoge igual",await g.evaluate(P+".estado")=='aceptado');ok("5 al recoger la firma, recuerda exportar copia",any('Exporta una copia' in x for x in g.dlg),g.dlg)
        async def p2():
            c=await ctx2(solo='true');g=await emp('enviado',c);ok("6 en modo prueba, un presupuesto normal no puede mandar enlace",'Enviar para firmar' not in await g.inner_text("#presu-cont") and await g.evaluate("(async()=>{await enviarParaFirmar();return !"+P+".enlace})()"))
            np=await g.evaluate("numeroPresuSiguiente()");await g.evaluate("irAPantalla('ajustes')");t=await g.inner_text("#firma-enlace");await g.get_by_role("button",name="Crear un presupuesto de prueba").click();await g.wait_for_timeout(200);r=await g.evaluate("[presuVer.numero,presuVer.prueba,clienteActual.nombre,numeroPresuSiguiente(),db.clientes[0].presupuestos.length]");ok("6 crea uno de prueba con número aparte y sin tocar los demás",r==['PRUEBA-1',True,'PRUEBA DE FIRMA',np,1] and 'Solo para pruebas' in t,(r,t[:200]))
            await g.get_by_role("button",name="Enviar para firmar",exact=True).click();await g.wait_for_timeout(700);u=await g.evaluate("paginaFirma(presuVer.enlace.c)");q=await cli(u,c=c);t=await q.evaluate(TX);await firma(q);await g.evaluate("recogerEnlaces()");await g.wait_for_timeout(300);ok("6 y hace el viaje entero: enlace, firma y recogida",'PRUEBA-1' in t and '1.149,50 €' in t and await g.evaluate("presuVer.estado+presuVer.firma.nombre")=='aceptadoAna Pérez',t[:200])
            await g.evaluate("irAPantalla('ajustes')");ok("6 no cuenta en el resumen",'1149' not in (await g.inner_text("#resumen-iva-lista")).replace('.',''));await g.evaluate("()=>{abrirPresupuesto(clienteActual.id,presuVer.id,'inicio');duplicarPresu()}");ok("6 duplicarlo da uno normal, que no puede mandar enlace",await g.evaluate("[presuVer.prueba===undefined,!!presuVer.enlace,enlacePermitido(presuVer)]")==[True,False,False])
            g=await emp('enviado');await g.evaluate("()=>{Object.assign(db.ajustes,{nombre:'BCN PRUEBA',cif:'J00',tel:'600111222',email:'a@b.es',dir:'C/ UNO'});asegurarGuardado()}");u=await crear(g);q=await cli(u);v=await q.is_visible("text=para dejar constancia de lo que contestas");await q.click("#privacidad summary");t=await q.inner_text("#privacidad");F=['BCN PRUEBA','J00','600111222','a@b.es','Para qué','nombre, firma dibujada','Cloudflare','Unión Europea','GitHub Pages','dirección IP','fuera de la Unión Europea','no puede leerlos','14 días','30 días','90','7 días más','en su móvil y en sus copias','corregir, borrar','Agencia Española de Protección de Datos'];ok("3 aviso de privacidad completo, antes de firmar",v and all(x in t for x in F),[x for x in F if x not in t]);r=await q.evaluate("document.getElementById('privacidad').compareDocumentPosition(document.getElementById('firmar'))&4");ok("3   y va por encima del botón de firmar",r==4);await q.screenshot(path="/tmp/presupro-pruebas/privacidad.png",full_page=True)
            await firma(q);y=await q.evaluate("""async(c)=>{const k=await Cifra.derivar(c),r=await Cifra.llamar('ver',{id:k.id,prueba:k.prueba});return (await Cifra.abrir(k,'respuesta',r.respuesta)).aviso}""",u.split('#')[1]);ok("3 queda guardado qué texto leyó",y=='borrador-2026-12-27',y)
            g=await emp('enviado');await g.evaluate("()=>{db.ajustes.tel='';db.ajustes.email='';asegurarGuardado()}");await g.evaluate("enviarParaFirmar()");ok("3 sin teléfono ni correo de la empresa no se crea el enlace",await g.evaluate("!"+P+".enlace") and any('cómo escribirte' in x for x in g.dlg),g.dlg)
        async def p3():
            DAT="JSON.stringify([db.clientes[0].tel||'',db.ajustes.dir||'',db.ajustes.condiciones||''])"
            CASOS=[('los datos del cliente',lambda g:cli_guarda(g,'cli-tel','699888777')),('los datos de tu empresa',lambda g:emp_guarda(g,'dir','OTRA CALLE')),('las condiciones',lambda g:emp_guarda(g,'condiciones','CONDICIONES NUEVAS'))]
            for e in('enviado','aceptado'):
                for n,f in CASOS:
                    g=await emp(e);a=await g.evaluate(DAT);g.si=False;await f(g);r=await g.evaluate("["+P+".estado,"+DAT+"]");x=any(('ya está '+e) in y and n in y and 'pedir la confirmación otra vez' in y for y in g.dlg)
                    ok(f"4 {e} sin firma, cambian {n}: avisa y, si digo que no, nada cambia",x and r==[e,a],(r,g.dlg));g.si=True;await f(g);r=await g.evaluate("["+P+".estado,"+HI+"]");ok("4   si confirmo, vuelve a borrador y queda en el historial",r[0]=='borrador' and 'Hay que reenviarlo y pedir la confirmación otra vez' in r[1],r)
                g=await emp(e);await g.evaluate("(u)=>{db.ajustes.logo={url:u,w:10,h:10};asegurarGuardado()}",PNG);g.dlg.clear();g.si=False;await g.evaluate("quitarLogo()");x=await g.evaluate("[!!db.ajustes.logo,"+P+".estado]");g.si=True;await g.evaluate("quitarLogo()");ok(f"4 {e}, cambia el logo: igual",x==[True,e] and 'el logo' in g.dlg[0] and await g.evaluate(P+".estado")=='borrador',(x,g.dlg))
            for e in('borrador','rechazado'):
                g=await emp(e);await emp_guarda(g,'dir','OTRA');ok(f"4 {e}: no avisa ni cambia de estado",await g.evaluate(P+".estado")==e and not any('confirmación' in x for x in g.dlg),g.dlg)
            g=await emp('enviado');await emp_guarda(g,'prefParte','BCN');ok("4 cambiar algo que el cliente no lee no avisa",await g.evaluate(P+".estado")=='enviado' and not any('confirmación' in x for x in g.dlg),g.dlg)
            g=await emp('enviado');u=await crear(g);q=await cli(u);await firma(q);await recoge(g);await g.evaluate("()=>{const o="+P+";const n=JSON.parse(JSON.stringify(o));delete n.firma;delete n.enlace;db.clientes[0].presupuestos.push(Object.assign(n,{id:77,numero:9,estado:'enviado'}));asegurarGuardado()}");g.dlg.clear();await emp_guarda(g,'condiciones','NUEVAS');r=await g.evaluate("db.clientes[0].presupuestos.map(p=>p.estado+!!p.firma)");ok("4 cambian las condiciones: lo firmado sigue firmado con las suyas y lo enviado vuelve a borrador",r==['aceptadotrue','borradorfalse'],(r,g.dlg));g.dlg.clear();await g.evaluate("()=>{ponerEstado(db.clientes[0].presupuestos[1],'enviado','x');asegurarGuardado()}");await emp_guarda(g,'dir','NUEVA');r=await g.evaluate("db.clientes[0].presupuestos.map(p=>p.estado+!!p.firma)");ok("4 cambia la empresa: un solo aviso para los dos",r==['borradorfalse','borradorfalse'] and any('documentos firmados' in x and 'sin firma' in x for x in g.dlg),(r,g.dlg))
            for e in('borrador','enviado','sin'):
                g=await emp('borrador')
                if e!='borrador': await g.evaluate("(e)=>{const p="+P+";if(e==='sin'){delete p.estado;p.aceptado=false}else ponerEstado(p,e,'x');asegurarGuardado();abrirPresupuesto(1,5,'inicio')}",e)
                bt=g.get_by_role("button",name="Lo ha confirmado por mensaje",exact=True);b1=await bt.count();await bt.click();await g.wait_for_timeout(400);r=await g.evaluate("(async()=>{const p="+P+";return [p.estado,p.acepta,await huellaPapel(p,db.clientes[0])]})()");t=await g.inner_text("#presu-cont");ok(f"4 aceptado por mensaje desde {e}: guarda fecha y hora, total y huella",b1==1 and r[0]=='aceptado' and r[1]['total']==242 and r[1]['h']==r[2] and 'T' in r[1]['f'] and 'Confirmado por mensaje' in t and '242,00 €' in t and r[2] in t and any('242,00 €' in x for x in g.dlg),(r,g.dlg))
            await g.screenshot(path="/tmp/presupro-pruebas/mensaje.png",full_page=True);await g.evaluate(CAMBIA,0);r=await g.evaluate("["+P+".estado,!!"+P+".acepta]");ok("4 cambiar solo el extra no la invalida",r==['aceptado',True],r);await g.evaluate(CAMBIA,30);r=await g.evaluate("["+P+".estado,!!"+P+".acepta]");ok("4 cambiar el precio la quita",r==['borrador',False],r)
            g=await emp('enviado');g.si=False;await g.evaluate("aceptarPorMensaje()");ok("4 si digo que no, no se marca",await g.evaluate(P+".estado")=='enviado');g.si=True;await g.evaluate("()=>{"+P+".lineas[0].faltaMO=true;return aceptarPorMensaje()}");ok("4 sin mano de obra no se da por aceptado",await g.evaluate(P+".estado")=='enviado' and any('no está completo' in x for x in g.dlg),g.dlg)
            g=await emp('enviado');h=await g.evaluate("htmlPresupuesto("+P+",db.clientes[0],null)");ok("4 el PDF lleva número e importe total en la frase",'Acepto el presupuesto nº 1 por 242,00 €' in h)
            await g.evaluate("aceptarPorMensaje()");await g.wait_for_timeout(200);r=await g.evaluate("""()=>{const v=(f)=>{const d=JSON.parse(JSON.stringify(db));f(d.clientes[0].presupuestos[0]);const r=revisarCopia(d,{'foto:1_2':'x','firma:7':'x'},{});return [r.graves.length,!!d.clientes[0].presupuestos[0].acepta]};return [v(p=>{}),v(p=>{p.acepta.h='<b>'}),v(p=>{p.acepta=3})]}""");ok("4 al importar, la buena entra y la mal formada se quita",r==[[0,True],[0,False],[0,False]],r);await g.evaluate("duplicarPresu()");r=await g.evaluate("[!!db.clientes[0].presupuestos[0].acepta,!!db.clientes[0].presupuestos[1].acepta]");ok("4 duplicar no arrastra la aceptación",r==[True,False],r)
            g=await emp('enviado');await g.evaluate("exportarDatos()");await g.wait_for_timeout(500);ok("5 copia sin enlaces abiertos: sin aviso nuevo",len(g.dl)==1 and not any('llave' in x for x in g.dlg),g.dlg);await g.evaluate("abrirPresupuesto(1,5,'inicio')");await crear(g);g.si=False;g.dlg.clear();await g.evaluate("exportarDatos()");await g.wait_for_timeout(300);ok("5 con un enlace abierto: avisa de que la copia es como una llave y se puede parar",any('guárdala como una llave' in x for x in g.dlg) and len(g.dl)==1,g.dlg);g.si=True;await g.evaluate("exportarDatos()");await g.wait_for_timeout(500);tx=open(await g.dl[1].path(),encoding="utf-8").read();ok("5 la copia lleva el enlace y no la clave de la empresa",await g.evaluate(P+".enlace.c") in tx and CL not in tx);await g.evaluate("irAPantalla('ajustes')");ok("5 y en Mi empresa se ve el aviso junto a Exportar",'como una llave' in await g.inner_text("#copia-enlaces") and 'si cambias de móvil, escríbela otra vez' in await g.inner_text("#firma-enlace"))
        SOLO=os.environ.get('SOLO','').split(',') if os.environ.get('SOLO') else None
        for n,f in(("1",p1),("2",p2),("3",p3)):
            if not SOLO or n in SOLO: await pr(n,f)
        print("errores de consola:",errores);nodo.terminate();await b.close()
    finally:s.terminate()
asyncio.run(main())
