import asyncio,subprocess,sys,json,os
from playwright.async_api import async_playwright
D=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs("/tmp/presupro-pruebas",exist_ok=True)
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
SEED="""(png)=>{const L=[{id:11,tipo:'tabiques',tarea:'TABIQUE',cantidad:10,precio:20,subtotal:200,m1:4,m2:2.5,unidad:'m²'}];
db.ajustes.nombre='BCN PRUEBA';db.clientes=[{id:1,nombre:'Ana "la" d\\'Obra <x>',notas:'n',presupuestos:[{id:5,numero:1,aceptado:false,estado:'enviado',nombreObra:'PISO',fecha:'26/12/2026',fechaISO:'2026-12-26',lineas:L,iva:21,subtotal:200,ajuste:0,base:200,cuotaIva:42,total:242}],partes:[{id:7,numero:'2026-001',fecha:'2026-12-26',obra:'X',lineas:[{d:'Tabique',q:'10',u:'m²'}],obs:'',firmante:'Ana',fotos:[{id:'1_2',cap:'',w:1,h:1}],firma:true,firmaRatio:2.2}]}];asegurarGuardado();return medios.set('firma:7',png).then(()=>medios.set('foto:1_2',png))}"""
async def main():
    s=subprocess.Popen([sys.executable,"-m","http.server","8661","-d",D],stdout=-3,stderr=-3);await asyncio.sleep(1);U="http://localhost:8661/"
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
        async def p6():
            g=await nuevo();r=await g.evaluate("""(n)=>{const s=sis(n,20,{});const o={};for(const c of ['','no','une','tramos']){obra(c?{crit:c}:{});const l=mide(s,'10','2,5','1,54');l.huecosMed=[{a:.7,t:'p'}];o[c||'enteras']=[l.cantidad,l.huecosLista,JSON.stringify(lista())]};obra({crit:'no'});prepararMedida('tabiques',s);T('10');teclear('OK');T('2,5');teclear('OK');o.pregunta=[calcEstado.modo,document.getElementById('calc-titulo').innerText,document.getElementById('calc-display').innerText];return o}""",T600)
            ok("6 «No quitar» pregunta los huecos",r['pregunta'][0]=='medida' and 'Puertas y ventanas' in r['pregunta'][1] and 'No se quitan del precio' in r['pregunta'][2],r['pregunta'])
            ok("6 se cobran 25 m² y el material sale igual que quitándolos",r['no'][0]==25 and r['enteras'][0]==23.46 and r['no'][1]==[1.54] and r['no'][2]==r['enteras'][2]==r['une'][2]==r['tramos'][2],[(k,v[0]) for k,v in r.items() if k!='pregunta'])
            app=json.loads(r['no'][2]);w=await pag(ruta="index.html#calculadora",seed=False)
            WEB="()=>Object.fromEntries(__pp.estado.res.mats.map(m=>[m.n,[m.q,m.piezas||0]]))"
            await w.select_option("#sistema",T600)
            for i,v in(("#largo","10"),("#alto","2,5"),("#puerta-q","1"),("#puerta-a","0,7"),("#puerta-h","2,2")): await w.fill(i,v)
            await w.select_option("#crit","no");await w.wait_for_timeout(200);web=await w.evaluate(WEB);ap={k:v[:2] for k,v in app.items()};ok("6 web y aplicación: mismo material con «no quitar»",web==ap,{k:(web.get(k),ap.get(k)) for k in set(web)|set(ap) if web.get(k)!=ap.get(k)})
            # muchos sistemas, con tramos y huecos
            g=await nuevo();mal=[];n=0
            for t in("tabiques","trasdosados","techos","camaras"):
                await w.click(f'[data-tipo="{t}"]');
                for s in await w.evaluate("[...document.getElementById('sistema').options].map(o=>o.value)"):
                    await w.select_option("#sistema",s)
                    for largo,alto in(("1+1+1+1","2,6"),("3,7+2,45","3,1")):
                        await w.fill("#largo",largo);await w.fill("#alto",alto)
                        if t!="techos": await w.fill("#puerta-q","1");await w.fill("#puerta-a","0,8");await w.fill("#puerta-h","2,1")
                        web=await w.evaluate(WEB)
                        ap=await g.evaluate("""([n,a,b,h])=>{const p=PARTIDA_SISTEMAS.find(x=>x.nombre===n);db.sistemas=[];const s=anadirPartida(p);obra({crit:'no'});const l=mide(s,a,b,h?'1,68':undefined,'50');if(h)l.huecosMed=[{a:.8,t:'p'}];return Object.fromEntries(Object.entries(lista()).map(([k,v])=>[k,v.slice(0,2)]))}""",[s,largo,alto,t!="techos"]);n+=1
                        if web!=ap: mal.append((s,largo,{k:(web.get(k),ap.get(k)) for k in set(web)|set(ap) if web.get(k)!=ap.get(k)}))
            ok(f"6 web y aplicación iguales en {n} medidas (todos los sistemas)",not mal,mal[:3])
        async def p7():
            g=await nuevo();r=await g.evaluate("""(n)=>{const s=sis(n,20,{});obra();const l=mide(s,'1+1+1+1','2,6');const j=lista();obra();for(let i=0;i<4;i++)mide(s,'1','2,6');const p=lista();obra();mide(s,'4','2,6');return [l.tramos,j,p,lista()]}""",T600)
            m='Montante 48/35';pl='Placa estándar 15 mm';print("     cuatro de 1 m sumadas:",r[1][m],r[1][pl],"| por separado:",r[2][m],r[2][pl],"| una de 4 m:",r[3][m],r[3][pl])
            ok("7 cuatro paredes de 1 m: 12 sumadas y 12 por separado",r[1][m][1]==r[2][m][1]==12 and r[3][m][1]==8);ok("7 placa igual sumada que por separado",r[1][pl][1]==r[2][pl][1]==8 and r[3][pl][1]<=8);ok("7 lo explica",'4 paredes' in r[1][m][3],r[1][m][3])
            w=await pag(ruta="index.html#calculadora",seed=False);await w.select_option("#sistema",T600);await w.fill("#puerta-q","0");await w.fill("#largo","1+1+1+1");await w.fill("#alto","2,6");await w.wait_for_timeout(200);x=await w.text_content("#res-mats");nt=await w.text_content("#res-nota");ok("7 en la web también 12",'12 unidades' in x and '4 paredes' in nt,nt)
        async def p8():
            g=await nuevo();r=await g.evaluate("""(n)=>{const s=sis(n,20,{});const f=()=>{obra();const l=mide(db.sistemas[0],'3,2','2,9');const a=avisosLinea(l).map(x=>x.t);return [lista()['Montante 48/35'].slice(0,3),a]};const a=f();
              abrirSistema(s.id);sisEd_set('nombre','EL MIO DE SIEMPRE');guardarSistema();const b=f();const s2=db.sistemas[0];return [a,b,s2.nombre,s2.paso,s2.alt,s2.mult,s2.dob,s2.ref]}""",T600);ok("8 renombrar un sistema no pierde montantes ni avisos",r[0]==r[1] and r[2]=='EL MIO DE SIEMPRE' and r[3]==.6 and r[4]==[2.6,3] and len(r[0][1])==1,r)
            r=await g.evaluate("""()=>{const m=db.materiales.find(x=>x.nombre==='Montante 48/35');const f=()=>{obra();mide(db.sistemas[0],'3,2','2,5');return Object.values(lista()).filter(x=>x[2]).map(x=>x.slice(0,3))};const a=f();m.nombre='Perfil del taller';asegurarGuardado();return [a,f()]}""");ok("8 renombrar el material tampoco",r[0]==r[1] and len(r[0])==1,r)
            r=await g.evaluate("""()=>{db.materiales.find(x=>x.nombre==='Perfil del taller').nombre='Montante 48/35';nuevoSistema();sisEd_set('nombre','Tabique mío');sisEd.lineas.push({matId:db.materiales.find(x=>x.nombre==='Montante 48/35').id,cantidad:2});renderEditorSistema();return [document.getElementById('sis-geo-aviso').innerText]}""");g.si=False;g.dlg.clear();n=await g.evaluate("db.sistemas.length");await g.evaluate("guardarSistema()");ok("8 sistema nuevo sin separación: el editor lo advierte y pregunta",'Sin la separación' in r[0] and 'separación' in g.dlg[-1] and n==await g.evaluate("db.sistemas.length"),(r,g.dlg))
            await g.locator("#sis-geo select").first.select_option("0.4");await g.locator("#sis-geo input").first.fill("2,7");await g.screenshot(path="/tmp/presupro-pruebas/geo.png",full_page=True);r=await g.evaluate("()=>{guardarSistema();const s=db.sistemas[db.sistemas.length-1];obra();const l=mide(s,'4','2,8',undefined,'30');return [s.paso,s.alt,lista()['Montante 48/35'].slice(0,3),avisosLinea(l).length]}");ok("8 con los datos puestos cuenta y avisa sin mirar el nombre",r[0]==.4 and r[1]==[2.7] and r[2][2]==11 and r[3]==1,r)
            # corrección de la tabla
            async def tabla(prep,quita="",tras="1",cambio=("['canal48', 0.7], ['pasta', 0.92], ['pm25', 29.0]","['canal48', 0.9], ['pasta', 0.92], ['pm25', 29.0]")):
                c=await ctx();g=await pag(c);await g.evaluate(MED);await g.evaluate("(n)=>{const s=sis(n,21,{'Canal 48/30':1.77});s.margen=33;asegurarGuardado()}",T600)
                await g.evaluate(prep);await g.evaluate("()=>{const d=JSON.parse(JSON.stringify(db));localStorage.setItem('presupro_v3',ultimoTexto=JSON.stringify(d))}")
                if quita: await g.evaluate(quita)
                t=open(D+'/app/sistemas.js',encoding='utf-8').read();assert cambio[0] in t
                async def sirve(r): await r.fulfill(body=t.replace(cambio[0],cambio[1]),content_type="application/javascript; charset=utf-8")
                await c.route("**/sistemas.js*",sirve);await g.reload();await g.wait_for_timeout(500)
                return await g.evaluate("()=>{const s=db.sistemas[0],q=(n)=>{const l=s.lineas.find(l=>materialPorId(l.matId).nombre===n);return l&&l.cantidad};return [s.nombre,q('Canal 48/30'),q('Montante 48/35'),s.manoObra,s.margen,db.materiales.find(m=>m.nombre==='Canal 48/30').pvp,q('Fijaciones (tacos y clavos)')]}"),g
            r,g=await tabla("1");ok("8 corrección de la tabla: llega sin tocar precios",r[1:6]==[.9,2,21,33,1.77],r)
            VIEJO="()=>{const d=JSON.parse(localStorage.presupro_v3);d.sistemas.forEach(s=>{['ref','tab','geo0','paso','alt','mult','dob'].forEach(k=>delete s[k]);s.lineas.forEach(l=>{delete l.k;delete l.b})});localStorage.setItem('presupro_v3',ultimoTexto=JSON.stringify(d))}"
            r,g=await tabla("()=>{db.sistemas[0].nombre='RENOMBRADO'}");ok("8 llega aunque lo hayas renombrado",r[0]=='RENOMBRADO' and r[1]==.9,r)
            r,g=await tabla("()=>{abrirSistema(db.sistemas[0].id);sisLinea(1,'2,4');guardarSistema()}");ok("8 cambiado a mano: no se toca",r[1:3]==[.7,2.4],r);await g.evaluate("abrirSistema(db.sistemas[0].id)");ok("8 y el editor enseña la diferencia",'Consumos distintos a los de la tabla (2)' in await g.inner_text('#sistema-form'))
            g.on("dialog",lambda d:None);await g.evaluate("sisPonerTabla()");r=await g.evaluate("sisEd.lineas.map(l=>l.cantidad).slice(0,3).concat(sisEd.manoObra)");ok("8 botón de poner los de la tabla",r==[2.1,2,.9,21],r)
            # cargado antes de la 44 (sin ref ni tab): se da por no tocado si coincide
            c=await ctx();g=await pag(c);await g.evaluate(MED);await g.evaluate("(n)=>{sis(n,21,{})}",T600);await g.evaluate(VIEJO);await g.reload();await g.wait_for_timeout(400);r=await g.evaluate("(()=>{const s=db.sistemas[0];return [s.ref,s.paso,s.alt,!!s.tab,s.lineas[1].k]})()");ok("8 sistemas ya cargados: reciben sus datos al abrir",r==[T600,.6,[2.6,3],True,'mont48'],r)
            F400='Tabique sencillo 48/35 a 400 · 1 placa de 15 por cara + lana'
            for precio,esp in((1,1.6),(0,None)):
                c=await ctx();g=await pag(c);await g.evaluate(MED);await g.evaluate("([n,p])=>{const s=sis(n,21,{'Fijaciones (tacos y clavos)':p});s.lineas=s.lineas.filter(l=>!/^Fij/.test(materialPorId(l.matId).nombre));asegurarGuardado()}",[F400,precio]);await g.evaluate(VIEJO);await g.reload();await g.wait_for_timeout(400);r=await g.evaluate("(()=>{const s=db.sistemas[0],l=s.lineas.find(l=>/^Fij/.test(materialPorId(l.matId).nombre));return [l?l.cantidad:null,calcSistema(s).faltan]})()");ok(f"8 sistema de octubre sin fijaciones, {'con' if precio else 'sin'} precio",r==[esp,0],r)
        async def p9():
            async def caso(n,modo,pr,mo,precio,si,ver,mats=None):
                g=await nuevo();g.si=si;r=await g.evaluate("""([n,modo,pr,mo,precio])=>{const s=sis(n,mo,pr);obra(modo);const l=mide(s,'4','2,5',undefined,precio);renderMedidas();return {l:{precio:l.precio,sub:l.subtotal,pend:!!l.faltaMO,ok:!!l.moOK},abierta:!document.getElementById('modal-calc').classList.contains('hidden'),n:obraEnCurso.lineas.length,sug:window.__sug,txt:document.getElementById('lista-medidas-obra').innerText}}""",[T600,modo,pr,mo,precio]) if si or not ver.get('sigue') else await g.evaluate("""([n,modo,pr,mo,precio])=>{const s=sis(n,mo,pr);obra(modo);try{mide(s,'4','2,5',undefined,precio)}catch(e){};return {l:{},abierta:!document.getElementById('modal-calc').classList.contains('hidden'),n:obraEnCurso.lineas.length}}""",[T600,modo,pr,mo,precio])
                bien=all((r['l'].get(k) if k in r['l'] else r.get(k))==v for k,v in ver.items() if k not in('dice','sigue')) and (not ver.get('sigue') or r['abierta'] and r['n']==0) and (not ver.get('dice') or any(ver['dice'] in x for x in g.dlg));ok("9 "+n,bien,(r['l'],r['n'],[x[:110] for x in g.dlg]));return g
            FAL={'Lana mineral':0}
            await caso("faltan precios, digo que no lleva mano de obra: pendiente",{},FAL,0,'90',False,dict(pend=True,sub=0,dice='ya lleva tu mano de obra'))
            g=await caso("faltan precios, confirmo: vale",{},FAL,0,'90',True,dict(pend=False,sub=900,ok=True,dice='ya lleva tu mano de obra'))
            g.dlg.clear();r=await g.evaluate("()=>{const l=mide(db.sistemas[0],'3','2,5',undefined,'90');return [l.precio,!!l.moOK]}");ok("9   el mismo precio no se vuelve a preguntar",r==[90,True] and not g.dlg,(r,g.dlg))
            await caso("faltan precios, en blanco: pendiente",{},FAL,0,'',True,dict(pend=True,sub=0))
            await caso("solo montaje, precio por debajo del material",{'alcance':'montaje'},{},0,'5',False,dict(sigue=True,dice='no pasa del material'))
            await caso("solo montaje, en blanco: pendiente",{'alcance':'montaje'},{},0,'',True,dict(pend=True,sub=0))
            await caso("solo montaje, precio bueno: sin preguntas",{'alcance':'montaje'},{'Tornillo PM 3,5x25':.01},0,'60',True,dict(pend=False,sub=600))
            await caso("sin material, en blanco: pendiente",{'soloMO':'si'},{},0,'',True,dict(pend=True,sub=0))
            await caso("sin material, precio normal: sin preguntas",{'soloMO':'si'},{},0,'14',True,dict(pend=False,sub=140))
            g=await nuevo();r=await g.evaluate("""(n)=>{const s=sis(n,0,{});obra({alcance:'encintado'});prepararMedida('tabiques');T('4');teclear('OK');T('2,5');teclear('OK');teclear('OK');const a=!!calcEstado.falta;teclear('OK');const l=obraEnCurso.lineas[0];return [a,!!l.faltaMO,l.subtotal]}""",T600);ok("9 solo encintado, en blanco: pendiente",r==[True,True,0],r)
            # línea antigua: sistema renombrado
            g=await nuevo();r=await g.evaluate("""(n)=>{const s=sis(n,0,{});obra();const c=calcSistema(s).precio;const l={id:99,tipo:'tabiques',tarea:n,cantidad:10,precio:c,subtotal:redondear(c*10),m1:4,m2:2.5,unidad:'m²',sistema:{nombre:n,mats:fotoSistema(s).mats}};obraEnCurso.lineas=[l];const a=!!precioSoloMaterial(l);s.nombre='OTRO NOMBRE';const b=!!precioSoloMaterial(l);db.sistemas=[];return [a,b,!!precioSoloMaterial(l)]}""",T600);ok("9 línea antigua con el sistema renombrado o borrado: avisa igual",r==[True,True,True],r)
            g=await nuevo();await g.evaluate("(n)=>{const s=sis(n,0,{});obra();mide(s,'4','2,5',undefined,'')}",T600);await g.evaluate("guardarObraYPDF()");r=await g.evaluate("[db.clientes[0].presupuestos.length,window.__pdf,db.ajustes.nPresu,obraEnCurso.lineas.length,!!localStorage.presupro_borrador]");ok("9 PDF con partida pendiente: no gasta número y la medición sigue",r==[1,0,1,1,True] and 'No se ha gastado número' in g.dlg[-1],(r,g.dlg))
            await g.screenshot(path="/tmp/presupro-pruebas/pend.png",full_page=True);await g.evaluate("()=>{window.__pr='20';ponerManoObra(obraEnCurso.lineas[0].id)}");await g.evaluate("guardarObraYPDF()");r=await g.evaluate("[db.clientes[0].presupuestos.length,window.__pdf,db.clientes[0].presupuestos[1].numero]");ok("9 puesta la mano de obra: sale con su número",r==[2,1,2],(r,g.dlg[-1:]))
            g=await nuevo();r=await g.evaluate("""(n)=>{const s=sis(n,20,{});obra();const l=mide(s,'4','2,5');return [l.precio===calcSistema(s).precio,!!l.moOK,!!l.faltaMO,document.querySelectorAll('.aviso-mo').length]}""",T600);ok("9 sistema completo: igual que antes y sin preguntas",r==[True,False,False,0] and not g.dlg,(r,g.dlg))
        async def p10():
            g=await nuevo();g.si=False;await g.evaluate("borrarCliente(1)");ok("10 borrar cliente dice nombre y qué arrastra",'Ana' in g.dlg[-1] and '1 presupuesto, 1 parte, 1 foto y 1 firma' in g.dlg[-1] and await g.evaluate("db.clientes.length")==1,g.dlg[-1])
            g=await nuevo();await g.evaluate("()=>{db.ajustes.nPresu=9;db.ajustes.usadoPresu=8;asegurarGuardado();irAPantalla('ajustes');cargarAjustesEnFormulario();document.getElementById('config-nPresu').value='3';guardarAjustes()}");r=await g.evaluate("[db.ajustes.nPresu,document.getElementById('config-nPresu').value]");ok("10 no deja bajar el contador",r==[9,'9'] and 'no puede bajar de 9' in g.dlg[-1],(r,g.dlg))
            await g.evaluate("()=>{document.getElementById('config-nPresu').value='50';guardarAjustes();irAPantalla('ajustes');cargarAjustesEnFormulario();document.getElementById('config-nPresu').value='12';guardarAjustes()}");ok("10 si lo subo por error y no lo he usado, puedo volver",await g.evaluate(LEER+".ajustes.nPresu")==12)
            r=await g.evaluate("()=>{clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio');duplicarPresu();const a=presuVer.numero;borrarPresu();abrirPresupuesto(1,5,'inicio');duplicarPresu();return [a,presuVer.numero]}");ok("10 número borrado no se repite",r==[12,13],r)
            c=await ctx();a=await pag(c);z=await pag(c,seed=False)
            for x in(a,z): await x.evaluate("()=>{clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio')}")
            await a.evaluate("duplicarPresu()");await z.wait_for_timeout(1200);await z.evaluate("()=>{clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio');duplicarPresu()}");r=await z.evaluate(LEER+".clientes[0].presupuestos.map(p=>p.numero)");ok("10 dos ventanas: presupuestos sin repetir",len(set(r))==len(r)==3,r)
            c=await ctx();a=await pag(c);z=await pag(c,seed=False)
            for x in(a,z): await x.evaluate("()=>{clienteActual=db.clientes[0];return nuevoParte()}")
            await a.evaluate("()=>{parteActual.obra='A';guardarParte()}");await z.wait_for_timeout(500);await z.evaluate("()=>{parteActual.obra='B';guardarParte()}");r=await z.evaluate(LEER+".clientes[0].partes.map(p=>p.numero+(p.obra||''))");ok("10 dos ventanas: partes sin repetir",len({x[:8] for x in r})==len(r)==3,r)
            g=await nuevo();await g.evaluate("()=>{clienteActual=db.clientes[0];return nuevoParte()}");n=await g.input_value("#parte-num");await g.evaluate("()=>{parteActual.obra='X';guardarParte()}");await g.fill("#parte-num","2026-001");await g.locator("#parte-obra").focus();await g.wait_for_timeout(100);r=await g.input_value("#parte-num");ok("10 nº de parte repetido a mano: no deja",r==n and 'ya lo tiene otro parte' in g.dlg[-1],(r,g.dlg))
            await g.fill("#parte-num","2026-040");await g.locator("#parte-obra").focus();await g.evaluate("cerrarParte()");await g.evaluate("()=>nuevoParte()");r=await g.input_value("#parte-num");ok("10 subirlo a mano sí, y sigue desde ahí",r=='2026-041',r)
            await g.fill("#parte-num","2026-030");await g.locator("#parte-obra").focus();await g.wait_for_timeout(100);ok("10 nº de parte por debajo de lo usado: no deja",await g.input_value("#parte-num")=='2026-041',g.dlg[-1])
            # importar copia más vieja
            g=await pag();j=json.loads(await g.evaluate("JSON.stringify(db)"));j['ajustes'].pop('usadoPresu',None);j['ajustes']['nPresu']=2;open('/tmp/presupro-pruebas/i10.json','w').write(json.dumps(j))
            await g.evaluate("()=>{db.ajustes.nPresu=31;db.ajustes.usadoPresu=30;db.ajustes.contParte={y:new Date().getFullYear(),n:17};asegurarGuardado()}")
            async with g.expect_navigation(timeout=9000): await g.set_input_files("#import-file","/tmp/presupro-pruebas/i10.json")
            await g.wait_for_timeout(500);r=await g.evaluate("[numeroPresuSiguiente(),numeroParteSiguiente()]");ok("10 importar una copia más vieja no repite números",r[0]==31 and r[1].endswith('-018'),r)
            j['clientes'][0]['presupuestos'].append(dict(j['clientes'][0]['presupuestos'][0],id=55));open('/tmp/presupro-pruebas/i10.json','w').write(json.dumps(j));g=await pag();g.si=False;await g.set_input_files("#import-file","/tmp/presupro-pruebas/i10.json");await g.wait_for_timeout(600);ok("10 copia con números repetidos: avisa",'Números de presupuesto repetidos' in g.dlg[-1],g.dlg[-1][:260])
        SOLO=os.environ.get('SOLO','').split(',') if os.environ.get('SOLO') else None
        for n,f in(("6",p6),("7",p7),("8",p8),("9",p9),("10",p10)):
            if not SOLO or n in SOLO: await pr(n,f)
        print("errores de consola:",errores);await b.close()
    finally:s.terminate()
asyncio.run(main())
