# LogiParts Trucks & Buses — sitio web

Catálogo web estático de repuestos. Los clientes buscan una referencia, ven las
características de la pieza y cotizan por WhatsApp o correo con un clic.
No necesita servidor, base de datos ni pagos mensuales de software.


## CÓMO SUBIR UN PRODUCTO NUEVO  (esto es lo que usarás a diario)

1. Entra a  tusitio.netlify.app/admin.html
   Te pedirá correo y contraseña (ver "ACCESO AL PANEL" abajo).
   La sesión dura 12 horas; después vuelve a pedirla.
2. Arrastra la foto del repuesto al recuadro. Se optimiza sola: la deja en
   1400 px y unos pocos KB, aunque venga de la cámara del celular.
   También puedes pegarla con Ctrl+V / Cmd+V.
3. Llena el nombre, la marca, la referencia y la categoría.
   En "Características" y "Aplica a", escribe UNA POR LÍNEA.
4. Pulsa "Agregar a la lista".
5. Repite con todos los productos que quieras. Puedes cerrar el navegador:
   el trabajo queda guardado y aparece igual cuando vuelvas a abrir.
6. Cuando termines, pulsa "Publicar cambios" → "Publicar ahora".
   Eso es todo: los cambios se guardan solos y la web se actualiza en
   aproximadamente un minuto. No hay que descargar ni subir nada.

Si algo falla al publicar, tu trabajo NO se pierde: queda guardado en el
navegador y puedes reintentar. También existe el botón "Prefiero descargar
los archivos" como respaldo (ver "PUBLICAR A MANO" abajo).

Desde el mismo panel también puedes editar, reordenar (▲▼) o eliminar (✕)
cualquier producto, y cambiar el número de WhatsApp o el correo en
"Opciones avanzadas".


## ACCESO AL PANEL

El panel está protegido con correo y contraseña. La verificación NO ocurre en
el navegador sino en el servidor de Netlify (una "Edge Function"), así que
nadie puede saltársela mirando el código de la página.

Para configurarlo, una sola vez, en Netlify:

  Site configuration → Environment variables → Add a variable

Crea estas tres:

  ADMIN_EMAIL      el correo que podrá entrar     ej: logiparts@outlook.es
  ADMIN_PASSWORD   la contraseña que elijas       usa una larga y única
  SESSION_SECRET   texto largo y aleatorio        sirve para firmar la sesión
  GITHUB_TOKEN     token de GitHub                permite publicar (ver abajo)

Opcionales (solo si cambias de repositorio o de rama):
  GITHUB_REPO      por defecto  retova10/logiparts
  GITHUB_BRANCH    por defecto  main

EL TOKEN DE GITHUB (GITHUB_TOKEN)

Es lo que permite que el botón "Publicar ahora" guarde los cambios.
Para crearlo:

  1. github.com → tu foto → Settings
  2. Developer settings → Personal access tokens → Fine-grained tokens
  3. "Generate new token"
     - Repository access: Only select repositories → logiparts
     - Permissions → Repository permissions → Contents: Read and write
  4. Copia el token (empieza por github_pat_) y pégalo en Netlify
     como GITHUB_TOKEN.

Si el token vence o lo borras, el panel avisa con un mensaje claro y podrás
seguir publicando a mano con "Prefiero descargar los archivos".

Para SESSION_SECRET puedes generar uno nuevo cuando quieras con este comando
en la Terminal del Mac:

  python3 -c "import secrets; print(secrets.token_urlsafe(48))"

Después de crear las variables hay que volver a desplegar el sitio
(Deploys → Trigger deploy → Deploy site) para que tomen efecto.

Notas:
- Para cambiar la contraseña, edita ADMIN_PASSWORD y vuelve a desplegar.
- Si cambias SESSION_SECRET, se cierran todas las sesiones abiertas. Es la
  forma de "expulsar" a alguien de inmediato.
- Si las variables no están configuradas, el panel responde 503 y NO se abre.
  Nunca queda accesible por descuido.
- En tu propio computador (abriendo el archivo o con un servidor local) no hay
  login: la Edge Function solo existe en Netlify. Es lo esperado, porque ahí
  ya tienes los archivos.


## ARCHIVOS

- `index.html`    — la página que ven los clientes.
- `productos.js`  — el catálogo (los 23 productos). Lo genera admin.html.
- `script.js`     — buscador, filtros y ficha de producto.
- `styles.css`    — diseño de la web.
- `admin.html`    — panel interno para cargar productos (requiere login).
- `admin.js`      — lógica del panel.
- `admin.css`     — diseño del panel y del login.
- `login.html`    — pantalla de acceso al panel.
- `assets/`       — logo y fotos de los repuestos.
- `netlify.toml`  — configuración de Netlify.
- `netlify/edge-functions/panel.ts` — corre en el servidor de Netlify.
                    Verifica correo y contraseña, y publica los cambios en
                    GitHub. Es lo que protege el panel de verdad.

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


## CÓMO FUNCIONA LA PUBLICACIÓN

Al pulsar "Publicar ahora", el panel:

1. Sube cada foto nueva al repositorio de GitHub, una por una.
2. Crea UN SOLO commit con las fotos y el catálogo actualizado.
3. Netlify ve ese commit y vuelve a publicar el sitio automáticamente.

Todo pasa en el servidor de Netlify, con un token de GitHub que nunca llega
al navegador. El panel solo puede escribir `productos.js` y archivos dentro de
`assets/`: aunque alguien manipulara la petición, no puede tocar el código del
sitio.

Si otra persona publicó algo mientras trabajabas, la publicación se detiene y
avisa en vez de pisar el trabajo del otro. Recarga la página y reintenta.


## PUBLICAR A MANO (respaldo)

Si el panel no puede publicar (por ejemplo, falta el token de GitHub), usa
"Prefiero descargar los archivos" y súbelos tú:

1. Entra a  https://github.com/retova10/logiparts
2. Botón "Add file" → "Upload files".
3. Arrastra el `productos.js` que descargaste.
   Las fotos .jpg arrástralas ENTRANDO PRIMERO a la carpeta `assets`
   (clic en `assets`, y ahí "Add file" → "Upload files").
4. Escribe un mensaje corto y pulsa "Commit changes".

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
