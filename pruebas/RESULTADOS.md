# Resultados de las pruebas, versión 56

- Fecha: 30/12/2026 06:27
- Casos: **672 bien, 0 mal**
- Archivos con errores de consola o sin terminar: 0
- Navegador: Chromium con tamaño de móvil. **No se ha probado en un iPhone real.**
- Se repite con `python3 pruebas/correr.py`

## Archivos probados (SHA-256)

- `app/app.js` e6b8e5f52478164efaa940e506f89e660cf1f50ad1e600fbc435f0f00218ad90
- `app/cifra.js` 0243d4d65e0985cd1da86ec4a1480dc631c3642c508eb1b8cc0d71164b028efa
- `app/dictado.js` 27f1f4369ddef98eae5e5dae4a99f5d9a388c99e1e2c1ce5cc2f1c1fdf0cecca
- `app/enlace.js` 06c1f596c6f1830ea0967426cd225b85d5ddcde39808caf522fa7fdfc72fe60c
- `app/firma.js` 75b6f69decdb89028d4eb950401bf20541462c5b4435e0a8572d041fb0a09327
- `app/index.html` e4caf77f06703cbedcec5a85f92e5c902d154bd7ca2408bbdac5cfb91f281309
- `app/inicio.js` 037c85775465424d555df23119b1afa87de80bf6371d87fd12d076e9e54befbb
- `app/medidor.js` 3aa5af1eebc08154848dec53e50bd69298004d3ce94063cdd93ff4e634617c3a
- `app/partes.js` 4dc69d6fc59da395eaa76f24646a87b19025a74b26485c64cf86c0d38e004317
- `app/propias.js` 820c1c87e2b79afd974793216a04ed9afd03ff82776acb95278c893b29403441
- `app/service-worker.js` 6047223179036b443a642a48f0d86c9dd67f627207825dd76c8ba8486f29a8a0
- `app/sistemas.js` e8b8bcb9554f9d1337e63758eb664d7598dd520269955f845c50226dcf133a95
- `app/styles.css` 14c833a1a700a94fa806569b56b111355c3271b0a5953ccf110405f16214fd22
- `app/uso.js` 1e0abb7677d6ff4bd694fa57cbb5544d3a09c7e67187881a99fd3d60cdbd8764
- `firmar/ejemplo.js` 7ba5cbc69bbe4ae8d35ec3c6e87274ba263b813399f8038061015b602814fc53
- `firmar/firmar.css` e927424a9d661e2b00e8fac70c74a83252cc15ac5477823b9db669b2568dab0f
- `firmar/firmar.js` 68caf8d81d50569396887e0c4154379ab7dfb26a7abe929b36eae3ef13ded347
- `firmar/index.html` 702a0ac9b8298e7192cee63b7d169c8efe6fb42bcdb1f170016be8857eb93167
- `index.html` 8c02a3b6cb0059529d48b5140a0c34101d0d0951610ff15fa7bc50a74056716d
- `servidor/firma/LEEME.md` 9b8c2662fea72de82f1908b7a649cb2cff939820bfa0e4dc3571cf857a1f2c81
- `servidor/firma/esquema.sql` 14744fa1f25b8a03a955938d62f88187a9fd4c6de639b7a775c23ed3239365e5
- `servidor/firma/package.json` 36d2c312c70a522f2ec69867201de346844580bb1d2fb182d949a7bd107e0b87
- `servidor/firma/worker.js` 2ff743794da772c49a51bb667e4ef49b3340bcf9b273380be361d6f92f96083f
- `servidor/firma/wrangler.toml` 3ba82b8410661ab2d3e91058fb13f06b2bf83c6add76be625d7db8cdccdc62aa

## v43_puntos_1_a_4.py

67 casos. Errores de consola: []

- BIEN: 1 Mi empresa
- BIEN: 1   y al reintentar guarda
- BIEN: 1 cliente nuevo
- BIEN: 1   y al reintentar entra una vez
- BIEN: 1 presupuesto: sin PDF y sin gastar número
- BIEN: 1   y al reintentar usa un número una vez
- BIEN: 1 duplicar
- BIEN: 1 marcar enviado/aceptado
- BIEN: 1 borrar presupuesto
- BIEN: 1 quitar firma del presupuesto
- BIEN: 1 borrar cliente
- BIEN: 1 borrar parte
- BIEN: 1 sistema
- BIEN: 1 material
- BIEN: 1 firma del presupuesto: sigue abierta y sin firmar
- BIEN: 1   y al reintentar queda firmado
- BIEN: 1 firma del parte
- BIEN: 1 parte sin guardar: avisa y no saca PDF
- BIEN: 1   no deja salir sin preguntar
- BIEN: 1   y al reintentar queda guardado
- BIEN: 1 número de parte no se gasta si no se guardó
- BIEN: 2 cliente borrado con parte abierto: no resucita
- BIEN: 2 cliente borrado midiendo: la medición sigue
- BIEN: 2 cliente borrado con su ficha abierta
- BIEN: 2 mismo presupuesto, guardo como nuevo
- BIEN: 2 mismo presupuesto, cancelo
- BIEN: 2 mismo parte: avisa y carga lo último
- BIEN: 2 guardar sin haber recogido lo otro: no pisa
- BIEN: 2 cambian el presupuesto mientras firma
- BIEN: 2 cambia otra cosa mientras firma: la firma sigue
- BIEN: 2 Mi empresa en las dos: se quedan los dos cambios
- BIEN: 3 cambiar nombre del cliente
- BIEN: 3 cambiar NIF del cliente
- BIEN: 3 cambiar dirección del cliente
- BIEN: 3 cambiar empresa: nombre
- BIEN: 3 cambiar empresa: cif
- BIEN: 3 cambiar empresa: dir
- BIEN: 3 cambiar empresa: tel
- BIEN: 3 cambiar empresa: email
- BIEN: 3 cambiar solo las condiciones no la quita
- BIEN: 3 quitar o cambiar el logo
- BIEN: 3 corregir a rechazado
- BIEN: 3 corregir a borrador
- BIEN: 3 corregir a enviado
- BIEN: 3 abrir y guardar igual no la quita
- BIEN: 3 modificar la obra
- BIEN: 3 número cambiado por otra vía: no sale el PDF firmado
- BIEN: 3 PDF del presupuesto sin la imagen: pregunta
- BIEN: 3 PDF del parte sin la imagen: pregunta
- BIEN: 3 parte: cambio el firmante y digo que no
- BIEN: 3 parte: cambio el firmante y digo que sí
- BIEN: 4 borrador y medidor limpios
- BIEN: 4 copia previa descargada
- BIEN: 4 copia sin fotos: no usa las del móvil y avisa
- BIEN: 4 copia sin una firma: no usa la del móvil
- BIEN: 4 rechaza: importe que no es número Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: IVA de 900 Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: dos clientes con el mismo id Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: precio de material roto Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 avisa y deja decidir: importes que no cuadran Copia: 1 cliente, 1 presupuesto, 1 parte, 2 fotos y firmas.
- BIEN: 4 avisa y deja decidir: unidad desconocida Copia: 1 cliente, 1 presupuesto, 1 parte, 2 fotos y firmas.
- BIEN: 4 avisa y deja decidir: imagen dañada Copia: 1 cliente, 1 presupuesto, 1 parte, 1 foto o firma.
- BIEN: 4 archivo roto
- BIEN: 4 con solo datos de empresa también guarda copia previa
- BIEN: 4 móvil vacío: importa sin copia previa 1
- BIEN: 4 sin espacio al importar: todo sigue como estaba
- BIEN: 4 importar en una ventana: la otra se recarga y no devuelve la medición

## v43_regresion.py

30 casos. Errores de consola: []

- BIEN: 1 numeración
- BIEN: 2 datos dañados
- BIEN: 3 sin espacio
- BIEN: 3 con espacio borra el borrador
- BIEN: 4 copia normal
- BIEN: 4 falta una: no cuenta como completa
- BIEN: 4 faltan todas
- BIEN: y sin _medios
- BIEN: 4 cancelar no guarda
- BIEN: 4 importar parcial no usa la del móvil y avisa
- BIEN: 4 importar buena quita las que sobran
- BIEN: 6 mi copia entra igual
- BIEN: 5 dos ventanas
- BIEN: 4 veneno en los números: rechazada Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 6 copia envenenada: no se ejecuta nada
- BIEN: 6 id manipulado, rechazada
- BIEN: 7 montantes web
- BIEN: 8 firmado: digo que no
- BIEN: 9 tocar no reescribe Este parte ya está firmado. Para firmarlo otra vez, toca «Borrar firma».
- BIEN: 8 el nombre tampoco sin confirmar
- BIEN: 8 firmado: digo que sí
- BIEN: 10 roce en parte La firma es demasiado corta. Firma otra vez.
- BIEN: firma normal en parte
- BIEN: dos trazos valen
- BIEN: fallo al guardar: no queda firmado NO SE HA GUARDADO la firma. Libera espacio en el móvil y que firme otra vez.
- BIEN: 10 roce en presupuesto La firma es demasiado corta. Firma otra vez.
- BIEN: firma normal en presupuesto
- BIEN: 12 atrás cierra la firma
- BIEN: foto nueva entra
- BIEN: PDF del parte sale

## v44_puntos_6_a_10.py

45 casos. Errores de consola: []

- BIEN: 6 «No quitar» pregunta los huecos
- BIEN: 6 se cobran 25 m² y el material sale igual que quitándolos
- BIEN: 6 web y aplicación: mismo material con «no quitar»
- BIEN: 6 web y aplicación iguales en 106 medidas
- BIEN: 7 cuatro paredes de 1 m: 12 sumadas y 12 por separado
- BIEN: 7 placa igual sumada que por separado
- BIEN: 7 lo explica 12 montantes contados en 4 paredes, una a una
- BIEN: 7 en la web también 12 Montantes contados en 4 paredes, una a una: 12 de reparto. Por consumo medio saldrían 8.
- BIEN: 8 renombrar un sistema no pierde montantes ni avisos
- BIEN: 8 renombrar el material tampoco
- BIEN: 8 sistema nuevo sin separación: el editor lo advierte y pregunta
- BIEN: 8 con los datos puestos cuenta y avisa sin mirar el nombre
- BIEN: 8 corrección de la tabla: llega sin tocar precios
- BIEN: 8 llega aunque lo hayas renombrado
- BIEN: 8 cambiado a mano: no se toca
- BIEN: 8 y el editor enseña la diferencia
- BIEN: 8 botón de poner los de la tabla
- BIEN: 8 sistemas ya cargados: reciben sus datos al abrir
- BIEN: 8 sistema de octubre sin fijaciones, con precio
- BIEN: 8 sistema de octubre sin fijaciones, sin precio
- BIEN: 9 faltan precios, digo que no lleva mano de obra: pendiente
- BIEN: 9 faltan precios, confirmo: vale
- BIEN: 9   el mismo precio no se vuelve a preguntar
- BIEN: 9 faltan precios, en blanco: pendiente
- BIEN: 9 solo montaje, precio por debajo del material
- BIEN: 9 solo montaje, en blanco: pendiente
- BIEN: 9 solo montaje, precio bueno: sin preguntas
- BIEN: 9 sin material, en blanco: pendiente
- BIEN: 9 sin material, precio normal: sin preguntas
- BIEN: 9 solo encintado, en blanco: pendiente
- BIEN: 9 línea antigua con el sistema renombrado o borrado: avisa igual
- BIEN: 9 PDF con partida pendiente: no gasta número y la medición sigue
- BIEN: 9 puesta la mano de obra: sale con su número
- BIEN: 9 sistema completo: igual que antes y sin preguntas
- BIEN: 10 borrar cliente dice nombre y qué arrastra ¿Borrar a Ana "la" d'Obra <x>?
- BIEN: 10 no deja bajar el contador
- BIEN: 10 si lo subo por error y no lo he usado, puedo volver
- BIEN: 10 número borrado no se repite
- BIEN: 10 dos ventanas: presupuestos sin repetir
- BIEN: 10 dos ventanas: partes sin repetir
- BIEN: 10 nº de parte repetido a mano: no deja
- BIEN: 10 subirlo a mano sí, y sigue desde ahí 2026-041
- BIEN: 10 nº de parte por debajo de lo usado: no deja El nº de parte 2026-030 ya se ha usado. Se queda el 2026-041.
- BIEN: 10 importar una copia más vieja no repite números
- BIEN: 10 copia con números repetidos: avisa Copia: 1 cliente, 2 presupuestos, 1 parte, 0 fotos y firmas.

## v45_residuales.py

91 casos. Errores de consola: []

- BIEN: 1 medición sin espacio: avisa y se queda en pantalla
- BIEN: 1   no repite la alerta en cada cambio
- BIEN: 1   copiar se lleva las medidas *OBRA*
- BIEN: 1   al salir a Inicio sigue disponible Medición sin terminar y SIN GUARDAR: OBRA
- BIEN: 1   empezar otra avisa de que se pierde La medición «OBRA» NO está guardada. Si sigues, se perderá.
- BIEN: 1   reintentar sin espacio lo dice
- BIEN: 1   reintentar con espacio guarda y quita el aviso
- BIEN: 1 medidor sin espacio: avisa y no pierde nada
- BIEN: 1   y al reintentar se guarda
- BIEN: 1 notas sin espacio: avisa
- BIEN: 1   si después falla otra cosa, la nota no se pierde
- BIEN: 1   y al reintentar se guarda
- BIEN: 1 calendario sin espacio: avisa y sigue escrito
- BIEN: 1 recordar precio sin espacio: avisa
- BIEN: 1 quitar logo
- BIEN: 1 borrar parte
- BIEN: 1 historial de recordatorio
- BIEN: 1 fecha de última copia
- BIEN: 1 quitar firma del parte sin espacio: lo dice y sigue firmado LA FIRMA NO SE HA QUITADO: no se ha podido guardar. El parte sigue firmado y sin cambios
- BIEN: 2 ventana abierta sin datos: no pisa los primeros datos de otra
- BIEN: 2 medición en dos ventanas: pregunta y, si digo que no, no pisa
- BIEN: 2   no vuelve a preguntar en cada cambio
- BIEN: 2   si acepto, sustituye
- BIEN: 2   y la otra también se entera
- BIEN: 2   una ventana no borra la medición de la otra
- BIEN: 2 medidor en dos ventanas: se juntan y no se pierde lo tecleado
- BIEN: 2   a la vez: entra lo nuevo de las dos y sale lo borrado allí
- BIEN: 2 notas tecleadas: la ventana no se recarga
- BIEN: 2   notas cambiadas en las dos: avisa y se guardan las dos
- BIEN: 2 calendario abierto: no se recarga y se pone al día
- BIEN: 2 con texto en un buscador tampoco se recarga
- BIEN: 2   sin nada escrito sí se pone al día
- BIEN: 2 importan en otra ventana mientras mido: avisa, no se pierde y ya no guarda
- BIEN: 2 firman en las dos: el reintento no borra la firma buena
- BIEN: 2 lo mismo en el parte
- BIEN: 3 firma buena: el PDF sale sin preguntas
- BIEN: 3 cambia unidad de una línea: no sale el PDF
- BIEN: 3 cambia desglose con el mismo total: no sale el PDF
- BIEN: 3 cambia ajuste: no sale el PDF
- BIEN: 3 cambia condiciones firmadas: no sale el PDF
- BIEN: 3 cambia quién firmó: no sale el PDF
- BIEN: 3 cambia una cantidad: no sale el PDF
- BIEN: 3 PDF desde la medición: también se comprueba
- BIEN: 3 firmas hechas en la 43 y la 44 siguen valiendo
- BIEN: 3 firma sin huella: pregunta
- BIEN: 3 falta la imagen: pregunta como antes
- BIEN: 3 parte sin nombre: no deja firmar Antes de firmar, escribe el nombre de quien firma.
- BIEN: 3 parte con nombre: firma
- BIEN: 3   y saca el PDF sin preguntas
- BIEN: 3   cambiar el nombre avisa; si digo que no, sigue
- BIEN: 3 parte firmado, cambia cliente: avisa y retira
- BIEN: 3 parte firmado, cambia empresa: avisa y retira
- BIEN: 3 parte firmado, cambia logo: avisa y retira
- BIEN: 3 parte cambiado por otra vía: no sale el PDF
- BIEN: 4 importación normal: entra todo
- BIEN: 4 se cierra tras apuntarla y antes de los datos: al abrir, entra todo
- BIEN: 4 se cierra con los datos puestos y las fotos no: al abrir, entra todo
- BIEN: 4 fallan las fotos: no entra nada
- BIEN: 4 falla el apunte: no entra nada
- BIEN: 4 fallan los datos: no entra nada
- BIEN: 4 si después se guardó otra cosa, manda lo guardado
- BIEN: 4 copia incompleta: entra lo que trae
- BIEN: 4   aviso que se queda y recordatorio encendido ✓ Copia recuperada: 1 cliente, 1 presupuesto, 1 parte, 1 foto o firma.
- BIEN: 4   sigue tras recargar hasta que lo cierro, y el recordatorio no se apaga
- BIEN: 4 rechaza: precio negativo Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: medida negativa Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: total negativo Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: importe disparatado Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: firma sin fecha Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: firma sin nombre Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: foto con medidas a cero Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: cantidad negativa en un parte Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: cliente con id de texto Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: material con descuento 150 Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: sistema con mano de obra negativa Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 rechaza: partida con tarea que no es texto Esta copia tiene fallos y no se puede importar. No se ha cambiado nada.
- BIEN: 4 avisa: estado desconocido puesto, 1 parte, 2 fotos y firmas.
- BIEN: 4 avisa: fecha imposible uesto, 1 parte, 2 fotos y firmas.
- BIEN: 4 avisa: firma del futuro tiguas que no se pueden comprobar: parte 2026-001
- BIEN: 4 avisa: firmado sin aceptar guas que no se pueden comprobar: parte 2026-001
- BIEN: 4 avisa: firma que no coincide F sin quitarlas: presupuesto nº 1
- BIEN: 4 avisa: firma sin huella fotos y firmas.
- BIEN: 4 avisa: partidas con id repetido e tienes ahora: 1 cliente, 1 presupuesto, 1 parte, 2 fotos y firmas.
- BIEN: 4 avisa: fotos con id repetido fotos y firmas.
- BIEN: 4 avisa: parte firmado sin nombre te, 2 fotos y firmas.
- BIEN: 4 avisa: IVA 4 , 1 presupuesto, 1 parte, 2 fotos y firmas.
- BIEN: 4 avisa: ajustes fuera de rango esto, 1 parte, 2 fotos y firmas.
- BIEN: 4 avisa: logo dañado : 1 cliente, 1 presupuesto, 1 parte, 2 fotos y firmas.
- BIEN: 4 avisa: fecha de copia del futuro ente, 1 presupuesto, 1 parte, 2 fotos y firmas.
- BIEN: 4 avisa: imagen que no es una imagen rte, 2 fotos y firmas.
- BIEN: 4 avisa: nada en una copia normal Copia: 1 cliente, 1 presupuesto, 1 parte, 2 fotos y firmas.

## v46_sobrante_y_residuales.py

50 casos. Errores de consola: []

- BIEN: 1 ejemplo: falta por geometría 18,74 €
- BIEN: 1 ejemplo: sobrante 82,68 € con margen y 68,90 € de coste, solo información
- BIEN: 1 en pantalla, separados
- BIEN: 1 un solo botón de sumar, y es el de la geometría
- BIEN: 1 la lista de compra sigue en envases enteros
- BIEN: 1 al sumar, solo entra la geometría
- BIEN: 1 marcar todo no cambia el precio solo; quedan 82,68 € por sumar
- BIEN: 1 todo marcado: 101,42 €
- BIEN: 1 al desmarcar avisa de que lleva 82,68 € de más ⚠ Revisa: el precio lleva 82,68 € de más. Le sumaste 101,42 € y con las partidas de ahora tocan 18,74
- BIEN: 1 y al quitarlo vuelve justo a 48,52 48.52
- BIEN: 1 todo marcado de una vez: botón de 101,42 €
- BIEN: 1 marcar solo la pasta: 35,36 € y el resto me lo llevo
- BIEN: 1 partida que ya sumó 99,34 en la 45: avisa de los 80,60 €
- BIEN: 1 añado otra partida que comparte envases: no toca el precio y avisa
- BIEN: 1 con dos partidas: suma = geometría + un solo sobrante
- BIEN: 1 al poner al día, nada pendiente
- BIEN: 1 puestas al día: suma = geometría + un solo sobrante
- BIEN: 1 quito la segunda: avisa otra vez
- BIEN: 1 y vuelve a 101,42 € y 52,05 €/m²
- BIEN: 1 encintado: también lleva su parte de cinta y pasta
- BIEN: 1 con encintado: suma = geometría + un solo sobrante
- BIEN: 1   y sin restos
- BIEN: 1 con una partida pendiente de mano de obra: suma = geometría + un solo sobrante
- BIEN: 1   la pendiente no se queda parte de nada
- BIEN: 1   si solo queda la pendiente, dice que espera precio
- BIEN: 1 con cantoneras: suma = geometría + un solo sobrante
- BIEN: 1   la cantonera lleva lo que sobra de su barra
- BIEN: 1 sin material: ni falta ni sobrante
- BIEN: 1 cambio la medida con el mismo precio: recuerda lo sumado y el precio de partida
- BIEN: 1 lo marcado se guarda con el presupuesto y el PDF sale sin preguntas
- BIEN: 1 al reabrirlo sigue igual
- BIEN: 1 el cliente no ve nada de esto
- BIEN: 1 antes del PDF avisa solo de los 18,74 €
- BIEN: 2 fallan las fotos y se vuelve atrás: la ventana sigue pudiendo guardar
- BIEN: 2 se cierra tras las fotos y antes de limpiar: al abrir no reaparece lo viejo
- BIEN: 2 pendiente: lo dice y no afirma que siguen los datos de antes
- BIEN: 2   y al recargar la termina
- BIEN: 3 borrador ajeno solo con nombre: pregunta y no lo pisa
- BIEN: 3 borrador que no se puede leer: pregunta y no lo pisa
- BIEN: 3   tampoco si ya estaba al abrir
- BIEN: 3 borrador vacío: limpia el mío y no el de otra ventana
- BIEN: 3   al descartar no reaparece una versión anterior
- BIEN: 3 medidor sin nada empezado: toma unidad y tramos de la otra y lo dice
- BIEN: 3 medidor con algo tecleado: se queda lo mío y avisa de lo de allí
- BIEN: 3   al guardar encima, avisa antes
- BIEN: 3 quitar firma sin poder guardar: sigue firmado y no se cambia el parte
- BIEN: 3   y con espacio se quita del todo
- BIEN: 3 datos dañados: primero se apartan y después se quita el original
- BIEN: 3 si no caben, van al otro almacén y se puede seguir
- BIEN: 3 si no se pueden apartar: siguen en su sitio y no se escribe encima

## v47_misma_compra_y_medidor.py

19 casos. Errores de consola: []

- BIEN: 1 sin material de más: 18,74 / 82,68 / 68,90 y todo marcado 101,42
- BIEN: 1 con 0 % de más, el sobrante sale de la lista que se ve
- BIEN: 1 con 5 % de más, el sobrante sale de la lista que se ve
- BIEN: 1 con 10 % de más, el sobrante sale de la lista que se ve
- BIEN: 1 y la pantalla dice que lleva el extra Sobrante que te llevas: 132,64 €
- BIEN: 1 todo marcado con 10 %: geometría más ese sobrante
- BIEN: 1 si luego quito el extra, avisa de lo que va de más y vuelve a 101,42
- BIEN: 1 con 25 % de más, el sobrante sale de la lista que se ve
- BIEN: 1 dos partidas con extra: cada envase se cobra una vez
- BIEN: 2 llega con el medidor cerrado: lo enseña al abrirlo
- BIEN: 2   y solo una vez
- BIEN: 2 si se guarda sin abrirlo, avisa antes de escribir encima
- BIEN: 2 sin nada empezado: lo toma y también lo dice
- BIEN: 2 con la ventana tapada: lo enseña al volver
- BIEN: 2 una medida nueva también se dice
- BIEN: 3 apunte de la 45 que falla: conserva la marca que había al abrir
- BIEN: 3   y dice que no ha entrado
- BIEN: 3 si no había marca, sigue sin haberla
- BIEN: 3 si la 45 ya había puesto los datos: vuelve a los de antes y se puede guardar

## v48_compra_unidad_y_extra.py

40 casos. Errores de consola: []

- BIEN: 1 ejemplo con 0 %: geometría 18,74, sobrante 82.68 y coste 68.9
- BIEN: 1   lana genérica: 24 m² en la lista, en el texto para el almacén y en la compra
- BIEN: 1   el sobrante sale de las cantidades que se ven
- BIEN: 1   sobran 0.54 m² de lana, con ese texto
- BIEN: 1   todo marcado: 101.42 €
- BIEN: 1   y el coste de materiales es el de esa misma compra
- BIEN: 1 ejemplo con 10 %: geometría 18,74, sobrante 132.64 y coste 110.53
- BIEN: 1   lana genérica: 26 m² en la lista, en el texto para el almacén y en la compra
- BIEN: 1   el sobrante sale de las cantidades que se ven
- BIEN: 1   sobran 2.54 m² de lana, con ese texto
- BIEN: 1   todo marcado: 151.38 €
- BIEN: 1   y el coste de materiales es el de esa misma compra
- BIEN: 1 «Montante 45» sin formato con 0 %: 50 ml en lista, texto, compra y sobrante
- BIEN: 1 «Montante 45» sin formato con 10 %: 55 ml en lista, texto, compra y sobrante
- BIEN: 1 antes del PDF, stock sin marcar no avisa
- BIEN: 1 antes del PDF, marcado sin aplicar sí avisa
- BIEN: 2 lana medida en m² y cambiada a ud a 28,89 €: queda sin precio, no a 28,89 el m²
- BIEN: 2   y lo dice en pantalla margen 8,34 €Tornillo PM 3,5x25Compras 1 caja de 1000 ud y sobran 319,66 ud. Coste 3,52 €, con margen 4,22 €
- BIEN: 2   marcada para cobrar entera no suma un importe falso
- BIEN: 2   si ya estaba sumado, no pide quitarlo por falta de precio
- BIEN: 2 en el editor no deja cambiar la unidad y sugiere crear otro
- BIEN: 2   también si solo lo usa un presupuesto guardado
- BIEN: 2   el precio sí se cambia
- BIEN: 2   y un material sin usar cambia de unidad
- BIEN: 3 el extra va a la obra y al borrador, no al ajuste general
- BIEN: 3   al recuperar la medición sigue el 10 %
- BIEN: 3 se guarda en el presupuesto
- BIEN: 3 al reabrirlo con otro ajuste general, lista y sobrante siguen con su 10 %
- BIEN: 3 una obra nueva propone el ajuste general
- BIEN: 3 presupuesto viejo sin extra: abre con el general y no se toca
- BIEN: 3   y lo guarda cuando se guardan cambios 5
- BIEN: 3 firmado: cambiar solo el extra no quita la firma ni avisa
- BIEN: 3   si se aplica la diferencia, avisa y la firma se retira
- BIEN: 3 firmado viejo sin extra: cambiar solo el extra no quita la firma ni avisa
- BIEN: 3   si se aplica la diferencia, avisa y la firma se retira
- BIEN: 3 entre ventanas: el extra llega y cuenta como cambio
- BIEN: 3   y no se guarda encima de lo que cambió la otra
- BIEN: 3 al importar solo entra un extra entre 0 y 100
- BIEN: 3 el ajuste general se cambia en Mi empresa
- BIEN: 3   y no admite más de 100

## v49_enviar_el_pdf.py

11 casos. Errores de consola: []

- BIEN: 1 enviado: «Enviar el PDF» arriba, junto a la firma, y una sola vez
- BIEN: 1   al tocarlo abre el menú de compartir con el PDF y no pregunta nada
- BIEN: 1 borrador sin firma: sigue teniendo un botón para el PDF
- BIEN: 1 rechazado sin firma: sigue teniendo un botón para el PDF
- BIEN: 1 aceptado sin firma: sigue teniendo un botón para el PDF
- BIEN: 2 firmado de verdad: «Enviar el PDF firmado» es el primer botón, y una sola vez
- BIEN: 2   se comparte y la firma sigue
- BIEN: 3 lo guardo en Archivos y digo que no lo he enviado: sigue en borrador, con «PDF y enviar»
- BIEN: 3 digo que sí: pasa a enviado
- BIEN: 3 si cierro el menú sin compartir, ni pregunta ni cambia
- BIEN: 3 desde la medición, el botón PDF también pregunta

## v50_aceptar_por_mensaje.py

11 casos. Errores de consola: []

- BIEN: 1 borrador: el mensaje dice cómo aceptar, con número e importe Si estás de acuerdo, respóndeme: Acepto el presupuesto nº 1 por 242,00 €. Si quieres al
- BIEN: 1 enviado: el mensaje dice cómo aceptar, con número e importe Si estás de acuerdo, respóndeme: Acepto el presupuesto nº 1 por 242,00 €. Si quieres alg
- BIEN: 1 aceptado: el mensaje es el de siempre Adjunto envío presupuesto.
- BIEN: 2 borrador: el PDF pide responder y no lleva raya para firmar
- BIEN: 2 enviado: el PDF pide responder y no lleva raya para firmar
- BIEN: 2 ya aceptado: no vuelve a pedir que acepte
- BIEN: 2 firmado en PresuPro: sale igual que antes, con nombre y fecha
- BIEN: 2   y su mensaje también Adjunto envío presupuesto.
- BIEN: 3 el botón dice «Lo ha confirmado por mensaje»
- BIEN: 3   queda aceptado y en el historial, con la fecha
- BIEN: 3 los demás botones de aceptado apuntan lo de siempre El cliente lo acepta

## v51_firma_por_enlace.py

92 casos. Errores de consola: []

- BIEN: A sin activar: no sale «Enviar para firmar» y no se crea nada
- BIEN: A aparcada: en Mi empresa no se ve nada de la firma por enlace
- BIEN: A ejemplo: se firma entero, sin mandar nada fuera
- BIEN: A un enlace real con el servicio apagado: mensaje claro
- BIEN: B crea el enlace: código largo detrás de # y sin número ni nombre http://localhost:8951/firmar/#w37isG5UUXG2fcj40SX5egpjCqzzhsFaBoPvfGZRSVQ
- BIEN: B el servidor no guarda el código ni nada legible
- BIEN: B caduca en 14 días
- BIEN: B mensaje escrito: empresa, número, total y sin registrarse BCN PRUEBA: presupuesto nº 1, total 242,00 €. Ábrelo para verlo y firmarlo; no necesitas r
- BIEN: B el cliente ve empresa, número, total y fecha, sin registro BCN PRUEBA
- BIEN: B el detalle se despliega ahí mismo
- BIEN: B sin nombre no envía Escribe tu nombre y apellidos.
- BIEN: B sin firma no envía Falta tu firma en el recuadro.
- BIEN: B un toque suelto no cuenta como firma
- BIEN: B un roce corto tampoco La firma es demasiado corta. Bórrala y firma otra vez.
- BIEN: B «Borrar firma» la quita y vuelve la pista
- BIEN: B «Deshacer último trazo» quita solo el último
- BIEN: B sin marcar «Acepto» no envía Marca la casilla para aceptar el presupuesto.
- BIEN: B nada de eso ha llegado al servidor
- BIEN: B la casilla dice número e importe Acepto el presupuesto nº 1 por 242,00 €, IVA incluido
- BIEN: B firma: gracias, con número, total, nombre y hora Gracias, presupuesto firmado
- BIEN: B enlace válido: firma una vez
- BIEN: B el cliente guarda su copia en PDF
- BIEN: C a la empresa le llega: aceptado, firmado por enlace, nombre, hora, total y huella
- BIEN: C la hora es la del servidor
- BIEN: C es la misma huella que vio el cliente
- BIEN: C avisa una vez
- BIEN: C la copia final de la empresa lleva la firma, el nombre y la huella
- BIEN: C y se descarga
- BIEN: C no hay ningún botón para editar la firma
- BIEN: D el mismo enlace, otra vez: ya firmado y sin recuadro Este presupuesto ya está firmado
- BIEN: D un segundo envío forzado no cambia nada
- BIEN: D recoger otra vez no duplica nada
- BIEN: E enlace reenviado y firmado desde dos móviles: vale el primero y el segundo lo sabe Este presupuesto ya está firmado
- BIEN: E caduca mientras lo tenía abierto: no firma Este enlace ha caducado
- BIEN: E caducado al abrir: mensaje claro y sin datos Este enlace ha caducado
- BIEN: E la empresa ve que caducó y sigue sin aceptar
- BIEN: E a los 7 días de caducar se ha borrado del servidor Este enlace no existe o ya se ha borrado
- BIEN: E anular borra el contenido en el servidor
- BIEN: E anulado con la página abierta: no firma y lo dice Este enlace ya no vale
- BIEN: E y se puede crear otro
- BIEN: E el nuevo es distinto
- BIEN: F modificar con el enlace abierto: avisa antes de guardar
- BIEN: F el enlace viejo no firma el papel nuevo Este enlace ya no vale
- BIEN: F queda en el historial Enlace para firmar creado, vale hasta el 04/02/2027 06:41 | Modificado después de enviarlo: hay que reenviarlo y pedir la conf
- BIEN: F firmó justo antes de cambiarlo: no queda aceptado y se dice
- BIEN: F si cambia el cliente, el enlace se anula
- BIEN: F si cambia la empresa, el enlace se anula
- BIEN: F si cambia las condiciones, el enlace se anula
- BIEN: F cambiar solo el extra no anula el enlace ni avisa
- BIEN: F sin conexión, la anulación queda pendiente y sale al volver 1
- BIEN: G no lo acepta: respuesta enviada y sin firmar Respuesta enviada
- BIEN: G llega con el comentario, al historial y sin marcarlo aceptado
- BIEN: G el enlace ya no firma
- BIEN: G y se puede mandar otro
- BIEN: G el comentario es opcional
- BIEN: H firmado: cambiar solo el extra no invalida ni avisa
- BIEN: H firmado y modificado: avisa, y si digo que no, no cambia nada
- BIEN: H si confirmo: ni firmado ni aceptado, y el historial dice que hay que pedirla otra vez
- BIEN: H y el enlace viejo ya no enseña nada
- BIEN: H duplicar un firmado no arrastra firma ni enlace
- BIEN: H anular la aceptación: vuelve a borrador, con historial y listo para otro enlace
- BIEN: H borrar el presupuesto borra lo del servidor
- BIEN: H recogida, a los 30 días se borra del servidor
- BIEN: H   y en PresuPro sigue firmado
- BIEN: I sin conexión: lo dice, la firma sigue y no da las gracias No se ha podido confirmar el envío. Tu firma sigue aquí: comprueba la conexión y pulsa otr
- BIEN: I al volver la conexión, firma con otro toque
- BIEN: I llega pero se pierde la contestación: repetir no la duplica y acaba bien No se ha podido confirmar el envío. Tu firma sigue aquí: comprueba la conex
- BIEN: I una firma de otro papel no se da por buena
- BIEN: I una firma sin nombre no se da por buena
- BIEN: I una firma sin imagen no se da por buena
- BIEN: I un código inventado no enseña nada
- BIEN: I sin código: mensaje claro
- BIEN: I sin la clave buena no se crea ningún enlace
- BIEN: J a 320 px: el recuadro es ancho y no tapa los botones
- BIEN: J   al firmar la página no se mueve
- BIEN: J   y se firma
- BIEN: J a 375 px: el recuadro es ancho y no tapa los botones
- BIEN: J   al firmar la página no se mueve
- BIEN: J   y se firma
- BIEN: J a 1280 px: el recuadro es ancho y no tapa los botones
- BIEN: J   al firmar la página no se mueve
- BIEN: J   y se firma
- BIEN: K aceptado sin firma y modificado: avisa, y si digo que no, no cambia
- BIEN: K   si confirmo, vuelve a borrador y hay que pedirlo otra vez
- BIEN: K   cambiar solo el extra no avisa ni cambia el estado
- BIEN: K enviado sin firma y modificado: avisa, y si digo que no, no cambia
- BIEN: K   si confirmo, vuelve a borrador y hay que pedirlo otra vez
- BIEN: K   cambiar solo el extra no avisa ni cambia el estado
- BIEN: K un borrador se cambia como siempre
- BIEN: L copia con enlace: el bueno entra y el mal formado se quita
- BIEN: L la clave de firma no va en los datos que se exportan
- BIEN: L tras cerrar y abrir, el enlace sigue

## v52_condiciones_del_enlace.py

60 casos. Errores de consola: []

- BIEN: 1 crear enlaces: 5 por minuto y luego se corta
- BIEN: 1 probar claves al azar también se corta
- BIEN: 1 ver: 40 por minuto, más que crear
- BIEN: 1 firmar: 10 por minuto
- BIEN: 1 con la clave filtrada, como mucho 50 enlaces nuevos al día
- BIEN: 1 una operación inventada no hace nada
- BIEN: 2 el servidor no escribe registros y los de Cloudflare van apagados
- BIEN: 2 el servidor solo exporta funciones: con otra cosa Cloudflare no lo arranca
- BIEN: 2 la página solo puede conectar con la dirección del servidor; hoy, con ninguna
- BIEN: 1 el cliente ve «demasiados intentos», no que el enlace no existe Demasiados intentos seguidos
- BIEN: 1   y al volver a probar, se abre
- BIEN: 1 la empresa ve que hay demasiados seguidos
- BIEN: 1 clave de 9 caracteres: no vale
- BIEN: 1 clave de 52 caracteres: no vale
- BIEN: 1 clave de 32 caracteres: vale
- BIEN: 1 «Crear una clave nueva»: 43 caracteres al azar, guardada y copiada
- BIEN: 1 al cambiar la clave, el enlace ya enviado se firma y se recoge igual
- BIEN: 5 al recoger la firma, recuerda exportar copia
- BIEN: 6 en modo prueba, un presupuesto normal no puede mandar enlace
- BIEN: 6 crea uno de prueba con número aparte y sin tocar los demás
- BIEN: 6 y hace el viaje entero: enlace, firma y recogida BCN PRUEBA
- BIEN: 6 no cuenta en el resumen
- BIEN: 6 duplicarlo da uno normal, que no puede mandar enlace
- BIEN: 3 aviso de privacidad completo, antes de firmar
- BIEN: 3   y va por encima del botón de firmar
- BIEN: 3 queda guardado qué texto leyó borrador-2026-12-27
- BIEN: 3 sin teléfono ni correo de la empresa no se crea el enlace
- BIEN: 4 enviado sin firma, cambian los datos del cliente: avisa y, si digo que no, nada cambia
- BIEN: 4   si confirmo, vuelve a borrador y queda en el historial
- BIEN: 4 enviado sin firma, cambian los datos de tu empresa: avisa y, si digo que no, nada cambia
- BIEN: 4   si confirmo, vuelve a borrador y queda en el historial
- BIEN: 4 enviado sin firma, cambian las condiciones: avisa y, si digo que no, nada cambia
- BIEN: 4   si confirmo, vuelve a borrador y queda en el historial
- BIEN: 4 enviado, cambia el logo: igual
- BIEN: 4 aceptado sin firma, cambian los datos del cliente: avisa y, si digo que no, nada cambia
- BIEN: 4   si confirmo, vuelve a borrador y queda en el historial
- BIEN: 4 aceptado sin firma, cambian los datos de tu empresa: avisa y, si digo que no, nada cambia
- BIEN: 4   si confirmo, vuelve a borrador y queda en el historial
- BIEN: 4 aceptado sin firma, cambian las condiciones: avisa y, si digo que no, nada cambia
- BIEN: 4   si confirmo, vuelve a borrador y queda en el historial
- BIEN: 4 aceptado, cambia el logo: igual
- BIEN: 4 borrador: no avisa ni cambia de estado
- BIEN: 4 rechazado: no avisa ni cambia de estado
- BIEN: 4 cambiar algo que el cliente no lee no avisa
- BIEN: 4 cambian las condiciones: lo firmado sigue firmado con las suyas y lo enviado vuelve a borrador
- BIEN: 4 cambia la empresa: un solo aviso para los dos
- BIEN: 4 aceptado por mensaje desde borrador: guarda fecha y hora, total y huella
- BIEN: 4 aceptado por mensaje desde enviado: guarda fecha y hora, total y huella
- BIEN: 4 aceptado por mensaje desde sin: guarda fecha y hora, total y huella
- BIEN: 4 cambiar solo el extra no la invalida
- BIEN: 4 cambiar el precio la quita
- BIEN: 4 si digo que no, no se marca
- BIEN: 4 sin mano de obra no se da por aceptado
- BIEN: 4 el PDF lleva número e importe total en la frase
- BIEN: 4 al importar, la buena entra y la mal formada se quita
- BIEN: 4 duplicar no arrastra la aceptación
- BIEN: 5 copia sin enlaces abiertos: sin aviso nuevo
- BIEN: 5 con un enlace abierto: avisa de que la copia es como una llave y se puede parar
- BIEN: 5 la copia lleva el enlace y no la clave de la empresa
- BIEN: 5 y en Mi empresa se ve el aviso junto a Exportar

## v53_confirmar_por_mensaje.py

52 casos. Errores de consola: []

- BIEN: 1 el mensaje que acompaña al PDF es el tuyo, con número e importe Si estás de acuerdo, respóndeme: Acepto el presupuesto nº 1 por 242,00 €. Si quieres
- BIEN: 1 queda enviado
- BIEN: 1 el PDF lleva la misma frase  30 días desde su fecha. Los trabajos no incluidos expresamente se presupuestarán aparte. Firma empresa Si estás de acue
- BIEN: 1 el PDF no invita a pintar: sin raya para el cliente
- BIEN: 2 confirmar desde enviado: fecha y hora, total y huella
- BIEN: 2 el PDF de uno confirmado lo dice, y no pide firma
- BIEN: 2 al cerrar y abrir, sigue confirmado
- BIEN: 2 confirmar desde borrador
- BIEN: 2 confirmar desde sin estado
- BIEN: 2 si digo que no, no se marca
- BIEN: 5 duplicar un confirmado no arrastra la confirmación
- BIEN: 3 confirmado y cambia el precio: avisa antes de guardar
- BIEN: 3   si cancelo, no se guarda nada
- BIEN: 3   si acepto: ya no está confirmado, y el historial pide confirmación otra vez
- BIEN: 3 confirmado y cambia la cantidad: avisa antes de guardar
- BIEN: 3   si cancelo, no se guarda nada
- BIEN: 3   si acepto: ya no está confirmado, y el historial pide confirmación otra vez
- BIEN: 3 confirmado y cambia las partidas: avisa antes de guardar
- BIEN: 3   si cancelo, no se guarda nada
- BIEN: 3   si acepto: ya no está confirmado, y el historial pide confirmación otra vez
- BIEN: 3 confirmado y cambia el total: avisa antes de guardar
- BIEN: 3   si cancelo, no se guarda nada
- BIEN: 3   si acepto: ya no está confirmado, y el historial pide confirmación otra vez
- BIEN: 3 confirmado y cambia los datos del cliente: avisa antes de guardar
- BIEN: 3   si cancelo, no se guarda nada
- BIEN: 3   si acepto: ya no está confirmado, y el historial pide confirmación otra vez
- BIEN: 3 confirmado y cambia los datos de tu empresa: avisa antes de guardar
- BIEN: 3   si cancelo, no se guarda nada
- BIEN: 3   si acepto: ya no está confirmado, y el historial pide confirmación otra vez
- BIEN: 3 confirmado y cambia el logo: avisa antes de guardar
- BIEN: 3   si cancelo, no se guarda nada
- BIEN: 3   si acepto: ya no está confirmado, y el historial pide confirmación otra vez
- BIEN: 3 confirmado y cambia las condiciones: avisa antes de guardar
- BIEN: 3   si cancelo, no se guarda nada
- BIEN: 3   si acepto: ya no está confirmado, y el historial pide confirmación otra vez
- BIEN: 4 cambiar solo el extra de material no avisa ni invalida
- BIEN: 6 enviado y modificado: avisa de que el cliente recibió otra versión con el mismo número
- BIEN: 6 en la ficha se ve que hay que reenviarlo Nº 1 · 26/12/2026
- BIEN: 6 no deja marcarlo confirmado
- BIEN: 6 tampoco por «¿Te has equivocado de estado?»
- BIEN: 6 ni cerrando y abriendo
- BIEN: 6 si lo guardo en Archivos y digo que no lo he enviado, sigue pendiente
- BIEN: 6 al reenviarlo, el mensaje lleva el total nuevo Si estás de acuerdo, respóndeme: Acepto el presupuesto nº 1 por 363,00 €. Si quieres algún cambio, dí
- BIEN: 6 y entonces sí se puede confirmar, con el total nuevo
- BIEN: 6 confirmado y modificado: tampoco hasta reenviarlo
- BIEN: 6 vale también «Ya lo he enviado»
- BIEN: 6 un borrador que no se ha enviado se cambia sin avisos
- BIEN: 7 la firma con el cliente delante sigue igual y vale para la versión que firma
- BIEN: 7 no se llama certificado ni promete valor legal
- BIEN: 8 la firma por enlace no se ve en ningún sitio
- BIEN: 8   ni en el presupuesto
- BIEN: 9 la copia conserva el aviso de reenviar y descarta valores raros

## v54_whatsapp.py

17 casos. Errores de consola: []

- BIEN: borrador: sale el boton y abre WhatsApp sin numero, una vez
- BIEN: borrador: el mensaje pide la frase con numero y total https://wa.me/?text=Hola, te escribo por el presupuesto nº 1 de PISO.
- BIEN: borrador: no cambia el estado ni guarda nada
- BIEN: borrador: cabe a lo ancho
- BIEN: enviado: sale el boton y abre WhatsApp sin numero, una vez
- BIEN: enviado: el mensaje pide la frase con numero y total https://wa.me/?text=Hola, te escribo por el presupuesto nº 1 de PISO.
- BIEN: enviado: no cambia el estado ni guarda nada
- BIEN: enviado: cabe a lo ancho
- BIEN: sin: sale el boton y abre WhatsApp sin numero, una vez
- BIEN: sin: el mensaje pide la frase con numero y total https://wa.me/?text=Hola, te escribo por el presupuesto nº 1 de PISO.
- BIEN: sin: no cambia el estado ni guarda nada
- BIEN: sin: cabe a lo ancho
- BIEN: aceptado: no sale el boton
- BIEN: rechazado: no sale el boton
- BIEN: falta mano de obra: avisa y no abre WhatsApp
- BIEN: nombres con signos llegan enteros https://wa.me/?text=Hola%2C%20te%20escribo%20por%20el%20presupuesto%20n%C2%BA%201%20de%20BA%C3%91O%20%26%20COCINA%20
- BIEN: el PDF sale como antes 1

## v55_partidas_propias.py

24 casos. Errores de consola: []

- BIEN: se guardan en el movil con unidad y precio
- BIEN: el resto de los datos no cambia
- BIEN: calcula el importe a la vista
- BIEN: entran como extras con su unidad
- BIEN: suman en el total
- BIEN: no piden materiales
- BIEN: cambiar el precio en una obra no cambia el guardado
- BIEN: al corregir la linea conserva ml
- BIEN: salen en el PDF
- BIEN: siguen al reabrir
- BIEN: se edita
- BIEN: se quita con confirmacion
- BIEN: cabe a lo ancho
- BIEN: atras cierra la hoja y sigue en la obra
- BIEN: sin nombre no guarda
- BIEN: precio 0 no guarda
- BIEN: un nombre con codigo sale como texto
- BIEN: no deja repetir
- BIEN: sin espacio avisa y no la da por guardada
- BIEN: copia vieja, sin partidas, vale igual
- BIEN: copia con partidas las trae
- BIEN: las que no valen se quedan fuera con aviso
- BIEN: un texto en su lugar no rompe nada
- BIEN: exportar las lleva

## v56_dictado.py

63 casos. Errores de consola: []

- BIEN: entiende: tabique diez por dos cincuenta, puerta cero setenta por dos veinte
- BIEN: entiende: Tabique 10 por 2,50 puerta 0,70 por 2,20.
- BIEN: entiende: tabique 10 × 2.50 puerta 0.70 × 2.20
- BIEN: entiende: Tabique 10x2,50, puerta 070 por 2:20
- BIEN: entiende: tabique 10 por 2 50 puerta 0 70 por 2'20
- BIEN: entiende: tabique de diez metros por dos metros cincuenta con una puerta de setenta centímetros por dos metros veinte centímetros
- BIEN: entiende: tabique de 10 de largo por 2,50 de alto
- BIEN: entiende: tabique 2,50 de alto por 10 de largo
- BIEN: entiende: tabique 2,50 de alto por 10
- BIEN: entiende: tabique alto 2,50 por largo 10
- BIEN: entiende: tabique 10 por 2,50 con 2 puertas de 0,70 por 2,20 y una ventana de uno veinte por uno
- BIEN: entiende: tabique diez por dos cincuenta dos puertas de cero ochenta por dos
- BIEN: entiende: dos tabiques de cuatro por dos sesenta
- BIEN: entiende: salón trasdosado tres más dos más uno cincuenta por dos y medio
- BIEN: entiende: habitación 2 tabique treinta y dos cincuenta por dos treinta y cinco
- BIEN: entiende: pared dos cero cinco por dos coma cinco
- BIEN: entiende: techo cinco por cuatro veinte
- BIEN: entiende: cantonera doce cincuenta
- BIEN: entiende: tabique 10 por 2,50, 4 por 2,50
- BIEN: entiende: baño tabique 3 por 2,50 cocina tabique 4 por 2,50 puerta 0,80 por 2,10
- BIEN: no adivina: puerta 0,70 por 2,20 no
- BIEN: entiende: tabique doscientos cincuenta centímetros por ciento veinte centímetros
- BIEN: no adivina: tabique diez por dos cinco
- BIEN: no adivina: tabique cero siete por dos
- BIEN: no adivina: tabique diez
- BIEN: no adivina: diez por dos cincuenta
- BIEN: no adivina: tabique 10 por 250
- BIEN: no adivina: tabique 1050 por 2,50
- BIEN: no adivina: tabique 10 por 2,50 puerta 70 por 220
- BIEN: no adivina: puerta 0,70 por 2,20
- BIEN: no adivina: tabique 2 por 2 puerta 0,70 por 2,20
- BIEN: no adivina: tabique 1 por 2,50 puerta 0,80 por 2,20 puerta 0,80 por 2,20
- BIEN: no adivina: tabique 10 por 2,50 doble
- BIEN: no adivina: tabique 10 por 0
- BIEN: no adivina: tabique 10 por 2,50 por 3
- BIEN: no adivina: techo 5 por 4 puerta 0,70 por 2
- BIEN: no adivina: tabique 4 por 2 trasdosado 3 por 2
- BIEN: no adivina: cantonera 4 por 2
- BIEN: no adivina: hola qué tal
- BIEN: no adivina: tabique
- BIEN: no adivina: tabique 10 por 2, 50
- BIEN: no adivina: tabique 1.200 por 2
- BIEN: no adivina: tabique menos diez por
- BIEN: no adivina: 10 25 tabiques
- BIEN: no adivina: por por por
- BIEN: no adivina: más
- BIEN: no adivina: , , .
- BIEN: 30.000 frases al azar: ni se cuelga ni saca medidas imposibles
- BIEN: sin texto no deja apuntar
- BIEN: ensena la propuesta He entendido
- BIEN: no guarda nada hasta confirmar
- BIEN: cancelar no apunta
- BIEN: lo dudoso avisa y no deja
- BIEN: si el texto cambia al tocar, lo ensena otra vez antes
- BIEN: al confirmar se apunta con su hueco
- BIEN: los presupuestos y clientes no cambian
- BIEN: cabe a lo ancho
- BIEN: techo y cantonera van a su pestana y lo dice
- BIEN: sigue al reabrir
- BIEN: dictada o escrita da la misma medicion para calcular
- BIEN: con tramos a medias no se abre
- BIEN: codigo en la estancia sale como texto
- BIEN: atras cierra la hoja y sigue en el medidor

## Fallo conocido de una prueba, no de la aplicación

- v51, «B enlace válido: firma una vez»: sale MAL alrededor de 1 de cada 9 veces. La prueba busca «Ana» en la firma cifrada, que es texto al azar, y a veces esas letras salen por casualidad.
