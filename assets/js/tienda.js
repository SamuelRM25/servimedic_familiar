/* ==========================================================================
   CLINOVA — Tienda: catálogo, carrito, checkout y "Mis pedidos"
   --------------------------------------------------------------------------
   Flujo (igual a la base del sistema):
   1. Carrito en el navegador (localStorage). Cada línea guarda solo la
      presentación y la cantidad. Precios y stock se recalculan siempre con
      el catálogo; si un producto desaparece, se quita del carrito.
   2. Checkout sin cuenta. Datos del cliente recordados en el navegador.
      Nunca se envían precios: solo presentaciones, cantidades, cupón y datos.
   3. Registro:
        - Con API (CONFIG.API_URL): el servidor valida, recalcula y guarda.
        - Sin API: el pedido se guarda en el navegador con su número y se
          envía por WhatsApp para que llegue a la farmacia.
   ========================================================================== */
(function () {
    'use strict';

    var CFG = window.CLINOVA_CONFIG || {};
    var LS = {
        cart: 'clinova_carrito_v1',
        cliente: 'clinova_cliente_v1',
        pedidos: 'clinova_pedidos_v1'
    };

    /* ------------------------------------------------------------------ */
    /* Utilidades                                                          */
    /* ------------------------------------------------------------------ */
    function $(sel, root) { return (root || document).querySelector(sel); }
    function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function money(n) {
        var v = Number(n || 0);
        return (CFG.SIMBOLO || 'Q') + ' ' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    function moneyShort(n) {
        var v = Number(n || 0);
        var dec = v % 1 === 0 ? 0 : 2;
        return (CFG.SIMBOLO || 'Q') + ' ' + v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: 2 });
    }

    function norm(s) {
        return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    }

    function store(key, value) {
        try {
            if (value === undefined) {
                var raw = localStorage.getItem(key);
                return raw ? JSON.parse(raw) : null;
            }
            localStorage.setItem(key, JSON.stringify(value));
        } catch (e) { return null; }
        return value;
    }

    function waLink(phone, text) {
        return 'https://wa.me/' + phone + (text ? '?text=' + encodeURIComponent(text) : '');
    }

    function track(evento, datos) {
        try { if (typeof window.fbq === 'function') window.fbq('track', evento, datos || {}); } catch (e) { /* sin pixel */ }
    }

    function apiOn() { return !!(CFG.API_URL && String(CFG.API_URL).trim()); }

    function api(accion, opts) {
        opts = opts || {};
        var url = CFG.API_URL + (CFG.API_URL.indexOf('?') > -1 ? '&' : '?') + 'a=' + encodeURIComponent(accion);
        if (opts.query) {
            Object.keys(opts.query).forEach(function (k) { url += '&' + k + '=' + encodeURIComponent(opts.query[k]); });
        }
        var ctrl = 'AbortController' in window ? new AbortController() : null;
        var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 15000) : null;
        return fetch(url, {
            method: opts.body ? 'POST' : 'GET',
            headers: opts.body ? { 'Content-Type': 'application/json' } : {},
            body: opts.body ? JSON.stringify(opts.body) : undefined,
            signal: ctrl ? ctrl.signal : undefined
        }).then(function (r) {
            return r.json().catch(function () { return { ok: false, error: 'Respuesta inválida del servidor' }; })
                .then(function (j) { if (j && typeof j === 'object') j._status = r.status; return j; });
        }).finally(function () { if (timer) clearTimeout(timer); });
    }

    /* ------------------------------------------------------------------ */
    /* Ilustración de frasco (SVG) por producto                            */
    /* ------------------------------------------------------------------ */
    var svgSeq = 0;
    function vial(color, presNombre, label) {
        var id = 'v' + (++svgSeq);
        var m = /(\d+)\s*ml/i.exec(presNombre || '');
        var ml = m ? parseInt(m[1], 10) : 10;
        var big = ml >= 50;
        var short = String(label || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
        if (short.length > 14) short = short.split(' ')[0];
        var fit = short.length > 9 ? ' textLength="' + (big ? 74 : 50) + '" lengthAdjust="spacingAndGlyphs"' : '';

        if (big) {
            return '<svg viewBox="0 0 120 200" aria-hidden="true">' +
                '<defs><linearGradient id="g' + id + '" x1="0" x2="1"><stop offset="0" stop-color="#5A2A0C"/><stop offset=".35" stop-color="#A0521C"/><stop offset=".6" stop-color="#7A3A12"/><stop offset="1" stop-color="#3E1A06"/></linearGradient>' +
                '<linearGradient id="c' + id + '" x1="0" x2="1"><stop offset="0" stop-color="#B9C0CC"/><stop offset=".45" stop-color="#F3F5F8"/><stop offset="1" stop-color="#9AA3B2"/></linearGradient></defs>' +
                '<rect x="38" y="6" width="44" height="14" rx="5" fill="' + color + '"/>' +
                '<rect x="36" y="18" width="48" height="16" rx="3" fill="url(#c' + id + ')"/>' +
                '<path d="M44 34h32v10c0 4 20 10 22 22v118c0 6-4 10-10 10H32c-6 0-10-4-10-10V66c2-12 22-18 22-22z" fill="url(#g' + id + ')"/>' +
                '<rect x="22" y="82" width="76" height="80" rx="3" fill="#fff"/>' +
                '<rect x="22" y="82" width="76" height="18" fill="' + color + '"/>' +
                '<text x="60" y="95" text-anchor="middle" font-family="Plus Jakarta Sans,Arial" font-size="9" font-weight="800" fill="#fff"' + fit + '>' + esc(short) + '</text>' +
                '<circle cx="60" cy="128" r="15" fill="none" stroke="' + color + '" stroke-width="2.5" opacity=".7"/>' +
                '<path d="M60 118v20M52 124l8 6 8-6M54 134l6-4 6 4" stroke="' + color + '" stroke-width="2" fill="none" stroke-linecap="round" opacity=".75"/>' +
                '<rect x="30" y="150" width="60" height="3" rx="1.5" fill="#E3E8F1"/>' +
                '<rect x="27" y="60" width="6" height="120" rx="3" fill="#fff" opacity=".18"/>' +
                '</svg>';
        }
        return '<svg viewBox="0 0 120 200" aria-hidden="true">' +
            '<defs><linearGradient id="g' + id + '" x1="0" x2="1"><stop offset="0" stop-color="#5A2A0C"/><stop offset=".35" stop-color="#A0521C"/><stop offset=".6" stop-color="#7A3A12"/><stop offset="1" stop-color="#3E1A06"/></linearGradient>' +
            '<linearGradient id="c' + id + '" x1="0" x2="1"><stop offset="0" stop-color="#B9C0CC"/><stop offset=".45" stop-color="#F3F5F8"/><stop offset="1" stop-color="#9AA3B2"/></linearGradient></defs>' +
            '<rect x="40" y="22" width="40" height="13" rx="5" fill="' + color + '"/>' +
            '<rect x="38" y="33" width="44" height="17" rx="3" fill="url(#c' + id + ')"/>' +
            '<path d="M44 50h32v8c0 3 12 6 12 14v112c0 6-4 10-10 10H42c-6 0-10-4-10-10V72c0-8 12-11 12-14z" fill="url(#g' + id + ')"/>' +
            '<rect x="32" y="96" width="56" height="70" rx="3" fill="#fff"/>' +
            '<rect x="32" y="96" width="56" height="16" fill="' + color + '"/>' +
            '<text x="60" y="107.5" text-anchor="middle" font-family="Plus Jakarta Sans,Arial" font-size="8" font-weight="800" fill="#fff"' + fit + '>' + esc(short) + '</text>' +
            '<circle cx="60" cy="137" r="12" fill="none" stroke="' + color + '" stroke-width="2.2" opacity=".7"/>' +
            '<path d="M60 129v16M54 134l6 5 6-5M55 142l5-3 5 3" stroke="' + color + '" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".75"/>' +
            '<rect x="38" y="156" width="44" height="3" rx="1.5" fill="#E3E8F1"/>' +
            '<rect x="36" y="74" width="5" height="105" rx="2.5" fill="#fff" opacity=".18"/>' +
            '</svg>';
    }

    // Foto del producto (subida desde el sistema) o, si no hay, la ilustración del frasco.
    function fotoDe(prod, pres) { return (pres && pres.foto) || (prod && prod.foto) || ''; }
    function media_(color, prod, pres) { return media(color, prod, pres); }
    function media(color, prod, pres) {
        var src = fotoDe(prod, pres);
        if (src) return '<img class="p-photo" src="' + esc(src) + '" alt="' + esc(prod.nombre + (pres ? ' ' + pres.nombre : '')) + '" loading="lazy">';
        return vial(color, pres ? pres.nombre : '', prod.corto || prod.nombre);
    }
    // Precio con el anterior tachado cuando hay promoción
    function precioHTML(pr, mult) {
        mult = mult || 1;
        var antes = Number(pr.precio_antes || 0);
        return (antes > Number(pr.precio) ? '<s class="price-old">' + moneyShort(antes * mult) + '</s> ' : '') + moneyShort(pr.precio * mult);
    }

    /* ------------------------------------------------------------------ */
    /* Estado                                                              */
    /* ------------------------------------------------------------------ */
    var S = {
        categorias: [],
        productos: [],
        catById: {},
        prodById: {},
        pres: {},             // id presentación → { prod, pres, cat }
        filtro: 'todas',
        busqueda: '',
        orden: 'categoria',
        variante: {},         // id producto → id presentación seleccionada
        cart: { items: [], nota: '' },
        cupon: null,          // { codigo, descuento, mensaje }
        enviando: false
    };

    function setCatalogo(data) {
        S.categorias = (data && data.categorias) || [];
        S.productos = (data && data.productos) || [];
        S.catById = {}; S.prodById = {}; S.pres = {};
        S.categorias.forEach(function (c) { S.catById[c.id] = c; });
        S.productos.forEach(function (p) {
            if (p.oculto) return;
            S.prodById[p.id] = p;
            (p.presentaciones || []).forEach(function (pr) {
                S.pres[pr.id] = { prod: p, pres: pr, cat: S.catById[p.categoria] || { nombre: '', color: '#1E88FF' } };
            });
        });
    }

    function cargarCatalogo() {
        var local = window.CLINOVA_CATALOGO;
        if (!apiOn()) { setCatalogo(local); return Promise.resolve(); }
        return api('catalogo').then(function (r) {
            if (r && r.productos) setCatalogo(r);
            else setCatalogo(local);
        }).catch(function () { setCatalogo(local); });
    }

    function stockDe(pres) {
        return (pres.stock === undefined || pres.stock === null) ? Infinity : Math.max(0, Number(pres.stock) || 0);
    }
    function maxQty(pres) { return Math.min(stockDe(pres), 99); }

    function productosVisibles(p) { return (p.presentaciones || []).length > 0; }

    function categoriaColor(id) { return (S.catById[id] && S.catById[id].color) || '#1E88FF'; }

    /* ------------------------------------------------------------------ */
    /* Carrito                                                             */
    /* ------------------------------------------------------------------ */
    function cargarCarrito() {
        var c = store(LS.cart);
        if (c && Array.isArray(c.items)) S.cart = { items: c.items, nota: c.nota || '' };
        sanearCarrito(false);
    }

    // Quita productos que ya no existen y ajusta cantidades al stock.
    function sanearCarrito(avisar) {
        var quitados = 0;
        S.cart.items = S.cart.items.filter(function (l) {
            var e = S.pres[l.pid];
            if (!e || stockDe(e.pres) === 0) { quitados++; return false; }
            l.qty = Math.max(1, Math.min(parseInt(l.qty, 10) || 1, maxQty(e.pres)));
            return true;
        });
        guardarCarrito();
        if (avisar && quitados) toast({ icon: 'fa-circle-info', title: 'Actualizamos tu carrito', text: 'Algunos productos ya no están disponibles.' });
    }

    function guardarCarrito() { store(LS.cart, S.cart); }

    function lineaDe(pid) {
        for (var i = 0; i < S.cart.items.length; i++) if (S.cart.items[i].pid === pid) return S.cart.items[i];
        return null;
    }
    function qtyEnCarrito(pid) { var l = lineaDe(pid); return l ? l.qty : 0; }

    function totalUnidades() { return S.cart.items.reduce(function (a, l) { return a + l.qty; }, 0); }

    function subtotal() {
        return S.cart.items.reduce(function (a, l) {
            var e = S.pres[l.pid];
            return a + (e ? Number(e.pres.precio) * l.qty : 0);
        }, 0);
    }

    function calcularTotales() {
        var sub = subtotal();
        var desc = S.cupon ? Math.min(Number(S.cupon.descuento) || 0, sub) : 0;
        var env = CFG.ENVIO || {};
        var envio = null;          // null = por confirmar
        var gratis = false;
        if (env.gratisDesde != null && sub - desc >= env.gratisDesde) { envio = 0; gratis = true; }
        else if (env.costo != null) envio = Number(env.costo);
        var total = sub - desc + (envio || 0);
        return { subtotal: sub, descuento: desc, envio: envio, envioGratis: gratis, total: total };
    }

    function agregar(pid, cant, opts) {
        opts = opts || {};
        var e = S.pres[pid];
        if (!e) return false;
        cant = cant || 1;
        var actual = qtyEnCarrito(pid);
        var max = maxQty(e.pres);
        if (actual + cant > max) {
            toast({ icon: 'fa-triangle-exclamation', title: max === 0 ? 'Producto agotado' : 'Sin más unidades', text: max === 0 ? 'Este producto no está disponible por ahora.' : 'Solo hay ' + max + ' unidad' + (max === 1 ? '' : 'es') + ' disponible' + (max === 1 ? '' : 's') + '.' });
            cant = Math.max(0, max - actual);
            if (!cant) return false;
        }
        var l = lineaDe(pid);
        if (l) l.qty += cant; else S.cart.items.push({ pid: pid, qty: cant });
        guardarCarrito();
        actualizarCarritoUI(true);
        track('AddToCart', { content_ids: [pid], content_name: e.prod.nombre + ' ' + e.pres.nombre, content_type: 'product', value: e.pres.precio * cant, currency: CFG.MONEDA || 'GTQ' });
        if (!opts.silencioso) {
            toast({
                icon: 'fa-check', title: 'Agregado al carrito',
                text: cant + ' × ' + e.prod.nombre + ' · ' + e.pres.nombre,
                actions: [
                    { label: 'Ver carrito', fn: function () { abrir('cartDrawer'); } },
                    { label: 'Pagar', primary: true, fn: abrirCheckout },
                    { label: 'Seguir', fn: function () { } }
                ],
                duration: 4500
            });
        }
        return true;
    }

    function cambiarCantidad(pid, delta) {
        var l = lineaDe(pid);
        var e = S.pres[pid];
        if (!e) return;
        if (!l) { if (delta > 0) agregar(pid, 1, { silencioso: true }); return; }
        var nueva = l.qty + delta;
        if (nueva > maxQty(e.pres)) {
            toast({ icon: 'fa-triangle-exclamation', title: 'Sin más unidades', text: 'Llegaste al máximo disponible.' });
            return;
        }
        if (nueva <= 0) S.cart.items.splice(S.cart.items.indexOf(l), 1);
        else l.qty = nueva;
        guardarCarrito();
        actualizarCarritoUI(false);
    }

    function quitar(pid) {
        var l = lineaDe(pid);
        if (!l) return;
        S.cart.items.splice(S.cart.items.indexOf(l), 1);
        guardarCarrito();
        actualizarCarritoUI(false);
    }

    function vaciarCarrito() {
        S.cart = { items: [], nota: '' };
        S.cupon = null;
        guardarCarrito();
        actualizarCarritoUI(false);
    }

    function actualizarCarritoUI(bump) {
        var n = totalUnidades();
        var badge = $('#cartCount');
        badge.textContent = n;
        badge.hidden = n === 0;
        if (bump) { badge.classList.remove('bump'); void badge.offsetWidth; badge.classList.add('bump'); }

        var bar = $('#mobileCartbar');
        bar.hidden = n === 0;
        document.body.classList.toggle('has-cartbar', n > 0);
        $('#mcbCount').textContent = n;
        $('#mcbTotal').textContent = money(subtotal());

        renderCarrito();
        refrescarControlesTienda();
    }

    /* ------------------------------------------------------------------ */
    /* Render: categorías, tienda                                          */
    /* ------------------------------------------------------------------ */
    function contarPorCategoria(id) {
        return S.productos.filter(function (p) { return p.categoria === id && S.prodById[p.id] && productosVisibles(p); }).length;
    }

    function renderCategorias() {
        $('#catGrid').innerHTML = S.categorias.map(function (c) {
            var n = contarPorCategoria(c.id);
            return '<button class="cat-card" style="--c:' + esc(c.color) + '" data-cat="' + esc(c.id) + '">' +
                '<span class="cat-card-icon"><i class="fas ' + esc(c.icono || 'fa-capsules') + '"></i></span>' +
                '<div><h3>' + esc(c.nombre) + '</h3><p>' + esc(c.descripcion || '') + '</p></div>' +
                '<span class="cat-card-foot">' + n + ' producto' + (n === 1 ? '' : 's') + ' <i class="fas fa-arrow-right"></i></span>' +
                '</button>';
        }).join('');

        var total = S.productos.filter(function (p) { return S.prodById[p.id] && productosVisibles(p); }).length;
        var chips = [{ id: 'todas', nombre: 'Todas', n: total }].concat(S.categorias.map(function (c) {
            return { id: c.id, nombre: c.corto || c.nombre, n: contarPorCategoria(c.id) };
        }));
        $('#catChips').innerHTML = chips.map(function (c) {
            var act = S.filtro === c.id;
            return '<button class="chip' + (act ? ' is-active' : '') + '" role="tab" aria-selected="' + act + '" data-chip="' + esc(c.id) + '">' +
                esc(c.nombre) + ' <span class="chip-count">' + c.n + '</span></button>';
        }).join('');

        $('#footerCats').innerHTML = S.categorias.map(function (c) {
            return '<li><a href="#tienda" data-cat="' + esc(c.id) + '">' + esc(c.nombre) + '</a></li>';
        }).join('');

        var precios = [];
        Object.keys(S.pres).forEach(function (k) { precios.push(Number(S.pres[k].pres.precio)); });
        if (precios.length) $('#heroDesde').textContent = moneyShort(Math.min.apply(null, precios));
        $('#heroCount').textContent = Object.keys(S.pres).length;
    }

    function presSeleccionada(p) {
        var id = S.variante[p.id];
        var pr = (p.presentaciones || []).filter(function (x) { return x.id === id; })[0];
        if (!pr) {
            pr = (p.presentaciones || []).filter(function (x) { return stockDe(x) > 0; })[0] || p.presentaciones[0];
            S.variante[p.id] = pr.id;
        }
        return pr;
    }

    function controlCompra(pr) {
        var q = qtyEnCarrito(pr.id);
        var max = maxQty(pr);
        if (max === 0) return '<button class="add-btn" disabled>Agotado</button>';
        if (q > 0) {
            return '<div class="stepper" data-pid="' + esc(pr.id) + '">' +
                '<button data-act="dec" aria-label="Quitar uno"><i class="fas ' + (q === 1 ? 'fa-trash-can' : 'fa-minus') + '"></i></button>' +
                '<span aria-live="polite">' + q + '</span>' +
                '<button data-act="inc" aria-label="Agregar uno"' + (q >= max ? ' disabled' : '') + '><i class="fas fa-plus"></i></button></div>';
        }
        return '<button class="add-btn" data-act="add" data-pid="' + esc(pr.id) + '"><i class="fas fa-plus"></i> Agregar</button>';
    }

    function avisoStock(pr) {
        var st = stockDe(pr);
        if (st === Infinity || st === 0) return '';
        if (st === 1) return '<span class="low-stock">Última unidad disponible</span>';
        if (st <= 5) return '<span class="low-stock">Quedan ' + st + ' unidades</span>';
        return '';
    }

    function tarjeta(p, i) {
        var cat = S.catById[p.categoria] || {};
        var color = cat.color || '#1E88FF';
        var pr = presSeleccionada(p);
        var agotado = (p.presentaciones || []).every(function (x) { return stockDe(x) === 0; });
        var variantes = p.presentaciones.length > 1
            ? '<div class="p-variants" role="group" aria-label="Presentación">' + p.presentaciones.map(function (x) {
                var corto = x.nombre.replace(/\s*\(.*?\)/, '').split('·').pop().trim();
                return '<button class="p-variant' + (x.id === pr.id ? ' is-active' : '') + '" data-act="variant" data-prod="' + esc(p.id) + '" data-pid="' + esc(x.id) + '"' + (stockDe(x) === 0 ? ' disabled' : '') + '>' + esc(corto) + '</button>';
            }).join('') + '</div>'
            : '';
        return '<article class="p-card" style="--c:' + esc(color) + ';animation-delay:' + Math.min(i * 35, 420) + 'ms" data-prod="' + esc(p.id) + '">' +
            '<button class="p-media" data-act="open" data-prod="' + esc(p.id) + '" data-pres="' + esc(pr.id) + '" aria-label="Ver detalle de ' + esc(p.nombre) + '">' +
            (p.etiqueta ? '<span class="p-badge' + (p.promo ? ' p-badge--promo' : '') + '">' + esc(p.etiqueta) + '</span>' : '') +
            (agotado ? '<span class="p-badge p-badge--out">Agotado</span>' : '') +
            media(color, p, pr) + '</button>' +
            '<div class="p-body">' +
            '<span class="p-cat">' + esc(cat.nombre || '') + '</span>' +
            '<button class="p-name" data-act="open" data-prod="' + esc(p.id) + '">' + esc(p.nombre) + '</button>' +
            '<span class="p-pres" data-role="pres">' + esc(pr.nombre) + '</span>' +
            variantes +
            '<span data-role="stock">' + avisoStock(pr) + '</span>' +
            '<div class="p-foot"><span class="price" data-role="price">' + precioHTML(pr) + '</span>' +
            '<span data-role="buy">' + controlCompra(pr) + '</span></div>' +
            '</div></article>';
    }

    function productosFiltrados() {
        var q = norm(S.busqueda);
        var lista = S.productos.filter(function (p) {
            if (!S.prodById[p.id] || !productosVisibles(p)) return false;
            if (S.filtro !== 'todas' && p.categoria !== S.filtro) return false;
            if (!q) return true;
            var cat = S.catById[p.categoria] || {};
            var texto = norm([p.nombre, p.etiqueta, p.descripcion, cat.nombre].concat(p.presentaciones.map(function (x) { return x.nombre; })).join(' '));
            return q.split(/\s+/).every(function (w) { return texto.indexOf(w) > -1; });
        });
        var precioMin = function (p) { return Math.min.apply(null, p.presentaciones.map(function (x) { return Number(x.precio); })); };
        if (S.orden === 'precio-asc') lista.sort(function (a, b) { return precioMin(a) - precioMin(b); });
        else if (S.orden === 'precio-desc') lista.sort(function (a, b) { return precioMin(b) - precioMin(a); });
        else if (S.orden === 'nombre') lista.sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); });
        return lista;
    }

    function renderTienda() {
        var lista = productosFiltrados();
        var cont = $('#shopResults');
        if (!lista.length) {
            cont.innerHTML = '<div class="empty"><i class="fas fa-magnifying-glass"></i><strong>No encontramos productos</strong>' +
                'Prueba con otra palabra o <button class="link-btn link-arrow" data-act="reset">ver todos los productos</button></div>';
            return;
        }
        var agrupar = S.orden === 'categoria';
        var html = '';
        if (agrupar) {
            S.categorias.forEach(function (c) {
                var deCat = lista.filter(function (p) { return p.categoria === c.id; });
                if (!deCat.length) return;
                html += '<div class="shop-group" id="grupo-' + esc(c.id) + '">' +
                    '<div class="shop-group-head"><span class="cat-card-icon" style="--c:' + esc(c.color) + '"><i class="fas ' + esc(c.icono) + '"></i></span>' +
                    '<div><h3>' + esc(c.nombre) + '</h3><p>' + deCat.length + ' producto' + (deCat.length === 1 ? '' : 's') + '</p></div><span class="shop-group-line"></span></div>' +
                    '<div class="product-grid">' + deCat.map(tarjeta).join('') + '</div></div>';
            });
            var sinCat = lista.filter(function (p) { return !S.catById[p.categoria]; });
            if (sinCat.length) html += '<div class="shop-group"><div class="product-grid">' + sinCat.map(tarjeta).join('') + '</div></div>';
        } else {
            html = '<div class="shop-group"><div class="product-grid">' + lista.map(tarjeta).join('') + '</div></div>';
        }
        cont.innerHTML = html;
    }

    // Actualiza solo precio/botones de las tarjetas (sin redibujar todo).
    function refrescarControlesTienda() {
        $$('#shopResults .p-card').forEach(function (card) {
            var p = S.prodById[card.getAttribute('data-prod')];
            if (!p) return;
            var pr = presSeleccionada(p);
            card.querySelector('[data-role="buy"]').innerHTML = controlCompra(pr);
            card.querySelector('[data-role="price"]').innerHTML = precioHTML(pr);
            card.querySelector('[data-role="pres"]').textContent = pr.nombre;
            var media = card.querySelector('.p-media');
            if (media.getAttribute('data-pres') !== pr.id) {
                var cat = S.catById[p.categoria] || {};
                var actual = media.querySelector('svg, img.p-photo');
                if (actual) actual.outerHTML = media_(cat.color || '#1E88FF', p, pr);
                media.setAttribute('data-pres', pr.id);
            }
            card.querySelector('[data-role="stock"]').innerHTML = avisoStock(pr);
            $$('.p-variant', card).forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-pid') === pr.id); });
        });
    }

    function filtrar(cat, desplazar) {
        S.filtro = cat;
        renderCategorias();
        renderTienda();
        if (desplazar) $('#tienda').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    /* ------------------------------------------------------------------ */
    /* Ficha de producto                                                   */
    /* ------------------------------------------------------------------ */
    var fichaQty = 1;
    function abrirFicha(prodId, presId) {
        var p = S.prodById[prodId];
        if (!p) return;
        if (presId && S.pres[presId]) S.variante[p.id] = presId;
        fichaQty = 1;
        renderFicha(p);
        abrir('productModal');
        var pr = presSeleccionada(p);
        track('ViewContent', { content_ids: [pr.id], content_name: p.nombre, content_type: 'product', value: pr.precio, currency: CFG.MONEDA || 'GTQ' });
    }

    function renderFicha(p) {
        var cat = S.catById[p.categoria] || {};
        var color = cat.color || '#1E88FF';
        var pr = presSeleccionada(p);
        var max = maxQty(pr);
        var enCarrito = qtyEnCarrito(pr.id);
        var disponible = Math.max(0, max - enCarrito);
        if (fichaQty > disponible) fichaQty = Math.max(1, disponible);
        $('#productModalBody').innerHTML =
            '<div class="pm">' +
            '<div class="pm-media' + (fotoDe(p, pr) ? ' has-photo' : '') + '" style="--c:' + esc(color) + '">' + media(color, p, pr) + '</div>' +
            '<div class="pm-info">' +
            '<span class="p-cat" style="--c:' + esc(color) + '">' + esc(cat.nombre || '') + (p.etiqueta ? ' · ' + esc(p.etiqueta) : '') + '</span>' +
            '<h3 id="pmTitle">' + esc(p.nombre) + '</h3>' +
            '<p class="pm-desc">' + esc(p.descripcion || '') + '</p>' +
            '<span class="pm-label">Presentación</span>' +
            '<div class="pm-options">' + p.presentaciones.map(function (x) {
                return '<button class="pm-option' + (x.id === pr.id ? ' is-active' : '') + '" data-pm-pres="' + esc(x.id) + '"' + (stockDe(x) === 0 ? ' disabled' : '') + '>' +
                    '<strong>' + esc(x.nombre) + (stockDe(x) === 0 ? ' — agotado' : '') + '</strong><span>' + precioHTML(x) + '</span></button>';
            }).join('') + '</div>' +
            avisoStock(pr) +
            (enCarrito ? '<span class="muted" style="font-size:.85rem"><i class="fas fa-bag-shopping"></i> Ya tienes ' + enCarrito + ' en el carrito</span>' : '') +
            '<div class="pm-buy">' +
            '<div class="stepper stepper--light"><button data-pm-qty="-1" aria-label="Menos"' + (fichaQty <= 1 ? ' disabled' : '') + '><i class="fas fa-minus"></i></button>' +
            '<span>' + fichaQty + '</span><button data-pm-qty="1" aria-label="Más"' + (fichaQty >= disponible ? ' disabled' : '') + '><i class="fas fa-plus"></i></button></div>' +
            '<button class="btn btn--orange btn--lg" data-pm-add' + (disponible <= 0 ? ' disabled' : '') + '><i class="fas fa-bag-shopping"></i> ' +
            (disponible <= 0 ? (max === 0 ? 'Agotado' : 'Máximo en carrito') : 'Agregar · ' + moneyShort(pr.precio * fichaQty)) + '</button>' +
            '</div>' +
            '<button class="pm-share" data-pm-share><i class="fas fa-link"></i> Copiar enlace de este producto</button>' +
            '<p class="pm-note"><i class="fas fa-circle-info"></i> Producto de uso profesional. Su aplicación debe hacerse bajo indicación de personal de salud.</p>' +
            '</div></div>';
        $('#productModal').setAttribute('data-prod', p.id);
    }

    /* ------------------------------------------------------------------ */
    /* Render: carrito                                                     */
    /* ------------------------------------------------------------------ */
    function renderCarrito() {
        var body = $('#cartBody'), foot = $('#cartFoot');
        var n = totalUnidades();
        $('#cartHeadCount').textContent = n ? '(' + n + ')' : '';
        if (!S.cart.items.length) {
            body.innerHTML = '<div class="cart-empty"><div class="cart-empty-icon"><i class="fas fa-bag-shopping"></i></div>' +
                '<h4>Tu carrito está vacío</h4><p>Agrega productos desde la tienda para armar tu pedido.</p>' +
                '<button class="btn btn--navy" data-go-shop><i class="fas fa-store"></i> Ir a la tienda</button></div>';
            foot.innerHTML = '';
            foot.hidden = true;
            return;
        }
        foot.hidden = false;
        body.innerHTML = S.cart.items.map(function (l) {
            var e = S.pres[l.pid];
            var max = maxQty(e.pres);
            return '<div class="cart-line">' +
                '<div class="cart-thumb" style="--c:' + esc(e.cat.color) + '">' + media(e.cat.color, e.prod, e.pres) + '</div>' +
                '<div class="cart-info"><strong>' + esc(e.prod.nombre) + '</strong><small>' + esc(e.pres.nombre) + '</small>' +
                '<div class="cart-row"><div class="stepper stepper--light" data-pid="' + esc(l.pid) + '">' +
                '<button data-act="dec" aria-label="Quitar uno"><i class="fas fa-minus"></i></button><span>' + l.qty + '</span>' +
                '<button data-act="inc" aria-label="Agregar uno"' + (l.qty >= max ? ' disabled' : '') + '><i class="fas fa-plus"></i></button></div>' +
                '<button class="remove-btn" data-remove="' + esc(l.pid) + '"><i class="far fa-trash-can"></i> Quitar</button></div>' +
                (stockDe(e.pres) === 1 ? '<span class="low-stock">Última unidad disponible</span>' : '') +
                '</div>' +
                '<div class="cart-line-price">' + money(e.pres.precio * l.qty) + (l.qty > 1 ? '<small>' + money(e.pres.precio) + ' c/u</small>' : '') + '</div>' +
                '</div>';
        }).join('') +
            '<div class="cart-note"><label for="cartNota">Nota para tu pedido <span class="muted">(opcional)</span></label>' +
            '<textarea id="cartNota" maxlength="300" placeholder="Ej.: es para regalo, entregar por la tarde…">' + esc(S.cart.nota) + '</textarea></div>';

        var t = calcularTotales();
        var env = CFG.ENVIO || {};
        var barra = '';
        if (env.gratisDesde != null) {
            var falta = Math.max(0, env.gratisDesde - (t.subtotal - t.descuento));
            var pct = Math.min(100, ((t.subtotal - t.descuento) / env.gratisDesde) * 100);
            barra = '<div class="ship-progress">' + (falta > 0
                ? 'Te faltan <strong>' + money(falta) + '</strong> para el envío gratis'
                : '<strong><i class="fas fa-truck-fast"></i> ¡Tienes envío gratis!</strong>') +
                '<div class="ship-bar"><span style="width:' + pct + '%"></span></div></div>';
        }
        foot.innerHTML = barra +
            '<div class="totals">' +
            '<div><span>Subtotal</span><span>' + money(t.subtotal) + '</span></div>' +
            '<div class="muted-row"><span>Envío</span><span>' + textoEnvio(t) + '</span></div>' +
            '<div class="grand"><span>Total</span><span>' + money(t.total) + '</span></div></div>' +
            '<button class="btn btn--orange btn--lg btn--block" data-checkout><i class="fas fa-lock"></i> Finalizar pedido</button>' +
            '<button class="btn btn--outline btn--block" style="margin-top:.5rem" data-go-shop>Seguir comprando</button>';
    }

    function textoEnvio(t) {
        if (t.envio === 0) return t.envioGratis ? 'Gratis' : money(0);
        if (t.envio == null) return 'Se confirma por WhatsApp';
        return money(t.envio);
    }

    /* ------------------------------------------------------------------ */
    /* Checkout                                                            */
    /* ------------------------------------------------------------------ */
    function abrirCheckout() {
        sanearCarrito(true);
        if (!S.cart.items.length) { abrir('cartDrawer'); return; }
        cerrar('cartDrawer', true);
        renderCheckout();
        abrir('checkoutModal');
        var t = calcularTotales();
        track('InitiateCheckout', { value: t.total, currency: CFG.MONEDA || 'GTQ', num_items: totalUnidades(), content_ids: S.cart.items.map(function (l) { return l.pid; }) });
        setTimeout(function () { var f = $('#coNombre'); if (f && !f.value) f.focus({ preventScroll: true }); }, 350);
    }

    function resumenHTML() {
        var t = calcularTotales();
        var cupon = (apiOn() && CFG.CUPONES)
            ? '<div><div class="coupon"><input id="coCupon" placeholder="Cupón de descuento" value="' + esc(S.cupon ? S.cupon.codigo : '') + '" maxlength="30" aria-label="Cupón de descuento">' +
            '<button type="button" class="btn btn--outline btn--sm" data-cupon>' + (S.cupon ? 'Quitar' : 'Aplicar') + '</button></div></div>' +
            '<p class="coupon-msg" id="coCuponMsg"></p>'
            : '';
        return '<h4>Resumen del pedido</h4>' +
            '<div class="co-items">' + S.cart.items.map(function (l) {
                var e = S.pres[l.pid];
                return '<div class="co-item"><div class="cart-thumb" style="--c:' + esc(e.cat.color) + '">' + media(e.cat.color, e.prod, e.pres) + '<b>' + l.qty + '</b></div>' +
                    '<div><strong>' + esc(e.prod.nombre) + '</strong><small>' + esc(e.pres.nombre) + '</small></div>' +
                    '<span>' + money(e.pres.precio * l.qty) + '</span></div>';
            }).join('') + '</div>' +
            cupon +
            '<div class="totals" id="coTotals">' + totalesHTML(t) + '</div>' +
            '<p class="co-legal"><i class="fas fa-shield-halved"></i> No necesitas crear cuenta. Tus datos solo se usan para entregar tu pedido.</p>';
    }

    function totalesHTML(t) {
        return '<div><span>Subtotal</span><span>' + money(t.subtotal) + '</span></div>' +
            (t.descuento ? '<div class="discount"><span>Cupón ' + esc(S.cupon.codigo) + '</span><span>− ' + money(t.descuento) + '</span></div>' : '') +
            '<div class="muted-row"><span>Envío</span><span>' + textoEnvio(t) + '</span></div>' +
            '<div class="grand"><span>Total</span><span>' + money(t.total) + '</span></div>';
    }

    function renderCheckout() {
        var c = store(LS.cliente) || {};
        var deps = (window.CLINOVA_DEPARTAMENTOS || []).map(function (d) {
            return '<option' + (c.departamento === d ? ' selected' : '') + '>' + esc(d) + '</option>';
        }).join('');
        var pagos = (CFG.METODOS_PAGO || []).map(function (m, i) {
            var sel = c.pago ? c.pago === m.id : i === 0;
            return '<label class="pay-option"><input type="radio" name="pago" value="' + esc(m.id) + '"' + (sel ? ' checked' : '') + '>' +
                '<i class="fas ' + esc(m.icono || 'fa-wallet') + '"></i><strong>' + esc(m.nombre) + '</strong></label>';
        }).join('');

        $('#checkoutBody').innerHTML =
            '<div class="co">' +
            '<form class="co-form" id="coForm" novalidate>' +
            '<h3 id="coTitle">Finalizar pedido</h3>' +
            '<p>Completa tus datos y te confirmamos el pedido por WhatsApp.</p>' +

            '<div class="co-step"><span>1</span> Tus datos</div>' +
            '<div class="fields">' +
            campo('coNombre', 'Nombre completo', '<input id="coNombre" name="nombre" autocomplete="name" required maxlength="80" value="' + esc(c.nombre || '') + '">', true) +
            campo('coTel', 'WhatsApp', '<div class="phone-input"><span>+502</span><input id="coTel" name="telefono" inputmode="numeric" autocomplete="tel-national" maxlength="9" placeholder="5555 5555" required value="' + esc(c.telefono || '') + '"></div>') +
            campo('coCorreo', 'Correo <em>(opcional)</em>', '<input id="coCorreo" name="correo" type="email" autocomplete="email" maxlength="100" value="' + esc(c.correo || '') + '">') +
            '</div>' +

            '<div class="co-step"><span>2</span> Entrega</div>' +
            '<div class="fields">' +
            campo('coDep', 'Departamento', '<select id="coDep" name="departamento" required><option value="">Selecciona…</option>' + deps + '</select>') +
            campo('coMuni', 'Municipio', '<input id="coMuni" name="municipio" autocomplete="address-level2" required maxlength="60" value="' + esc(c.municipio || '') + '">') +
            campo('coDir', 'Dirección', '<input id="coDir" name="direccion" autocomplete="street-address" required maxlength="160" placeholder="Calle, avenida, número, zona" value="' + esc(c.direccion || '') + '">', true) +
            campo('coRef', 'Referencias <em>(opcional)</em>', '<input id="coRef" name="referencias" maxlength="160" placeholder="Color de casa, punto de referencia…" value="' + esc(c.referencias || '') + '">', true) +
            campo('coNit', 'NIT', '<input id="coNit" name="nit" maxlength="15" value="' + esc(c.nit || 'CF') + '">') +
            '</div>' +

            '<div class="co-step"><span>3</span> Método de pago</div>' +
            '<div class="pay-options">' + pagos + '</div>' +

            '<div class="hp" aria-hidden="true"><label>No llenar <input name="website" tabindex="-1" autocomplete="off"></label></div>' +
            '<div id="coAlert"></div>' +
            '<button type="submit" class="btn btn--orange btn--lg btn--block" style="margin-top:1.4rem" id="coSubmit"><i class="fas fa-check"></i> Confirmar pedido</button>' +
            '<button type="button" class="btn btn--outline btn--block" style="margin-top:.5rem" data-back-cart><i class="fas fa-arrow-left"></i> Volver al carrito</button>' +
            '</form>' +
            '<div class="co-summary" id="coSummary">' + resumenHTML() + '</div>' +
            '</div>';
    }

    function campo(id, label, control, full) {
        return '<div class="field' + (full ? ' field--full' : '') + '"><label for="' + id + '">' + label + '</label>' + control + '<span class="field-error" data-err-for="' + id + '"></span></div>';
    }

    function leerFormulario(form) {
        var fd = new FormData(form);
        var tel = String(fd.get('telefono') || '').replace(/\D/g, '');
        return {
            nombre: String(fd.get('nombre') || '').trim(),
            telefono: tel,
            correo: String(fd.get('correo') || '').trim(),
            departamento: String(fd.get('departamento') || ''),
            municipio: String(fd.get('municipio') || '').trim(),
            direccion: String(fd.get('direccion') || '').trim(),
            referencias: String(fd.get('referencias') || '').trim(),
            nit: (String(fd.get('nit') || '').trim() || 'CF').toUpperCase(),
            pago: String(fd.get('pago') || ''),
            hp: String(fd.get('website') || '')
        };
    }

    function validar(d) {
        var err = {};
        if (d.nombre.length < 3) err.coNombre = 'Escribe tu nombre completo.';
        if (!/^\d{8}$/.test(d.telefono)) err.coTel = 'Escribe un número de 8 dígitos.';
        if (d.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.correo)) err.coCorreo = 'Revisa el correo.';
        if (!d.departamento) err.coDep = 'Selecciona tu departamento.';
        if (d.municipio.length < 2) err.coMuni = 'Escribe tu municipio.';
        if (d.direccion.length < 6) err.coDir = 'Escribe una dirección más completa.';
        if (!/^(CF|[0-9]{1,12}-?[0-9Kk]?)$/i.test(d.nit)) err.coNit = 'Escribe un NIT válido o CF.';
        if (!d.pago) err.pago = 'Selecciona un método de pago.';
        return err;
    }

    function mostrarErrores(form, err) {
        $$('.field', form).forEach(function (f) { f.classList.remove('has-error'); });
        $$('[data-err-for]', form).forEach(function (s) { s.textContent = ''; });
        var primero = null;
        Object.keys(err).forEach(function (id) {
            var span = form.querySelector('[data-err-for="' + id + '"]');
            if (span) {
                span.textContent = err[id];
                span.parentNode.classList.add('has-error');
                if (!primero) primero = document.getElementById(id);
            }
        });
        if (err.pago) $('#coAlert').innerHTML = '<div class="form-alert">' + esc(err.pago) + '</div>';
        if (primero) primero.focus();
    }

    function generarNumero() {
        var d = new Date();
        var ymd = String(d.getFullYear()).slice(2) + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);
        var abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
        var rnd = '';
        var bytes = (window.crypto && crypto.getRandomValues) ? crypto.getRandomValues(new Uint8Array(4)) : [0, 0, 0, 0].map(function () { return Math.random() * 255; });
        for (var i = 0; i < 4; i++) rnd += abc[bytes[i] % abc.length];
        return (CFG.PREFIJO_PEDIDO || 'CL') + '-' + ymd + '-' + rnd;
    }

    function enviarPedido(e) {
        e.preventDefault();
        if (S.enviando) return;
        var form = e.target;
        $('#coAlert').innerHTML = '';
        var d = leerFormulario(form);
        if (d.hp) return; // bot
        var err = validar(d);
        if (Object.keys(err).length) { mostrarErrores(form, err); return; }
        mostrarErrores(form, {});

        var cliente = { nombre: d.nombre, telefono: d.telefono, correo: d.correo, departamento: d.departamento, municipio: d.municipio, direccion: d.direccion, referencias: d.referencias, nit: d.nit, pago: d.pago };
        store(LS.cliente, cliente);
        var notaEl = $('#cartNota');
        if (notaEl) S.cart.nota = notaEl.value;

        var btn = $('#coSubmit');
        S.enviando = true;
        btn.disabled = true;
        btn.innerHTML = '<span class="spin"></span> Enviando pedido…';

        var items = S.cart.items.map(function (l) { return { presentacion: l.pid, cantidad: l.qty }; });

        var fin = function () {
            S.enviando = false;
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-check"></i> Confirmar pedido';
        };

        if (apiOn()) {
            api('pedido', { body: { items: items, cupon: S.cupon ? S.cupon.codigo : '', cliente: cliente, nota: S.cart.nota, website: d.hp } })
                .then(function (r) {
                    fin();
                    // Si el sistema falla (error del servidor), el pedido no se pierde: sale por WhatsApp
                    if (!r || (!r.ok && (!r._status || r._status >= 500))) {
                        finalizarPedido(construirPedido(generarNumero(), cliente, null), false);
                        return;
                    }
                    if (!r.ok) {
                        $('#coAlert').innerHTML = '<div class="form-alert">' + esc((r && (r.error || r.mensaje)) || 'No pudimos registrar tu pedido. Intenta de nuevo.') + '</div>';
                        if (r && r.recargar) cargarCatalogo().then(function () { sanearCarrito(true); renderTienda(); $('#coSummary').innerHTML = resumenHTML(); });
                        return;
                    }
                    finalizarPedido(construirPedido(r.numero || generarNumero(), cliente, r), true);
                })
                .catch(function () {
                    // Sin conexión con el sistema: se envía por WhatsApp como antes
                    fin();
                    finalizarPedido(construirPedido(generarNumero(), cliente, null), false);
                });
        } else {
            setTimeout(function () {
                fin();
                finalizarPedido(construirPedido(generarNumero(), cliente, null), false);
            }, 450);
        }
    }

    function construirPedido(numero, cliente, resp) {
        var t = calcularTotales();
        var pagoNombre = ((CFG.METODOS_PAGO || []).filter(function (m) { return m.id === cliente.pago; })[0] || {}).nombre || cliente.pago;
        return {
            numero: numero,
            fecha: new Date().toISOString(),
            estado: (resp && resp.estado) || 'Pendiente',
            canal: 'web',
            registrado: !!resp,
            items: S.cart.items.map(function (l) {
                var e = S.pres[l.pid];
                return { pid: l.pid, producto: e.prod.nombre, presentacion: e.pres.nombre, precio: Number(e.pres.precio), cantidad: l.qty };
            }),
            subtotal: resp && resp.subtotal != null ? resp.subtotal : t.subtotal,
            descuento: resp && resp.descuento != null ? resp.descuento : t.descuento,
            cupon: S.cupon ? S.cupon.codigo : '',
            envio: resp && resp.envio !== undefined ? resp.envio : t.envio,
            total: resp && resp.total != null ? resp.total : t.total,
            nota: S.cart.nota || '',
            cliente: cliente,
            pagoNombre: pagoNombre
        };
    }

    function mensajeWhatsApp(p) {
        var c = p.cliente;
        var L = [];
        L.push('*Nuevo pedido ' + p.numero + '*');
        L.push('');
        L.push('*Productos*');
        p.items.forEach(function (i) {
            L.push('• ' + i.cantidad + ' × ' + i.producto + ', ' + i.presentacion + ' — ' + money(i.precio * i.cantidad));
        });
        L.push('');
        L.push('Subtotal: ' + money(p.subtotal));
        if (p.descuento) L.push('Cupón ' + p.cupon + ': − ' + money(p.descuento));
        L.push('Envío: ' + (p.envio == null ? 'por confirmar' : (p.envio === 0 ? 'gratis' : money(p.envio))));
        L.push('*Total: ' + money(p.total) + '*');
        L.push('');
        L.push('*Cliente:* ' + c.nombre);
        L.push('*WhatsApp:* ' + c.telefono.replace(/(\d{4})(\d{4})/, '$1-$2'));
        if (c.correo) L.push('*Correo:* ' + c.correo);
        L.push('*Entrega:* ' + c.direccion + ', ' + c.municipio + ', ' + c.departamento);
        if (c.referencias) L.push('*Referencias:* ' + c.referencias);
        L.push('*NIT:* ' + c.nit);
        L.push('*Pago:* ' + p.pagoNombre);
        if (p.nota) L.push('*Nota:* ' + p.nota);
        return L.join('\n');
    }

    function guardarEnMisPedidos(p) {
        var lista = store(LS.pedidos) || [];
        lista.unshift(p);
        store(LS.pedidos, lista.slice(0, 30));
    }

    function finalizarPedido(p, registrado) {
        guardarEnMisPedidos(p);
        track(registrado ? 'Purchase' : 'Lead', { value: p.total, currency: CFG.MONEDA || 'GTQ', content_ids: p.items.map(function (i) { return i.pid; }), num_items: p.items.reduce(function (a, i) { return a + i.cantidad; }, 0) });
        vaciarCarrito();
        renderTienda();
        var wa = waLink(CFG.WHATSAPP_PEDIDOS, mensajeWhatsApp(p));
        $('#checkoutBody').innerHTML =
            '<div class="done">' +
            '<div class="done-icon"><i class="fas fa-check"></i></div>' +
            '<h3>' + (registrado ? '¡Pedido recibido!' : '¡Pedido listo!') + '</h3>' +
            '<p>Gracias, ' + esc(p.cliente.nombre.split(' ')[0]) + '. Este es tu número de pedido:</p>' +
            '<div class="order-no"><span id="doneNo">' + esc(p.numero) + '</span><button data-copy="' + esc(p.numero) + '" aria-label="Copiar número"><i class="far fa-copy"></i></button></div>' +
            (registrado ? '' : '<div class="done-warn"><i class="fas fa-circle-exclamation"></i><span>Para que recibamos tu pedido, <strong>envíalo por WhatsApp</strong> con el botón de abajo. El mensaje ya va escrito.</span></div>') +
            '<div class="done-box"><div class="totals">' +
            p.items.map(function (i) { return '<div><span>' + i.cantidad + ' × ' + esc(i.producto) + ' <span class="muted">(' + esc(i.presentacion) + ')</span></span><span>' + money(i.precio * i.cantidad) + '</span></div>'; }).join('') +
            '<div class="grand"><span>Total</span><span>' + money(p.total) + '</span></div></div></div>' +
            '<div class="done-actions">' +
            '<a class="btn btn--wa btn--lg" href="' + esc(wa) + '" target="_blank" rel="noopener"><i class="fab fa-whatsapp"></i> ' + (registrado ? 'Enviar detalle por WhatsApp' : 'Enviar pedido por WhatsApp') + '</a>' +
            '<button class="btn btn--outline" data-close-checkout>Seguir comprando</button>' +
            '</div>' +
            '<p class="done-hint">Puedes ver este pedido cuando quieras en <button class="link-btn link-arrow" data-open-pedidos>Mis pedidos</button></p>' +
            '</div>';
    }

    function aplicarCupon() {
        var input = $('#coCupon'), msg = $('#coCuponMsg');
        if (!input) return;
        if (S.cupon) {
            S.cupon = null;
            $('#coSummary').innerHTML = resumenHTML();
            return;
        }
        var codigo = input.value.trim().toUpperCase();
        if (!codigo) return;
        msg.className = 'coupon-msg';
        msg.textContent = 'Validando…';
        api('cupon', { body: { codigo: codigo, items: S.cart.items.map(function (l) { return { presentacion: l.pid, cantidad: l.qty }; }) } })
            .then(function (r) {
                if (r && r.ok) {
                    S.cupon = { codigo: codigo, descuento: Number(r.descuento) || 0, mensaje: r.mensaje || '' };
                    $('#coSummary').innerHTML = resumenHTML();
                    var m2 = $('#coCuponMsg'); m2.className = 'coupon-msg is-ok'; m2.textContent = r.mensaje || 'Cupón aplicado.';
                } else {
                    msg.className = 'coupon-msg is-error';
                    msg.textContent = (r && (r.error || r.mensaje)) || 'Este cupón no es válido.';
                }
            })
            .catch(function () { msg.className = 'coupon-msg is-error'; msg.textContent = 'No pudimos validar el cupón.'; });
    }

    /* ------------------------------------------------------------------ */
    /* Mis pedidos                                                         */
    /* ------------------------------------------------------------------ */
    function abrirPedidos() {
        cerrarTodo(true);
        renderPedidos();
        abrir('ordersDrawer');
        if (apiOn()) refrescarEstados();
    }

    function claseEstado(e) { return 'status--' + norm(e || 'pendiente').replace(/\s+/g, '-'); }

    function renderPedidos() {
        var lista = store(LS.pedidos) || [];
        var body = $('#ordersBody');
        if (!lista.length) {
            body.innerHTML = '<div class="cart-empty"><div class="cart-empty-icon"><i class="fas fa-receipt"></i></div>' +
                '<h4>Aún no tienes pedidos</h4><p>Los pedidos que hagas desde este dispositivo aparecerán aquí.</p>' +
                '<button class="btn btn--navy" data-go-shop><i class="fas fa-store"></i> Ir a la tienda</button></div>';
            return;
        }
        body.innerHTML = lista.map(function (p, idx) {
            var fecha = new Date(p.fecha);
            var f = isNaN(fecha) ? '' : fecha.toLocaleDateString('es-GT', { day: '2-digit', month: 'short', year: 'numeric' }) + ' · ' + fecha.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' });
            return '<div class="order-card">' +
                '<div class="order-card-head"><div><strong>' + esc(p.numero) + '</strong><small>' + esc(f) + '</small></div>' +
                '<span class="status ' + claseEstado(p.estado) + '">' + esc(p.estado || 'Pendiente') + '</span></div>' +
                '<ul>' + p.items.map(function (i) { return '<li>' + i.cantidad + ' × ' + esc(i.producto) + ' <span class="muted">(' + esc(i.presentacion) + ')</span></li>'; }).join('') + '</ul>' +
                '<div class="order-card-foot"><strong>' + money(p.total) + '</strong>' +
                '<a class="btn btn--wa btn--sm" href="' + esc(waLink(CFG.WHATSAPP_PEDIDOS, p.registrado ? 'Hola, quiero consultar mi pedido ' + p.numero : mensajeWhatsApp(p))) + '" target="_blank" rel="noopener"><i class="fab fa-whatsapp"></i> ' + (p.registrado ? 'Consultar' : 'Enviar') + '</a>' +
                '<button class="btn btn--outline btn--sm" data-reorder="' + idx + '" title="Agregar estos productos al carrito"><i class="fas fa-rotate-right"></i> Repetir</button>' +
                '</div></div>';
        }).join('');
    }

    function refrescarEstados() {
        var lista = store(LS.pedidos) || [];
        var pendientes = lista.filter(function (p) { return p.registrado && !/entregado|cancelado/i.test(p.estado || ''); });
        if (!pendientes.length) return;
        Promise.all(pendientes.map(function (p) {
            return api('estado', { query: { numero: p.numero } }).then(function (r) {
                if (r && r.ok && r.estado) p.estado = r.estado;
            }).catch(function () { });
        })).then(function () {
            store(LS.pedidos, lista);
            if ($('#ordersDrawer').classList.contains('is-open')) renderPedidos();
        });
    }

    function repetirPedido(idx) {
        var p = (store(LS.pedidos) || [])[idx];
        if (!p) return;
        var n = 0;
        p.items.forEach(function (i) { if (S.pres[i.pid] && agregar(i.pid, i.cantidad, { silencioso: true })) n++; });
        if (n) { cerrar('ordersDrawer', true); abrir('cartDrawer'); }
        else toast({ icon: 'fa-circle-info', title: 'Productos no disponibles', text: 'Los productos de ese pedido ya no están en la tienda.' });
    }

    /* ------------------------------------------------------------------ */
    /* Galería y visor                                                     */
    /* ------------------------------------------------------------------ */
    var galeriaMostradas = 0;
    var GAL_PASO = 12;
    function renderGaleria() {
        var total = CFG.GALERIA_TOTAL || 0;
        var hasta = Math.min(total, galeriaMostradas + GAL_PASO);
        var html = '';
        for (var i = galeriaMostradas + 1; i <= hasta; i++) {
            html += '<button class="g-item" data-gal="' + i + '" aria-label="Ver imagen ' + i + ' y consultar"><img src="assets/images/feed/imagen' + i + '.jpeg" alt="Producto Clinova ' + i + '" loading="lazy" onerror="this.closest(\'.g-item\').remove()"></button>';
        }
        $('#gallery').insertAdjacentHTML('beforeend', html);
        galeriaMostradas = hasta;
        $('#galleryMore').hidden = galeriaMostradas >= total;
        if (!total) $('#galeria').hidden = true;
    }

    function abrirVisor(src, alt, acciones) {
        $('#viewerImg').src = src;
        $('#viewerImg').alt = alt || '';
        $('#viewerActions').innerHTML = acciones || '';
        abrir('viewerModal');
    }

    function abrirLista() {
        abrirVisor('assets/images/lista-precios.jpg', 'Lista de precios Clinova',
            '<button class="btn btn--orange" data-close-viewer-shop><i class="fas fa-store"></i> Comprar en la tienda</button>' +
            '<a class="btn btn--white" href="assets/images/lista-precios.jpg" download="Clinova-lista-de-precios.jpg"><i class="fas fa-download"></i> Descargar</a>');
    }

    /* ------------------------------------------------------------------ */
    /* Overlays (drawers / modales)                                        */
    /* ------------------------------------------------------------------ */
    var abiertos = [];
    var ultimoFoco = null;

    function abrir(id) {
        var el = document.getElementById(id);
        if (!el) return;
        if (!abiertos.length) ultimoFoco = document.activeElement;
        if (abiertos.indexOf(id) === -1) abiertos.push(id);
        el.classList.add('is-open');
        el.setAttribute('aria-hidden', 'false');
        $('#backdrop').hidden = false;
        document.body.classList.add('is-locked');
        $('#waMenu').hidden = true;
        $('#toasts').innerHTML = '';
        setTimeout(function () {
            var f = el.querySelector('[data-close]');
            if (el.classList.contains('drawer')) el.focus({ preventScroll: true });
            else if (f) f.focus({ preventScroll: true });
        }, 60);
    }

    function cerrar(id, sinFoco) {
        var el = document.getElementById(id);
        if (!el) return;
        el.classList.remove('is-open');
        el.setAttribute('aria-hidden', 'true');
        abiertos = abiertos.filter(function (x) { return x !== id; });
        if (!abiertos.length) {
            $('#backdrop').hidden = true;
            document.body.classList.remove('is-locked');
            if (!sinFoco && ultimoFoco && ultimoFoco.focus) ultimoFoco.focus({ preventScroll: true });
        }
        if (id === 'viewerModal') setTimeout(function () { if (!el.classList.contains('is-open')) $('#viewerImg').src = ''; }, 250);
    }

    function cerrarTodo(sinFoco) { abiertos.slice().forEach(function (id) { cerrar(id, sinFoco); }); }

    /* ------------------------------------------------------------------ */
    /* Avisos (toasts)                                                     */
    /* ------------------------------------------------------------------ */
    function toast(o) {
        var box = $('#toasts');
        while (box.children.length >= 2) box.removeChild(box.firstChild);
        var el = document.createElement('div');
        el.className = 'toast';
        el.setAttribute('role', 'status');
        el.innerHTML = '<div class="toast-row"><i class="fas ' + esc(o.icon || 'fa-check') + '"></i><div><strong>' + esc(o.title || '') + '</strong>' +
            (o.text ? '<small>' + esc(o.text) + '</small>' : '') + '</div></div>' +
            (o.actions ? '<div class="toast-actions">' + o.actions.map(function (a, i) {
                return '<button data-i="' + i + '"' + (a.primary ? ' class="is-primary"' : '') + '>' + esc(a.label) + '</button>';
            }).join('') + '</div>' : '');
        var quitarToast = function () {
            if (!el.parentNode) return;
            el.classList.add('is-leaving');
            setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
        };
        el.addEventListener('click', function (ev) {
            var b = ev.target.closest('button[data-i]');
            if (!b) return;
            o.actions[+b.getAttribute('data-i')].fn();
            quitarToast();
        });
        box.appendChild(el);
        var timer = setTimeout(quitarToast, o.duration || 3200);
        el.addEventListener('mouseenter', function () { clearTimeout(timer); });
        el.addEventListener('mouseleave', function () { timer = setTimeout(quitarToast, 1800); });
    }

    /* ------------------------------------------------------------------ */
    /* Eventos                                                             */
    /* ------------------------------------------------------------------ */
    function manejarAccionStepper(target) {
        var stp = target.closest('.stepper[data-pid]');
        var btn = target.closest('[data-act]');
        if (!btn) return false;
        var act = btn.getAttribute('data-act');
        if (act === 'inc' && stp) { cambiarCantidad(stp.getAttribute('data-pid'), 1); return true; }
        if (act === 'dec' && stp) { cambiarCantidad(stp.getAttribute('data-pid'), -1); return true; }
        return false;
    }

    function enlazarEventos() {
        // Tienda
        $('#shopResults').addEventListener('click', function (e) {
            if (manejarAccionStepper(e.target)) return;
            var b = e.target.closest('[data-act]');
            if (!b) return;
            var act = b.getAttribute('data-act');
            if (act === 'add') agregar(b.getAttribute('data-pid'), 1);
            else if (act === 'open') abrirFicha(b.getAttribute('data-prod'));
            else if (act === 'variant') { S.variante[b.getAttribute('data-prod')] = b.getAttribute('data-pid'); refrescarControlesTienda(); }
            else if (act === 'reset') { S.busqueda = ''; $('#buscar').value = ''; filtrar('todas'); }
        });

        $('#catChips').addEventListener('click', function (e) {
            var b = e.target.closest('[data-chip]');
            if (b) filtrar(b.getAttribute('data-chip'));
        });

        document.addEventListener('click', function (e) {
            var cat = e.target.closest('[data-cat]');
            if (cat) { e.preventDefault(); cerrarTodo(true); filtrar(cat.getAttribute('data-cat'), true); }
        });

        var tBusqueda;
        $('#buscar').addEventListener('input', function (e) {
            clearTimeout(tBusqueda);
            tBusqueda = setTimeout(function () {
                S.busqueda = e.target.value;
                if (S.busqueda && S.filtro !== 'todas') { S.filtro = 'todas'; renderCategorias(); }
                renderTienda();
            }, 160);
        });
        $('#ordenar').addEventListener('change', function (e) { S.orden = e.target.value; renderTienda(); });

        $('#btnBuscarHeader').addEventListener('click', function () {
            $('#tienda').scrollIntoView({ behavior: 'smooth' });
            setTimeout(function () { $('#buscar').focus({ preventScroll: true }); }, 450);
        });

        // Ficha
        $('#productModal').addEventListener('click', function (e) {
            var p = S.prodById[$('#productModal').getAttribute('data-prod')];
            if (!p) return;
            var opt = e.target.closest('[data-pm-pres]');
            if (opt) { S.variante[p.id] = opt.getAttribute('data-pm-pres'); fichaQty = 1; renderFicha(p); refrescarControlesTienda(); return; }
            var q = e.target.closest('[data-pm-qty]');
            if (q) { fichaQty = Math.max(1, fichaQty + parseInt(q.getAttribute('data-pm-qty'), 10)); renderFicha(p); return; }
            if (e.target.closest('[data-pm-add]')) {
                var pr = presSeleccionada(p);
                if (agregar(pr.id, fichaQty)) cerrar('productModal');
                return;
            }
            if (e.target.closest('[data-pm-share]')) {
                var url = (location.protocol === 'file:' ? location.href.split('?')[0].split('#')[0] : (CFG.SITIO || location.origin) + '/') + '?producto=' + encodeURIComponent(p.id);
                copiar(url, 'Enlace copiado');
            }
        });

        // Carrito
        $('#btnCarrito').addEventListener('click', function () { abrir('cartDrawer'); });
        $('#mobileCartbar').addEventListener('click', function () { abrir('cartDrawer'); });
        $('#cartDrawer').addEventListener('click', function (e) {
            if (manejarAccionStepper(e.target)) return;
            var r = e.target.closest('[data-remove]');
            if (r) { quitar(r.getAttribute('data-remove')); return; }
            if (e.target.closest('[data-checkout]')) { abrirCheckout(); return; }
        });
        $('#cartDrawer').addEventListener('input', function (e) {
            if (e.target.id === 'cartNota') { S.cart.nota = e.target.value; guardarCarrito(); }
        });

        // Checkout
        $('#checkoutModal').addEventListener('submit', function (e) { if (e.target.id === 'coForm') enviarPedido(e); });
        $('#checkoutModal').addEventListener('click', function (e) {
            if (e.target.closest('[data-cupon]')) { aplicarCupon(); return; }
            if (e.target.closest('[data-back-cart]')) { cerrar('checkoutModal', true); abrir('cartDrawer'); return; }
            if (e.target.closest('[data-close-checkout]')) { cerrar('checkoutModal'); return; }
            var cp = e.target.closest('[data-copy]');
            if (cp) copiar(cp.getAttribute('data-copy'), 'Número copiado');
        });
        $('#checkoutModal').addEventListener('input', function (e) {
            if (e.target.id === 'coTel') {
                var v = e.target.value.replace(/\D/g, '').slice(0, 8);
                e.target.value = v.length > 4 ? v.slice(0, 4) + ' ' + v.slice(4) : v;
            }
            var f = e.target.closest('.field');
            if (f && f.classList.contains('has-error')) { f.classList.remove('has-error'); var s = f.querySelector('.field-error'); if (s) s.textContent = ''; }
        });
        $('#checkoutModal').addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && e.target.id === 'coCupon') { e.preventDefault(); aplicarCupon(); }
        });

        // Mis pedidos
        $('#btnMisPedidos').addEventListener('click', abrirPedidos);
        $('#ordersDrawer').addEventListener('click', function (e) {
            var r = e.target.closest('[data-reorder]');
            if (r) repetirPedido(+r.getAttribute('data-reorder'));
        });

        // Genéricos
        document.addEventListener('click', function (e) {
            if (e.target.closest('[data-close]')) {
                var cont = e.target.closest('.drawer, .modal');
                if (cont) cerrar(cont.id);
                return;
            }
            if (e.target.closest('[data-go-shop]')) { cerrarTodo(true); $('#tienda').scrollIntoView({ behavior: 'smooth' }); return; }
            if (e.target.closest('[data-open-pedidos]')) { abrirPedidos(); return; }
            if (e.target.closest('[data-open-lista]')) { abrirLista(); return; }
            if (e.target.closest('[data-close-viewer-shop]')) { cerrar('viewerModal', true); $('#tienda').scrollIntoView({ behavior: 'smooth' }); return; }
            var g = e.target.closest('[data-gal]');
            if (g) {
                var n = g.getAttribute('data-gal');
                var src = 'assets/images/feed/imagen' + n + '.jpeg';
                var url = (location.protocol === 'file:' ? '' : (CFG.SITIO || location.origin) + '/') + src;
                abrirVisor(src, 'Producto Clinova ' + n,
                    '<a class="btn btn--wa" href="' + esc(waLink(CFG.WHATSAPP_PEDIDOS, 'Hola, me interesa este producto:\n' + url)) + '" target="_blank" rel="noopener"><i class="fab fa-whatsapp"></i> Consultar por WhatsApp</a>');
            }
        });

        $('#backdrop').addEventListener('click', function () { if (abiertos.length) cerrar(abiertos[abiertos.length - 1]); });
        $('#viewerModal').addEventListener('click', function (e) { if (e.target.id === 'viewerModal') cerrar('viewerModal'); });
        $$('.modal').forEach(function (m) {
            m.addEventListener('click', function (e) { if (e.target === m) cerrar(m.id); });
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                if (abiertos.length) cerrar(abiertos[abiertos.length - 1]);
                else { $('#waMenu').hidden = true; $('#waToggle').setAttribute('aria-expanded', 'false'); }
            }
        });

        $('#galleryMore').addEventListener('click', renderGaleria);

        // WhatsApp flotante
        $('#waToggle').addEventListener('click', function (e) {
            e.stopPropagation();
            var m = $('#waMenu');
            m.hidden = !m.hidden;
            this.setAttribute('aria-expanded', String(!m.hidden));
        });
        document.addEventListener('click', function (e) {
            if (!e.target.closest('.fab-wa')) { $('#waMenu').hidden = true; $('#waToggle').setAttribute('aria-expanded', 'false'); }
        });

        // Menú en celular
        $('#menuToggle').addEventListener('click', function () {
            var nav = $('#nav');
            var open = nav.classList.toggle('is-open');
            this.setAttribute('aria-expanded', String(open));
            this.innerHTML = open ? '<i class="fas fa-xmark"></i>' : '<i class="fas fa-bars"></i>';
        });
        $$('#nav a').forEach(function (a) {
            a.addEventListener('click', function () {
                $('#nav').classList.remove('is-open');
                $('#menuToggle').setAttribute('aria-expanded', 'false');
                $('#menuToggle').innerHTML = '<i class="fas fa-bars"></i>';
            });
        });

        // Header con sombra al bajar + sección activa
        var header = $('#header');
        window.addEventListener('scroll', function () { header.classList.toggle('is-scrolled', window.scrollY > 8); }, { passive: true });
        if ('IntersectionObserver' in window) {
            var links = $$('#nav a');
            var io = new IntersectionObserver(function (entries) {
                entries.forEach(function (en) {
                    if (!en.isIntersecting) return;
                    links.forEach(function (l) { l.classList.toggle('is-active', l.getAttribute('href') === '#' + en.target.id); });
                });
            }, { rootMargin: '-45% 0px -50% 0px' });
            ['tienda', 'categorias', 'sueroterapia', 'galeria', 'descargables', 'contacto'].forEach(function (id) {
                var s = document.getElementById(id); if (s) io.observe(s);
            });
        }

        // Si el cliente abre la tienda en otra pestaña, sincroniza el carrito
        window.addEventListener('storage', function (e) {
            if (e.key === LS.cart) { cargarCarrito(); actualizarCarritoUI(false); }
        });
    }

    function copiar(texto, msg) {
        var ok = function () { toast({ icon: 'fa-copy', title: msg || 'Copiado' }); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texto).then(ok, function () { prompt('Copia este texto:', texto); });
        else prompt('Copia este texto:', texto);
    }

    /* ------------------------------------------------------------------ */
    /* Datos de configuración en la página                                 */
    /* ------------------------------------------------------------------ */
    function aplicarConfig() {
        var tels = CFG.TELEFONOS || [];
        var valores = {
            DIRECCION: CFG.DIRECCION || '',
            HORARIO: CFG.HORARIO || '',
            TELEFONOS: tels.join(' · '),
            TELEFONO1: tels[0] || ''
        };
        $$('[data-cfg]').forEach(function (el) { el.textContent = valores[el.getAttribute('data-cfg')] || ''; });
        var numeros = { pedidos: CFG.WHATSAPP_PEDIDOS, citas: CFG.WHATSAPP_CITAS, sueroterapia: CFG.WHATSAPP_SUEROTERAPIA };
        $$('[data-wa]').forEach(function (a) {
            var num = numeros[a.getAttribute('data-wa')] || CFG.WHATSAPP_PEDIDOS;
            a.setAttribute('href', waLink(num, a.getAttribute('data-wa-text') || ''));
        });
        $('#year').textContent = new Date().getFullYear();
    }

    // Enlaces directos para anuncios:
    //   ?producto=glutation            → abre la ficha
    //   ?producto=glutation&p=glutation-50
    //   ?agregar=glutation-50          → agrega al carrito y lo abre
    //   ?categoria=minerales           → filtra la tienda
    function enlacesDirectos() {
        var q = new URLSearchParams(location.search);
        var cat = q.get('categoria');
        if (cat && S.catById[cat]) filtrar(cat, true);
        var add = q.get('agregar');
        if (add && S.pres[add]) {
            agregar(add, Math.max(1, parseInt(q.get('cantidad'), 10) || 1), { silencioso: true });
            abrir('cartDrawer');
        }
        var prod = q.get('producto');
        if (prod && S.prodById[prod]) abrirFicha(prod, q.get('p'));
    }

    /* ------------------------------------------------------------------ */
    /* Inicio                                                              */
    /* ------------------------------------------------------------------ */
    function iniciar() {
        aplicarConfig();
        enlazarEventos();
        renderGaleria();
        cargarCatalogo().then(function () {
            cargarCarrito();
            renderCategorias();
            renderTienda();
            actualizarCarritoUI(false);
            enlacesDirectos();
            if (apiOn()) setInterval(refrescarCatalogo, 90000);
        });
        document.addEventListener('visibilitychange', function () { if (!document.hidden && apiOn()) refrescarCatalogo(); });
    }

    // Vuelve a pedir el catálogo para que existencias y precios estén al día.
    var ultimoRefresco = Date.now();
    function refrescarCatalogo() {
        if (Date.now() - ultimoRefresco < 30000 || S.enviando) return;
        ultimoRefresco = Date.now();
        api('catalogo').then(function (r) {
            if (!r || !r.productos) return;
            var antes = JSON.stringify([S.categorias, S.productos]);
            setCatalogo(r);
            if (antes === JSON.stringify([S.categorias, S.productos])) return;
            sanearCarrito(true);
            renderCategorias();
            renderTienda();
            actualizarCarritoUI(false);
        }).catch(function () { });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
})();
