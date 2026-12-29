import asyncio,subprocess,sys,json,os
from playwright.async_api import async_playwright
D=sys.argv[1] if len(sys.argv)>1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs("/tmp/presupro-pruebas",exist_ok=True)
PNG="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
SEED="""(png)=>{const L=[{id:11,tipo:'tabiques',tarea:'TABIQUE',cantidad:10,precio:20,subtotal:200,m1:4,m2:2.5,unidad:'m²'}];
db.ajustes.nombre='BCN PRUEBA';db.clientes=[{id:1,nombre:'Ana "la" d\\'Obra <x>',notas:'n',presupuestos:[{id:5,numero:1,aceptado:false,estado:'enviado',nombreObra:'PISO',fecha:'26/12/2026',fechaISO:'2026-12-26',lineas:L,iva:21,subtotal:200,ajuste:0,base:200,cuotaIva:42,total:242}],partes:[{id:7,numero:'2026-001',fecha:'2026-12-26',obra:'X',lineas:[{d:'Tabique',q:'10',u:'m²'}],obs:'',firmante:'Ana',fotos:[{id:'1_2',cap:'',w:1,h:1}],firma:true,firmaRatio:2.2}]}];asegurarGuardado();return medios.set('firma:7',png).then(()=>medios.set('foto:1_2',png))}"""
async def main():
    s=subprocess.Popen([sys.executable,"-m","http.server","8954","-d",D],stdout=-3,stderr=-3);await asyncio.sleep(1);U="http://localhost:8954/"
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
        VER="(e)=>{const p=db.clientes[0].presupuestos[0];if(e)p.estado=e;clienteActual=db.clientes[0];abrirPresupuesto(1,5,'inicio');window.__w=[];window.open=(...a)=>{window.__w.push(a)}}"
        BOT="#presu-cont button:text-is('Enviar por WhatsApp')"
        from urllib.parse import unquote
        async def basico():
            for e in ('borrador','enviado','sin'):
                g=await pag();await g.evaluate(VER,e);antes=await g.evaluate("[localStorage.presupro_v3,JSON.stringify(db)]")
                n=await g.locator(BOT).count();await g.locator(BOT).click();w=await g.evaluate("window.__w");t=unquote(w[0][0]) if w else ''
                ok(f"{e}: sale el boton y abre WhatsApp sin numero, una vez",n==1 and len(w)==1 and w[0][0].startswith('https://wa.me/?text='),[n,w])
                ok(f"{e}: el mensaje pide la frase con numero y total","\n\nAcepto el presupuesto nº 1 por 242,00 €\n\n" in t and 'PISO' in t and t.endswith('BCN PRUEBA'),t)
                ok(f"{e}: no cambia el estado ni guarda nada",antes==await g.evaluate("[localStorage.presupro_v3,JSON.stringify(db)]"))
                if os.environ.get('CAPTURAS'): await g.locator(BOT).scroll_into_view_if_needed();await g.screenshot(path=f"{os.environ['CAPTURAS']}/wa_{e}.png",full_page=True);print('TEXTO',t) if e=='borrador' else 0
                ok(f"{e}: cabe a lo ancho",await g.evaluate("document.documentElement.scrollWidth<=innerWidth"))
        async def fuera():
            for e in ('aceptado','rechazado'):
                g=await pag();await g.evaluate(VER,e);ok(f"{e}: no sale el boton",await g.locator(BOT).count()==0)
        async def sinmo():
            g=await pag();await g.evaluate("()=>{const l=db.clientes[0].presupuestos[0].lineas[0];l.faltaMO={mat:10,margen:20};l.precio=0;l.subtotal=0}");await g.evaluate(VER,'borrador');g.dlg.clear();await g.locator(BOT).click()
            ok("falta mano de obra: avisa y no abre WhatsApp",await g.evaluate("window.__w.length")==0 and 'falta la mano de obra' in ' '.join(g.dlg),g.dlg)
        async def signos():
            g=await pag();await g.evaluate("()=>{db.clientes[0].presupuestos[0].nombreObra='BAÑO & COCINA #2 100%'}");await g.evaluate(VER,'enviado');await g.locator(BOT).click();u=(await g.evaluate("window.__w"))[0][0]
            ok("nombres con signos llegan enteros",'&' not in u and '#' not in u and 'BAÑO & COCINA #2 100%' in unquote(u),u)
        async def pdf():
            g=await pag();await g.evaluate(VER,'borrador');await g.locator("#presu-cont button:text-is('PDF y enviar')").click();await g.wait_for_timeout(3500);ok("el PDF sale como antes",len(g.dl)==1,len(g.dl))
        for n,f in (('basico',basico),('fuera',fuera),('sinmo',sinmo),('signos',signos),('pdf',pdf)): await pr(n,f)
        print("errores de consola:",errores);await b.close()
    finally: s.terminate()
asyncio.run(main())
