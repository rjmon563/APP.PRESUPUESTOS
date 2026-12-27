import asyncio,subprocess,sys,json,os
from playwright.async_api import async_playwright
D=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs("/tmp/presupro-pruebas",exist_ok=True)
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
SEED="""(png)=>{const L=[{id:11,tipo:'tabiques',tarea:'TABIQUE',cantidad:10,precio:20,subtotal:200,m1:4,m2:2.5,unidad:'m²'}];
db.ajustes.nombre='BCN PRUEBA';db.clientes=[{id:1,nombre:'Ana "la" d\\'Obra <x>',notas:'n',presupuestos:[{id:5,numero:1,aceptado:false,estado:'enviado',nombreObra:'PISO',fecha:'26/12/2026',fechaISO:'2026-12-26',lineas:L,iva:21,subtotal:200,ajuste:0,base:200,cuotaIva:42,total:242}],partes:[{id:7,numero:'2026-001',fecha:'2026-12-26',obra:'X',lineas:[{d:'Tabique',q:'10',u:'m²'}],obs:'',firmante:'Ana',fotos:[{id:'1_2',cap:'',w:1,h:1}],firma:true,firmaRatio:2.2}]}];asegurarGuardado();return medios.set('firma:7',png).then(()=>medios.set('foto:1_2',png))}"""
async def main():
    s=subprocess.Popen([sys.executable,"-m","http.server","8631","-d",D],stdout=-3,stderr=-3);await asyncio.sleep(1);U="http://localhost:8631/"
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
            except Exception as e: print("MAL   ",n,"ERROR",str(e)[:400])
        LLENO="()=>{const o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='presupro_v3')throw new DOMException('x','QuotaExceededError');return o.call(this,k,v)}}"

        LIBRE="()=>{delete Storage.prototype.setItem}"
        LLENO="()=>{const o=window.__o||(window.__o=Storage.prototype.setItem);Storage.prototype.setItem=function(k,v){if(window.__lleno&&k==='presupro_v3')throw new DOMException('x','QuotaExceededError');return o.call(this,k,v)};window.__lleno=true}"
        LEER="JSON.parse(localStorage.presupro_v3)"
        FIR="()=>{const p=db.clientes[0].presupuestos[0];clienteActual=db.clientes[0];p.firma={nombre:'Ana',f:new Date().toISOString(),ratio:2,cond:'',doc:huella(contenidoFirmado(p,clienteActual))};ponerEstado(p,'aceptado','x');asegurarGuardado();return medios.set('firma-presu:5','%s').then(()=>abrirPresupuesto(1,5,'inicio'))}"%PNG
        async def p1():
            async def caso(n,prep,acc,ver,dice=True):
                g=await pag()
                if prep: await g.evaluate(prep)
                await g.wait_for_timeout(150);antes=await g.evaluate("localStorage.presupro_v3");await g.evaluate(LLENO);g.dlg.clear()
                await g.evaluate(acc);await g.wait_for_timeout(350)
                r=await g.evaluate(ver);av=any('NO SE HA GUARDADO' in x for x in g.dlg);gu=any(x=='Guardado' for x in g.dlg)
                ok("1 "+n,r is True and (av or not dice) and not gu and antes==await g.evaluate("localStorage.presupro_v3"),(r,[x[:80] for x in g.dlg]));return g
            g=await caso("Mi empresa",
              "()=>irAPantalla('ajustes')","()=>{document.getElementById('config-nombre').value='NUEVA';guardarAjustes()}","pantallaVisible()==='ajustes'&&document.getElementById('config-nombre').value==='NUEVA'&&db.ajustes.nombre==='BCN PRUEBA'")
            await g.evaluate("window.__lleno=false");await g.evaluate("guardarAjustes()");ok("1   y al reintentar guarda",await g.evaluate(LEER+".ajustes.nombre")=='NUEVA')
            g=await caso("cliente nuevo","()=>{irAPantalla('nuevo-cliente');document.getElementById(CAMPOS_CLIENTE.nombre).value='PEPE'}","guardarDatosCliente()","pantallaVisible()==='nuevo-cliente'&&document.getElementById(CAMPOS_CLIENTE.nombre).value==='PEPE'&&db.clientes.length===1")
            await g.evaluate("window.__lleno=false");await g.evaluate("guardarDatosCliente()");ok("1   y al reintentar entra una vez",await g.evaluate(LEER+".clientes.length")==2)
            OB="()=>{clienteActual=db.clientes[0];obraEnCurso=nuevaObra('OBRA');obraEnCurso.lineas=JSON.parse(JSON.stringify(db.clientes[0].presupuestos[0].lineas));window.__pdf=0;window.generarPDF=async()=>{window.__pdf++;return 'cancelado'}}"
            g=await caso("presupuesto: sin PDF y sin gastar número",OB,"guardarObraYPDF()","window.__pdf===0&&db.clientes[0].presupuestos.length===1&&obraEnCurso.lineas.length===1&&!obraEnCurso.presuId&&db.ajustes.nPresu===JSON.parse(localStorage.presupro_v3).ajustes.nPresu&&!!localStorage.presupro_borrador")
            await g.evaluate("window.__lleno=false");n=await g.evaluate("db.ajustes.nPresu");await g.evaluate("guardarObraYPDF()");r=await g.evaluate("[window.__pdf,JSON.parse(localStorage.presupro_v3).clientes[0].presupuestos.map(p=>p.numero),db.ajustes.nPresu]");ok("1   y al reintentar usa un número una vez",r[0]==1 and r[1]==[1,2] and r[2]==3,r)
            await caso("duplicar","()=>{clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio')}","duplicarPresu()","db.clientes[0].presupuestos.length===1&&presuVer.id===5&&db.ajustes.nPresu===JSON.parse(localStorage.presupro_v3).ajustes.nPresu")
            await caso("marcar enviado/aceptado","()=>{clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio')}","cambiarEstadoPresu('aceptado')","estadoDe(presuVer)==='enviado'")
            await caso("borrar presupuesto","()=>{clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio')}","borrarPresu()","db.clientes[0].presupuestos.length===1")
            await caso("quitar firma del presupuesto",FIR,"quitarFirmaPresu()","medios.get('firma-presu:5').then(x=>!!x&&!!presuVer.firma)")
            await caso("borrar cliente",None,"borrarCliente(1)","medios.todo().then(o=>Object.keys(o).length===2&&db.clientes.length===1)")
            await caso("borrar parte",None,"async()=>{clienteActual=db.clientes[0];await borrarParte(7)}","medios.todo().then(o=>Object.keys(o).length===2&&db.clientes[0].partes.length===1)")
            await caso("sistema","()=>{nuevoSistema()}","()=>{sisEd.nombre='MIO';const i=document.getElementById('sis-nombre');if(i)i.value='MIO';guardarSistema()}","pantallaVisible()==='sistema'&&db.sistemas.length===0",False)
            await caso("material","()=>{nuevoMaterial();document.getElementById('mat-nombre').value='PLACA';document.getElementById('mat-pvp').value='5'}","guardarMaterial()","!document.getElementById('hoja-material').classList.contains('hidden')&&db.materiales.length===0")
            g=await pag();await g.evaluate("()=>{clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio');abrirFirmaPresu()}");await g.fill("#hfirma-nombre","Ana");await trazo(g,"#hfirma-lienzo",[(20,20),(150,120)]);await g.evaluate(LLENO);await g.click("#hoja-firma .btn-primary");await g.wait_for_timeout(300)
            r=await g.evaluate("medios.get('firma-presu:5').then(x=>[!document.getElementById('hoja-firma').classList.contains('hidden'),estadoDe(db.clientes[0].presupuestos[0]),!!db.clientes[0].presupuestos[0].firma,!!x])");ok("1 firma del presupuesto: sigue abierta y sin firmar",r==[True,'enviado',False,False],(r,await g.inner_text('#hfirma-aviso')))
            await g.evaluate("window.__lleno=false");await g.click("#hoja-firma .btn-primary");await g.wait_for_timeout(300);r=await g.evaluate("medios.get(claveFirma(presuVer)).then(x=>[document.getElementById('hoja-firma').classList.contains('hidden'),estadoDe(presuVer),!!JSON.parse(localStorage.presupro_v3).clientes[0].presupuestos[0].firma,!!x])");ok("1   y al reintentar queda firmado",r==[True,'aceptado',True,True],r)
            g=await pag();await abrir(g);await g.evaluate("quitarFirmaParte()");await g.wait_for_timeout(200);await g.evaluate(LLENO);await trazo(g,"#firma-canvas",[(20,20),(150,120)]);r=await g.evaluate("medios.get('firma:7').then(x=>[parteActual.firma,!!x])");ok("1 firma del parte",r==[False,False],(r,await g.inner_text('#parte-estado')))
            g=await pag();await abrir(g);await g.evaluate(LLENO);await g.evaluate("()=>{parteActual.obs='LARGO';guardarParte()}");e=await g.inner_text('#parte-estado');await g.evaluate("generarPartePDF()");await g.wait_for_timeout(500)
            ok("1 parte sin guardar: avisa y no saca PDF",'SIN GUARDAR' in e and not g.dl,(e[:60],len(g.dl)));g.si=False;await g.evaluate("cerrarParte()");ok("1   no deja salir sin preguntar",await g.evaluate("parteActual&&parteActual.obs==='LARGO'") and g.dlg)
            await g.evaluate("window.__lleno=false");await g.evaluate("cerrarParte()");ok("1   y al reintentar queda guardado",await g.evaluate(LEER+".clientes[0].partes[0].obs")=='LARGO')
            g=await pag();await g.evaluate("()=>{clienteActual=db.clientes[0];return nuevoParte()}");await g.wait_for_timeout(300);await g.evaluate(LLENO);await g.evaluate("()=>{parteActual.obra='O';guardarParte()}");n=await g.evaluate("parteActual.numero");await g.reload();await g.wait_for_timeout(500);m=await g.evaluate("numeroParteSiguiente()");ok("1 número de parte no se gasta si no se guardó",n==m,(n,m))
        async def dos():
            c=await ctx();a=await pag(c);z=await pag(c,seed=False);return a,z
        async def p2():
            a,z=await dos();await abrir(z);await a.evaluate("borrarCliente(1)");await z.wait_for_timeout(400);r=await z.evaluate("[pantallaVisible(),clienteActual,db.clientes.length]")
            await z.evaluate("()=>{asegurarGuardado()}");ok("2 cliente borrado con parte abierto: no resucita",r==['inicio',None,0] and await z.evaluate(LEER+".clientes.length")==0 and any('borrado el cliente' in x for x in z.dlg),(r,z.dlg))
            a,z=await dos();await z.evaluate("()=>{clienteActual=db.clientes[0];verPresupuestoGuardado(5)}");await a.evaluate("borrarCliente(1)");await z.wait_for_timeout(400);r=await z.evaluate("[obraEnCurso.lineas.length,db.clientes.length,!!localStorage.presupro_borrador]");ok("2 cliente borrado midiendo: la medición sigue",r==[1,0,True],(r,z.dlg))
            a,z=await dos();await z.evaluate("()=>{clienteActual=db.clientes[0];prepararFormularioCliente(clienteActual);irAPantalla('nuevo-cliente')}");await a.evaluate("borrarCliente(1)");await z.wait_for_timeout(400);await z.evaluate("guardarDatosCliente()");ok("2 cliente borrado con su ficha abierta",await z.evaluate("JSON.parse(localStorage.presupro_v3).clientes.filter(c=>c.id===1).length")==0,z.dlg)
            for si in(True,False):
                a,z=await dos()
                for g in(a,z): await g.evaluate("()=>{clienteActual=db.clientes[0];verPresupuestoGuardado(5);window.generarPDF=async()=>'cancelado';window.preguntarGuardado=async()=>'sobrescribir'}")
                await a.evaluate("()=>{obraEnCurso.nombre='CAMBIO A';return guardarObraYPDF()}");await z.wait_for_timeout(300);z.si=si;await z.evaluate("()=>{obraEnCurso.nombre='CAMBIO B';return guardarObraYPDF()}")
                r=await z.evaluate("JSON.parse(localStorage.presupro_v3).clientes[0].presupuestos.map(p=>p.numero+' '+p.nombreObra)")
                ok("2 mismo presupuesto, "+("guardo como nuevo" if si else "cancelo"),r[0]=='1 CAMBIO A' and len(r)==(2 if si else 1) and any('se ha cambiado en otro sitio' in x for x in z.dlg),(r,z.dlg[-1:]))
            a,z=await dos();await abrir(z);await abrir(a);await a.evaluate("()=>{parteActual.obs='DE A';guardarParte()}");await z.wait_for_timeout(400);ok("2 mismo parte: avisa y carga lo último",await z.evaluate("parteActual.obs")=='DE A' and any('se ha cambiado en otra ventana' in x for x in z.dlg),z.dlg)
            a,z=await dos();await z.evaluate("()=>{window.recogerOtraVentana=()=>{}}");r=await z.evaluate("()=>{localStorage.setItem('presupro_v3',JSON.stringify(Object.assign({},db,{agenda:{x:'de otra'}})));clienteActual=db.clientes[0];db.clientes[0].notas='mía';const b=asegurarGuardado();return [b,JSON.parse(localStorage.presupro_v3).agenda.x,db.agenda.x]}");ok("2 guardar sin haber recogido lo otro: no pisa",r==[False,'de otra','de otra'] and z.dlg,(r,z.dlg))
            a,z=await dos();await z.evaluate("()=>{clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio');abrirFirmaPresu()}");await a.evaluate("()=>{db.clientes[0].presupuestos[0].total=999;asegurarGuardado()}");await z.wait_for_timeout(400);ok("2 cambian el presupuesto mientras firma",await z.evaluate("document.getElementById('hoja-firma').classList.contains('hidden')&&!presuVer.firma&&presuVer.total===999") and z.dlg,z.dlg)
            a,z=await dos();await z.evaluate("()=>{clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio');abrirFirmaPresu()}");await a.evaluate("()=>{db.agenda.x='1';asegurarGuardado()}");await z.wait_for_timeout(400);await z.fill("#hfirma-nombre","Ana");await trazo(z,"#hfirma-lienzo",[(20,20),(150,120)]);await z.click("#hoja-firma .btn-primary");await z.wait_for_timeout(300);r=await z.evaluate("()=>{const d=JSON.parse(localStorage.presupro_v3);return [!!d.clientes[0].presupuestos[0].firma,d.agenda.x]}");ok("2 cambia otra cosa mientras firma: la firma sigue",r==[True,'1'] and not z.dlg,(r,z.dlg))
            a,z=await dos();await z.evaluate("irAPantalla('ajustes')");await a.evaluate("()=>{irAPantalla('ajustes');document.getElementById('config-tel').value='600';guardarAjustes()}");await z.wait_for_timeout(300);await z.evaluate("()=>{document.getElementById('config-email').value='a@b.c';guardarAjustes()}");r=await z.evaluate("()=>{const x=JSON.parse(localStorage.presupro_v3).ajustes;return [x.tel,x.email]}");ok("2 Mi empresa en las dos: se quedan los dos cambios",r==['600','a@b.c'],r)
        async def p3():
            async def f(n,acc,quita,ver=None,sino=True):
                g=await pag();await g.evaluate(FIR);g.dlg.clear();g.si=False;await g.evaluate(acc);await g.wait_for_timeout(200);r0=await g.evaluate("!!"+LEER+".clientes[0].presupuestos[0].firma")
                d=len(g.dlg);g2=await pag();await g2.evaluate(FIR);g2.dlg.clear();await g2.evaluate(acc);await g2.wait_for_timeout(300);r=await g2.evaluate("async()=>{const p=JSON.parse(localStorage.presupro_v3).clientes[0].presupuestos[0];return [!!p.firma,p.estado,!!await medios.get('firma-presu:5')]}")
                ok("3 "+n,(r0 and d>0 and not r[0] and not r[2] and r[1]!='aceptado') if quita else (r0 and r[0] and r[2]),(r0,r,g2.dlg[:1]))
            FC="()=>{clienteActual=db.clientes[0];prepararFormularioCliente(clienteActual);irAPantalla('nuevo-cliente');document.getElementById(CAMPOS_CLIENTE.%s).value='CAMBIO';guardarDatosCliente()}"
            await f("cambiar nombre del cliente",FC%"nombre",True);await f("cambiar NIF del cliente",FC%"cif",True);await f("cambiar dirección del cliente",FC%"dir",True)
            FA="()=>{irAPantalla('ajustes');document.getElementById('config-%s').value='CAMBIO';guardarAjustes()}"
            for k in("nombre","cif","dir","tel","email"): await f("cambiar empresa: "+k,FA%k,True)
            await f("cambiar solo las condiciones no la quita",FA%"condiciones",False)
            await f("quitar o cambiar el logo","()=>{db.ajustes.logo={url:'data:x',w:1,h:1};db.clientes[0].presupuestos[0].firma.doc=huella(contenidoFirmado(db.clientes[0].presupuestos[0],db.clientes[0]));asegurarGuardado();quitarLogo()}",True)
            for e in("rechazado","borrador","enviado"): await f("corregir a "+e,"corregirEstadoPresu('%s')"%e,True)
            await f("abrir y guardar igual no la quita","()=>{clienteActual=db.clientes[0];prepararFormularioCliente(clienteActual);irAPantalla('nuevo-cliente');guardarDatosCliente();irAPantalla('ajustes');guardarAjustes()}",False)
            await f("modificar la obra","()=>{window.generarPDF=async()=>'cancelado';window.preguntarGuardado=async()=>'sobrescribir';clienteActual=db.clientes[0];verPresupuestoGuardado(5);obraEnCurso.nombre='OTRA';return guardarObraYPDF()}",True)
            g=await pag();await g.evaluate(FIR);g.dlg.clear();await g.evaluate("()=>{window.__pdf=0;window.pdfDeHtml=async()=>{window.__pdf++;return 'cancelado'};db.clientes[0].presupuestos[0].numero=77;return enviarPresu()}");r=await g.evaluate("[window.__pdf,!!presuVer.firma]");ok("3 número cambiado por otra vía: no sale el PDF firmado",r==[0,False],(r,g.dlg))
            g=await pag();await g.evaluate(FIR);await g.evaluate("medios.del('firma-presu:5')");g.dlg.clear();g.si=False;await g.evaluate("generarPDF(presuVer,clienteActual)");await g.wait_for_timeout(1500);ok("3 PDF del presupuesto sin la imagen: pregunta (igual que en la 42)",len(g.dl)==0 and len(g.dlg)==1,g.dlg)
            g=await pag();await abrir(g);await g.evaluate("()=>{parteActual.firmaDoc=huella(contenidoParte(parteActual,clienteActual));asegurarGuardado();return medios.del('firma:7')}");g.si=False;await g.evaluate("generarPartePDF()");await g.wait_for_timeout(500);ok("3 PDF del parte sin la imagen: pregunta",not g.dl and 'no encuentro la imagen' in g.dlg[-1],g.dlg)
            g=await pag();await abrir(g);g.si=False;await g.fill("#parte-firmante","Eva");r=[await g.evaluate("[parteActual.firma,parteActual.firmante]"),await g.input_value("#parte-firmante")];ok("3 parte: cambio el firmante y digo que no",r==[[True,'Ana'],'Ana'],(r,g.dlg))
            g.si=True;await g.fill("#parte-firmante","Eva");await g.wait_for_timeout(200);r=await g.evaluate("medios.get('firma:7').then(x=>[parteActual.firma,parteActual.firmante,!!x])");ok("3 parte: cambio el firmante y digo que sí",r==[False,'Eva',False],r)
        async def p4():
            g=await pag();await g.evaluate("exportarDatos()");await g.wait_for_timeout(400);J=json.load(open(await g.dl[0].path()))
            async def imp(j,prep=None,si=True,entra=True):
                open('/tmp/presupro-pruebas/i4.json','w').write(j if isinstance(j,str) else json.dumps(j));g=await pag();g.si=si
                if prep: await g.evaluate(prep)
                g.dlg.clear();a=await g.evaluate("localStorage.presupro_v3")
                if entra:
                    async with g.expect_navigation(timeout=9000): await g.set_input_files("#import-file","/tmp/presupro-pruebas/i4.json")
                    await g.wait_for_timeout(600)
                else: await g.set_input_files("#import-file","/tmp/presupro-pruebas/i4.json");await g.wait_for_timeout(1600)
                g.igual=a==await g.evaluate("localStorage.presupro_v3");return g
            MED="()=>{clienteActual=db.clientes[0];obraEnCurso=nuevaObra('MEDICION VIEJA');obraEnCurso.lineas=db.clientes[0].presupuestos[0].lineas;guardarBorrador();localStorage.setItem('presupro_medidor','{}')}"
            g=await imp(J,MED);r=await g.evaluate("[!!localStorage.presupro_borrador,!!localStorage.presupro_medidor]");ok("4 borrador y medidor limpios",r==[False,False] and 'MEDICION VIEJA' in g.dlg[0] and 'MEDICION VIEJA' not in await g.inner_text("body"),(r,g.dlg[0]))
            ok("4 copia previa descargada",len(g.dl)==1 and g.dl[0].suggested_filename.startswith("PRESUPRO_ANTES_DE_IMPORTAR"))
            S={k:v for k,v in J.items() if k!='_medios'};g=await imp(S);k=await g.evaluate("medios.todo().then(Object.keys)");ok("4 copia sin fotos: no usa las del móvil y avisa",k==[] and 'faltan 2 fotos o firmas' in g.dlg[0],(k,g.dlg[0]))
            c=json.loads(json.dumps(J));c['_medios']={'foto:1_2':c['_medios']['foto:1_2']};g=await imp(c);k=await g.evaluate("medios.todo().then(Object.keys)");ok("4 copia sin una firma: no usa la del móvil",k==['foto:1_2'],k)
            for n,m in(("importe que no es número",lambda x:x['clientes'][0]['presupuestos'][0].update(total="mil")),("IVA de 900",lambda x:x['clientes'][0]['presupuestos'][0].update(iva=900)),("dos clientes con el mismo id",lambda x:x['clientes'].append(dict(x['clientes'][0],partes=[],presupuestos=[]))),("precio de material roto",lambda x:x.update(materiales=[{"id":1,"nombre":"P","pvp":"x"}]))):
                c=json.loads(json.dumps(J));m(c);g=await imp(c,entra=False);ok("4 rechaza: "+n,g.igual and 'No se ha cambiado nada' in g.dlg[-1] and not g.dl,g.dlg[-1][:140])
            for n,m,t in(("importes que no cuadran",lambda x:x['clientes'][0]['presupuestos'][0].update(total=9999),"no cuadran"),("unidad desconocida",lambda x:x['clientes'][0]['presupuestos'][0]['lineas'][0].update(unidad="palmos"),"Unidades desconocidas"),("imagen dañada",lambda x:x['_medios'].update({'foto:1_2':'data:text/html;base64,AAAA'}),"dañada")):
                c=json.loads(json.dumps(J));m(c);g=await imp(c,si=False,entra=False);ok("4 avisa y deja decidir: "+n,g.igual and t in g.dlg[0],g.dlg[0][:260])
            g=await imp("{roto",entra=False);ok("4 archivo roto",g.igual and g.dlg)
            g=await pag(seed=False);await g.evaluate("()=>{db.ajustes.nombre='SOLO EMPRESA';asegurarGuardado()}");open('/tmp/presupro-pruebas/i4.json','w').write(json.dumps(J))
            async with g.expect_navigation(): await g.set_input_files("#import-file","/tmp/presupro-pruebas/i4.json")
            ok("4 con solo datos de empresa también guarda copia previa",len(g.dl)==1)
            g=await pag(seed=False)
            async with g.expect_navigation(): await g.set_input_files("#import-file","/tmp/presupro-pruebas/i4.json")
            ok("4 móvil vacío: importa sin copia previa",len(g.dl)==0,len(g.dlg))
            g=await pag();await g.evaluate(LLENO);await g.set_input_files("#import-file","/tmp/presupro-pruebas/i4.json");await g.wait_for_timeout(2000);k=await g.evaluate("medios.todo().then(o=>Object.keys(o).sort())");ok("4 sin espacio al importar: todo sigue como estaba",k==['firma:7','foto:1_2'] and 'Sigues con los datos' in g.dlg[-1],(k,g.dlg[-1]))
            a,z=await dos();await z.evaluate(MED);await z.evaluate("irAPantalla('trabajo')");open('/tmp/presupro-pruebas/i4.json','w').write(json.dumps(J));z.dlg.clear()
            async with a.expect_navigation(): await a.set_input_files("#import-file","/tmp/presupro-pruebas/i4.json")
            await z.wait_for_timeout(1200);ok("4 importar en una ventana: la otra se recarga y no devuelve la medición",await z.evaluate("!localStorage.presupro_borrador&&obraEnCurso.lineas.length===0"),z.dlg)
        for n,f in(("1",p1),("2",p2),("3",p3),("4",p4)): await pr(n,f)
        print("errores de consola:",errores);await b.close()
    finally:s.terminate()
asyncio.run(main())
