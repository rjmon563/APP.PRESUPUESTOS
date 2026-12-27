import asyncio,subprocess,sys,json,os
from playwright.async_api import async_playwright
D=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs("/tmp/presupro-pruebas",exist_ok=True)
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
SEED="""(png)=>{const L=[{id:11,tipo:'tabiques',tarea:'TABIQUE',cantidad:10,precio:20,subtotal:200,m1:4,m2:2.5,unidad:'m²'}];
db.ajustes.nombre='BCN PRUEBA';db.clientes=[{id:1,nombre:'Ana "la" d\\'Obra <x>',notas:'n',presupuestos:[{id:5,numero:1,aceptado:false,estado:'enviado',nombreObra:'PISO',fecha:'26/12/2026',fechaISO:'2026-12-26',lineas:L,iva:21,subtotal:200,ajuste:0,base:200,cuotaIva:42,total:242}],partes:[{id:7,numero:'2026-001',fecha:'2026-12-26',obra:'X',lineas:[{d:'Tabique',q:'10',u:'m²'}],obs:'',firmante:'Ana',fotos:[{id:'1_2',cap:'',w:1,h:1}],firma:true,firmaRatio:2.2}]}];asegurarGuardado();return medios.set('firma:7',png).then(()=>medios.set('foto:1_2',png))}"""
async def main():
    s=subprocess.Popen([sys.executable,"-m","http.server","8953","-d",D],stdout=-3,stderr=-3);await asyncio.sleep(1);U="http://localhost:8953/"
    try:
      async with async_playwright() as p:
        b=await p.chromium.launch();errores=[]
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
        H="(u)=>htmlPresupuesto(db.clientes[0].presupuestos[0],db.clientes[0],u||null)"
        MSJ='Si estás de acuerdo, respóndeme: Acepto el presupuesto nº 1 por 242,00 €. Si quieres algún cambio, dímelo por aquí.'
        P="db.clientes[0].presupuestos[0]"
        HI="("+P+".hist||[]).map(h=>h.t).join(' | ')"
        CONF="Lo ha confirmado por mensaje"
        async def pulsa(g,n): await g.get_by_role("button",name=n,exact=True).click();await g.wait_for_timeout(350)
        async def conf(e='enviado'):
            g=await ve(e);await pulsa(g,CONF);g.dlg.clear();return g
        async def linea(g,js):
            await g.evaluate("async(js)=>{window.generarPDF=async()=>'cancelado';window.preguntarGuardado=async()=>'sobrescribir';clienteActual=db.clientes[0];borrarBorrador();verPresupuestoGuardado(5);(new Function('o','l',js))(obraEnCurso,obraEnCurso.lineas[0]);obraEnCurso.lineas.forEach(l=>{l.subtotal=redondear(l.cantidad*l.precio)});await guardarObraYPDF()}",js);await g.wait_for_timeout(250)
        async def ajuste(g,c,v): await g.evaluate("irAPantalla('ajustes')");await g.evaluate("([c,v])=>{document.getElementById('config-'+c).value=v;guardarAjustes()}",[c,v]);await g.wait_for_timeout(250)
        async def cliente(g,c,v): await g.evaluate("editarCliente(1)");await g.wait_for_timeout(120);await g.evaluate("([c,v])=>{document.getElementById(c).value=v;guardarDatosCliente()}",[c,v]);await g.wait_for_timeout(250)
        async def logo(g,c,v): await g.evaluate("quitarLogo()");await g.wait_for_timeout(200)
        DAT="JSON.stringify([db.clientes[0].tel||'',db.ajustes.dir||'',db.ajustes.condiciones||'',!!db.ajustes.logo,"+P+".total,"+P+".lineas,"+P+".estado,"+P+".acepta||null,"+P+".hist])"
        CAMBIOS=[('el precio',linea,("l.precio=30",)),('la cantidad',linea,("l.cantidad=12;l.m1=4.8",)),('las partidas',linea,("o.lineas.push(Object.assign({},l,{id:99,zona:'PASILLO'}))",)),('el total',linea,("o.totalManual=230",)),('los datos del cliente',cliente,('cli-tel','699888777')),('los datos de tu empresa',ajuste,('dir','OTRA CALLE')),('el logo',logo,('','')),('las condiciones',ajuste,('condiciones','OTRAS CONDICIONES'))]
        MSJ='Si estás de acuerdo, respóndeme: Acepto el presupuesto nº 1 por 242,00 €. Si quieres algún cambio, dímelo por aquí.'
        async def p1():
            # el camino entero: PDF, mensaje y confirmación
            g=await ve('borrador');await comparte(g,'PDF y enviar');t=await g.evaluate("window.__t");ok("1 el mensaje que acompaña al PDF es el tuyo, con número e importe",t==MSJ,t);ok("1 queda enviado",await g.evaluate(EST)=='enviado')
            h=await g.evaluate(H);plano=__import__('re').sub(r'\s+',' ',__import__('re').sub('<[^>]+>',' ',h)).replace(' .','.');ok("1 el PDF lleva la misma frase",MSJ in plano,plano[-220:]);ok("1 el PDF no invita a pintar: sin raya para el cliente",'Conforme cliente' not in h)
            await pulsa(g,CONF);r=await g.evaluate("(async()=>{const p="+P+";return [p.estado,p.acepta,await huellaPapel(p,db.clientes[0])]})()");x=await g.inner_text("#presu-cont");ok("2 confirmar desde enviado: fecha y hora, total y huella",r[0]=='aceptado' and r[1]['total']==242 and 'T' in r[1]['f'] and r[1]['h']==r[2] and 'Confirmado por mensaje' in x and '242,00 €' in x and r[2] in x,r);h=await g.evaluate(H);ok("2 el PDF de uno confirmado lo dice, y no pide firma",'Confirmado por mensaje el' in h and 'Conforme cliente' not in h)
            await g.screenshot(path="/tmp/presupro-pruebas/confirmado.png",full_page=True);await g.reload();await g.wait_for_timeout(500);ok("2 al cerrar y abrir, sigue confirmado",await g.evaluate(P+".acepta.total")==242)
            for e in('borrador','sin'):
                g=await conf(e) if e=='borrador' else await ve('borrador')
                if e=='sin': await g.evaluate("()=>{const p="+P+";delete p.estado;p.aceptado=false;asegurarGuardado();abrirPresupuesto(1,5,'inicio')}");await pulsa(g,CONF)
                ok(f"2 confirmar desde {'borrador' if e=='borrador' else 'sin estado'}",await g.evaluate("["+P+".estado,!!"+P+".acepta]")==['aceptado',True])
            g=await ve('enviado');g.si=False;await pulsa(g,CONF);ok("2 si digo que no, no se marca",await g.evaluate("["+P+".estado,!!"+P+".acepta]")==['enviado',False])
            g=await conf();await g.evaluate("duplicarPresu()");r=await g.evaluate("(p=>[p.id!==5,p.estado,!!p.acepta,!!p.reenviar])(db.clientes[0].presupuestos[1])");ok("5 duplicar un confirmado no arrastra la confirmación",r==[True,'borrador',False,False],r)
        async def p2():
            for n,f,v in CAMBIOS:
                g=await conf();await g.evaluate("(u)=>{db.ajustes.logo={url:u,w:10,h:10};asegurarGuardado()}",PNG);a=await g.evaluate(DAT);g.dlg.clear();g.si=False;await f(g,*v);d=await g.evaluate(DAT);x=[y for y in g.dlg if 'confirma' in y];ok(f"3 confirmado y cambia {n}: avisa antes de guardar",len(x)>=1,g.dlg);ok("3   si cancelo, no se guarda nada",a==d,(a,d))
                g.si=True;await f(g,*v);r=await g.evaluate("["+P+".estado,!!"+P+".acepta,"+P+".reenviar===true,"+HI+"]");ok("3   si acepto: ya no está confirmado, y el historial pide confirmación otra vez",r[:3]==['borrador',False,True] and 'pedir la confirmación otra vez' in r[3],r)
            g=await conf();await linea(g,"o.extra=(o.extra||0)+10");ok("4 cambiar solo el extra de material no avisa ni invalida",await g.evaluate("["+P+".estado,!!"+P+".acepta,"+P+".extra]")==['aceptado',True,10] and not g.dlg,g.dlg)
        async def p3():
            g=await ve('enviado');await linea(g,"l.precio=30");ok("6 enviado y modificado: avisa de que el cliente recibió otra versión con el mismo número",any('recibió otra versión con el mismo número' in x and 'reenviárselo' in x for x in g.dlg),g.dlg);await g.evaluate("abrirPresupuesto(1,5,'inicio')");g.dlg.clear();x=await g.inner_text("#presu-cont");ok("6 en la ficha se ve que hay que reenviarlo",'versión anterior con este mismo número' in x and 'reenvíaselo al cliente' in x,x[:400]);await g.screenshot(path="/tmp/presupro-pruebas/reenviar.png",full_page=True)
            await pulsa(g,CONF);ok("6 no deja marcarlo confirmado",await g.evaluate("["+P+".estado,!!"+P+".acepta]")==['borrador',False] and any('Reenvíaselo antes' in x for x in g.dlg),g.dlg);await g.evaluate("corregirEstadoPresu('aceptado')");ok("6 tampoco por «¿Te has equivocado de estado?»",await g.evaluate(P+".estado")=='borrador')
            await g.reload();await g.wait_for_timeout(500);await g.evaluate("()=>{"+SH+"}");await g.evaluate("abrirPresupuesto(1,5,'inicio')");await pulsa(g,CONF);ok("6 ni cerrando y abriendo",await g.evaluate(P+".estado")=='borrador')
            g.si=False;await comparte(g,'PDF y enviar');ok("6 si lo guardo en Archivos y digo que no lo he enviado, sigue pendiente",await g.evaluate(P+".reenviar")is True);g.si=True;await g.evaluate("window.__sh=[]");await comparte(g,'PDF y enviar');t=await g.evaluate("window.__t");ok("6 al reenviarlo, el mensaje lleva el total nuevo",'por 363,00 €' in t and await g.evaluate("["+P+".estado,"+P+".reenviar===undefined]")==['enviado',True],t);await pulsa(g,CONF);ok("6 y entonces sí se puede confirmar, con el total nuevo",await g.evaluate("["+P+".estado,"+P+".acepta.total]")==['aceptado',363])
            g=await conf();await linea(g,"l.precio=30");await g.evaluate("abrirPresupuesto(1,5,'inicio')");await pulsa(g,CONF);ok("6 confirmado y modificado: tampoco hasta reenviarlo",await g.evaluate(P+".estado")=='borrador');await pulsa(g,'Ya lo he enviado');await pulsa(g,CONF);ok("6 vale también «Ya lo he enviado»",await g.evaluate(P+".estado")=='aceptado')
            g=await ve('borrador');await linea(g,"l.precio=30");ok("6 un borrador que no se ha enviado se cambia sin avisos",not g.dlg and await g.evaluate(P+".reenviar===undefined"),g.dlg)
            # firma en persona
            g=await conf();await linea(g,"l.precio=30");await g.evaluate("abrirPresupuesto(1,5,'inicio')");await g.evaluate("abrirFirmaPresu()");await g.wait_for_timeout(300);x=await g.inner_text("#hoja-firma");await g.fill("#hoja-firma input","Ana");await trazo(g,"#hoja-firma canvas",[(30,40),(120,90),(200,40),(260,100)]);await g.evaluate("guardarFirmaPresu()");await g.wait_for_timeout(300);ok("7 la firma con el cliente delante sigue igual y vale para la versión que firma",await g.evaluate("["+P+".estado,!!"+P+".firma,"+P+".reenviar===undefined]")==['aceptado',True,True]);v=(x+await g.evaluate(H,PNG)).lower();ok("7 no se llama certificado ni promete valor legal",not any(y in v for y in('certificad','valor legal','validez')))
            g=await ve('enviado');await g.evaluate("irAPantalla('ajustes')");ok("8 la firma por enlace no se ve en ningún sitio",'enlace' not in (await g.inner_text("#pantalla-ajustes")).lower() and await g.evaluate("SERVIDOR_FIRMA")=='' );await g.evaluate("abrirPresupuesto(1,5,'inicio')");ok("8   ni en el presupuesto",'Enviar para firmar' not in await g.inner_text("#presu-cont"))
            r=await g.evaluate("""()=>{const v=(x)=>{const d=JSON.parse(JSON.stringify(db));d.clientes[0].presupuestos[0].reenviar=x;const r=revisarCopia(d,{'foto:1_2':'x','firma:7':'x'},{});return [r.graves.length,d.clientes[0].presupuestos[0].reenviar===true]};return [v(true),v('<b>'),v(undefined)]}""");ok("9 la copia conserva el aviso de reenviar y descarta valores raros",r==[[0,True],[0,False],[0,False]],r)
        SOLO=os.environ.get('SOLO','').split(',') if os.environ.get('SOLO') else None
        for n,f in(("1",p1),("2",p2),("3",p3)):
            if not SOLO or n in SOLO: await pr(n,f)
        print("errores de consola:",errores);await b.close()
    finally:s.terminate()
asyncio.run(main())
