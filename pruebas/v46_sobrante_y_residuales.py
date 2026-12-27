import asyncio,subprocess,sys,json,os
from playwright.async_api import async_playwright
D=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs("/tmp/presupro-pruebas",exist_ok=True)
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
SEED="""(png)=>{const L=[{id:11,tipo:'tabiques',tarea:'TABIQUE',cantidad:10,precio:20,subtotal:200,m1:4,m2:2.5,unidad:'m²'}];
db.ajustes.nombre='BCN PRUEBA';db.clientes=[{id:1,nombre:'Ana "la" d\\'Obra <x>',notas:'n',presupuestos:[{id:5,numero:1,aceptado:false,estado:'enviado',nombreObra:'PISO',fecha:'26/12/2026',fechaISO:'2026-12-26',lineas:L,iva:21,subtotal:200,ajuste:0,base:200,cuotaIva:42,total:242}],partes:[{id:7,numero:'2026-001',fecha:'2026-12-26',obra:'X',lineas:[{d:'Tabique',q:'10',u:'m²'}],obs:'',firmante:'Ana',fotos:[{id:'1_2',cap:'',w:1,h:1}],firma:true,firmaRatio:2.2}]}];asegurarGuardado();return medios.set('firma:7',png).then(()=>medios.set('foto:1_2',png))}"""
async def main():
    s=subprocess.Popen([sys.executable,"-m","http.server","8846","-d",D],stdout=-3,stderr=-3);await asyncio.sleep(1);U="http://localhost:8846/"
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
            g=await ej();r=await g.evaluate("[F(),S(),obraEnCurso.lineas[0].precio,obraEnCurso.lineas[0].subtotal]");print("     sin marcar:",json.dumps(r,ensure_ascii=False));ok("1 ejemplo: falta por geometría 18,74 €",r[0]['eur']==18.74 and r[0]['geo']==18.74 and r[0]['ent']==0);ok("1 ejemplo: sobrante 82,68 € con margen y 68,90 € de coste, solo información",r[1]=={'llevas':82.68,'coste':68.9,'cobras':0},r[1])
            t=await g.inner_text("#lista-medidas-obra");ok("1 en pantalla, separados",'Falta por geometría: 18,74 €' in t and 'Sobrante que te llevas: 82,68 €' in t and '68,90 €' in t and 'no se cobra' in t);n=await g.evaluate("[...document.querySelectorAll('#lista-medidas-obra button')].map(b=>b.innerText).filter(x=>/Sumar|Quitar/.test(x))");ok("1 un solo botón de sumar, y es el de la geometría",len(n)==1 and 'Sumar 18,74 €' in n[0],n)
            await g.screenshot(path="/tmp/presupro-pruebas/c1.png",full_page=True)
            l=await g.evaluate("lista()");ok("1 la lista de compra sigue en envases enteros",l['Pasta de juntas'][1]==2 and l['Tornillo PM 3,5x25'][1]==1 and l['Canal 48/30'][1]==8,l)
            await g.click(".aviso-dif button");r=await g.evaluate("[obraEnCurso.lineas[0].precio,F(),S().llevas]");ok("1 al sumar, solo entra la geometría",r==[48.52,None,82.68],r)
            await g.evaluate("todos()");r=await g.evaluate("[F(),S(),obraEnCurso.lineas[0].precio]");ok("1 marcar todo no cambia el precio solo; quedan 82,68 € por sumar",r[0]['eur']==82.68 and r[0]['geo']==0 and r[0]['ent']==82.68 and r[1]['llevas']==0 and r[2]==48.52,r)
            await g.evaluate("aplica()");r=await g.evaluate("[lleva(),obraEnCurso.lineas[0].precio,F()]");ok("1 todo marcado: 101,42 €",r==[101.42,52.05,None],r)
            await g.evaluate("[...obraEnCurso.enteros].forEach(k=>marcarEntero(k,false))");r=await g.evaluate("F()");t=await g.inner_text(".aviso-dif");ok("1 al desmarcar avisa de que lleva 82,68 € de más",r['eur']==-82.68 and 'de más' in t,t);await g.evaluate("aplica()");r=await g.evaluate("obraEnCurso.lineas[0].precio");ok("1 y al quitarlo vuelve justo a 48,52",r==48.52,r)
            g=await ej();await g.evaluate("todos()");r=await g.evaluate("F()");ok("1 todo marcado de una vez: botón de 101,42 €",r['eur']==101.42 and r['geo']==18.74 and r['ent']==82.68,r)
            g=await ej();await g.evaluate("()=>{const x=cuentasAqui().sobras.find(x=>/^Pasta/.test(x.n));marcarEntero(x.k,true)}");r=await g.evaluate("[F().ent,S(),obraEnCurso.enteros.length]");ok("1 marcar solo la pasta: 35,36 € y el resto me lo llevo",r[0]==35.36 and abs(r[1]['llevas']-47.32)<.011,r)
            # la v45 sumaba el sobrante
            g=await ej();await g.evaluate("()=>{const l=obraEnCurso.lineas[0];l.precio=51.96;l.subtotal=redondear(l.cantidad*l.precio);l.difAplicada=99.34;renderMedidas()}");r=await g.evaluate("F()");ok("1 partida que ya sumó 99,34 en la 45: avisa de los 80,60 €",r['eur']==-80.6,r)
            # sin doble conteo
            INV="()=>{const cu=cuentasAqui();const pide=redondear(obraEnCurso.lineas.reduce((a,l)=>{const f=faltaPrecio(l,cu);return a+(l.difAplicada||0)+(f?f.eur:0)},0)),geo=redondear(obraEnCurso.lineas.reduce((a,l)=>a+((faltaPrecio(l,cuentasObra(obraEnCurso.lineas,[]))||{tocan:l.difAplicada||0}).tocan),0));return [pide,geo,S().cobras,cu.sinSitio]}"
            async def cuadra(g,n):
                r=await g.evaluate(INV);ok("1 "+n+": suma = geometría + un solo sobrante",abs(r[0]-r[1]-(r[2]-r[3]))<.04,r);return r
            g=await ej();await g.evaluate("()=>{todos();aplica()}");a=await g.evaluate("obraEnCurso.lineas[0].precio");await g.evaluate("tab10()");r=await g.evaluate("[obraEnCurso.lineas[0].precio,F(0).eur]");ok("1 añado otra partida que comparte envases: no toca el precio y avisa",r[0]==a and r[1]<0,r);await cuadra(g,"con dos partidas")
            await g.evaluate("()=>{todos();aplica()}");r=await g.evaluate("[F(0),F(1)]");ok("1 al poner al día, nada pendiente",r==[None,None],r);await cuadra(g,"puestas al día")
            await g.evaluate("()=>{obraEnCurso.lineas.pop();renderMedidas()}");r=await g.evaluate("F()");ok("1 quito la segunda: avisa otra vez",r is not None and r['eur']>0,r);await g.evaluate("()=>{todos();aplica()}");r=await g.evaluate("[lleva(),obraEnCurso.lineas[0].precio]");ok("1 y vuelve a 101,42 € y 52,05 €/m²",r==[101.42,52.05],r)
            ENC="()=>{obraEnCurso.modo={alcance:'encintado'};prepararMedida('techos');T('5');teclear('OK');T('4');teclear('OK');T('9');teclear('OK');obraEnCurso.modo={};renderMedidas()}"
            g=await ej();await g.evaluate("()=>{todos();aplica()}");await g.evaluate(ENC);r=await g.evaluate("[obraEnCurso.lineas.length,obraEnCurso.lineas[1].alcance,F(1)]");ok("1 encintado: también lleva su parte de cinta y pasta",r[0]==2 and r[1]=='encintado' and r[2]['ent']>0,r);await g.evaluate("todos()");await cuadra(g,"con encintado");await g.evaluate("aplica()");r=await g.evaluate("[F(0),F(1)]");ok("1   y sin restos",r==[None,None],r)
            g=await ej();await g.evaluate("()=>{todos();const l=JSON.parse(JSON.stringify(obraEnCurso.lineas[0]));l.id=77;l.precio=0;l.subtotal=0;l.faltaMO={mat:20,margen:20};obraEnCurso.lineas.push(l);todos()}");await cuadra(g,"con una partida pendiente de mano de obra");r=await g.evaluate("F(1)");ok("1   la pendiente no se queda parte de nada",r is None,r)
            await g.evaluate("()=>{obraEnCurso.lineas.shift();renderMedidas()}");r=await g.evaluate("[cuentasAqui().sinSitio,document.querySelector('.sobrante').innerText]");ok("1   si solo queda la pendiente, dice que espera precio",r[0]>0 and 'esperan a que pongas precio' in r[1],r)
            g=await ej();await g.evaluate("()=>{const gv=materialPartida('guardavivos')||{id:idDePartida('guardavivos')};materialPorId(gv.id).pvp=1;obraEnCurso.lineas.push({id:88,tipo:'cantoneras',tarea:'CANTONERA',zona:'',m1:4,m2:null,cantidad:4,unidad:'ml',precio:6,subtotal:24});todos()}");await cuadra(g,"con cantoneras");r=await g.evaluate("F(1)");ok("1   la cantonera lleva lo que sobra de su barra",r['ent']>0 and r['geo']==0,r)
            g=await ej();await g.evaluate("()=>{obra({soloMO:'si'});const l=mide(db.sistemas[0],'4','2,5',undefined,'15')}");r=await g.evaluate("[F(),htmlSobrante()]");ok("1 sin material: ni falta ni sobrante",r==[None,''],r)
            # editar y repetir no cobra dos veces
            g=await ej();await g.evaluate("aplica()");await g.evaluate("()=>{editarLinea(obraEnCurso.lineas[0].id);T('12');teclear('OK');teclear('OK');teclear('OK');teclear('OK')}");r=await g.evaluate("[obraEnCurso.lineas[0].cantidad,obraEnCurso.lineas[0].precio,precioBase(obraEnCurso.lineas[0]),db.ajustes.ultimosPrecios['tabiques']]");ok("1 cambio la medida con el mismo precio: recuerda lo sumado y el precio de partida",r[0]==28.46 and r[1]==48.52 and r[2]==47.72 and r[3]==47.72,r)
            # guardar, abrir, PDF
            g=await ej();await g.evaluate("()=>{todos();aplica()}");await g.evaluate("guardarObraYPDF()");r=await g.evaluate("[db.clientes[0].presupuestos[1].enteros.length,window.__pdf]");ok("1 lo marcado se guarda con el presupuesto y el PDF sale sin preguntas",r[0]>=7 and r[1]==1 and not g.dlg,(r,g.dlg));await g.evaluate("verPresupuestoGuardado(presuVer.id)");r=await g.evaluate("[S().cobras,F()]");ok("1 al reabrirlo sigue igual",r==[82.68,None],r)
            h=await g.evaluate("htmlPresupuesto(db.clientes[0].presupuestos[1],db.clientes[0],null)");ok("1 el cliente no ve nada de esto",'obrante' not in h and 'geometr' not in h)
            g=await ej();g.si=False;await g.evaluate("guardarObraYPDF()");ok("1 antes del PDF avisa solo de los 18,74 €",'faltan 18,74 €' in g.dlg[-1] and '82,68' not in g.dlg[-1] and await g.evaluate("window.__pdf")==0,g.dlg)
        async def p2():
            g=await pag();await g.evaluate("exportarDatos()");await g.wait_for_timeout(400);J=json.load(open(await g.dl[0].path()));N=json.loads(json.dumps(J));N['clientes'][0]['nombre']='NUEVO';N['clientes'][0]['partes'][0]['fotos'][0]['id']='9_9';N['_medios']={'foto:9_9':PNG,'firma:7':PNG};open('/tmp/presupro-pruebas/n46.json','w').write(json.dumps(N))
            async def imp(js,esp=2200):
                g=await pag();await g.evaluate("()=>{localStorage.setItem('presupro_medidor',JSON.stringify({uni:'m',modo:'m2',tramos:[],filas:[{id:1,k:'m2',est:'VIEJA',a:3,b:2}]}));localStorage.setItem('presupro_borrador',JSON.stringify({clienteId:null,obra:{nombre:'VIEJA',lineas:[{id:1,tipo:'techos',cantidad:1,subtotal:1}],iva:21}}))}");await g.evaluate(js);await g.set_input_files("#import-file","/tmp/presupro-pruebas/n46.json");await g.wait_for_timeout(esp);return g
            g=await imp("()=>{medios.cambiar=()=>Promise.reject(new Error('x'))}");r=await g.evaluate("()=>{db.agenda['2026-1-1']='SIGO';return [anticuada(),localStorage.presupro_importado===undefined,asegurarGuardado(),JSON.parse(localStorage.presupro_v3).clientes[0].nombre!=='NUEVO']}");ok("2 fallan las fotos y se vuelve atrás: la ventana sigue pudiendo guardar",r==[False,True,True,True] and 'Sigues con los datos' in g.dlg[-1],(r,g.dlg[-1:]))
            g=await imp("()=>{limpiarAMedias=undefined}") if False else await imp("()=>{const c=medios.cambiar.bind(medios);medios.cambiar=async(a,b)=>{await c(a,b);return new Promise(()=>{})}}")
            r0=await g.evaluate("async()=>[!!localStorage.presupro_borrador,!!localStorage.presupro_medidor,!!localStorage.presupro_importando,await medios.leer('importacion')]");await g.reload();await g.wait_for_timeout(1500);r=await g.evaluate("async()=>[localStorage.presupro_borrador===undefined,localStorage.presupro_medidor===undefined,localStorage.presupro_importando===undefined,db.clientes[0].nombre,medidor.filas.length,!document.getElementById('tapa-import'),Object.keys(await medios.todo()).sort().join()]");ok("2 se cierra tras las fotos y antes de limpiar: al abrir no reaparece lo viejo",r0==[True,True,True,None] and r==[True,True,True,'NUEVO',0,True,'firma:7,foto:9_9'],(r0,r))
            g=await imp("()=>{medios.cambiar=()=>{const n=JSON.parse(localStorage.presupro_v3);n.agenda['2026-1-2']='x';localStorage.setItem('presupro_v3',JSON.stringify(n));return Promise.reject(new Error('x'))}}",2600);ok("2 pendiente: lo dice y no afirma que siguen los datos de antes",any('PENDIENTE DE TERMINAR' in x for x in g.dlg) and not any('Sigues con los datos' in x for x in g.dlg),g.dlg[-1:]);await g.wait_for_timeout(1200);r=await g.evaluate("async()=>[db.clientes[0].nombre,Object.keys(await medios.todo()).sort().join(),localStorage.presupro_importando===undefined]");ok("2   y al recargar la termina",r==['NUEVO','firma:7,foto:9_9',True],r)
        async def p3():
            async def ajeno(txt):
                g=await nuevo();await g.evaluate("irAPantalla('trabajo')");await g.evaluate("(t)=>localStorage.setItem('presupro_borrador',t)",txt);g.si=False;r=await g.evaluate("()=>{obraEnCurso=nuevaObra('MIA');obraEnCurso.lineas=[{id:1,tipo:'techos',cantidad:1,subtotal:1}];return [guardarBorrador(),localStorage.presupro_borrador]}");return r,g.dlg
            t='{"clienteId":null,"obra":{"nombre":"SOLO NOMBRE","lineas":[]}}';r,d=await ajeno(t);ok("3 borrador ajeno solo con nombre: pregunta y no lo pisa",r==[False,t] and 'SOLO NOMBRE' in d[-1],(r,d));t='{"roto';r,d=await ajeno(t);ok("3 borrador que no se puede leer: pregunta y no lo pisa",r==[False,t] and 'no se puede leer' in d[-1],(r,d))
            g=await nuevo();await g.evaluate("(t)=>localStorage.setItem('presupro_borrador',t)",'{"roto');await g.reload();await g.wait_for_timeout(500);g.si=False;r=await g.evaluate("()=>{obraEnCurso=nuevaObra('MIA');obraEnCurso.lineas=[{id:1,tipo:'techos',cantidad:1,subtotal:1}];return [guardarBorrador(),localStorage.presupro_borrador]}");ok("3   tampoco si ya estaba al abrir",r==[False,'{"roto'],r)
            g=await nuevo();r=await g.evaluate("()=>{obraEnCurso=nuevaObra('A');obraEnCurso.lineas=[{id:1,tipo:'techos',cantidad:1,subtotal:1}];guardarBorrador();obraEnCurso=nuevaObra('');guardarBorrador();const a=localStorage.presupro_borrador===undefined;localStorage.setItem('presupro_borrador','{\"obra\":{\"nombre\":\"OTRA\",\"lineas\":[]}}');guardarBorrador();return [a,localStorage.presupro_borrador!==undefined]}");ok("3 borrador vacío: limpia el mío y no el de otra ventana",r==[True,True],r)
            g=await nuevo();await g.evaluate("()=>{obraEnCurso=nuevaObra('A');obraEnCurso.lineas=[{id:1,tipo:'techos',tarea:'T',cantidad:1,subtotal:1}];guardarBorrador()}");await g.evaluate(LL,['presupro_borrador']);await g.evaluate("()=>{obraEnCurso.lineas.push({id:2,tipo:'techos',tarea:'T',cantidad:1,subtotal:1});guardarBorrador();irAPantalla('inicio');descartarBorrador()}");await g.reload();await g.wait_for_timeout(500);ok("3   al descartar no reaparece una versión anterior",await g.evaluate("localStorage.presupro_borrador===undefined&&!document.getElementById('aviso-borrador').innerText"))
            a,z=await dos()
            for x in(a,z): await x.evaluate("abrirMedidor('inicio')")
            await a.evaluate("()=>{opcionMedidor('uni','cm');document.getElementById('med-a').value='120+300';sumarTramo()}");await z.wait_for_timeout(300);r=await z.evaluate("[medidor.uni,medidor.tramos]");ok("3 medidor sin nada empezado: toma unidad y tramos de la otra y lo dice",r==['cm',[1.2,3]] and 'tramos' in await z.inner_text("#med-aviso"),(r,await z.inner_text("#med-aviso")))
            a,z=await dos()
            for x in(a,z): await x.evaluate("abrirMedidor('inicio')")
            await z.fill("#med-a","2,5");await a.evaluate("()=>{opcionMedidor('uni','cm');document.getElementById('med-a').value='120+300';sumarTramo()}");await z.wait_for_timeout(300);r=await z.evaluate("[medidor.uni,medidor.tramos,document.getElementById('med-a').value,document.getElementById('med-aviso').innerText]");ok("3 medidor con algo tecleado: se queda lo mío y avisa de lo de allí",r[:3]==['m',[],'2,5'] and '1,20 + 3,00' in r[3] and 'centímetros' in r[3],r)
            await z.evaluate("()=>{window.recogerMedidor=()=>{}}");await a.evaluate("()=>{document.getElementById('med-a').value='500';sumarTramo()}");z.dlg.clear();await z.evaluate("()=>{document.getElementById('med-a').value='2+1';sumarTramo()}");ok("3   al guardar encima, avisa antes",any('1,20 + 3,00 + 5,00' in x for x in z.dlg),z.dlg)
            g=await nuevo();await abrir(g);await g.evaluate(LL,['presupro_v3']);await g.locator("#parte-obra").fill("CAMBIO");await g.wait_for_timeout(250);r=await g.evaluate("medios.get('firma:7').then(x=>[parteActual.firma,firmaCerrada,!!x,parteActual.obra,document.getElementById('parte-obra').value,document.getElementById('parte-estado').innerText])");ok("3 quitar firma sin poder guardar: sigue firmado y no se cambia el parte",r[:5]==[True,True,True,'X','X'] and 'NO SE HA QUITADO' in r[5],r)
            await g.evaluate("window.__ks=[]");await g.evaluate("limpiarFirma()");await g.wait_for_timeout(250);r=await g.evaluate("medios.get('firma:7').then(x=>[JSON.parse(localStorage.presupro_v3).clientes[0].partes[0].firma,!!x])");ok("3   y con espacio se quita del todo",r==[False,False],r)
            # datos dañados
            ROTO='{"clientes":[{"id":1,"nombre":"VIEJO'
            async def roto(js):
                c=await ctx();g=await pag(c,seed=False,init="if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem('presupro_v3','"+ROTO+"')}"+js);await g.wait_for_timeout(700);return g
            LL2="const __s=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('presupro_danado'))throw new DOMException('x','QuotaExceededError');return __s.call(this,k,v)};"
            g=await roto("const __r=Storage.prototype.removeItem;window.__orden=[];Storage.prototype.removeItem=function(k){if(k==='presupro_v3')window.__orden.push(Object.keys(localStorage).some(x=>x.startsWith('presupro_danado')));return __r.call(this,k)};");ok("3 datos dañados: primero se apartan y después se quita el original",await g.evaluate("window.__orden")==[True] and await g.evaluate("Object.keys(localStorage).filter(k=>/danado/.test(k)).map(k=>localStorage[k])[0]")==ROTO)
            g=await roto(LL2);r=await g.evaluate("async()=>{const d=await medios.abrir();const v=await new Promise(r=>{const q=d.transaction('kv').objectStore('kv').getAll();q.onsuccess=()=>r(q.result)});return [v,Object.keys(await medios.todo()),localStorage.presupro_v3===undefined,asegurarGuardado()]}");ok("3 si no caben, van al otro almacén y se puede seguir",r==[[ROTO],[],True,True] and 'están apartados' in g.dlg[0],(r,g.dlg))
            g=await roto(LL2+"indexedDB.open=()=>{throw new Error('x')};");r=await g.evaluate("()=>{db.clientes.push({id:2,nombre:'N',presupuestos:[],partes:[]});return [asegurarGuardado(),guardarTodo(),localStorage.presupro_v3,db.clientes.length]}");ok("3 si no se pueden apartar: siguen en su sitio y no se escribe encima",r[:3]==[False,False,ROTO] and 'siguen en su sitio' in g.dlg[0],(r,g.dlg))
        SOLO=os.environ.get('SOLO','').split(',') if os.environ.get('SOLO') else None
        for n,f in(("1",p1),("2",p2),("3",p3)):
            if not SOLO or n in SOLO: await pr(n,f)
        print("errores de consola:",errores);await b.close()
    finally:s.terminate()
asyncio.run(main())
