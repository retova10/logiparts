/* LogiParts — catálogo, buscador y ficha de producto.
   Los datos viven en productos.js (window.CATALOGO), generado desde admin.html. */
(function () {
  'use strict';

  var DATA = window.CATALOGO || { productos: [], categorias: [], contacto: {} };
  var CONTACTO = DATA.contacto || {};
  var WA = CONTACTO.whatsapp || '573188677740';
  var EMAIL = CONTACTO.email || 'logiparts@outlook.es';
  var productos = DATA.productos || [];

  /* ---------- Menú móvil ---------- */
  var menuBtn = document.querySelector('.menu-btn');
  var navLinks = document.querySelector('.nav-links');

  if (menuBtn && navLinks) {
    menuBtn.addEventListener('click', function () {
      var open = navLinks.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    navLinks.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () { navLinks.classList.remove('open'); });
    });
  }

  /* ---------- Utilidades ---------- */
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function normalizar(str) {
    return String(str == null ? '' : str)
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function textoBusqueda(p) {
    return normalizar([
      p.nombre, p.marca, p.categoria, p.referencia, p.descripcion,
      (p.referenciasAlternas || []).join(' '),
      (p.aplicaciones || []).join(' '),
      (p.caracteristicas || []).join(' ')
    ].join(' '));
  }

  function mensajeWhatsApp(p) {
    var ref = p.referencia && !/consultar/i.test(p.referencia)
      ? ' (referencia ' + p.referencia + ')' : '';
    return 'Hola LogiParts, quiero cotizar: ' + p.nombre + ref +
      '. Lo vi en la página web.';
  }

  function linkWhatsApp(p) {
    return 'https://wa.me/' + WA + '?text=' + encodeURIComponent(mensajeWhatsApp(p));
  }

  function linkEmail(p) {
    var asunto = 'Cotización: ' + p.nombre +
      (p.referencia && !/consultar/i.test(p.referencia) ? ' — Ref. ' + p.referencia : '');
    return 'mailto:' + EMAIL +
      '?subject=' + encodeURIComponent(asunto) +
      '&body=' + encodeURIComponent(
        mensajeWhatsApp(p) + '\n\nMi nombre:\nEmpresa:\nCiudad:\nVehículo (marca / modelo / año):\nCantidad:\n'
      );
  }

  /* ---------- Estado del catálogo ---------- */
  var grid = document.getElementById('productsGrid');
  var vacio = document.getElementById('catalogEmpty');
  var filtrosBox = document.getElementById('catalogFilters');
  var buscador = document.getElementById('catalogSearch');
  var heroSearch = document.getElementById('heroSearch');
  var heroCount = document.getElementById('heroCount');
  var heroForm = document.querySelector('.hero-search');

  var estado = { texto: '', categoria: 'Todos' };
  var indice = productos.map(function (p) {
    return { producto: p, busqueda: textoBusqueda(p) };
  });

  if (heroCount) {
    heroCount.textContent = productos.length + ' repuestos';
  }

  /* ---------- Filtros por categoría ---------- */
  function categoriasUsadas() {
    var vistas = [];
    productos.forEach(function (p) {
      if (p.categoria && vistas.indexOf(p.categoria) === -1) vistas.push(p.categoria);
    });
    var orden = DATA.categorias || [];
    vistas.sort(function (a, b) {
      var ia = orden.indexOf(a), ib = orden.indexOf(b);
      if (ia === -1) ia = 999;
      if (ib === -1) ib = 999;
      return ia - ib || a.localeCompare(b, 'es');
    });
    return ['Todos'].concat(vistas);
  }

  function pintarFiltros() {
    if (!filtrosBox) return;
    filtrosBox.innerHTML = categoriasUsadas().map(function (cat) {
      var n = cat === 'Todos'
        ? productos.length
        : productos.filter(function (p) { return p.categoria === cat; }).length;
      return '<button type="button" class="chip' + (cat === estado.categoria ? ' is-active' : '') +
        '" data-cat="' + esc(cat) + '" aria-pressed="' + (cat === estado.categoria) + '">' +
        esc(cat) + ' <i>' + n + '</i></button>';
    }).join('');
  }

  if (filtrosBox) {
    filtrosBox.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-cat]');
      if (!btn) return;
      estado.categoria = btn.getAttribute('data-cat');
      pintarFiltros();
      pintarProductos();
    });
  }

  /* ---------- Tarjetas ---------- */
  function tarjeta(p) {
    var refVisible = p.referencia && !/consultar/i.test(p.referencia);
    return '' +
      '<article class="product-card' + (p.destacado ? ' featured' : '') + '" data-id="' + esc(p.id) + '" tabindex="0" role="button" aria-label="Ver ficha de ' + esc(p.nombre) + '">' +
        '<div class="product-image"><img src="' + esc(p.imagen) + '" alt="' + esc(p.nombre) + '" loading="lazy"></div>' +
        '<div class="product-info">' +
          '<span class="product-kicker">' + esc(p.categoria || 'REPUESTO').toUpperCase() + '</span>' +
          '<h3>' + esc(p.nombre) + '</h3>' +
          (refVisible
            ? '<div class="product-ref"><span>REF.</span> ' + esc(p.referencia) + '</div>'
            : '<div class="product-ref product-ref-soft">Consulta tu referencia</div>') +
          '<p>' + esc(p.descripcion || '') + '</p>' +
          '<div class="product-actions">' +
            '<span class="product-link">Ver características →</span>' +
            '<a class="product-wa" href="' + esc(linkWhatsApp(p)) + '" target="_blank" rel="noopener" data-stop title="Cotizar por WhatsApp">Cotizar</a>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  function pintarProductos() {
    if (!grid) return;
    var q = normalizar(estado.texto);
    var terminos = q ? q.split(' ') : [];

    var lista = indice.filter(function (item) {
      if (estado.categoria !== 'Todos' && item.producto.categoria !== estado.categoria) return false;
      return terminos.every(function (t) { return item.busqueda.indexOf(t) !== -1; });
    }).map(function (item) { return item.producto; });

    grid.innerHTML = lista.map(tarjeta).join('');
    if (vacio) vacio.hidden = lista.length > 0;
  }

  function buscar(valor) {
    estado.texto = valor;
    if (buscador && buscador.value !== valor) buscador.value = valor;
    pintarProductos();
  }

  if (buscador) {
    buscador.addEventListener('input', function () { buscar(this.value); });
  }

  if (heroForm) {
    heroForm.addEventListener('submit', function (e) {
      e.preventDefault();
      estado.categoria = 'Todos';
      pintarFiltros();
      buscar(heroSearch ? heroSearch.value : '');
      document.getElementById('productos').scrollIntoView({ behavior: 'smooth' });
    });
  }

  /* ---------- Ficha de producto ---------- */
  var modal = document.getElementById('productModal');
  var modalBody = document.getElementById('modalBody');
  var ultimoFoco = null;

  function fichaHTML(p) {
    var refVisible = p.referencia && !/consultar/i.test(p.referencia);
    var galeria = [p.imagen].concat(p.imagenes || []).filter(Boolean);

    var refs = '';
    if (refVisible || (p.referenciasAlternas || []).length) {
      refs = '<div class="ficha-refs">' +
        (refVisible ? '<div class="ficha-ref-main"><span>REFERENCIA</span><b>' + esc(p.referencia) + '</b></div>' : '') +
        (p.referenciasAlternas || []).map(function (r) {
          return '<div class="ficha-ref-alt">' + esc(r) + '</div>';
        }).join('') +
        '</div>';
    }

    var caract = (p.caracteristicas || []).length
      ? '<div class="ficha-bloque"><h4>Características</h4><ul class="ficha-lista">' +
        p.caracteristicas.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') +
        '</ul></div>'
      : '';

    var aplica = (p.aplicaciones || []).length
      ? '<div class="ficha-bloque"><h4>Aplicaciones</h4><div class="ficha-tags">' +
        p.aplicaciones.map(function (a) { return '<span>' + esc(a) + '</span>'; }).join('') +
        '</div></div>'
      : '';

    var thumbs = galeria.length > 1
      ? '<div class="ficha-thumbs">' + galeria.map(function (src, i) {
          return '<button type="button" class="ficha-thumb' + (i === 0 ? ' is-active' : '') +
            '" data-src="' + esc(src) + '" aria-label="Imagen ' + (i + 1) + '">' +
            '<img src="' + esc(src) + '" alt="" loading="lazy"></button>';
        }).join('') + '</div>'
      : '';

    return '' +
      '<div class="ficha">' +
        '<div class="ficha-media">' +
          '<img id="fichaImagen" src="' + esc(galeria[0] || '') + '" alt="' + esc(p.nombre) + '">' +
          thumbs +
        '</div>' +
        '<div class="ficha-info">' +
          '<div class="ficha-kicker">' + esc(p.categoria || 'REPUESTO').toUpperCase() +
            (p.marca ? ' • ' + esc(p.marca) : '') + '</div>' +
          '<h3 id="modalTitle">' + esc(p.nombre) + '</h3>' +
          refs +
          (p.descripcion ? '<p class="ficha-desc">' + esc(p.descripcion) + '</p>' : '') +
          caract +
          aplica +
          '<div class="ficha-cta">' +
            '<a class="btn btn-wa" href="' + esc(linkWhatsApp(p)) + '" target="_blank" rel="noopener">' +
              'Cotizar por WhatsApp <span>→</span></a>' +
            '<a class="btn btn-outline" href="' + esc(linkEmail(p)) + '">Enviar correo</a>' +
          '</div>' +
          '<p class="ficha-nota">Te respondemos con precio, disponibilidad y tiempo de entrega. ' +
            'Si no estás seguro de la referencia, envíanos una foto de la pieza por WhatsApp.</p>' +
        '</div>' +
      '</div>';
  }

  function abrirFicha(id, actualizarHash) {
    var p = productos.filter(function (x) { return x.id === id; })[0];
    if (!p || !modal || !modalBody) return;
    ultimoFoco = document.activeElement;
    modalBody.innerHTML = fichaHTML(p);
    modal.hidden = false;
    document.body.classList.add('no-scroll');
    var cerrar = modal.querySelector('.modal-close');
    if (cerrar) cerrar.focus();
    if (actualizarHash !== false && history.replaceState) {
      history.replaceState(null, '', '#producto=' + encodeURIComponent(id));
    }
  }

  function cerrarFicha() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    modalBody.innerHTML = '';
    document.body.classList.remove('no-scroll');
    if (history.replaceState) {
      history.replaceState(null, '', location.pathname + location.search + '#productos');
    }
    if (ultimoFoco && ultimoFoco.focus) ultimoFoco.focus();
  }

  if (grid) {
    grid.addEventListener('click', function (e) {
      if (e.target.closest('[data-stop]')) return;
      var card = e.target.closest('.product-card');
      if (card) abrirFicha(card.getAttribute('data-id'));
    });
    grid.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var card = e.target.closest('.product-card');
      if (card) { e.preventDefault(); abrirFicha(card.getAttribute('data-id')); }
    });
  }

  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { cerrarFicha(); return; }
      var thumb = e.target.closest('.ficha-thumb');
      if (thumb) {
        var img = document.getElementById('fichaImagen');
        if (img) img.src = thumb.getAttribute('data-src');
        modal.querySelectorAll('.ficha-thumb').forEach(function (t) {
          t.classList.toggle('is-active', t === thumb);
        });
      }
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') cerrarFicha();
  });

  /* Enlace genérico cuando no hay resultados */
  document.querySelectorAll('[data-quote-generic]').forEach(function (a) {
    a.href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(
      'Hola LogiParts, busco un repuesto que no encontré en la página web. Les envío los datos / la foto de la pieza.'
    );
    a.target = '_blank';
    a.rel = 'noopener';
  });

  /* ---------- Arranque ---------- */
  pintarFiltros();
  pintarProductos();

  var hash = decodeURIComponent(location.hash || '');
  if (hash.indexOf('#producto=') === 0) {
    abrirFicha(hash.slice('#producto='.length), false);
  }
})();
