import asyncio,subprocess,sys,json,os
from playwright.async_api import async_playwright
D=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs("/tmp/presupro-pruebas",exist_ok=True)
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
SEED="""(png)=>{const L=[{id:11,tipo:'tabiques',tarea:'TABIQUE',cantidad:10,precio:20,subtotal:200,m1:4,m2:2.5,unidad:'m²'}];
db.ajustes.nombre='BCN PRUEBA';db.clientes=[{id:1,nombre:'Ana "la" d\\'Obra <x>',notas:'n',presupuestos:[{id:5,numero:1,aceptado:false,estado:'enviado',nombreObra:'PISO',fecha:'26/12/2026',fechaISO:'2026-12-26',lineas:L,iva:21,subtotal:200,ajuste:0,base:200,cuotaIva:42,total:242}],partes:[{id:7,numero:'2026-001',fecha:'2026-12-26',obra:'X',lineas:[{d:'Tabique',q:'10',u:'m²'}],obs:'',firmante:'Ana',fotos:[{id:'1_2',cap:'',w:1,h:1}],firma:true,firmaRatio:2.2}]}];asegurarGuardado();return medios.set('firma:7',png).then(()=>medios.set('foto:1_2',png))}"""
async def main():
    s=subprocess.Popen([sys.executable,"-m","http.server","8949","-d",D],stdout=-3,stderr=-3);await asyncio.sleep(1);U="http://localhost:8949/"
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
        SH="Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});Object.defineProperty(navigator,'share',{value:async(x)=>{window.__sh=(window.__sh||[]).concat(x.files[0].name+'|'+x.files[0].size);if(window.__no)throw new DOMException('x',window.__no)},configurable:true})"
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
        async def p1():
            g=await ve('enviado');b=await g.evaluate(BT);ok("1 enviado: «Enviar el PDF» arriba, junto a la firma, y una sola vez",b[0][:2]==['Que lo firme aquí','Enviar el PDF'] and 'Sacar el PDF' not in b[1],b)
            await comparte(g,'Enviar el PDF');r=await g.evaluate("window.__sh");ok("1   al tocarlo abre el menú de compartir con el PDF y no pregunta nada",len(r)==1 and '.pdf|' in r[0] and not g.dlg and await g.evaluate(EST)=='enviado',(r,g.dlg))
            for e in('borrador','rechazado','aceptado'):
                g=await ve(e);b=await g.evaluate(BT);ok(f"1 {e} sin firma: sigue teniendo un botón para el PDF",sum(x in('PDF y enviar','Sacar el PDF') for y in b for x in y)==1 and 'Enviar el PDF firmado' not in str(b),b)
        async def p2():
            g=await ve('enviado');await g.evaluate("()=>abrirFirmaPresu()");await g.wait_for_timeout(300);await g.fill("#hoja-firma input","Ana");await trazo(g,"#hoja-firma canvas",[(30,40),(120,90),(200,40),(260,100)]);await g.evaluate("guardarFirmaPresu()");await g.wait_for_timeout(300)
            b=await g.evaluate(BT);ok("2 firmado de verdad: «Enviar el PDF firmado» es el primer botón, y una sola vez",b[0][0]=='Enviar el PDF firmado' and str(b).count('PDF')==1,b);await g.screenshot(path="/tmp/presupro-pruebas/firmado.png");g.dlg.clear()
            await comparte(g,'Enviar el PDF firmado');r=await g.evaluate("[window.__sh,!!db.clientes[0].presupuestos[0].firma,estadoFirma(db.clientes[0].presupuestos[0],db.clientes[0])]");ok("2   se comparte y la firma sigue",len(r[0] or [])==1 and r[1] and r[2]=='' and await g.evaluate(EST)=='aceptado' and not g.dlg,(r,g.dlg))
        async def p3():
            g=await ve('borrador');g.si=False;await comparte(g,'PDF y enviar');b=await g.evaluate(BT);ok("3 lo guardo en Archivos y digo que no lo he enviado: sigue en borrador, con «PDF y enviar»",any('enviado al cliente' in x for x in g.dlg) and await g.evaluate(EST)=='borrador' and b[0][0]=='PDF y enviar',(g.dlg,b))
            g=await ve('borrador');await comparte(g,'PDF y enviar');ok("3 digo que sí: pasa a enviado",await g.evaluate(EST)=='enviado' and len(g.dlg)==1,g.dlg);await g.screenshot(path="/tmp/presupro-pruebas/enviado.png")
            g=await ve('borrador');await g.evaluate("()=>{window.__no='AbortError'}");await comparte(g,'PDF y enviar');ok("3 si cierro el menú sin compartir, ni pregunta ni cambia",await g.evaluate(EST)=='borrador' and not g.dlg,g.dlg)
            g=await ve('borrador');await g.evaluate("()=>{window.preguntarGuardado=async()=>'sobrescribir';verPresupuestoGuardado(5)}");g.dlg.clear();g.si=True;a=await g.evaluate("JSON.stringify(db.clientes[0].presupuestos[0].lineas)");await g.evaluate("guardarObraYPDF()");await g.wait_for_timeout(300);ok("3 desde la medición, el botón PDF también pregunta",any('enviado al cliente' in x for x in g.dlg) and await g.evaluate(EST)=='enviado' and await g.evaluate("JSON.stringify(db.clientes[0].presupuestos[0].lineas)")==a,g.dlg)
        SOLO=os.environ.get('SOLO','').split(',') if os.environ.get('SOLO') else None
        for n,f in(("1",p1),("2",p2),("3",p3)):
            if not SOLO or n in SOLO: await pr(n,f)
        print("errores de consola:",errores);await b.close()
    finally:s.terminate()
asyncio.run(main())
