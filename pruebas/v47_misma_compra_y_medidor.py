import asyncio,subprocess,sys,json,os
from playwright.async_api import async_playwright
D=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs("/tmp/presupro-pruebas",exist_ok=True)
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
SEED="""(png)=>{const L=[{id:11,tipo:'tabiques',tarea:'TABIQUE',cantidad:10,precio:20,subtotal:200,m1:4,m2:2.5,unidad:'m²'}];
db.ajustes.nombre='BCN PRUEBA';db.clientes=[{id:1,nombre:'Ana "la" d\\'Obra <x>',notas:'n',presupuestos:[{id:5,numero:1,aceptado:false,estado:'enviado',nombreObra:'PISO',fecha:'26/12/2026',fechaISO:'2026-12-26',lineas:L,iva:21,subtotal:200,ajuste:0,base:200,cuotaIva:42,total:242}],partes:[{id:7,numero:'2026-001',fecha:'2026-12-26',obra:'X',lineas:[{d:'Tabique',q:'10',u:'m²'}],obs:'',firmante:'Ana',fotos:[{id:'1_2',cap:'',w:1,h:1}],firma:true,firmaRatio:2.2}]}];asegurarGuardado();return medios.set('firma:7',png).then(()=>medios.set('foto:1_2',png))}"""
async def main():
    s=subprocess.Popen([sys.executable,"-m","http.server","8947","-d",D],stdout=-3,stderr=-3);await asyncio.sleep(1);U="http://localhost:8947/"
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
        async def p1():
            g=await ej();r=await g.evaluate("[F().eur,S(),(todos(),F().eur),(aplica(),obraEnCurso.lineas[0].precio)]");ok("1 sin material de más: 18,74 / 82,68 / 68,90 y todo marcado 101,42",r[0]==18.74 and r[1]=={'llevas':82.68,'coste':68.9,'cobras':0} and r[2]==101.42 and r[3]==52.05,r)
            # la compra que se ve en pantalla, a mano: envases de la lista por su contenido
            MANO="""()=>{const e=extraLista();let c=0;const o={};calcListaObra(obraEnCurso.lineas.filter(l=>!l.soloMO),e).mats.forEach(m=>{const x=db.materiales.find(y=>y.id+'|'+y.unidad===m.k);const trae=m.f&&m.piezas?m.piezas*(m.f.cant||m.largo*m.f.ancho):m.q;let g=0;obraEnCurso.lineas.forEach(l=>l.sistema.mats.forEach(y=>{if(y.id+'|'+y.u===m.k)g+=medidaReal(l,l.sistema,y).q}));o[m.n]=[m.piezas||m.q,Number((trae-g).toFixed(2)),Number(((trae-g)*netoMaterial(x)*1.2).toFixed(2))];c+=(trae-g)*netoMaterial(x)});return [redondear(c),redondear(c*1.2),o]}"""
            for e in(0,5,10,25):
                g=await ej();await g.evaluate("(e)=>{cambiarExtraLista(String(e));renderMedidas()}",e);m=await g.evaluate(MANO);r=await g.evaluate("[S(),F().eur]");ok(f"1 con {e} % de más, el sobrante sale de la lista que se ve",abs(m[0]-r[0]['coste'])<.011 and abs(m[1]-r[0]['llevas'])<.011 and r[1]==18.74,(m[:2],r))
                if e==10:
                    print("     10 %:",json.dumps([m,r],ensure_ascii=False));t=await g.inner_text(".sobrante");ok("1 y la pantalla dice que lleva el extra",'10 % de material de más' in t,t[:200]);await g.evaluate("todos()");q=await g.evaluate("[F(),(aplica(),obraEnCurso.lineas[0].precio),F()]");print("     todo marcado:",q[0]['eur'],q[1]);ok("1 todo marcado con 10 %: geometría más ese sobrante",abs(q[0]['eur']-18.74-m[1])<.011 and q[2] is None,q)
                    await g.evaluate("()=>{cambiarExtraLista('0');renderMedidas()}");q=await g.evaluate("[F().eur,(aplica(),lleva()),obraEnCurso.lineas[0].precio]");ok("1 si luego quito el extra, avisa de lo que va de más y vuelve a 101,42",q[0]<0 and q[1]==101.42 and q[2]==52.05,q)
            g=await ej();await g.evaluate("()=>{tab10();cambiarExtraLista('10');todos();aplica()}");m=await g.evaluate(MANO);r=await g.evaluate("[lleva(),S().cobras,F(0),F(1)]");ok("1 dos partidas con extra: cada envase se cobra una vez",abs(r[1]-m[1])<.02 and abs(r[0]-37.48-m[1])<.04 and r[2] is None and r[3] is None,(m[:2],r))
        async def p2():
            async def abre(z): await z.evaluate("abrirMedidor('inicio')")
            CAMBIO="()=>{opcionMedidor('uni','cm');document.getElementById('med-a').value='120+300';sumarTramo()}"
            a,z=await dos();await abre(a);await z.evaluate("()=>{abrirMedidor('inicio');document.getElementById('med-a').value='2,5';irAPantalla('clientes')}");await a.evaluate(CAMBIO);await z.wait_for_timeout(400);n=len(z.dlg);await abre(z);t=''.join(z.dlg[n:]);ok("2 llega con el medidor cerrado: lo enseña al abrirlo",n==0 and '1,20 + 3,00' in t and 'centímetros' in t,(n,z.dlg));k=len(z.dlg);await abre(z);ok("2   y solo una vez",len(z.dlg)==k)
            a,z=await dos();await abre(a);await z.evaluate("()=>{abrirMedidor('inicio');document.getElementById('med-a').value='2,5';irAPantalla('clientes')}");await a.evaluate(CAMBIO);await z.wait_for_timeout(400);r=await z.evaluate("()=>{const o=localStorage.presupro_medidor;window.__antes=null;const A=window.alert;window.alert=(t)=>{window.__antes=[t,localStorage.presupro_medidor===o]};guardarMedidor();window.alert=A;return window.__antes}");ok("2 si se guarda sin abrirlo, avisa antes de escribir encima",r is not None and '1,20 + 3,00' in r[0] and r[1] is True,r)
            a,z=await dos();await abre(a);await z.evaluate("irAPantalla('clientes')");await a.evaluate(CAMBIO);await z.wait_for_timeout(400);await abre(z);r=await z.evaluate("[medidor.uni,medidor.tramos]");ok("2 sin nada empezado: lo toma y también lo dice",r==['cm',[1.2,3]] and len(z.dlg)==1 and 'centímetros' in z.dlg[0],(r,z.dlg))
            a,z=await dos();await abre(a);await abre(z);await z.evaluate("()=>{Object.defineProperty(document,'hidden',{get:()=>window.__oc,configurable:true});window.__oc=true}");await a.evaluate(CAMBIO);await z.wait_for_timeout(400);n=len(z.dlg);await z.evaluate("()=>{window.__oc=false;document.dispatchEvent(new Event('visibilitychange'))}");await z.wait_for_timeout(100);ok("2 con la ventana tapada: lo enseña al volver",n==0 and len(z.dlg)==1 and '1,20 + 3,00' in z.dlg[0],z.dlg)
            a,z=await dos();await z.evaluate("irAPantalla('clientes')");await abre(a);await a.evaluate("()=>{document.getElementById('med-a').value='4';document.getElementById('med-b').value='2,5';anadirMedida()}");await z.wait_for_timeout(400);await abre(z);ok("2 una medida nueva también se dice",await z.evaluate("medidor.filas.length")==1 and 'entra 1 medida' in (z.dlg or [''])[0],z.dlg)
        async def p3():
            # apunte como los de la versión 45: sin marca y con la señal antigua
            async def viejo(marca,puesta):
                c=await ctx();g=await pag(c)
                await g.evaluate("""async([marca,puesta,png])=>{if(marca)localStorage.setItem('presupro_importado',marca);const v=localStorage.presupro_v3,n=JSON.parse(v);n.clientes[0].nombre='NUEVO';n.ajustes.importId='i1798360000000123';const rec={id:'i1798360000000123',viejo:v,datos:JSON.stringify(n),medios:{'foto:9_9':png},viejas:['firma:7','foto:1_2'],resumen:'x'};await medios.set('importacion',rec);localStorage.setItem('presupro_importando',String(Date.now()));if(puesta){localStorage.setItem('presupro_importado',rec.id);localStorage.setItem('presupro_v3',rec.datos)}}""",[marca,puesta,PNG])
                await g.add_init_script("if(!sessionStorage.f){sessionStorage.f=1;document.addEventListener('DOMContentLoaded',()=>{medios.cambiar=()=>Promise.reject(new Error('x'))})}")
                await g.reload();await g.wait_for_timeout(1800);return g,await g.evaluate("async()=>[localStorage.presupro_importado||null,anticuada(),asegurarGuardado(),db.clientes[0].nombre==='NUEVO',Object.keys(await medios.todo()).sort().join(),localStorage.presupro_importando===undefined]")
            g,r=await viejo('i1700000000000001',False);ok("3 apunte de la 45 que falla: conserva la marca que había al abrir",r==['i1700000000000001',False,True,False,'firma:7,foto:1_2',True],r);ok("3   y dice que no ha entrado",any('no ha entrado' in x for x in g.dlg),g.dlg)
            g,r=await viejo(None,False);ok("3 si no había marca, sigue sin haberla",r==[None,False,True,False,'firma:7,foto:1_2',True],r)
            g,r=await viejo('i1700000000000001',True);ok("3 si la 45 ya había puesto los datos: vuelve a los de antes y se puede guardar",r==['i1798360000000123',False,True,False,'firma:7,foto:1_2',True],r)
        SOLO=os.environ.get('SOLO','').split(',') if os.environ.get('SOLO') else None
        for n,f in(("1",p1),("2",p2),("3",p3)):
            if not SOLO or n in SOLO: await pr(n,f)
        print("errores de consola:",errores);await b.close()
    finally:s.terminate()
asyncio.run(main())
