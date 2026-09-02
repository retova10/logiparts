# LogiParts Trucks & Buses — sitio web

Catálogo web estático de repuestos. Los clientes buscan una referencia, ven las
características de la pieza y cotizan por WhatsApp o correo con un clic.
No necesita servidor, base de datos ni pagos mensuales de software.


## CÓMO SUBIR UN PRODUCTO NUEVO  (esto es lo que usarás a diario)

1. Abre `admin.html` en el navegador (doble clic al archivo, o entra a
   tusitio.com/admin.html si ya está publicado).
2. Arrastra la foto del repuesto al recuadro. Se optimiza sola: la deja en
   1400 px y unos pocos KB, aunque venga de la cámara del celular.
   También puedes pegarla con Ctrl+V / Cmd+V.
3. Llena el nombre, la marca, la referencia y la categoría.
   En "Características" y "Aplica a", escribe UNA POR LÍNEA.
4. Pulsa "Agregar a la lista".
5. Repite con todos los productos que quieras. Puedes cerrar el navegador:
   el trabajo queda guardado y aparece igual cuando vuelvas a abrir.
6. Cuando termines, pulsa "Publicar cambios" → "Descargar todo".
   Te descarga:
     - productos.js  → va en la carpeta principal, junto a index.html
     - las fotos .jpg → van dentro de la carpeta assets/
7. Sube esos archivos al repositorio de GitHub (ver "PUBLICAR" abajo).
   Netlify detecta el cambio y actualiza la web sola en ~1 minuto.

Desde el mismo panel también puedes editar, reordenar (▲▼) o eliminar (✕)
cualquier producto, y cambiar el número de WhatsApp o el correo en
"Opciones avanzadas".

IMPORTANTE: `admin.html` es de uso interno. No pongas su enlace en la web
pública ni lo compartas. No tiene contraseña — quien tenga el archivo puede
generar un catálogo, aunque NO puede publicar nada por sí solo (publicar
siempre requiere subir los archivos al hosting).


## ARCHIVOS

- `index.html`    — la página que ven los clientes.
- `productos.js`  — el catálogo (los 23 productos). Lo genera admin.html.
- `script.js`     — buscador, filtros y ficha de producto.
- `styles.css`    — diseño de la web.
- `admin.html`    — panel interno para cargar productos.
- `admin.js`      — lógica del panel.
- `admin.css`     — diseño del panel.
- `assets/`       — logo y fotos de los repuestos.

El sitio funciona incluso abriendo `index.html` con doble clic, sin internet.


## QUÉ HACE LA PÁGINA

- Buscador que encuentra por referencia (ej. "70397106"), por marca, por pieza
  o por modelo de vehículo (ej. "FM12"). Funciona con o sin tildes.
- Filtros por categoría: Motor, Emisiones AdBlue/DEF, Dirección, Suspensión,
  Frenos, Transmisión, Eléctrico y controles, Combustible, Correas y tensores.
- Al hacer clic en un repuesto se abre su ficha con foto grande, referencia,
  referencias equivalentes, características y lista de vehículos compatibles.
- Botón de WhatsApp que abre el chat con el mensaje ya escrito, incluyendo el
  nombre y la referencia de la pieza. Igual con el correo.
- Cada producto tiene enlace propio para compartir, por ejemplo:
  tusitio.com/#producto=bomba-direccion-volvo-70397106
- Si alguien busca algo que no está, ve un aviso que lo invita a escribirte
  por WhatsApp con la foto de la pieza.


## PUBLICAR (subir los archivos descargados, sin usar consola)

El sitio vive en GitHub y Netlify lo publica automáticamente cada vez que el
repositorio cambia. Para subir lo que te descargó el panel:

1. Entra a  https://github.com/retova10/logiparts
2. Botón "Add file" → "Upload files".
3. Arrastra el `productos.js` que descargaste.
   Las fotos .jpg arrástralas ENTRANDO PRIMERO a la carpeta `assets`
   (clic en `assets`, y ahí "Add file" → "Upload files").
4. Abajo escribe un mensaje corto, por ejemplo "nuevo producto: bomba de agua",
   y pulsa "Commit changes".
5. Espera ~1 minuto. Netlify publica los cambios solo.
   Puedes ver el avance en el panel de Netlify.

Si prefieres consola:
    git add -A && git commit -m "nuevos productos" && git push


## ALOJAMIENTO

- Repositorio : https://github.com/retova10/logiparts
- Hosting     : Netlify (plan gratuito), conectado a la rama `main`.
- Configuración: `netlify.toml` (no hay proceso de build, es un sitio estático).

Netlify no necesita instrucciones extra: publica la carpeta tal cual.


## ANTES DE PUBLICAR

1. Confirmar la dirección exacta del taller en Cali si se desea mostrar.
2. Crear y conectar el dominio de la empresa.
3. Configurar Google Business Profile y Search Console para la visibilidad local.
4. Revisar el flyer del "Interruptor de freno de motor" (ref. 8157761): la
   imagen trae un precio de ejemplo "$XX.XX" que conviene reemplazar.


## CONTACTO CONFIGURADO

Jonathan Orozco
Tel / WhatsApp: 318 867 7740
Email: logiparts@outlook.es
Cali, Colombia
