import asyncio,subprocess,sys,json,os
from playwright.async_api import async_playwright
D=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs("/tmp/presupro-pruebas",exist_ok=True)
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
SEED="""(png)=>{const L=[{id:11,tipo:'tabiques',tarea:'TABIQUE',cantidad:10,precio:20,subtotal:200,m1:4,m2:2.5,unidad:'m²'}];
db.ajustes.nombre='BCN PRUEBA';db.clientes=[{id:1,nombre:'Ana "la" d\\'Obra <x>',notas:'n',presupuestos:[{id:5,numero:1,aceptado:false,estado:'enviado',nombreObra:'PISO',fecha:'26/12/2026',fechaISO:'2026-12-26',lineas:L,iva:21,subtotal:200,ajuste:0,base:200,cuotaIva:42,total:242}],partes:[{id:7,numero:'2026-001',fecha:'2026-12-26',obra:'X',lineas:[{d:'Tabique',q:'10',u:'m²'}],obs:'',firmante:'Ana',fotos:[{id:'1_2',cap:'',w:1,h:1}],firma:true,firmaRatio:2.2}]}];asegurarGuardado();return medios.set('firma:7',png).then(()=>medios.set('foto:1_2',png))}"""
async def main():
    s=subprocess.Popen([sys.executable,"-m","http.server","8955","-d",D],stdout=-3,stderr=-3);await asyncio.sleep(1);U="http://localhost:8955/"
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
        CAP=os.environ.get('CAPTURAS')
        OBRA="()=>{clienteActual=db.clientes[0];obraEnCurso=nuevaObra('OBRA');abrirPantallaTrabajo()}"
        async def crea(g,n,u,e):
            await g.click("text='+ Guardar una partida nueva'");await g.fill('#hpropia-nombre',n);await g.select_option('#hpropia-unidad',u);await g.fill('#hpropia-precio',e);await g.click('#hpropia-ok')
        async def todo():
            g=await pag();await g.evaluate(OBRA);antes=await g.evaluate("(({partidas,...r})=>JSON.stringify(r))(JSON.parse(localStorage.presupro_v3))")
            if CAP: await g.locator('#mis-partidas').scroll_into_view_if_needed();await g.screenshot(path=CAP+'/p0.png')
            await crea(g,'cantonera','ml','3,50');await crea(g,'Cajón','ml','28');await crea(g,'Retirada de runa','ud','120');await crea(g,'Horas','h','25')
            v=await g.evaluate(LEER+".partidas");ok("se guardan en el movil con unidad y precio",[(x['nombre'],x['unidad'],x['precio']) for x in v]==[('CANTONERA','ml',3.5),('CAJÓN','ml',28),('RETIRADA DE RUNA','ud',120),('HORAS','h',25)],v)
            ok("el resto de los datos no cambia",antes==await g.evaluate("(({partidas,...r})=>JSON.stringify(r))(JSON.parse(localStorage.presupro_v3))"))
            if CAP: await g.locator('#mis-partidas').scroll_into_view_if_needed();await g.screenshot(path=CAP+'/p1.png')
            await g.click(".propia-mas:has-text('CANTONERA')");await g.fill('#hpropia-cantidad','12,5');ok("calcula el importe a la vista",'43,75' in await g.inner_text('#hpropia-total'))
            if CAP: await g.screenshot(path=CAP+'/p2.png')
            await g.click('#hpropia-ok');await g.click(".propia-mas:has-text('RETIRADA')");await g.click('#hpropia-ok')
            l=await g.evaluate("obraEnCurso.lineas");ok("entran como extras con su unidad",[(x['tipo'],x['tarea'],x['unidad'],x['cantidad'],x['precio'],x['subtotal']) for x in l]==[('extras','CANTONERA','ml',12.5,3.5,43.75),('extras','RETIRADA DE RUNA','ud',1,120,120)],l)
            ok("suman en el total",await g.evaluate("calcularTotales(obraEnCurso.lineas,21,null).subtotal")==163.75)
            ok("no piden materiales",await g.evaluate("calcListaObra(obraEnCurso.lineas,0).mats.length")==0)
            if CAP: await g.evaluate("scrollTo(0,0)");await g.wait_for_timeout(100);await g.screenshot(path=CAP+'/p3.png')
            await g.click(".propia-mas:has-text('CANTONERA')");await g.fill('#hpropia-precio-usar','4');await g.click('#hpropia-ok');ok("cambiar el precio en una obra no cambia el guardado",await g.evaluate("[obraEnCurso.lineas[2].precio,db.partidas[0].precio]")==[4,3.5])
            await g.evaluate("()=>{window.prompt=(t,d)=>d;editarLinea(obraEnCurso.lineas[0].id)}");await g.evaluate("()=>{teclear('OK');teclear('OK')}");l=await g.evaluate("obraEnCurso.lineas[0]");ok("al corregir la linea conserva ml",[l['unidad'],l['cantidad'],l['precio']]==['ml',12.5,3.5],l)
            h=await g.evaluate("htmlPresupuesto({numero:9,fecha:'29/12/2026',nombreObra:'O',lineas:obraEnCurso.lineas,iva:21,subtotal:213.75,ajuste:0,base:213.75,cuotaIva:44.89,total:258.64},db.clientes[0])");ok("salen en el PDF",'CANTONERA' in h and '12,50' in h and 'ml' in h)
            await g.reload();await g.wait_for_timeout(500);ok("siguen al reabrir",await g.evaluate("[db.partidas.length,(JSON.parse(localStorage.presupro_borrador).obra||{}).lineas.length]")==[4,3])
            await g.evaluate(OBRA);await g.click(".propia:has-text('HORAS') .propia-ed");await g.fill('#hpropia-precio','30');await g.click('#hpropia-ok');ok("se edita",await g.evaluate(LEER+".partidas[3].precio")==30)
            await g.click(".propia:has-text('HORAS') .propia-ed");await g.click('#hpropia-borrar');ok("se quita con confirmacion",await g.evaluate(LEER+".partidas.length")==3 and '¿Quitar' in g.dlg[-1])
            ok("cabe a lo ancho",await g.evaluate("document.documentElement.scrollWidth<=innerWidth"))
        async def atras():
            g=await pag();await g.evaluate(OBRA);await crea(g,'A','ud','5');await g.click('.propia-mas');await g.wait_for_timeout(200);await g.go_back();await g.wait_for_timeout(300)
            ok("atras cierra la hoja y sigue en la obra",await g.is_hidden('#hoja-propia') and await g.is_visible('#pantalla-trabajo'))
        async def malos():
            g=await pag();await g.evaluate(OBRA);await crea(g,'','ud','5');ok("sin nombre no guarda",'nombre' in await g.inner_text('#hpropia-aviso'));await g.fill('#hpropia-nombre','<img src=x onerror=alert(1)>');await g.fill('#hpropia-precio','0');await g.click('#hpropia-ok');ok("precio 0 no guarda",'precio' in await g.inner_text('#hpropia-aviso'))
            await g.fill('#hpropia-precio','5');await g.click('#hpropia-ok');ok("un nombre con codigo sale como texto",await g.locator('#mis-partidas img').count()==0 and '<IMG' in await g.inner_text('#mis-partidas'))
            await crea(g,'<img src=x onerror=alert(1)>','ud','5');ok("no deja repetir",'Ya tienes' in await g.inner_text('#hpropia-aviso'));await g.evaluate('cerrarPropia()')
            await g.evaluate(LLENO);await crea(g,'NUEVA','ud','5');ok("sin espacio avisa y no la da por guardada",'No se ha guardado' in await g.inner_text('#hpropia-aviso') and await g.evaluate("db.partidas.length")==1)
        async def copia():
            g=await pag();r=await g.evaluate("""()=>{const b=JSON.parse(localStorage.presupro_v3);const f=(p)=>{const j=JSON.parse(JSON.stringify(b));if(p!==undefined)j.partidas=p;const r=revisarCopia(j,{},0);return [r.graves||r[0],(r.avisos||r[1]||[]).filter(x=>/Partidas propias/.test(x)),j.partidas]};
              const B={id:5,nombre:'A',unidad:'ml',precio:3};return [f(undefined),f([B]),f([B,B,{id:6,nombre:'B',unidad:'kg',precio:1},{id:'x"',nombre:'C',unidad:'ud',precio:1},null,{id:7,nombre:'D',unidad:'ud',precio:-1}]),f('hola')]}""")
            ok("copia vieja, sin partidas, vale igual",r[0][1]==[] and r[0][2] is None,r[0]);ok("copia con partidas las trae",r[1][1]==[] and len(r[1][2])==1,r[1]);ok("las que no valen se quedan fuera con aviso",len(r[2][2])==1 and len(r[2][1])==1,r[2]);ok("un texto en su lugar no rompe nada",r[3][2]==[],r[3])
            ok("exportar las lleva",await g.evaluate("async()=>{db.partidas=[{id:5,nombre:'A',unidad:'ml',precio:3}];asegurarGuardado();return JSON.parse(await blobCopia(null).text()).partidas.length}")==1)
        for n,f in (('todo',todo),('atras',atras),('malos',malos),('copia',copia)): await pr(n,f)
        print("errores de consola:",errores);await b.close()
    finally: s.terminate()
asyncio.run(main())
