# Servidor de la firma por enlace

> **APARCADO el 27/12/2026 por decisión de Antonio.** No se crea cuenta, no se despliega y no se activa. En PresuPro no se ve. La vía principal es enviar el PDF y marcar «Lo ha confirmado por mensaje». Lo que sigue queda solo como referencia.

**Estado: sitio aprobado por Antonio el 27/12/2026 (Cloudflare Workers + D1 con jurisdicción UE). SIN DESPLEGAR.**
En `app/cifra.js`, `SERVIDOR_FIRMA` está vacía y `FIRMA_SOLO_PRUEBA` es `true`: no sale ningún enlace real, y al conectarlo solo podrán mandarse presupuestos de prueba.

No se usa con clientes reales hasta que se cumplan las dos cosas:
1. La gestoría ha visto el aviso de privacidad (`privacidad()` en `firmar/firmar.js`) y Antonio lo dice.
2. La prueba en iPhone, por WhatsApp y sin explicaciones, ha salido bien.

## Qué queda en la Unión Europea y qué no
| Dato | Dónde | ¿Legible? |
|---|---|---|
| Presupuesto, nombre, firma y comentario | Base D1, creada con jurisdicción `eu` | No: van cifrados y la llave solo está en el enlace |
| Identificador al azar, huellas, estado, fechas y tamaño | Base D1, UE | Sí, sin nombres ni importes |
| El programa (Worker) mientras atiende una petición | El centro de Cloudflare más cercano a quien abre; **puede estar fuera de la UE** | Solo ve lo cifrado, las pruebas del enlace y la IP |
| IP para contar peticiones | Contadores de Cloudflare de ese centro, resumida y por un minuto | No se guarda en la base |
| IP y datos técnicos de la conexión | Cloudflare y GitHub, por su cuenta; **pueden salir de la UE** | Sí, para ellos |
| La página `firmar/` | GitHub Pages, que registra la IP de quien entra | No recibe el código: va detrás de `#` |

La jurisdicción solo fija dónde se guarda y corre la **base**. No se puede decir que todo el tratamiento quede en la UE.

## Registros
- Cloudflare enciende Workers Logs en los Workers nuevos. Aquí van **apagados** en `wrangler.toml`, y el programa no escribe ninguno: ni cuerpos, ni códigos, ni secretos.
- Si alguien los encendiera, guardarían dirección, cabeceras e incluso la IP, hasta 7 días, en centros de Cloudflare de cualquier país. Los cuerpos no.
- Al desplegar hay que mirarlo en el panel: Worker > Settings > Observability, apagado.
- Quedan las estadísticas normales de Cloudflare: número de peticiones, errores y tiempo de proceso.

## Límites contra abusos
| Qué | Por minuto |
|---|---|
| Crear enlaces, también con clave mala | 5 por IP |
| Firmar o rechazar | 10 por IP y 10 por enlace |
| Recoger y anular (la empresa) | 30 por IP |
| Ver | 40 por IP |

Además, **50 enlaces nuevos en 24 horas** en total. Los límites por minuto son aproximados y cada centro de Cloudflare cuenta por su lado: frenan, no son un muro. Los móviles de una misma operadora pueden compartir IP; por eso «ver» es más alto.

**Si se llega a 100.000 peticiones al día:** Cloudflare contesta con error hasta las 00:00 UTC (la 1:00 en España en invierno, las 2:00 en verano). El cliente ve «No hay conexión» y nada se da por firmado. En el plan gratuito no hay factura. **No pasar al plan de pago sin poner antes un aviso de gasto**: allí el abuso sí se cobra.

**Alertas:** el plan gratuito permite avisos por correo, pero no he encontrado documentado uno que salte al acercarse a las 100.000. Mirar en el panel, en Notifications, si ofrece el resumen de uso de Workers y encenderlo. El consumo del día se ve en Workers & Pages.

## La clave de empresa
- 32 caracteres o más, al azar. El botón «Crear una clave nueva», en Mi empresa > Firma por enlace, la hace de 43, la guarda y la copia.
- Está en dos sitios: secreto `CLAVE_EMPRESA` en Cloudflare y el móvil. No va en el repositorio, ni en la copia de seguridad, ni en el chat.
- Solo sirve para **crear** enlaces. Quien la robe no puede leer presupuestos ni firmas; puede gastar los 50 enlaces del día.

### Cambiarla (se ha filtrado, se ha perdido el móvil o toca)
1. Mi empresa > Firma por enlace > «Crear una clave nueva». Queda guardada y copiada.
2. Cloudflare > Workers & Pages > `presupro-firma` > Settings > Variables and Secrets > `CLAVE_EMPRESA` > editar, pegar y desplegar.
3. Desde ese momento la vieja no vale. Entre el paso 1 y el 2 no se pueden crear enlaces.

**Los enlaces ya enviados siguen valiendo**: se firman, se recogen y se anulan con su propio secreto, no con esta clave. Si se sospecha que alguien ha creado enlaces, no aparecerán en PresuPro y se borran solos.

### Cambio de móvil
Importar la copia recupera los enlaces abiertos. La clave no va en la copia: se escribe otra vez, o se crea una nueva y se cambia también en Cloudflare.

## La copia de seguridad es una llave
La copia exportada lleva el **código y el secreto de dueño de los enlaces abiertos**. Quien la tenga puede abrir esos presupuestos, firmarlos o anularlos. PresuPro avisa antes de exportar. Después de recoger una firma, exportar copia: del servidor se borra a los 30 días.

## Cuánto se guarda
| Enlace | Se borra |
|---|---|
| Sin contestar | caduca a los 14 días y se borra 7 después |
| Anulado | el contenido, al momento; la fila, a los 7 días |
| Contestado y recogido | a los 30 días de recogerlo |
| Contestado y sin recoger | a los 90 días |

La limpieza corre cada noche. D1 guarda siempre los últimos 7 días para poder volver atrás (Time Travel, plan gratuito; no se puede apagar): lo borrado puede seguir ahí, cifrado, ese tiempo.

## Ponerlo en marcha, solo para prueba
**Antonio, en Cloudflare** (nunca se manda una clave por el chat):
1. Crear la cuenta gratuita y encender la verificación en dos pasos.
2. Storage & Databases > D1 > Create Database. Nombre `presupro-firma`. En **Data location**, «Specify jurisdiction» > **European Union**. No se puede cambiar después. Captura de la pantalla donde se vea.
3. Dentro de la base, Console: pegar `esquema.sql` y ejecutar.
4. Mandar el **Database ID**. No es una clave: sin entrar en la cuenta no sirve.

**Claude:** poner ese identificador en `wrangler.toml` y subirlo.

**Antonio:**
5. Workers & Pages > Create > importar el repositorio `APP.PRESUPUESTOS`. Dar permiso solo a ese repositorio. Nombre `presupro-firma`, directorio raíz `servidor/firma`, orden de despliegue `npx wrangler deploy`.
6. Mandar la dirección que sale, `https://presupro-firma.….workers.dev`. Tampoco es una clave.

**Claude:** poner esa dirección en `SERVIDOR_FIRMA` y como única en `connect-src` de `firmar/index.html`, con `FIRMA_SOLO_PRUEBA` en `true`. Pasar las pruebas y publicar.

**Antonio:**
7. Mi empresa > Firma por enlace > «Crear una clave nueva».
8. Pegarla en Settings > Variables and Secrets > Add > tipo **Secret**, nombre `CLAVE_EMPRESA`.
9. «Crear un presupuesto de prueba» y «Enviar para firmar».

**Lista de la prueba:** jurisdicción UE en el panel · registros apagados · limpieza nocturna (Triggers, y al día siguiente su ejecución) · dos móviles, una sola firma · caducado (esperar 14 días o adelantar la fecha de esa fila en la consola de D1) · anulado · rechazo con comentario · modo avión al firmar · copia PDF del cliente · recogida en PresuPro.
