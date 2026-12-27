import asyncio,subprocess,sys,json,os
from playwright.async_api import async_playwright
D=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs("/tmp/presupro-pruebas",exist_ok=True)
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
SEED="""(png)=>{const L=[{id:11,tipo:'tabiques',tarea:'TABIQUE',cantidad:10,precio:20,subtotal:200,m1:4,m2:2.5,unidad:'m²'}];
db.ajustes.nombre='BCN PRUEBA';db.clientes=[{id:1,nombre:'Ana "la" d\\'Obra <x>',notas:'n',presupuestos:[{id:5,numero:1,aceptado:false,estado:'enviado',nombreObra:'PISO',fecha:'26/12/2026',fechaISO:'2026-12-26',lineas:L,iva:21,subtotal:200,ajuste:0,base:200,cuotaIva:42,total:242}],partes:[{id:7,numero:'2026-001',fecha:'2026-12-26',obra:'X',lineas:[{d:'Tabique',q:'10',u:'m²'}],obs:'',firmante:'Ana',fotos:[{id:'1_2',cap:'',w:1,h:1}],firma:true,firmaRatio:2.2}]}];asegurarGuardado();return medios.set('firma:7',png).then(()=>medios.set('foto:1_2',png))}"""
async def main():
    s=subprocess.Popen([sys.executable,"-m","http.server","8745","-d",D],stdout=-3,stderr=-3);await asyncio.sleep(1);U="http://localhost:8745/"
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
        async def p1():
            g=await nuevo();await g.evaluate(LL,TODO);r=await g.evaluate(MIDE,"OBRA");ok("1 medición sin espacio: avisa y se queda en pantalla",r is False and 'NO SE HA GUARDADO la medición' in g.dlg[0] and 'la medición de la obra' in await g.evaluate(VIS) and await g.evaluate("obraEnCurso.lineas.length")==1,g.dlg)
            await g.evaluate("borrarLinea");n=len(g.dlg);await g.evaluate("guardarBorrador()");ok("1   no repite la alerta en cada cambio",len(g.dlg)==n)
            await g.screenshot(path="/tmp/presupro-pruebas/b1.png");await g.evaluate("navigator.clipboard.writeText=async(t)=>{window.__cp=t}");await g.click("#sin-guardar button:nth-child(2)");await g.wait_for_timeout(150);t=await g.evaluate("window.__cp");ok("1   copiar se lleva las medidas",'4,00 × 2,50' in t and '200,00 €' in t,t)
            await g.evaluate("irAPantalla('inicio')");t=await g.inner_text("#aviso-borrador");await g.evaluate("continuarBorrador()");ok("1   al salir a Inicio sigue disponible",'SIN GUARDAR' in t and await g.evaluate("pantallaVisible()+obraEnCurso.lineas.length")=='trabajo1',t)
            g.si=False;await g.evaluate("nuevoPresupuesto()");await g.evaluate("aceptarHojaObra()");ok("1   empezar otra avisa de que se pierde",'NO está guardada' in g.dlg[-1] and await g.evaluate("obraEnCurso.nombre")=='OBRA',g.dlg[-1]);await g.evaluate("cerrarHojaObra()")
            await g.click("#sin-guardar button:nth-child(1)");await g.wait_for_timeout(100);ok("1   reintentar sin espacio lo dice",'Sigue sin guardarse' in g.dlg[-1])
            await g.evaluate("window.__ks=[]");await g.click("#sin-guardar button:nth-child(1)");await g.wait_for_timeout(100);ok("1   reintentar con espacio guarda y quita el aviso",await g.evaluate(VIS)=='' and 'OBRA' in await g.evaluate("localStorage.presupro_borrador"))
            g=await nuevo();await g.evaluate("abrirMedidor('inicio')");await g.evaluate(LL,TODO);await g.evaluate(MM,"4");await g.evaluate(MM,"3");ok("1 medidor sin espacio: avisa y no pierde nada",'las medidas del medidor' in g.dlg[0] and len(g.dlg)==1 and await g.evaluate("medidor.filas.length")==2,g.dlg)
            await g.evaluate("window.__ks=[]");await g.evaluate("reintentarGuardado()");ok("1   y al reintentar se guarda",await g.evaluate("JSON.parse(localStorage.presupro_medidor).filas.length")==2 and await g.evaluate(VIS)=='')
            g=await nuevo();await g.evaluate("abrirExpediente(1)");await g.evaluate(LL,['presupro_v3']);await g.fill("#notas-cli","NOTA LARGA");ok("1 notas sin espacio: avisa",'NO SE HA GUARDADO los últimos cambios' in g.dlg[0] and len(g.dlg)==1,g.dlg)
            await g.evaluate("()=>{abrirPresupuesto(1,5,'expediente');cambiarEstadoPresu('aceptado')}");ok("1   si después falla otra cosa, la nota no se pierde",await g.evaluate("[db.clientes[0].notas,estadoDe(db.clientes[0].presupuestos[0])]")==['NOTA LARGA','enviado'],g.dlg)
            await g.evaluate("window.__ks=[]");await g.evaluate("reintentarGuardado()");ok("1   y al reintentar se guarda",await g.evaluate(LEER+".clientes[0].notas")=='NOTA LARGA')
            g=await nuevo();await g.evaluate("()=>{irAPantalla('calendario');selDia('2026-12-30')}");await g.evaluate(LL,['presupro_v3']);await g.fill("#nota-dia","TAJO");ok("1 calendario sin espacio: avisa y sigue escrito",len(g.dlg)==1 and await g.input_value("#nota-dia")=='TAJO' and 'NO SE HA GUARDADO' in await g.evaluate(VIS),g.dlg)
            g=await nuevo();await g.evaluate(LL,['presupro_v3']);await g.evaluate("(n)=>{obra();recordarPrecio('tabiques','X',33)}",T600);ok("1 recordar precio sin espacio: avisa",'precios' in g.dlg[0] and await g.evaluate(VIS)!='',g.dlg)
            async def msg(n,js,trozo,ver="true",prep=None):
                g=await nuevo(prep);await g.evaluate(LL,['presupro_v3']);await g.evaluate(js);await g.wait_for_timeout(400);ok("1 "+n,any(trozo in x for x in g.dlg) and await g.evaluate(ver),(g.dlg,await g.evaluate(ver)))
            await msg("quitar logo","quitarLogo()","El logo no se ha quitado","!!db.ajustes.logo","()=>{db.ajustes.logo={url:'data:image/png;base64,iVBORw0KGgo=',w:9,h:9};asegurarGuardado()}")
            await msg("borrar parte","()=>{clienteActual=db.clientes[0];borrarParte(7)}","El parte no se ha borrado","db.clientes[0].partes.length===1")
            await msg("historial de recordatorio","()=>{window.open=()=>{};clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio');recordarPresu()}","no ha quedado apuntado","!(presuVer.hist||[]).length")
            await msg("fecha de última copia","exportarDatos()","el recordatorio seguirá saliendo","!db.ajustes.ultimaCopia")
            g=await nuevo();await abrir(g);await g.evaluate(LL,['presupro_v3']);await g.evaluate("quitarFirmaParte()");await g.wait_for_timeout(200);t=await g.inner_text("#parte-estado");ok("1 quitar firma del parte sin espacio: lo dice y sigue firmado",'NO SE HA QUITADO' in t and await g.evaluate("medios.get('firma:7').then(x=>!!x&&parteActual.firma===true)"),t)
        async def p2():
            c=await ctx();z=await pag(c,seed=False);a=await pag(c,seed=False);await z.evaluate("irAPantalla('ajustes')");await a.evaluate("()=>{db.clientes.push({id:9,nombre:'PRIMERO',presupuestos:[],partes:[]});asegurarGuardado()}")
            await z.evaluate("()=>{window.recogerOtraVentana=()=>{}}");c2=await ctx();z2=await pag(c2,seed=False);await z2.evaluate("()=>{window.__o=Storage.prototype.setItem;localStorage.setItem('presupro_v3',JSON.stringify({clientes:[{id:9,nombre:'PRIMERO',presupuestos:[],partes:[]}]}));db.clientes.push({id:3,nombre:'MIO',presupuestos:[],partes:[]})}");r=await z2.evaluate("()=>[asegurarGuardado(),JSON.parse(localStorage.presupro_v3).clientes.map(c=>c.nombre)]");ok("2 ventana abierta sin datos: no pisa los primeros datos de otra",r==[False,['PRIMERO']] and 'otra ventana' in z2.dlg[0],(r,z2.dlg))
            a,z=await dos();await a.evaluate("irAPantalla('trabajo')");await z.evaluate("irAPantalla('trabajo')");await a.evaluate(MIDE,"DE A");z.si=False;await z.evaluate(MIDE,"DE B");r=await z.evaluate("[JSON.parse(localStorage.presupro_borrador).obra.nombre,obraEnCurso.nombre]");ok("2 medición en dos ventanas: pregunta y, si digo que no, no pisa",r==['DE A','DE B'] and 'DE A' in z.dlg[0] and 'medición' in await z.evaluate(VIS),(r,z.dlg));n=len(z.dlg);await z.evaluate("cambiarIVA(10)");ok("2   no vuelve a preguntar en cada cambio",len(z.dlg)==n)
            z.si=True;await z.evaluate("reintentarGuardado()");ok("2   si acepto, sustituye",await z.evaluate("JSON.parse(localStorage.presupro_borrador).obra.nombre")=='DE B');a.si=False;await a.evaluate("cambiarIVA(10)");ok("2   y la otra también se entera",'DE B' in (a.dlg or [''])[-1] and await a.evaluate("obraEnCurso.nombre")=='DE A',a.dlg)
            await a.evaluate("borrarBorrador()");ok("2   una ventana no borra la medición de la otra",await z.evaluate("JSON.parse(localStorage.presupro_borrador).obra.nombre")=='DE B')
            a,z=await dos()
            for x in(a,z): await x.evaluate("abrirMedidor('inicio')")
            await a.evaluate(MM,"4");await z.wait_for_timeout(250);await z.fill("#med-a","7,7");await a.evaluate(MM,"5");await z.wait_for_timeout(250);r=[await z.evaluate("medidor.filas.map(f=>f.a)"),await z.input_value("#med-a"),await z.inner_text("#med-aviso")];ok("2 medidor en dos ventanas: se juntan y no se pierde lo tecleado",r[0]==[4,5] and r[1]=='7,7' and 'otra ventana' in r[2],r)
            await z.evaluate("()=>{window.recogerMedidor=()=>{}}");await z.evaluate("()=>{const o=recogerMedidor;}");await a.evaluate("()=>{window.recogerMedidor=()=>{};borrarMedida(medidor.filas[0].id)}");await a.evaluate(MM,"6");await z.evaluate(MM,"8");r=await z.evaluate("JSON.parse(localStorage.presupro_medidor).filas.map(f=>f.a)");ok("2   a la vez: entra lo nuevo de las dos y sale lo borrado allí",sorted(r)==[5,6,8],(r,z.dlg))
            a,z=await dos();await z.evaluate("()=>{window.__v=1;abrirExpediente(1)}");await z.evaluate("()=>{const e=document.getElementById('notas-cli');e.focus();e.value='ESCRIBO'}");await a.evaluate("()=>{db.clientes[0].notas='DE A';db.agenda.x='1';asegurarGuardado()}");await z.wait_for_timeout(1200);r=await z.evaluate("[window.__v,document.getElementById('notas-cli').value]");ok("2 notas tecleadas: la ventana no se recarga",r==[1,'ESCRIBO'],r)
            z.si=False;await z.evaluate("()=>{const e=document.getElementById('notas-cli');guardarNotas(1,e.value)}");r=await z.evaluate(LEER+".clientes[0].notas");ok("2   notas cambiadas en las dos: avisa y se guardan las dos",r=='DE A\nESCRIBO' and 'DE A' in z.dlg[-1],(r,z.dlg))
            a,z=await dos();await z.evaluate("()=>{window.__v=1;irAPantalla('calendario');selDia('2026-12-30')}");await z.fill("#nota-dia","MIO");await a.wait_for_timeout(1300);await a.evaluate("()=>{irAPantalla('calendario');selDia('2026-12-30')}");await a.fill("#nota-dia","MIO Y DE A");await z.wait_for_timeout(1200);r=await z.evaluate("[window.__v,document.getElementById('nota-dia').value]");ok("2 calendario abierto: no se recarga y se pone al día",r==[1,'MIO Y DE A'],r)
            a,z=await dos();await z.evaluate("()=>{window.__v=1;irAPantalla('materiales')}");await z.fill("#mat-buscar","AN");await a.evaluate("()=>{db.agenda.x='1';asegurarGuardado()}");await z.wait_for_timeout(1200);ok("2 con texto en un buscador tampoco se recarga",await z.evaluate("window.__v")==1)
            await z.evaluate("()=>{const b=document.getElementById('mat-buscar');b.value='';b.blur()}");await a.evaluate("()=>{db.agenda.x='2';asegurarGuardado()}");await z.wait_for_timeout(1500);ok("2   sin nada escrito sí se pone al día",await z.evaluate("[window.__v===undefined,db.agenda.x]")==[True,'2'])
            # importar mientras se escribe
            a,z=await dos();await z.evaluate(MIDE,"VIEJA");z.si=False;j=await a.evaluate("JSON.stringify(db)");open('/tmp/presupro-pruebas/i45.json','w').write(j)
            async with a.expect_navigation(): await a.set_input_files("#import-file","/tmp/presupro-pruebas/i45.json")
            await z.wait_for_timeout(800);r=[await z.evaluate("[obraEnCurso.nombre,guardarBorrador(),localStorage.presupro_borrador===undefined,asegurarGuardado()]"),await z.evaluate(VIS)];ok("2 importan en otra ventana mientras mido: avisa, no se pierde y ya no guarda",r[0]==['VIEJA',False,True,False] and 'YA NO SE GUARDA' in r[1] and 'importado' in z.dlg[0],(r,z.dlg))
            # firma: conflicto y reintento
            async def firma_dos(reintento):
                a,z=await dos()
                for x in(a,z): await x.evaluate("()=>{clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio');abrirFirmaPresu()}")
                await z.evaluate("()=>{window.recogerOtraVentana=()=>{};window.addEventListener('storage',e=>e.stopImmediatePropagation(),true)}")
                for x in(a,z): await x.fill("#hfirma-nombre","Ana");await trazo(x,"#hfirma-lienzo",[(20,20),(150,120)])
                await a.click("#hoja-firma .btn-primary");await a.wait_for_timeout(300)
                await z.evaluate("()=>{guardarFirmaPresu()}");await z.wait_for_timeout(400)
                if reintento: await z.evaluate("()=>{if(firmandoP)guardarFirmaPresu()}");await z.wait_for_timeout(300)
                return await z.evaluate("async()=>{const p=JSON.parse(localStorage.presupro_v3).clientes[0].presupuestos[0];return [!!p.firma,!!await medios.get(claveFirma(p)),Object.keys(await medios.todo()).filter(k=>/presu/.test(k)).length]}"),z.dlg
            r,d=await firma_dos(True);ok("2 firman en las dos: el reintento no borra la firma buena",r==[True,True,1],(r,d))
            a,z=await dos()
            for x in(a,z): await abrir(x);
            await a.evaluate("quitarFirmaParte()");await a.wait_for_timeout(200);await z.wait_for_timeout(300);await z.evaluate("()=>{window.recogerOtraVentana=()=>{};window.addEventListener('storage',e=>e.stopImmediatePropagation(),true)}")
            await trazo(a,"#firma-canvas",[(20,20),(150,120)]);await a.wait_for_timeout(200);await trazo(z,"#firma-canvas",[(20,20),(90,120)]);await z.wait_for_timeout(500);r=await a.evaluate("async()=>{const p=JSON.parse(localStorage.presupro_v3).clientes[0].partes[0];return [p.firma,!!await medios.get(claveFirmaParte(p))]}");ok("2 lo mismo en el parte",r==[True,True],(r,z.dlg))
        FIRMA="async(m)=>{const c=clienteActual=db.clientes[0],p=c.presupuestos[0];p.firma={nombre:'Ana',f:new Date().toISOString(),ratio:2,cond:db.ajustes.condiciones,k:'5-a',v:2};p.firma.doc=docDeFirma(p,c);ponerEstado(p,'aceptado','x');await medios.set('firma-presu:5-a',m);window.__pdf=0;window.pdfDeHtml=async()=>{window.__pdf++;return 'cancelado'};asegurarGuardado();abrirPresupuesto(1,5,'inicio')}"
        async def p3():
            g=await nuevo();await g.evaluate(FIRMA,PNG);await g.evaluate("enviarPresu()");ok("3 firma buena: el PDF sale sin preguntas",await g.evaluate("window.__pdf")==1 and not g.dlg,g.dlg)
            for n,js in(("unidad de una línea","p.lineas[0].unidad='ml'"),("desglose con el mismo total","p.base=210;p.cuotaIva=32"),("ajuste","p.ajuste=5;p.subtotal=195"),("condiciones firmadas","p.firma.cond='otras'"),("quién firmó","p.firma.nombre='Otro'"),("una cantidad","p.lineas[0].cantidad=11")):
                g=await nuevo();await g.evaluate(FIRMA,PNG);await g.evaluate("()=>{const p=db.clientes[0].presupuestos[0];"+js+";asegurarGuardado()}");g.si=False;await g.evaluate("generarPDF(presuVer,clienteActual)");ok("3 cambia "+n+": no sale el PDF",await g.evaluate("window.__pdf")==0 and 'ha cambiado después de firmarlo' in g.dlg[-1],g.dlg)
            g=await nuevo();await g.evaluate(FIRMA,PNG);await g.evaluate("()=>{db.clientes[0].presupuestos[0].cuotaIva=41;asegurarGuardado();verPresupuestoGuardado(5);window.preguntarGuardado=async()=>'sobrescribir'}");g.dlg.clear();await g.evaluate("guardarObraYPDF()");r=await g.evaluate("[window.__pdf,!!db.clientes[0].presupuestos[0].firma]");ok("3 PDF desde la medición: también se comprueba",r[1] is False and any('firma' in x for x in g.dlg),(r,g.dlg))
            g=await nuevo();await g.evaluate(FIRMA,PNG);await g.evaluate("()=>{const p=presuVer;delete p.firma.v;p.firma.doc=huella(contenidoFirmado(p,clienteActual,null,1))}");await g.evaluate("generarPDF(presuVer,clienteActual)");ok("3 firmas hechas en la 43 y la 44 siguen valiendo",await g.evaluate("window.__pdf")==1 and not g.dlg,g.dlg)
            g=await nuevo();await g.evaluate(FIRMA,PNG);await g.evaluate("()=>{delete presuVer.firma.doc}");g.si=False;await g.evaluate("generarPDF(presuVer,clienteActual)");ok("3 firma sin huella: pregunta",await g.evaluate("window.__pdf")==0 and 'no puedo comprobar' in g.dlg[-1])
            g=await nuevo();await g.evaluate(FIRMA,PNG);await g.evaluate("medios.del('firma-presu:5-a')");g.si=False;await g.evaluate("generarPDF(presuVer,clienteActual)");ok("3 falta la imagen: pregunta como antes",await g.evaluate("window.__pdf")==0 and g.dlg==['No encuentro la imagen de la firma en este móvil. ¿Sacar el PDF sin ella?'],g.dlg)
            async def parte():
                g=await nuevo();await abrir(g);await g.evaluate("quitarFirmaParte()");await g.wait_for_timeout(150);await g.fill("#parte-firmante","Ana");await trazo(g,"#firma-canvas",[(20,20),(150,120)]);await g.wait_for_timeout(200);g.dlg.clear();return g
            g=await nuevo();await abrir(g);await g.evaluate("quitarFirmaParte()");await g.fill("#parte-firmante","");await trazo(g,"#firma-canvas",[(20,20),(150,120)]);t=await g.inner_text("#parte-estado");ok("3 parte sin nombre: no deja firmar",'escribe el nombre' in t and not await g.evaluate("parteActual.firma"),t)
            g=await parte();r=await g.evaluate("[parteActual.firma,!!parteActual.firmaDoc,estadoFirmaParte(parteActual,clienteActual)]");ok("3 parte con nombre: firma",r==[True,True,''],r);await g.evaluate("generarPartePDF()");await g.wait_for_timeout(700);ok("3   y saca el PDF sin preguntas",len(g.dl)==1 and not g.dlg,g.dlg)
            g.si=False;await g.fill("#parte-firmante","Eva");ok("3   cambiar el nombre avisa; si digo que no, sigue",await g.evaluate("[parteActual.firma,parteActual.firmante]")==[True,'Ana'] and len(g.dlg)==1)
            FC="()=>{cerrarParte();prepararFormularioCliente(clienteActual);irAPantalla('nuevo-cliente');document.getElementById(CAMPOS_CLIENTE.cif).value='B1';guardarDatosCliente()}"
            FA="()=>{cerrarParte();irAPantalla('ajustes');document.getElementById('config-cif').value='B1';guardarAjustes()}"
            FL="()=>{cerrarParte();db.ajustes.logo={url:'data:image/png;base64,iVBORw0KGgo=',w:9,h:9};const p=db.clientes[0].partes[0];p.firmaDoc=huella(contenidoParte(p,db.clientes[0]));asegurarGuardado();quitarLogo()}"
            for n,js in(("cliente",FC),("empresa",FA),("logo",FL)):
                g=await parte();g.si=False;await g.evaluate(js);await g.wait_for_timeout(150);r0=await g.evaluate(LEER+".clientes[0].partes[0].firma");d=g.dlg[:];g=await parte();await g.evaluate(js);await g.wait_for_timeout(300);r=await g.evaluate("async()=>[JSON.parse(localStorage.presupro_v3).clientes[0].partes[0].firma,Object.keys(await medios.todo()).filter(k=>/^firma/.test(k)).length]");ok("3 parte firmado, cambia "+n+": avisa y retira",r0 is True and any('El parte nº' in x for x in d) and r==[False,0],(r0,r,d))
            g=await parte();await g.evaluate("()=>{clienteActual.partes[0].lineas[0].q='99'}");g.si=False;await g.evaluate("generarPartePDF()");await g.wait_for_timeout(500);ok("3 parte cambiado por otra vía: no sale el PDF",not g.dl and 'ha cambiado después de firmarlo' in g.dlg[-1],g.dlg)
        async def p4():
            g=await pag();await g.evaluate("exportarDatos()");await g.wait_for_timeout(400);J=json.load(open(await g.dl[0].path()))
            N=json.loads(json.dumps(J));N['clientes'][0]['nombre']='NUEVO';N['clientes'][0]['partes'][0]['fotos'][0]['id']='9_9';N['_medios']={'foto:9_9':PNG,'firma:7':PNG+'A'.replace('A','')}
            open('/tmp/presupro-pruebas/n45.json','w').write(json.dumps(N));EST="async()=>{const d=JSON.parse(localStorage.presupro_v3);return [d.clientes[0].nombre,Object.keys(await medios.todo()).sort().join(),localStorage.presupro_importando===undefined,!!await medios.leer('importacion')]}"
            VIEJO=['Ana "la" d\'Obra <x>','firma:7,foto:1_2',True,False];NUEVO=['NUEVO','firma:7,foto:9_9',True,False]
            async def corte(n,js,esp,recarga=True):
                g=await pag();await g.evaluate(js);await g.set_input_files("#import-file","/tmp/presupro-pruebas/n45.json");await g.wait_for_timeout(2200)
                if recarga: await g.reload();await g.wait_for_timeout(1200)
                r=await g.evaluate(EST);ok("4 "+n,r==esp,(r,g.dlg[-1:]));return g
            await corte("importación normal: entra todo","1",NUEVO)
            await corte("se cierra tras apuntarla y antes de los datos: al abrir, entra todo","()=>{aplicarImportacion=()=>new Promise(()=>{})}",NUEVO)
            await corte("se cierra con los datos puestos y las fotos no: al abrir, entra todo","()=>{medios.cambiar=()=>new Promise(()=>{})}",NUEVO)
            await corte("fallan las fotos: no entra nada","()=>{medios.cambiar=()=>Promise.reject(new Error('x'))}",VIEJO)
            await corte("falla el apunte: no entra nada","()=>{const s=medios.set.bind(medios);medios.set=(k,v)=>k==='importacion'?Promise.reject(new Error('x')):s(k,v)}",VIEJO)
            g=await pag();await g.evaluate(LL,['presupro_v3']);await g.set_input_files("#import-file","/tmp/presupro-pruebas/n45.json");await g.wait_for_timeout(2200);ok("4 fallan los datos: no entra nada",await g.evaluate(EST)==VIEJO and 'Sigues con los datos' in g.dlg[-1],await g.evaluate(EST))
            g=await pag();await g.evaluate("()=>{aplicarImportacion=()=>new Promise(()=>{})}");await g.set_input_files("#import-file","/tmp/presupro-pruebas/n45.json");await g.wait_for_timeout(2000);await g.evaluate("()=>{db.agenda['2026-1-1']='DESPUÉS';localStorage.setItem('presupro_v3',JSON.stringify(db))}");await g.reload();await g.wait_for_timeout(1200);r=await g.evaluate(EST);ok("4 si después se guardó otra cosa, manda lo guardado",r==VIEJO,r)
            # incompleta
            I=json.loads(json.dumps(J));I['_medios']={'firma:7':PNG};I['ajustes']['ultimaCopia']=1798000000000;open('/tmp/presupro-pruebas/n45.json','w').write(json.dumps(I));g=await corte("copia incompleta: entra lo que trae","1",['Ana "la" d\'Obra <x>','firma:7',True,False]);t=await g.inner_text("#aviso-copia");ok("4   aviso que se queda y recordatorio encendido",'venía incompleta' in t and 'Falta 1 foto o firma' in t and 'ninguna copia' in t,t)
            await g.reload();await g.wait_for_timeout(500);t=await g.inner_text("#aviso-copia");await g.screenshot(path="/tmp/presupro-pruebas/b4.png");await g.click(".aviso-inc button");t2=await g.inner_text("#aviso-copia");await g.reload();await g.wait_for_timeout(500);t3=await g.inner_text("#aviso-copia");ok("4   sigue tras recargar hasta que lo cierro, y el recordatorio no se apaga",'venía incompleta' in t and 'venía' not in t2+t3 and 'ninguna copia' in t3,(t,t2,t3))
            C=lambda x:x['clientes'][0];P=lambda x:C(x)['presupuestos'][0];T=lambda x:C(x)['partes'][0]
            F={"nombre":"Ana","f":"2026-12-26T10:00:00.000Z","ratio":2,"cond":"","doc":"x"}
            async def pr4(n,m,trozo,grave):
                x=json.loads(json.dumps(J));m(x);open('/tmp/presupro-pruebas/r45.json','w').write(json.dumps(x));g=await pag();g.si=False;a=await g.evaluate("localStorage.presupro_v3");await g.set_input_files("#import-file","/tmp/presupro-pruebas/r45.json");await g.wait_for_timeout(350);d=(g.dlg or [''])[0];ok(f"4 {'rechaza' if grave else 'avisa'}: {n}",trozo in d and (('no se puede importar' in d)==grave) and a==await g.evaluate("localStorage.presupro_v3"),d[-330:])
            for n,m,t in(("precio negativo",lambda x:P(x)['lineas'][0].update(precio=-20,subtotal=-200),"negativos o imposibles"),("medida negativa",lambda x:P(x)['lineas'][0].update(m1=-4),"negativos o imposibles"),("total negativo",lambda x:P(x).update(total=-1),"negativos o imposibles"),("importe disparatado",lambda x:P(x).update(total=1e12),"imposibles"),("firma sin fecha",lambda x:P(x).update(firma=dict(F,f="ayer")),"firma del presupuesto"),("firma sin nombre",lambda x:P(x).update(firma=dict(F,nombre=" ")),"firma del presupuesto"),
                ("foto con medidas a cero",lambda x:T(x)['fotos'][0].update(w=0),"fotos con medidas"),("cantidad negativa en un parte",lambda x:T(x)['lineas'][0].update(q="-5"),"cantidades negativas"),("cliente con id de texto",lambda x:C(x).update(id="abc"),"identificador que no vale"),("material con descuento 150",lambda x:x.update(materiales=[{"id":1,"nombre":"P","unidad":"ml","pvp":1,"dto":150}]),"El material"),("sistema con mano de obra negativa",lambda x:x.update(sistemas=[{"id":1,"nombre":"S","tipo":"tabiques","manoObra":-1,"lineas":[]}]),"El sistema"),("partida con tarea que no es texto",lambda x:P(x)['lineas'][0].update(tarea={"a":1}),"mal formadas")): await pr4(n,m,t,True)
            for n,m,t in(("estado desconocido",lambda x:P(x).update(estado="cobrado"),"Estados desconocidos"),("fecha imposible",lambda x:P(x).update(fechaISO="2026-02-31"),"Fechas que no valen"),("firma del futuro",lambda x:P(x).update(estado="aceptado",firma=dict(F,f="2090-01-01T00:00:00Z")),"Fechas que no valen"),("firmado sin aceptar",lambda x:P(x).update(firma=F),"no constan como aceptados"),("firma que no coincide",lambda x:P(x).update(estado="aceptado",firma=F),"ya no coinciden"),("firma sin huella",lambda x:P(x).update(estado="aceptado",firma={k:v for k,v in F.items() if k!='doc'}),"no se pueden comprobar"),
                ("partidas con id repetido",lambda x:P(x)['lineas'].append(dict(P(x)['lineas'][0])),"identificador repetido"),("fotos con id repetido",lambda x:T(x)['fotos'].append(dict(T(x)['fotos'][0])),"Fotos con el identificador repetido"),("parte firmado sin nombre",lambda x:T(x).update(firmante=""),"sin el nombre de quien firma"),("IVA 4",lambda x:P(x).update(iva=4),"IVA distinto"),("ajustes fuera de rango",lambda x:x['ajustes'].update(dtoMateriales=400,huecoVuelta=-3),"dtoMateriales, huecoVuelta"),("logo dañado",lambda x:x['ajustes'].update(logo={"url":"data:image/png;base64,AAAA","w":0,"h":9}),"logo"),("fecha de copia del futuro",lambda x:x['ajustes'].update(ultimaCopia=9e12),"ultimaCopia"),("imagen que no es una imagen",lambda x:x['_medios'].update({'foto:1_2':'data:image/png;base64,QUJD'}),"imagen dañada")): await pr4(n,m,t,False)
            await pr4("nada en una copia normal",lambda x:T(x).update(firma=False),"¿Importar?",False)
        SOLO=os.environ.get('SOLO','').split(',') if os.environ.get('SOLO') else None
        for n,f in(("1",p1),("2",p2),("3",p3),("4",p4)):
            if not SOLO or n in SOLO: await pr(n,f)
        print("errores de consola:",errores);await b.close()
    finally:s.terminate()
asyncio.run(main())
