import asyncio,subprocess,sys,json,os
from playwright.async_api import async_playwright
D=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs("/tmp/presupro-pruebas",exist_ok=True)
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
SEED="""(png)=>{const L=[{id:11,tipo:'tabiques',tarea:'TABIQUE',cantidad:10,precio:20,subtotal:200,m1:4,m2:2.5,unidad:'m²'}];
db.ajustes.nombre='BCN PRUEBA';db.clientes=[{id:1,nombre:'Ana "la" d\\'Obra <x>',notas:'n',presupuestos:[{id:5,numero:1,aceptado:false,estado:'enviado',nombreObra:'PISO',fecha:'26/12/2026',fechaISO:'2026-12-26',lineas:L,iva:21,subtotal:200,ajuste:0,base:200,cuotaIva:42,total:242}],partes:[{id:7,numero:'2026-001',fecha:'2026-12-26',obra:'X',lineas:[{d:'Tabique',q:'10',u:'m²'}],obs:'',firmante:'Ana',fotos:[{id:'1_2',cap:'',w:1,h:1}],firma:true,firmaRatio:2.2}]}];asegurarGuardado();return medios.set('firma:7',png).then(()=>medios.set('foto:1_2',png))}"""
async def main():
    s=subprocess.Popen([sys.executable,"-m","http.server","8956","-d",D],stdout=-3,stderr=-3);await asyncio.sleep(1);U="http://localhost:8956/"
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

        def P(a,b,*hs,ts=None,k='m2',est=''): return [k,est,a,b,ts,[list(h) for h in hs]]
        CORTO="t=>{const r=leerDictado(t);return [r.mal.length?'MAL':'',r.filas.map(f=>[f.k,f.est,f.a,f.b,f.ts,f.hs.map(h=>[h.a,h.b])]),r.mal]}"
        BUENAS=[
          ('tabique diez por dos cincuenta, puerta cero setenta por dos veinte',[P(10,2.5,(.7,2.2))]),
          ('Tabique 10 por 2,50 puerta 0,70 por 2,20.',[P(10,2.5,(.7,2.2))]),('tabique 10 × 2.50 puerta 0.70 × 2.20',[P(10,2.5,(.7,2.2))]),
          ('Tabique 10x2,50, puerta 070 por 2:20',[P(10,2.5,(.7,2.2))]),("tabique 10 por 2 50 puerta 0 70 por 2'20",[P(10,2.5,(.7,2.2))]),
          ('tabique de diez metros por dos metros cincuenta con una puerta de setenta centímetros por dos metros veinte centímetros',[P(10,2.5,(.7,2.2))]),
          ('tabique de 10 de largo por 2,50 de alto',[P(10,2.5)]),('tabique 2,50 de alto por 10 de largo',[P(10,2.5)]),('tabique 2,50 de alto por 10',[P(10,2.5)]),('tabique alto 2,50 por largo 10',[P(10,2.5)]),
          ('tabique 10 por 2,50 con 2 puertas de 0,70 por 2,20 y una ventana de uno veinte por uno',[P(10,2.5,(.7,2.2),(.7,2.2),(1.2,1))]),('tabique diez por dos cincuenta dos puertas de cero ochenta por dos',[P(10,2.5,(.8,2),(.8,2))]),
          ('dos tabiques de cuatro por dos sesenta',[P(4,2.6),P(4,2.6)]),('salón trasdosado tres más dos más uno cincuenta por dos y medio',[P(6.5,2.5,ts=[3,2,1.5],est='SALÓN')]),
          ('habitación 2 tabique treinta y dos cincuenta por dos treinta y cinco',[P(32.5,2.35,est='HABITACIÓN 2')]),('pared dos cero cinco por dos coma cinco',[P(2.05,2.5)]),
          ('techo cinco por cuatro veinte',[P(5,4.2,k='techo')]),('cantonera doce cincuenta',[P(12.5,None,k='ml')]),('tabique 10 por 2,50, 4 por 2,50',[P(10,2.5),P(4,2.5)]),
          ('baño tabique 3 por 2,50 cocina tabique 4 por 2,50 puerta 0,80 por 2,10',[P(3,2.5,est='BAÑO'),P(4,2.5,(.8,2.1),est='COCINA')]),('puerta 0,70 por 2,20 no',None),
          ('tabique doscientos cincuenta centímetros por ciento veinte centímetros',[P(2.5,1.2)]),
          # dudosas o mal dichas: no se adivinan
          ('tabique diez por dos cinco',None),('tabique cero siete por dos',None),('tabique diez',None),('diez por dos cincuenta',None),('tabique 10 por 250',None),('tabique 1050 por 2,50',None),('tabique 10 por 2,50 puerta 70 por 220',None),
          ('puerta 0,70 por 2,20',None),('tabique 2 por 2 puerta 0,70 por 2,20',None),('tabique 1 por 2,50 puerta 0,80 por 2,20 puerta 0,80 por 2,20',None),('tabique 10 por 2,50 doble',None),('tabique 10 por 0',None),('tabique 10 por 2,50 por 3',None),
          ('techo 5 por 4 puerta 0,70 por 2',None),('tabique 4 por 2 trasdosado 3 por 2',None),('cantonera 4 por 2',None),('hola qué tal',None),('tabique',None),('tabique 10 por 2, 50',None),('tabique 1.200 por 2',None),('tabique menos diez por',None),('10 25 tabiques',None),('por por por',None),('más',None),(', , .',None),
        ]
        ABRE="()=>{abrirMedidor('inicio')}"
        FRASE='tabique diez por dos cincuenta, puerta cero setenta por dos veinte'
        async def lee():
            g=await pag()
            for t,q in BUENAS:
                m,f,e=await g.evaluate(CORTO,t);ok(("entiende: " if q else "no adivina: ")+t,(m=='' and f==q) if q else m=='MAL',[f,e] if (m=='')!=(q is not None) or (q and f!=q) else "")
            r=await g.evaluate("""()=>{const w='tabique trasdosado techo puerta dos tres cero cincuenta setenta por mas y con coma metros cm medio salon 2 2,50 0,70 , de alto largo ciento un puertas'.split(' ');let n=0,x=7;const az=()=>(x=(x*1103515245+12345)%2147483648)/2147483648;
              for(let i=0;i<30000;i++){const t=Array.from({length:1+Math.floor(az()*12)},()=>w[Math.floor(az()*w.length)]).join(' ');const r=leerDictado(t);if(!r.mal.length){n++;for(const f of r.filas)if(!(f.a>0&&(f.k==='ml'?f.b===null:f.b>0))||f.hs.some(h=>!(h.a>0&&h.b>0&&h.a<=f.a&&h.b<=f.b)))return 'MALA '+t}}return n}""");ok("30.000 frases al azar: ni se cuelga ni saca medidas imposibles",isinstance(r,int),r)
        async def hoja():
            g=await pag();await g.evaluate(ABRE);todo0=await g.evaluate("JSON.stringify(localStorage)")
            if CAP: await g.screenshot(path=CAP+'/d0.png')
            await g.fill('#med-est','Salón');await g.click("text='Dictar la medida'");ok("sin texto no deja apuntar",await g.is_disabled('#dic-ok'))
            await g.fill('#dic-texto',FRASE);t=await g.inner_text('#dic-propuesta');ok("ensena la propuesta",all(x in t for x in('10,00 × 2,50','0,70 × 2,20','23,46')),t)
            ok("no guarda nada hasta confirmar",todo0==await g.evaluate("JSON.stringify(localStorage)") and await g.evaluate("medidor.filas.length")==0)
            if CAP: await g.screenshot(path=CAP+'/d1.png')
            await g.click("#hoja-dictado >> text='Cancelar'");ok("cancelar no apunta",await g.evaluate("medidor.filas.length")==0 and todo0==await g.evaluate("JSON.stringify(localStorage)"))
            await g.click("text='Dictar la medida'");await g.fill('#dic-texto','tabique 10 por 250');ok("lo dudoso avisa y no deja",await g.is_disabled('#dic-ok') and '250,00 metros' in await g.inner_text('#dic-aviso'))
            if CAP: await g.screenshot(path=CAP+'/d2.png')
            await g.fill('#dic-texto',FRASE);await g.evaluate("document.getElementById('dic-texto').value='tabique 4 por 2,50'");await g.click('#dic-ok');ok("si el texto cambia al tocar, lo ensena otra vez antes",await g.evaluate("medidor.filas.length")==0 and '4,00 × 2,50' in await g.inner_text('#dic-propuesta'))
            await g.fill('#dic-texto',FRASE);await g.click('#dic-ok');v=await g.evaluate("JSON.parse(localStorage.presupro_medidor).filas");ok("al confirmar se apunta con su hueco",len(v)==2 and [v[0][x] for x in('k','est','a','b')]==['m2','Salón',10,2.5] and v[1]['de']==v[0]['id'] and [v[1]['a'],v[1]['b']]==[.7,2.2],v)
            ok("los presupuestos y clientes no cambian",await g.evaluate("(a)=>JSON.parse(a).presupro_v3===localStorage.presupro_v3",todo0))
            if CAP: await g.wait_for_timeout(150);await g.screenshot(path=CAP+'/d3.png',full_page=False)
            ok("cabe a lo ancho",await g.evaluate("document.documentElement.scrollWidth<=innerWidth"))
            await g.click("text='Dictar la medida'");await g.fill('#dic-texto','techo 5 por 4, cantonera 12,5');await g.click('#dic-ok');ok("techo y cantonera van a su pestana y lo dice",await g.evaluate("medidor.modo")=='techo' and 'Solo ml' in await g.inner_text('#med-aviso'))
            await g.reload();await g.wait_for_timeout(400);ok("sigue al reabrir",await g.evaluate("medidor.filas.length")==4)
        async def igual():
            G="JSON.stringify(gruposMedidor().map(({ids,...g})=>g))";g=await pag();await g.evaluate(ABRE);await g.click("text='Dictar la medida'");await g.fill('#dic-texto',FRASE);await g.click('#dic-ok');d=await g.evaluate(G)
            g=await pag();await g.evaluate(ABRE);await g.fill('#med-a','10');await g.fill('#med-b','2,50');await g.click('#med-anadir');await g.fill('#med-a','0,70');await g.fill('#med-b','2,20');await g.click('#med-hueco');m=await g.evaluate(G);ok("dictada o escrita da la misma medicion para calcular",d==m,[d,m])
        async def bordes():
            g=await pag();await g.evaluate(ABRE);await g.fill('#med-a','3');await g.click('.med-mas');await g.click("text='Dictar la medida'");ok("con tramos a medias no se abre",await g.is_hidden('#hoja-dictado') and 'tramos' in await g.inner_text('#med-aviso'))
            g=await pag();await g.evaluate(ABRE);await g.fill('#med-est','<img src=x onerror=alert(1)>');await g.click("text='Dictar la medida'");await g.fill('#dic-texto',FRASE);ok("codigo en la estancia sale como texto",await g.locator('#dic-propuesta img').count()==0)
            await g.wait_for_timeout(200);await g.go_back();await g.wait_for_timeout(300);ok("atras cierra la hoja y sigue en el medidor",await g.is_hidden('#hoja-dictado') and await g.is_visible('#pantalla-medidor'))
        for n,f in (('lee',lee),('hoja',hoja),('igual',igual),('bordes',bordes)): await pr(n,f)
        print("errores de consola:",errores);await b.close()
    finally: s.terminate()
asyncio.run(main())
