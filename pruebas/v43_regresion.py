import asyncio,subprocess,sys,json,os
from playwright.async_api import async_playwright
D=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs("/tmp/presupro-pruebas",exist_ok=True)
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
SEED="""(png)=>{const L=[{id:11,tipo:'tabiques',tarea:'TABIQUE',cantidad:10,precio:20,subtotal:200,m1:4,m2:2.5,unidad:'m²'}];
db.ajustes.nombre='BCN PRUEBA';db.clientes=[{id:1,nombre:'Ana "la" d\\'Obra <x>',notas:'n',presupuestos:[{id:5,numero:1,aceptado:false,estado:'enviado',nombreObra:'PISO',fecha:'26/12/2026',fechaISO:'2026-12-26',lineas:L,iva:21,subtotal:200,ajuste:0,base:200,cuotaIva:42,total:242}],partes:[{id:7,numero:'2026-001',fecha:'2026-12-26',obra:'X',lineas:[{d:'Tabique',q:'10',u:'m²'}],obs:'',firmante:'Ana',fotos:[{id:'1_2',cap:'',w:1,h:1}],firma:true,firmaRatio:2.2}]}];asegurarGuardado();return medios.set('firma:7',png).then(()=>medios.set('foto:1_2',png))}"""
async def main():
    s=subprocess.Popen([sys.executable,"-m","http.server","8620","-d",D],stdout=-3,stderr=-3);await asyncio.sleep(1);U="http://localhost:8620/"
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
        # 1
        g=await pag(reloj="2027-01-10T10:00:00");r=await g.evaluate("()=>{const a=numeroParteSiguiente();db.clientes[0].partes.push({id:8,numero:a,lineas:[],fotos:[]});registrarContador(a);registrarContador('2026-014');const b=numeroParteSiguiente();db.ajustes.contParte=null;const c=numeroParteSiguiente();db.ajustes.contParte={y:2027,n:9};return [a,b,c,numeroParteSiguiente()]}");ok("1 numeración",r==['2027-001','2027-002','2027-002','2027-010'],r)
        # 2
        g=await pag(seed=False,init="if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem('presupro_v3','{\"clientes\":[{\"id\":1,\"nombre\":\"VIEJO')}")
        r=await g.evaluate("()=>{db.clientes.push({id:2,nombre:'Nuevo',presupuestos:[],partes:[]});asegurarGuardado();return Object.keys(localStorage).filter(k=>/danado/.test(k)).map(k=>localStorage[k])}");n1=len(g.dlg);await g.reload();await g.wait_for_timeout(700)
        ok("2 datos dañados",len(r)==1 and 'VIEJO' in r[0] and n1==1 and len(g.dlg)==1 and await g.evaluate("db.clientes.length")==1,(r,g.dlg))
        # 3
        g=await pag();await g.evaluate("""()=>{const o=Storage.prototype.setItem;window.__o=o;Storage.prototype.setItem=function(k,v){if(k==='presupro_v3')throw new DOMException('x','QuotaExceededError');return o.call(this,k,v)};
          clienteActual=db.clientes[0];obraEnCurso=nuevaObra('OBRA');obraEnCurso.lineas=JSON.parse(JSON.stringify(db.clientes[0].presupuestos[0].lineas));guardarBorrador();window.generarPDF=async()=>'descargado'}""")
        await g.evaluate("guardarObraCompleta()");await g.wait_for_timeout(1500);r=await g.evaluate("localStorage.presupro_borrador");await g.reload();await g.wait_for_timeout(500)
        ok("3 sin espacio",bool(r) and 'OBRA' in r and 'OBRA' in await g.inner_text("body"),g.dlg)
        g=await pag();await g.evaluate("""()=>{clienteActual=db.clientes[0];obraEnCurso=nuevaObra('OBRA');obraEnCurso.lineas=JSON.parse(JSON.stringify(db.clientes[0].presupuestos[0].lineas));guardarBorrador();window.generarPDF=async()=>'descargado'}""")
        await g.evaluate("guardarObraCompleta()");await g.wait_for_timeout(1500);ok("3 con espacio borra el borrador",await g.evaluate("[localStorage.presupro_borrador===undefined,JSON.parse(localStorage.presupro_v3).clientes[0].presupuestos.length]")==[True,2])
        # 4
        async def exp(js,si=True):
            g=await pag();await g.evaluate(js);g.si=si;await g.evaluate("exportarDatos()");await g.wait_for_timeout(400)
            return g,[x.suggested_filename for x in g.dl],await g.evaluate("!!db.ajustes.ultimaCopia")
        g,n,m=await exp("1");ok("4 copia normal",n and n[0].startswith("PRESUPRO_BACKUP_2") and m and not g.dlg,(n,g.dlg));buena=await g.dl[0].path()
        g,n,m=await exp("medios.del('foto:1_2')");ok("4 falta una: no cuenta como completa",n and "FALTAN_FOTOS" in n[0] and not m and len(g.dlg)==1,(n,g.dlg));parcial=await g.dl[0].path()
        g,n,m=await exp("medios.vaciar()");ok("4 faltan todas",n and "SIN_FOTOS" in n[0] and not m,(n,m));ok("  y sin _medios",'_medios' not in json.load(open(await g.dl[0].path())))
        g,n,m=await exp("medios.vaciar()",False);ok("4 cancelar no guarda",not n and not m)
        async def imp(f,js=None):
            g=await pag();
            if js: await g.evaluate(js)
            async with g.expect_navigation(): await g.set_input_files("#import-file",f)
            await g.wait_for_timeout(600);return g,await g.evaluate("medios.todo().then(o=>Object.keys(o).sort())")
        g,k=await imp(parcial);ok("4 importar parcial no usa la del móvil y avisa",k==['firma:7'] and any("falta 1 foto" in x or "le falta" in x for x in g.dlg),(k,g.dlg))
        g,k=await imp(buena,"medios.set('foto:vieja','x')");ok("4 importar buena quita las que sobran",k==['firma:7','foto:1_2'],k)
        ok("6 mi copia entra igual (comillas incluidas)",(await g.evaluate("db.clientes[0].nombre"))=="Ana \"la\" d'Obra <x>" and await g.evaluate("db.clientes[0].presupuestos[0].lineas[0].unidad")=='m²')
        # 5
        c=await ctx();a=await pag(c);z=await pag(c,seed=False);await z.evaluate("()=>{clienteActual=db.clientes[0]}");await abrir(z)
        await a.evaluate("()=>{db.clientes[0].presupuestos.push(Object.assign({},db.clientes[0].presupuestos[0],{id:6,numero:6,nombreObra:'OTRA'}));db.ajustes.nPresu=7;asegurarGuardado()}");await z.wait_for_timeout(400)
        await z.evaluate("()=>{parteActual.firmante='Z';guardarParte()}");await z.wait_for_timeout(300)
        r=await z.evaluate("()=>{const d=JSON.parse(localStorage.presupro_v3);return [d.clientes[0].presupuestos.length,d.ajustes.nPresu,d.clientes[0].partes[0].firmante]}");ok("5 dos ventanas",r==[2,7,'Z'],r)
        # 6
        X='"><img src=x onerror="window.__m=1">';base=json.load(open(buena))
        def veneno(o,k=None):
            if isinstance(o,dict): return {q:(veneno(v,q) if q not in('id','_medios','tipo','estado') else v) for q,v in o.items()}
            if isinstance(o,list): return [veneno(v,k) for v in o]
            return X if isinstance(o,str) and k not in('fecha','fechaISO','f','ultimaCopia','nPresu') else o
        v=veneno(base);v['materiales']=[{"id":3,"nombre":X,"unidad":X,"pvp":X,"dto":X}];v['sistemas']=[{"id":4,"nombre":X,"tipo":"tabiques","manoObra":X,"margen":X,"extras":[{"nombre":X,"importe":1}],"lineas":[{"matId":3,"cantidad":X,"por":X}]}]
        v['_medios']['firma:7']='x" onerror="window.__m=2'
        v0=json.loads(json.dumps(v));v0['clientes'][0]['presupuestos'][0]['total']=X;json.dump(v0,open('/tmp/presupro-pruebas/ven0.json','w'));g=await pag();await g.set_input_files("#import-file",'/tmp/presupro-pruebas/ven0.json');await g.wait_for_timeout(500);ok("4 veneno en los números: rechazada",'no se puede importar' in g.dlg[-1] and await g.evaluate("db.clientes.length")==1,g.dlg[-1][:200])
        for pz in v['clientes'][0]['presupuestos']:
            for q in('iva','subtotal','ajuste','base','cuotaIva','total','numero'): pz[q]=base['clientes'][0]['presupuestos'][0][q]
            for lz in pz['lineas']:
                for q in('cantidad','precio','subtotal','m1','m2'): lz[q]=10
        v['materiales'][0].update(pvp=1,dto=1);v['sistemas'][0].update(manoObra=1,margen=1);v['sistemas'][0]['lineas'][0]['cantidad']=1
        json.dump(v,open('/tmp/presupro-pruebas/ven.json','w'));g,k=await imp('/tmp/presupro-pruebas/ven.json')
        for js in("irAPantalla('clientes')","abrirExpediente(1)","abrirPresupuesto(1,5,'inicio')","(clienteActual=db.clientes[0],abrirParte(7))","irAPantalla('sistemas')","abrirSistema(4)","editarMaterial(3)","irAPantalla('ajustes')","(clienteActual=db.clientes[0],verPresupuestoGuardado(5))"):
            try: await g.evaluate("async()=>{await "+js+"}")
            except Exception: pass
            await g.wait_for_timeout(120)
        ok("6 copia envenenada: no se ejecuta nada",await g.evaluate("window.__m")is None and 'firma:7' not in [x for x in k if False],k);errores.clear()
        g=await pag();v=json.loads(json.dumps(base));v['clientes'][0]['id']="1);window.__m=3;(";json.dump(v,open('/tmp/presupro-pruebas/mal.json','w'));await g.set_input_files("#import-file",'/tmp/presupro-pruebas/mal.json');await g.wait_for_timeout(400);ok("6 id manipulado, rechazada",'dañado' in g.dlg[-1],g.dlg)
        # 7
        g=await pag(ruta="index.html#calculadora",seed=False);await g.fill("#puerta-q","2");x=await g.evaluate("[...sistema.options].map(o=>o.value).find(v=>/triple 70/.test(v))");await g.select_option("#sistema",x);o={}
        for h in("4","4,20"): await g.fill("#alto",h);await g.wait_for_timeout(200);o[h]=await g.evaluate("[...document.querySelectorAll('#res-mats tr')].map(r=>r.innerText.replace(/\\s+/g,' ')).find(x=>/^Montante/.test(x))")
        ok("7 montantes web","14 unidades" in o["4"] and "15 unidades" in o["4,20"],o)
        # 8 9 10 11 partes
        g=await pag();await abrir(g);q=g.locator("#parte-lineas input").nth(1);g.si=False;await q.fill("99");r=[await q.input_value(),await g.evaluate("parteActual.firma"),len(g.dlg)]
        ok("8 firmado: digo que no",r==['10',True,1],r);f0=await g.evaluate("medios.get('firma:7')");await trazo(g,"#firma-canvas",[(20,20),(90,90)]);ok("9 tocar no reescribe",f0==await g.evaluate("medios.get('firma:7')"),await g.inner_text("#parte-estado"))
        await g.fill("#parte-firmante","Eva");ok("8 el nombre tampoco sin confirmar",await g.evaluate("parteActual.firma&&parteActual.firmante=='Ana'"))
        g.si=True;await q.fill("99");await g.wait_for_timeout(200);r=await g.evaluate("async()=>[parteActual.firma,parteActual.lineas[0].q,await medios.get('firma:7')]");ok("8 firmado: digo que sí",r==[False,'99',None],r)
        await trazo(g,"#firma-canvas",[(20,20),(22,20)]);ok("10 roce en parte",not await g.evaluate("parteActual.firma"),await g.inner_text("#parte-estado"));await g.evaluate("limpiarFirma()");await g.wait_for_timeout(100)
        await trazo(g,"#firma-canvas",[(250,20),(320,130)]);u1=await g.evaluate("medios.get(claveFirmaParte(parteActual))");ok("firma normal en parte",await g.evaluate("parteActual.firma"));await trazo(g,"#firma-canvas",[(20,120),(120,30)]);ok("dos trazos valen",u1!=await g.evaluate("medios.get(claveFirmaParte(parteActual))"))
        await g.set_viewport_size({"width":844,"height":390});await g.wait_for_timeout(300);await trazo(g,"#firma-canvas",[(500,30),(760,140)]);await g.locator("#firma-canvas").screenshot(path="/tmp/presupro-pruebas/g1.png")
        await g.set_viewport_size({"width":390,"height":844});await g.wait_for_timeout(300);await g.locator("#firma-canvas").scroll_into_view_if_needed();await g.locator("#firma-canvas").screenshot(path="/tmp/presupro-pruebas/g2.png")
        await g.evaluate("cerrarParte()");await g.set_viewport_size({"width":390,"height":844});await abrir(g);await g.wait_for_timeout(300);await g.locator("#firma-canvas").scroll_into_view_if_needed();await g.locator("#firma-canvas").screenshot(path="/tmp/presupro-pruebas/g3.png")
        g=await pag();await abrir(g);await g.evaluate("quitarFirmaParte()");await g.evaluate("()=>{medios.set=()=>Promise.reject(new Error('lleno'))}");await trazo(g,"#firma-canvas",[(20,20),(90,90)]);ok("fallo al guardar: no queda firmado",not await g.evaluate("parteActual.firma"),await g.inner_text("#parte-estado"))
        # presupuesto
        g=await pag();await g.evaluate("()=>{clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio');abrirFirmaPresu()}");await g.wait_for_timeout(200);await g.fill("#hfirma-nombre","Ana");await trazo(g,"#hfirma-lienzo",[(20,20),(22,20)]);await g.click("#hoja-firma .btn-primary");await g.wait_for_timeout(200)
        ok("10 roce en presupuesto",await g.evaluate("!db.clientes[0].presupuestos[0].firma"),await g.inner_text("#hfirma-aviso"));await g.evaluate("borrarTrazo()");await trazo(g,"#hfirma-lienzo",[(20,20),(150,120)])
        await g.set_viewport_size({"width":844,"height":390});await g.wait_for_timeout(300);await trazo(g,"#hfirma-lienzo",[(300,20),(420,120)]);await g.locator("#hfirma-lienzo").screenshot(path="/tmp/presupro-pruebas/g4.png")
        await g.click("#hoja-firma .btn-primary");await g.wait_for_timeout(300);r=await g.evaluate("[estadoDe(presuVer),!!presuVer.firma]");ok("firma normal en presupuesto",r==['aceptado',True],r)
        # 12
        g=await pag();await g.evaluate("()=>{clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio');abrirFirmaPresu();rellenarAtras()}");await g.wait_for_timeout(200);await g.evaluate("history.back()");await g.wait_for_timeout(400)
        r=await g.evaluate("[document.getElementById('hoja-firma').classList.contains('hidden'),pantallaVisible()]");ok("12 atrás cierra la firma",r[0] and r[1]!='inicio',r)
        # fotos y PDF
        g=await pag();await abrir(g);import base64;open('/tmp/presupro-pruebas/f.png','wb').write(base64.b64decode(PNG.split(',')[1]));await g.set_input_files("#parte-gal",'/tmp/presupro-pruebas/f.png');await g.wait_for_timeout(500);ok("foto nueva entra",await g.evaluate("parteActual.fotos.length")==2)
        await trazo(g,"#firma-canvas",[(20,20),(200,120)]);await g.evaluate("generarPartePDF()");await g.wait_for_timeout(500);ok("PDF del parte sale",len(g.dl)==1);await g.dl[0].save_as('/tmp/presupro-pruebas/parte.pdf')
        print("errores de consola:",errores);await b.close()
    finally:s.terminate()
asyncio.run(main())
