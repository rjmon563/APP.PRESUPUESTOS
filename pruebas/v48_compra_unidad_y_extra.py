import asyncio,subprocess,sys,json,os
from playwright.async_api import async_playwright
D=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs("/tmp/presupro-pruebas",exist_ok=True)
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
SEED="""(png)=>{const L=[{id:11,tipo:'tabiques',tarea:'TABIQUE',cantidad:10,precio:20,subtotal:200,m1:4,m2:2.5,unidad:'m²'}];
db.ajustes.nombre='BCN PRUEBA';db.clientes=[{id:1,nombre:'Ana "la" d\\'Obra <x>',notas:'n',presupuestos:[{id:5,numero:1,aceptado:false,estado:'enviado',nombreObra:'PISO',fecha:'26/12/2026',fechaISO:'2026-12-26',lineas:L,iva:21,subtotal:200,ajuste:0,base:200,cuotaIva:42,total:242}],partes:[{id:7,numero:'2026-001',fecha:'2026-12-26',obra:'X',lineas:[{d:'Tabique',q:'10',u:'m²'}],obs:'',firmante:'Ana',fotos:[{id:'1_2',cap:'',w:1,h:1}],firma:true,firmaRatio:2.2}]}];asegurarGuardado();return medios.set('firma:7',png).then(()=>medios.set('foto:1_2',png))}"""
async def main():
    s=subprocess.Popen([sys.executable,"-m","http.server","8948","-d",D],stdout=-3,stderr=-3);await asyncio.sleep(1);U="http://localhost:8948/"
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
        PEND="()=>JSON.parse(localStorage.presupro_v3).clientes[0].presupuestos"
        # lo que lee el usuario: la hoja de la lista, el texto que se envía y el sobrante
        VE="""()=>{abrirListaObra(false);const h=document.getElementById('lista-obra-cont').innerText,t=textoListaObra();cerrarListaObra();return [h,t]}"""
        def linea(t,n): return next((x for x in t.split('\n') if n in x),'')
        MAN="""()=>{let c=0;const o={};const v=calcListaObra(obraEnCurso.lineas,extraLista()).mats;v.forEach(m=>{const x=db.materiales.find(y=>y.id+'|'+y.unidad===m.k);const trae=m.f&&m.piezas?m.piezas*(m.f.cant||m.largo*m.f.ancho):m.q;let g=0;obraEnCurso.lineas.forEach(l=>l.sistema.mats.forEach(y=>{if(y.id+'|'+y.u===m.k)g+=medidaReal(l,l.sistema,y).q}));o[m.n]=[trae,m.compra,g];c+=(trae-g)*netoMaterial(x)});return [redondear(c),redondear(c*1.2),o]}"""
        async def p1():
            for e,ll,co,todo,lana in((0,82.68,68.9,101.42,24),(10,132.64,110.53,151.38,26)):
                g=await ej();await g.evaluate("(e)=>{cambiarExtraLista(String(e));renderMedidas()}",e);r=await g.evaluate("[F().eur,S()]");m=await g.evaluate(MAN);h,t=await g.evaluate(VE);p=await g.inner_text(".sobrante")
                ok(f"1 ejemplo con {e} %: geometría 18,74, sobrante {ll} y coste {co}",r==[18.74,{'llevas':ll,'coste':co,'cobras':0}],r)
                ok(f"1   lana genérica: {lana} m² en la lista, en el texto para el almacén y en la compra",f'{lana} m²' in h and f'Lana mineral: {lana} m²' in t and m[2]['Lana mineral'][1]==lana,(linea(t,'Lana'),m[2]['Lana mineral']))
                ok(f"1   el sobrante sale de las cantidades que se ven",abs(m[0]-co)<.011 and abs(m[1]-ll)<.011 and all(abs(a-b)<1e-9 for a,b,_ in m[2].values()),m)
                x=await g.evaluate("()=>{const x=cuentasAqui().sobras.find(x=>x.n==='Lana mineral');return [x.sobra,x.txt]}");ok(f"1   sobran {lana-23.46:.2f} m² de lana, con ese texto",abs(x[0]-(lana-23.46))<1e-6 and x[1].startswith(f'{lana},00 m²'),x)
                r=await g.evaluate("[(todos(),F().eur),(aplica(),F())]");ok(f"1   todo marcado: {todo} €",r==[todo,None],r)
                r=await g.evaluate("window.__c=[...document.querySelectorAll('.mat-obra p')].map(x=>x.innerText).join(' ')");c=await g.evaluate("()=>{const v=calcListaObra(obraEnCurso.lineas,extraLista()).mats;return fNum(v.reduce((a,m)=>a+m.compra*precioNeto(obraEnCurso.lineas[0].sistema.mats.find(y=>y.id+'|'+y.u===m.k).id,m.u),0))}");ok("1   y el coste de materiales es el de esa misma compra",c+' €' in r,(c,r))
            for e,ml in((0,50),(10,55)):
                g=await nuevo("()=>{const m=db.materiales.find(x=>x.nombre==='Montante 48/35');if(m)m.nombre='x'}");await g.evaluate(EJ,[T600,PR])
                await g.evaluate("(e)=>{const l=obraEnCurso.lineas[0],s=sistemaGuardado(l),m=materialPorId(l.sistema.mats.find(x=>/^Montante/.test(x.b||x.n)).id);window.__id=m.id;m.nombre='Montante 45';s.lineas.forEach(x=>{if(x.matId===m.id)x.b='Montante 45'});l.sistema=fotoSistema(s);cambiarExtraLista(String(e));renderMedidas()}",e)
                r=await g.evaluate("()=>{const m=calcListaObra(obraEnCurso.lineas,extraLista()).mats.find(x=>x.n==='Montante 45');return [m.q,m.compra,!!m.f,medidaReal(obraEnCurso.lineas[0],obraEnCurso.lineas[0].sistema,obraEnCurso.lineas[0].sistema.mats.find(x=>x.n==='Montante 45')).q]}");h,t=await g.evaluate(VE);s=await g.evaluate("(cuentasAqui().sobras.find(x=>x.n==='Montante 45')||{sobra:0}).sobra")
                ok(f"1 «Montante 45» sin formato con {e} %: {ml} ml en lista, texto, compra y sobrante",r==[ml,ml,False,50] and f'Montante 45: {ml} ml' in t and f'{ml} ml' in h and abs(s-(ml-50))<1e-6,(r,linea(t,'Montante 45'),s))
            g=await ej();g.si=False;await g.evaluate("aplica()");await g.evaluate("guardarObraYPDF()");ok("1 antes del PDF, stock sin marcar no avisa",not g.dlg and await g.evaluate("window.__pdf")==1,g.dlg)
            g=await ej();g.si=False;await g.evaluate("()=>{aplica();todos()}");await g.evaluate("guardarObraYPDF()");ok("1 antes del PDF, marcado sin aplicar sí avisa",len(g.dlg)==1 and 'faltan 82,68 €' in g.dlg[0],g.dlg)
        async def p2():
            g=await ej();a=await g.evaluate("[S(),F().eur]")
            await g.evaluate("()=>{const m=db.materiales.find(x=>x.nombre==='Lana mineral');m.unidad='ud';m.pvp=28.89;renderMedidas()}")
            r=await g.evaluate("[S(),F().eur,cuentasAqui().sinPrecio,cuentasAqui().sobras.some(x=>x.n==='Lana mineral')]");ok("2 lana medida en m² y cambiada a ud a 28,89 €: queda sin precio, no a 28,89 el m²",r[2]==['Lana mineral'] and r[3] is False and abs(r[0]['coste']-round(a[0]['coste']-.54*3.21,2))<.011 and r[1]==18.74,(a,r))
            t=await g.evaluate("document.querySelector('.sobrante').textContent");ok("2   y lo dice en pantalla",'no tienen precio en la unidad con que se midieron: Lana mineral' in t,t[-200:])
            r=await g.evaluate("()=>{todos();obraEnCurso.enteros.push(obraEnCurso.lineas[0].sistema.mats.filter(x=>x.n==='Lana mineral').map(x=>x.id+'|m2')[0]);const f=F();return [f.eur,S().cobras,materialDeLinea(obraEnCurso.lineas[0]).faltan]}");ok("2   marcada para cobrar entera no suma un importe falso",abs(r[0]-(18.74+r[1]))<.011 and abs(r[1]-80.6)<.011 and r[2]==1,r)
            g=await ej();await g.evaluate("()=>{todos();aplica();const m=db.materiales.find(x=>x.nombre==='Lana mineral');m.unidad='ud';m.pvp=28.89;renderMedidas()}");r=await g.evaluate("F()");ok("2   si ya estaba sumado, no pide quitarlo por falta de precio",r is None,r)
            CAMB="""([n,u])=>{const m=db.materiales.find(x=>x.nombre===n);editarMaterial(m.id);document.getElementById('mat-unidad').value=u;document.getElementById('mat-pvp').value='28,89';guardarMaterial();const r=[m.unidad,m.pvp,document.getElementById('mat-aviso').textContent];cerrarHojaMaterial();return r}"""
            g=await ej();r=await g.evaluate(CAMB,['Lana mineral','ud']);ok("2 en el editor no deja cambiar la unidad y sugiere crear otro",r[0]=='m2' and r[1]==3.21 and 'No se puede cambiar la unidad' in r[2] and 'Crea un material nuevo' in r[2] and 'sistema' in r[2] and 'medición sin terminar' in r[2],r)
            await g.evaluate("guardarObraYPDF()");await g.evaluate("()=>{db.sistemas=[];obraEnCurso=nuevaObra('');asegurarGuardado()}");r=await g.evaluate(CAMB,['Lana mineral','ud']);ok("2   también si solo lo usa un presupuesto guardado",r[0]=='m2' and 'presupuesto nº 2' in r[2],r)
            r=await g.evaluate(CAMB,['Lana mineral','m2']);ok("2   el precio sí se cambia",r[1]==28.89 and r[2]=='',r)
            await g.evaluate("()=>{db.materiales.push({id:99991,nombre:'SUELTO',unidad:'m2',pvp:1,dto:null});asegurarGuardado()}");r=await g.evaluate(CAMB,['SUELTO','ud']);ok("2   y un material sin usar cambia de unidad",r[0]=='ud',r)
        async def p3():
            g=await ej();await g.evaluate("()=>{cambiarExtraLista('10');renderMedidas();aplica()}");r=await g.evaluate("[obraEnCurso.extra,db.ajustes.extraLista||0,JSON.parse(localStorage.presupro_borrador).obra.extra]");ok("3 el extra va a la obra y al borrador, no al ajuste general",r==[10,0,10],r)
            await g.reload();await g.wait_for_timeout(500);await g.evaluate(MED);await g.evaluate("continuarBorrador()");ok("3   al recuperar la medición sigue el 10 %",await g.evaluate("extraLista()")==10)
            await g.evaluate("()=>{window.generarPDF=async(p)=>manoObraLista(p,'el PDF')?'cancelado':'no'}");await g.evaluate("guardarObraYPDF()");r=await g.evaluate("[db.clientes[0].presupuestos[1].extra,"+"JSON.parse(localStorage.presupro_v3).clientes[0].presupuestos[1].extra]");ok("3 se guarda en el presupuesto",r==[10,10],r)
            await g.evaluate("()=>{db.ajustes.extraLista=25;asegurarGuardado();clienteActual=db.clientes[0];verPresupuestoGuardado(clienteActual.presupuestos[1].id)}");r=await g.evaluate("[extraLista(),fNum(cuentasAqui().sobras.reduce((a,x)=>a+x.venta,0)),document.querySelector('.sobrante').innerText]");h,t=await g.evaluate(VE);ok("3 al reabrirlo con otro ajuste general, lista y sobrante siguen con su 10 %",r[0]==10 and r[1]=='132,64' and '10 %' in r[2] and 'Lana mineral: 26 m²' in t,(r[:2],linea(t,'Lana')))
            r=await g.evaluate("[nuevaObra('x').extra]");ok("3 una obra nueva propone el ajuste general",r==[25],r)
            # presupuesto viejo, sin el campo
            g=await ej();await g.evaluate("()=>{aplica();todos();aplica()}");await g.evaluate("guardarObraYPDF()");await g.evaluate("()=>{delete db.clientes[0].presupuestos[1].extra;db.ajustes.extraLista=0;asegurarGuardado();clienteActual=db.clientes[0]}")
            antes=await g.evaluate("JSON.stringify(db.clientes[0].presupuestos[1])");await g.evaluate("()=>{db.ajustes.extraLista=5;asegurarGuardado();verPresupuestoGuardado(db.clientes[0].presupuestos[1].id)}")
            r=await g.evaluate("[extraLista(),JSON.stringify(db.clientes[0].presupuestos[1])]");ok("3 presupuesto viejo sin extra: abre con el general y no se toca",r[0]==5 and r[1]==antes)
            await g.evaluate("()=>{preguntarGuardado=async()=>'sobrescribir'}");await g.evaluate("guardarObraYPDF()");r=await g.evaluate("db.clientes[0].presupuestos[1].extra");ok("3   y lo guarda cuando se guardan cambios",r==5,r)
            # firmado
            FIR="""async()=>{const p=db.clientes[0].presupuestos[1];p.firma={nombre:'Ana',f:Date.now(),v:2,cond:db.ajustes.condiciones||''};p.firma.doc=docDeFirma(p,db.clientes[0]);ponerEstado(p,'aceptado','Firmado');asegurarGuardado();clienteActual=db.clientes[0];window.preguntarGuardado=async()=>'sobrescribir';verPresupuestoGuardado(p.id)}"""
            for viejo in(False,True):
                g=await ej();await g.evaluate("()=>{todos();aplica()}");await g.evaluate("guardarObraYPDF()");await g.evaluate("()=>{preguntarGuardado=async()=>'sobrescribir'}")
                if viejo: await g.evaluate("()=>{delete db.clientes[0].presupuestos[1].extra}")
                await g.evaluate(FIR);n=len(g.dlg);v=await g.evaluate("[estadoFirma(db.clientes[0].presupuestos[1],db.clientes[0]),db.clientes[0].presupuestos[1].total]");await g.evaluate("()=>{cambiarExtraLista('10');renderMedidas();window.__pdf=0}");await g.evaluate("guardarObraYPDF()")
                r=await g.evaluate("()=>{const p=db.clientes[0].presupuestos[1];return [p.extra,!!p.firma,estadoFirma(p,db.clientes[0]),p.total,window.__pdf]}");ok("3 firmado"+(" viejo sin extra" if viejo else "")+": cambiar solo el extra no quita la firma ni avisa",r[0]==10 and r[1] and r[2]==v[0] and r[3]==v[1] and r[4]==1 and len(g.dlg)==n,(v,r,g.dlg[n:]))
                await g.evaluate("(id)=>verPresupuestoGuardado(id)",await g.evaluate("db.clientes[0].presupuestos[1].id"));await g.evaluate("aplica()");await g.evaluate("guardarObraYPDF()");r=await g.evaluate("()=>{const p=db.clientes[0].presupuestos[1];return [!!p.firma,p.estado]}");ok("3   si se aplica la diferencia, avisa y la firma se retira",r==[False,'borrador'] and any('la firma se quita' in x for x in g.dlg[n:]),(r,g.dlg[n:]))
            # dos ventanas: el otro cambia solo el extra
            a,z=await dos();await a.evaluate("()=>{db.clientes[0].presupuestos[0].extra=5;asegurarGuardado()}");await z.wait_for_timeout(1500);r=await z.evaluate("()=>{const p=db.clientes[0].presupuestos[0],h=huellaPresu(p);const x=h!==huellaPresu(Object.assign({},p,{extra:7})),q=Object.assign({},p);delete q.extra;return [p.extra,x,h!==huellaPresu(q)]}");ok("3 entre ventanas: el extra llega y cuenta como cambio",r==[5,True,True],r)
            r=await z.evaluate("()=>{clienteActual=db.clientes[0];verPresupuestoGuardado(5);return extraLista()}");await a.evaluate("()=>{db.clientes[0].presupuestos[0].extra=8;asegurarGuardado()}");await z.wait_for_timeout(500);z.si=False;z.dlg.clear();await z.evaluate("guardarObraYPDF()");ok("3   y no se guarda encima de lo que cambió la otra",r==5 and any('se ha cambiado en otro sitio' in x for x in z.dlg) and await z.evaluate("db.clientes[0].presupuestos[0].extra")==8,z.dlg)
            # copia
            r=await z.evaluate("""()=>[[0,1],[100,1],[7.5,1],[101,0],[-1,0],['x',0],[undefined,0]].map(([v])=>{const d=JSON.parse(JSON.stringify(db));d.clientes[0].presupuestos[0].extra=v;revisarCopia(d,{'foto:1_2':'x','firma:7':'x'},{});const e=d.clientes[0].presupuestos[0].extra;return e===undefined?null:e})""");ok("3 al importar solo entra un extra entre 0 y 100",r==[0,100,7.5,None,None,None,None],r)
            g=await pag();await g.evaluate("()=>{irAPantalla('ajustes');cargarAjustesEnFormulario()}");a=await g.input_value("#config-extra");await g.fill("#config-extra","7,5");await g.evaluate("guardarAjustes()");r=[a]+await g.evaluate("[db.ajustes.extraLista,nuevaObra('').extra]");ok("3 el ajuste general se cambia en Mi empresa",r==['0',7.5,7.5],r)
            if r==['0',7.5,7.5]:
                r=await g.evaluate("()=>{cargarAjustesEnFormulario();document.getElementById('config-extra').value='150';guardarAjustes();return db.ajustes.extraLista}");ok("3   y no admite más de 100",r==7.5 and any('entre 0 y 100' in x for x in g.dlg),(r,g.dlg))
        SOLO=os.environ.get('SOLO','').split(',') if os.environ.get('SOLO') else None
        for n,f in(("1",p1),("2",p2),("3",p3)):
            if not SOLO or n in SOLO: await pr(n,f)
        print("errores de consola:",errores);await b.close()
    finally:s.terminate()
asyncio.run(main())
