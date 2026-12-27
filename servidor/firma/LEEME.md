# Servidor de la firma por enlace

**Estado: preparado y probado, SIN DESPLEGAR.** `SERVIDOR_FIRMA`, en `app/cifra.js`, está vacía: la aplicación no crea ni envía ningún enlace real.

## Dónde irían los datos
Cloudflare Workers + base de datos D1, creada con la opción de guardar en la Unión Europea (`--jurisdiction=eu`, solo se puede elegir al crearla). La página del cliente (`firmar/`) está en GitHub Pages y no guarda datos.

## Qué sale del móvil
- **Cifrado, ilegible para el servidor:** número, fecha, obra, empresa y logo, cliente (nombre, CIF, dirección y teléfono), partidas, precios, IVA, total y condiciones. A la vuelta: nombre, firma y comentario del cliente.
- **Sin cifrar:** identificador al azar, huellas de las dos pruebas, estado, fechas y tamaño. Cloudflare ve además la dirección IP de quien abre el enlace.
- **No sale:** otros clientes o presupuestos, sistemas, costes, márgenes, material, partes ni fotos.

La llave está en el propio enlace, detrás de `#`. Quien tenga el enlace completo puede abrir ese presupuesto.

## Cuánto se guarda
| Enlace | Se borra |
|---|---|
| Sin contestar | caduca a los 14 días y se borra 7 después |
| Anulado | el contenido, al momento; la fila, a los 7 días |
| Contestado y recogido por PresuPro | a los 30 días |
| Contestado y sin recoger | a los 90 días |

La limpieza corre cada noche. D1 permite además restaurar la base a un punto anterior durante 7 días en el plan gratuito, así que una copia cifrada puede seguir ahí ese tiempo. El presupuesto firmado queda en PresuPro.

## Activarlo (solo con el visto bueno de Antonio)
1. Cuenta de Cloudflare de Antonio, con verificación en dos pasos.
2. Crear la base en la UE y pasar `esquema.sql`.
3. Poner su identificador en `wrangler.toml` y desplegar.
4. Guardar la clave `CLAVE_EMPRESA` (24 caracteres o más, al azar) como secreto del servidor. No va en el repositorio ni en el chat.
5. Poner la dirección en `SERVIDOR_FIRMA`, dejar solo esa dirección en `connect-src` de `firmar/index.html` y publicar.
6. Antonio escribe la clave en Mi empresa > Firma por enlace.
