/* LogiParts — panel interno para cargar productos.
   Todo ocurre en el navegador: no hay servidor ni base de datos.
   El trabajo se guarda en el navegador (localStorage) hasta que se publica. */
(function () {
  'use strict';

  var CLAVE = 'logiparts.catalogo.borrador';
  var MAX_LADO = 1400;     // px — lado mayor de la foto publicada
  var CALIDAD = 0.82;      // compresión JPEG

  var BASE = window.CATALOGO || { productos: [], categorias: [], contacto: {} };

  // nombreArchivo -> dataURL de las fotos aún no publicadas.
  // Se declara ANTES de cargarBorrador(), porque esa función lo rellena.
  var nuevasImagenes = {};

  /* Estado de trabajo: borrador guardado o copia del catálogo publicado. */
  var estado = cargarBorrador() || clonar(BASE);
  estado.productos = estado.productos || [];
  estado.categorias = estado.categorias || [];
  estado.contacto = estado.contacto || {};

  var editandoId = null;
  var fotoActual = null;    // { dataUrl, nombreOriginal, ancho, alto, peso }

  /* ¿Estamos en Netlify o trabajando en el propio computador?
     En local no existe la Edge Function, así que no hay login ni publicación
     automática: ahí el panel ofrece descargar los archivos. */
  // Con el servidor local (netlify/dev-server.js) sí hay login y publicación; solo file:// no.
  var enLocal = location.protocol === 'file:';

  /* ================= utilidades ================= */
  function clonar(o) { return JSON.parse(JSON.stringify(o)); }
  function $(id) { return document.getElementById(id); }

  function slug(txt) {
    return String(txt || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'producto';
  }

  function lineas(txt) {
    return String(txt || '').split('\n')
      .map(function (l) { return l.replace(/^[\s•\-*]+/, '').trim(); })
      .filter(Boolean);
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function kb(bytes) { return Math.round(bytes / 1024) + ' KB'; }

  /* ================= borrador ================= */
  function guardarBorrador() {
    try {
      localStorage.setItem(CLAVE, JSON.stringify({
        catalogo: estado,
        imagenes: nuevasImagenes
      }));
    } catch (e) {
      aviso('No se pudo guardar el borrador (memoria del navegador llena). ' +
            'Publica los cambios que llevas para no perderlos.', true);
    }
  }

  function cargarBorrador() {
    try {
      var raw = localStorage.getItem(CLAVE);
      if (!raw) return null;
      var d = JSON.parse(raw);
      nuevasImagenes = d.imagenes || {};
      return d.catalogo;
    } catch (e) { return null; }
  }

  /* ================= foto ================= */
  var drop = $('drop');
  var fileInput = $('fileInput');

  function procesarArchivo(file) {
    if (!file || !/^image\//.test(file.type)) {
      aviso('Ese archivo no es una imagen.', true);
      return;
    }
    var lector = new FileReader();
    lector.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var ancho = img.width, alto = img.height;
        var escala = Math.min(1, MAX_LADO / Math.max(ancho, alto));
        var w = Math.round(ancho * escala), h = Math.round(alto * escala);

        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);      // fondo blanco para PNG transparentes
        ctx.drawImage(img, 0, 0, w, h);

        var dataUrl = canvas.toDataURL('image/jpeg', CALIDAD);
        fotoActual = {
          dataUrl: dataUrl,
          nombreOriginal: file.name,
          ancho: w, alto: h,
          peso: Math.round(dataUrl.length * 0.75)
        };
        pintarPreview();
      };
      img.onerror = function () { aviso('No se pudo leer la imagen.', true); };
      img.src = ev.target.result;
    };
    lector.readAsDataURL(file);
  }

  function pintarPreview() {
    var vacio = $('dropEmpty'), prev = $('dropPreview');
    if (!fotoActual) {
      vacio.hidden = false; prev.hidden = true;
      $('btnQuitarFoto').hidden = true;
      return;
    }
    vacio.hidden = true; prev.hidden = false;
    $('previewImg').src = fotoActual.dataUrl;
    $('previewMeta').innerHTML = fotoActual.esExistente
      ? 'Foto actual: <b>' + esc(fotoActual.ruta) + '</b><br><small>Suelta otra imagen para reemplazarla</small>'
      : fotoActual.ancho + '×' + fotoActual.alto + ' px · ' + kb(fotoActual.peso) +
        '<br><small>optimizada automáticamente</small>';
    $('btnQuitarFoto').hidden = false;
  }

  if (fileInput) {
    fileInput.addEventListener('change', function () {
      if (this.files && this.files[0]) procesarArchivo(this.files[0]);
      this.value = '';
    });
  }

  if (drop) {
    ['dragenter', 'dragover'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) {
        e.preventDefault(); drop.classList.add('is-over');
      });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) {
        e.preventDefault(); drop.classList.remove('is-over');
      });
    });
    drop.addEventListener('drop', function (e) {
      var dt = e.dataTransfer;
      if (dt && dt.files && dt.files[0]) procesarArchivo(dt.files[0]);
    });
    // Pegar con Ctrl+V desde el portapapeles
    document.addEventListener('paste', function (e) {
      var items = (e.clipboardData || {}).items || [];
      for (var i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') === 0) {
          procesarArchivo(items[i].getAsFile());
          break;
        }
      }
    });
  }

  $('btnQuitarFoto').addEventListener('click', function () {
    fotoActual = null;
    pintarPreview();
  });

  /* ================= formulario ================= */
  function aviso(texto, esError) {
    var box = $('formMsg');
    box.textContent = texto;
    box.className = 'ad-msg' + (esError ? ' is-error' : ' is-ok');
    box.hidden = false;
    clearTimeout(aviso._t);
    aviso._t = setTimeout(function () { box.hidden = true; }, 5000);
  }

  function limpiarFormulario() {
    editandoId = null;
    fotoActual = null;
    ['fNombre', 'fMarca', 'fReferencia', 'fCategoria', 'fDescripcion',
     'fCaracteristicas', 'fAplicaciones', 'fRefsAlternas'].forEach(function (id) {
      $(id).value = '';
    });
    $('fDestacado').checked = false;
    $('formTitulo').textContent = 'Nuevo producto';
    $('btnGuardar').textContent = 'Agregar a la lista';
    $('btnCancelar').hidden = true;
    pintarPreview();
  }

  function cargarEnFormulario(p) {
    editandoId = p.id;
    $('fNombre').value = p.nombre || '';
    $('fMarca').value = p.marca || '';
    $('fReferencia').value = p.referencia || '';
    $('fCategoria').value = p.categoria || '';
    $('fDescripcion').value = p.descripcion || '';
    $('fCaracteristicas').value = (p.caracteristicas || []).join('\n');
    $('fAplicaciones').value = (p.aplicaciones || []).join('\n');
    $('fRefsAlternas').value = (p.referenciasAlternas || []).join('\n');
    $('fDestacado').checked = !!p.destacado;

    fotoActual = p.imagen
      ? { esExistente: true, ruta: p.imagen, dataUrl: nuevasImagenes[p.imagen] || p.imagen }
      : null;

    $('formTitulo').textContent = 'Editar producto';
    $('btnGuardar').textContent = 'Guardar cambios';
    $('btnCancelar').hidden = false;
    pintarPreview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function nombreImagen(base) {
    var archivo = 'assets/' + base + '.jpg';
    var n = 2;
    while (estado.productos.some(function (p) {
      return p.imagen === archivo && p.id !== editandoId;
    })) {
      archivo = 'assets/' + base + '-' + n + '.jpg';
      n++;
    }
    return archivo;
  }

  $('btnGuardar').addEventListener('click', function () {
    var nombre = $('fNombre').value.trim();
    if (!nombre) { aviso('Escribe al menos el nombre del producto.', true); return; }
    if (!fotoActual) { aviso('Falta la foto del producto.', true); return; }

    var referencia = $('fReferencia').value.trim();
    var base = slug(nombre + (referencia ? '-' + referencia : ''));
    var id = editandoId || base;

    // id único
    if (!editandoId) {
      var n = 2;
      while (estado.productos.some(function (p) { return p.id === id; })) {
        id = base + '-' + n; n++;
      }
    }

    var ruta;
    if (fotoActual.esExistente) {
      ruta = fotoActual.ruta;
    } else {
      ruta = nombreImagen(base);
      nuevasImagenes[ruta] = fotoActual.dataUrl;
    }

    var producto = {
      id: id,
      nombre: nombre,
      marca: $('fMarca').value.trim(),
      categoria: $('fCategoria').value.trim() || 'Otros',
      referencia: referencia || 'Consultar referencia',
      referenciasAlternas: lineas($('fRefsAlternas').value),
      descripcion: $('fDescripcion').value.trim(),
      caracteristicas: lineas($('fCaracteristicas').value),
      aplicaciones: lineas($('fAplicaciones').value),
      imagen: ruta,
      imagenes: [],
      destacado: $('fDestacado').checked
    };

    var idx = estado.productos.findIndex(function (p) { return p.id === id; });
    if (idx >= 0) {
      producto.imagenes = estado.productos[idx].imagenes || [];
      estado.productos[idx] = producto;
      aviso('Producto actualizado.');
    } else {
      estado.productos.unshift(producto);
      aviso('Producto agregado. Recuerda publicar los cambios al terminar.');
    }

    if (producto.categoria && estado.categorias.indexOf(producto.categoria) === -1) {
      estado.categorias.push(producto.categoria);
    }

    guardarBorrador();
    limpiarFormulario();
    pintarLista();
    pintarSugerencias();
  });

  $('btnCancelar').addEventListener('click', limpiarFormulario);

  /* ================= lista ================= */
  function pintarLista() {
    var cont = $('lista');
    var q = ($('filtroLista').value || '').toLowerCase().trim();

    var lista = estado.productos.filter(function (p) {
      if (!q) return true;
      return (p.nombre + ' ' + p.marca + ' ' + p.referencia + ' ' + p.categoria)
        .toLowerCase().indexOf(q) !== -1;
    });

    $('contador').textContent = estado.productos.length;

    if (!lista.length) {
      cont.innerHTML = '<p class="ad-vacio">' +
        (estado.productos.length ? 'Ningún producto coincide con el filtro.'
                                 : 'Todavía no hay productos. Agrega el primero.') + '</p>';
      return;
    }

    cont.innerHTML = lista.map(function (p, i) {
      var src = nuevasImagenes[p.imagen] || p.imagen;
      var pos = estado.productos.indexOf(p);
      var esNuevo = !!nuevasImagenes[p.imagen];
      return '<div class="ad-item" data-id="' + esc(p.id) + '">' +
        '<img src="' + esc(src) + '" alt="">' +
        '<div class="ad-item-txt">' +
          '<b>' + esc(p.nombre) + '</b>' +
          '<small>' + esc(p.categoria || '—') +
            (p.marca ? ' · ' + esc(p.marca) : '') +
            ' · Ref. ' + esc(p.referencia || '—') + '</small>' +
          (esNuevo ? '<span class="ad-tag-nuevo">sin publicar</span>' : '') +
          (p.destacado ? '<span class="ad-tag-dest">destacado</span>' : '') +
        '</div>' +
        '<div class="ad-item-acc">' +
          '<button type="button" data-acc="subir" ' + (pos === 0 ? 'disabled' : '') + ' title="Subir">▲</button>' +
          '<button type="button" data-acc="bajar" ' + (pos === estado.productos.length - 1 ? 'disabled' : '') + ' title="Bajar">▼</button>' +
          '<button type="button" data-acc="editar" title="Editar">Editar</button>' +
          '<button type="button" data-acc="borrar" title="Eliminar" class="ad-x">✕</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  $('lista').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-acc]');
    if (!btn) return;
    var fila = btn.closest('.ad-item');
    var id = fila.getAttribute('data-id');
    var idx = estado.productos.findIndex(function (p) { return p.id === id; });
    if (idx < 0) return;
    var acc = btn.getAttribute('data-acc');

    if (acc === 'editar') {
      cargarEnFormulario(estado.productos[idx]);
      return;
    }
    if (acc === 'borrar') {
      if (!window.confirm('¿Eliminar "' + estado.productos[idx].nombre + '" del catálogo?')) return;
      var quitado = estado.productos.splice(idx, 1)[0];
      delete nuevasImagenes[quitado.imagen];
      if (editandoId === id) limpiarFormulario();
    }
    if (acc === 'subir' && idx > 0) {
      var a = estado.productos.splice(idx, 1)[0];
      estado.productos.splice(idx - 1, 0, a);
    }
    if (acc === 'bajar' && idx < estado.productos.length - 1) {
      var b = estado.productos.splice(idx, 1)[0];
      estado.productos.splice(idx + 1, 0, b);
    }
    guardarBorrador();
    pintarLista();
  });

  $('filtroLista').addEventListener('input', pintarLista);

  /* ================= sugerencias ================= */
  function pintarSugerencias() {
    var marcas = [], cats = [];
    estado.productos.forEach(function (p) {
      if (p.marca && marcas.indexOf(p.marca) === -1) marcas.push(p.marca);
      if (p.categoria && cats.indexOf(p.categoria) === -1) cats.push(p.categoria);
    });
    (estado.categorias || []).forEach(function (c) {
      if (cats.indexOf(c) === -1) cats.push(c);
    });
    $('listaMarcas').innerHTML = marcas.sort().map(function (m) {
      return '<option value="' + esc(m) + '">';
    }).join('');
    $('listaCategorias').innerHTML = cats.sort().map(function (c) {
      return '<option value="' + esc(c) + '">';
    }).join('');
  }

  /* ================= contacto ================= */
  $('cWhatsapp').value = estado.contacto.whatsapp || '';
  $('cEmail').value = estado.contacto.email || '';
  ['cWhatsapp', 'cEmail'].forEach(function (id) {
    $(id).addEventListener('change', function () {
      var val = this.value.trim();
      if (id === 'cWhatsapp') {
        val = val.replace(/[^0-9]/g, '');
        estado.contacto.whatsapp = val;
        estado.contacto.telefono = val ? '+' + val : '';
        this.value = val;
      } else {
        estado.contacto.email = val;
      }
      guardarBorrador();
    });
  });

  /* ================= importar ================= */
  $('importInput').addEventListener('change', function () {
    var file = this.files && this.files[0];
    if (!file) return;
    var lector = new FileReader();
    lector.onload = function (ev) {
      try {
        var txt = String(ev.target.result);
        var i = txt.indexOf('{'), j = txt.lastIndexOf('}');
        var datos = JSON.parse(txt.slice(i, j + 1));
        if (!datos.productos) throw new Error('sin productos');
        estado = datos;
        estado.categorias = estado.categorias || [];
        estado.contacto = estado.contacto || {};
        nuevasImagenes = {};
        guardarBorrador();
        limpiarFormulario();
        pintarLista();
        pintarSugerencias();
        aviso('Catálogo restaurado: ' + estado.productos.length + ' productos.');
      } catch (err) {
        aviso('Ese archivo no tiene el formato esperado.', true);
      }
    };
    lector.readAsText(file);
    this.value = '';
  });

  $('btnReset').addEventListener('click', function () {
    if (!window.confirm('Se descartará todo lo que no hayas publicado y volverá al catálogo que está en línea. ¿Continuar?')) return;
    localStorage.removeItem(CLAVE);
    location.reload();
  });

  /* ================= publicar ================= */
  function descargar(nombre, href) {
    var a = document.createElement('a');
    a.href = href;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function textoProductosJs() {
    estado.actualizado = new Date().toISOString().slice(0, 10);
    var cuerpo = JSON.stringify(estado, null, 2);
    return '/* LogiParts — catálogo de productos.\n' +
      '   Este archivo lo genera automáticamente admin.html.\n' +
      '   Puedes editarlo a mano, pero respeta la estructura. */\n' +
      'window.CATALOGO = ' + cuerpo + ';\n';
  }

  function archivoProductosJs() {
    return 'data:text/javascript;charset=utf-8,' + encodeURIComponent(textoProductosJs());
  }

  var modalPub = $('modalPublicar');

  /* ---------- ventana de publicación ---------- */

  function resumenCambios() {
    var fotos = Object.keys(nuevasImagenes);
    return {
      fotos: fotos,
      texto: estado.productos.length + ' producto' + (estado.productos.length === 1 ? '' : 's') +
        (fotos.length
          ? ' · ' + fotos.length + ' foto' + (fotos.length === 1 ? '' : 's') + ' nueva' + (fotos.length === 1 ? '' : 's')
          : ' · sin fotos nuevas')
    };
  }

  function vistaPublicar() {
    var r = resumenCambios();
    var miniaturas = r.fotos.slice(0, 6).map(function (ruta) {
      return '<img src="' + esc(nuevasImagenes[ruta]) + '" alt="">';
    }).join('');

    return '' +
      '<div class="ad-pub">' +
        '<div class="ad-pub-resumen">' +
          '<b>Se va a publicar</b>' +
          '<span>' + esc(r.texto) + '</span>' +
          (miniaturas ? '<div class="ad-pub-fotos">' + miniaturas +
            (r.fotos.length > 6 ? '<i>+' + (r.fotos.length - 6) + '</i>' : '') + '</div>' : '') +
        '</div>' +
        '<div class="ad-field">' +
          '<label for="pubMensaje">Nota del cambio <small>opcional</small></label>' +
          '<input id="pubMensaje" type="text" maxlength="140" ' +
            'placeholder="Ej: agrego bomba de agua Volvo">' +
        '</div>' +
        '<div class="ad-pub-estado" id="pubEstado" hidden></div>' +
        '<button class="ad-btn ad-btn-primary ad-btn-lg ad-pub-btn" id="btnPublicarYa">' +
          'Publicar ahora</button>' +
        '<p class="ad-modal-help">La web se actualiza sola en aproximadamente un minuto.<br>' +
          '<button type="button" class="ad-link-btn" id="verDescargas">' +
          'Prefiero descargar los archivos</button></p>' +
      '</div>';
  }

  function vistaDescargas(motivo) {
    var pendientes = Object.keys(nuevasImagenes);
    var filas = [];

    if (motivo) filas.push('<p class="ad-dl-nota">' + esc(motivo) + '</p>');

    filas.push('<div class="ad-dl-row">' +
      '<span class="ad-dl-ico">📄</span>' +
      '<div><b>productos.js</b><small>' + estado.productos.length +
      ' productos · va en la carpeta principal</small></div>' +
      '<button class="ad-btn ad-btn-ghost" data-dl="js">Descargar</button></div>');

    pendientes.forEach(function (ruta) {
      filas.push('<div class="ad-dl-row">' +
        '<img class="ad-dl-img" src="' + esc(nuevasImagenes[ruta]) + '" alt="">' +
        '<div><b>' + esc(ruta.replace('assets/', '')) + '</b><small>va en la carpeta assets/</small></div>' +
        '<button class="ad-btn ad-btn-ghost" data-dl="img" data-ruta="' + esc(ruta) + '">Descargar</button></div>');
    });

    if (!pendientes.length) {
      filas.push('<p class="ad-dl-nota">No hay fotos nuevas por subir: ' +
        'solo cambió la información de los productos.</p>');
    }

    filas.push('<div class="ad-modal-foot">' +
      '<button class="ad-btn ad-btn-primary ad-btn-lg" id="btnDescargarTodo">Descargar todo</button>' +
      '<p class="ad-modal-help">' +
        '<b>productos.js</b> va en la carpeta principal (junto a <code>index.html</code>).<br>' +
        'Las <b>fotos</b> van dentro de la carpeta <code>assets/</code>.<br>' +
        'Después súbelos al repositorio de GitHub.</p></div>');

    return filas.join('');
  }

  function abrirModal(html, titulo) {
    $('pubTitulo').textContent = titulo || 'Publicar cambios';
    $('listaDescargas').innerHTML = html;
    modalPub.hidden = false;
  }

  $('btnPublicar').addEventListener('click', function () {
    if (enLocal) {
      abrirModal(vistaDescargas(
        'Estás trabajando en local, donde no hay publicación automática. ' +
        'Descarga los archivos y súbelos al repositorio.'));
    } else {
      abrirModal(vistaPublicar());
    }
  });

  /* ---------- publicar directo en GitHub ---------- */

  function pedir(ruta, cuerpo) {
    return fetch(ruta, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo)
    }).then(function (r) {
      return r.json()
        .catch(function () { return { ok: false, error: 'El servidor no respondió correctamente.' }; })
        .then(function (d) {
          if (!r.ok || !d.ok) {
            var e = new Error(d.error || 'Error inesperado (' + r.status + ').');
            e.expirada = !!d.expirada;
            throw e;
          }
          return d;
        });
    });
  }

  function estadoPub(html, clase) {
    var box = $('pubEstado');
    if (!box) return;
    box.className = 'ad-pub-estado' + (clase ? ' ' + clase : '');
    box.innerHTML = html;
    box.hidden = false;
  }

  function publicar() {
    var boton = $('btnPublicarYa');
    var mensaje = ($('pubMensaje') && $('pubMensaje').value.trim()) || '';
    var rutas = Object.keys(nuevasImagenes);
    var subidos = [];

    boton.disabled = true;
    var verDesc = $('verDescargas');
    if (verDesc) verDesc.disabled = true;

    function paso(i) {
      if (i >= rutas.length) return Promise.resolve();
      var ruta = rutas[i];
      estadoPub('Subiendo fotos… <b>' + (i + 1) + ' de ' + rutas.length + '</b>');
      boton.textContent = 'Subiendo… ' + (i + 1) + '/' + rutas.length;
      // El dataURL ya viene en base64: se le quita el encabezado y se envía tal cual.
      var base64 = nuevasImagenes[ruta].split(',')[1];
      return pedir('/api/blob', { contenido: base64 })
        .then(function (d) {
          subidos.push({ ruta: ruta, sha: d.sha });
          return paso(i + 1);
        });
    }

    estadoPub('Preparando…');
    paso(0)
      .then(function () {
        estadoPub('Guardando el catálogo…');
        boton.textContent = 'Guardando…';
        return pedir('/api/publicar', {
          productos: textoProductosJs(),
          archivos: subidos,
          mensaje: mensaje
        });
      })
      .then(function (d) {
        // Ya están en el repositorio: dejan de ser "pendientes".
        nuevasImagenes = {};
        guardarBorrador();
        pintarLista();

        estadoPub(
          '<b>✓ Publicado</b><br>' +
          'Commit <code>' + esc(d.commit) + '</code>' +
          (d.fotos ? ' · ' + d.fotos + ' foto(s) subida(s)' : '') + '<br>' +
          'La web se actualiza en aproximadamente un minuto.', 'is-ok');
        boton.textContent = 'Publicado ✓';
        boton.classList.add('is-done');
      })
      .catch(function (err) {
        if (err.expirada) {
          estadoPub('Tu sesión venció. <a href="/login.html?volver=%2Fadmin.html">Vuelve a entrar</a> ' +
            'y publica de nuevo. Tu trabajo quedó guardado.', 'is-error');
        } else {
          estadoPub('<b>No se pudo publicar.</b><br>' + esc(err.message) +
            '<br>Tu trabajo NO se perdió: sigue guardado aquí.', 'is-error');
        }
        boton.disabled = false;
        boton.textContent = 'Reintentar';
        if (verDesc) verDesc.disabled = false;
      });
  }

  /* ---------- descargas (respaldo y modo local) ---------- */

  function descargarTodo() {
    descargar('productos.js', archivoProductosJs());
    Object.keys(nuevasImagenes).forEach(function (ruta, i) {
      setTimeout(function () {
        descargar(ruta.replace('assets/', ''), nuevasImagenes[ruta]);
      }, 400 * (i + 1));
    });
    modalPub.querySelectorAll('[data-dl]').forEach(function (b) {
      b.textContent = 'Descargado ✓';
      b.classList.add('is-done');
    });
  }

  modalPub.addEventListener('click', function (e) {
    if (e.target.closest('[data-cerrar]')) { modalPub.hidden = true; return; }

    if (e.target.closest('#btnPublicarYa')) { publicar(); return; }

    if (e.target.closest('#verDescargas')) {
      abrirModal(vistaDescargas(), 'Descargar archivos');
      return;
    }

    if (e.target.closest('#btnDescargarTodo')) { descargarTodo(); return; }

    var btn = e.target.closest('[data-dl]');
    if (!btn) return;
    if (btn.getAttribute('data-dl') === 'js') {
      descargar('productos.js', archivoProductosJs());
    } else {
      descargar(btn.getAttribute('data-ruta').replace('assets/', ''),
                nuevasImagenes[btn.getAttribute('data-ruta')]);
    }
    btn.textContent = 'Descargado ✓';
    btn.classList.add('is-done');
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') modalPub.hidden = true;
  });

  /* ================= sesión ================= */
  /* El login lo hace la Edge Function de Netlify; en local no existe,
     así que el botón "Salir" no tiene sentido. */
  if (!enLocal) {
    document.body.classList.add('con-sesion');
    $('btnSalir').addEventListener('click', function () {
      var pendientes = Object.keys(nuevasImagenes).length;
      if (pendientes && !window.confirm(
          'Tienes ' + pendientes + ' foto(s) sin publicar. Se quedan guardadas en ' +
          'este navegador y las verás al volver a entrar. ¿Cerrar sesión?')) return;
      fetch('/api/logout', { method: 'POST' })
        .catch(function () {})
        .then(function () { location.href = '/login.html'; });
    });
  }

  /* ================= arranque ================= */
  pintarLista();
  pintarSugerencias();
  pintarPreview();
})();
