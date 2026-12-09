// mixing.js — Mezclas y recetas (ficción, sin química real).
// Solo mecánicas abstractas de juego: añadir aditivos comprados en el
// supermercado a un producto, con efectos de precio/satisfacción/adicción/
// calidad, penalización por malas combinaciones y recetas guardadas.
// Acceso perezoso a window.G: G.state lo crea main.js, que carga el último.
(function () {
  'use strict';

  var ADDITIVES = {
    menta:    { name: 'Menta Fresca', effect: '+precio' },
    citrico:  { name: 'Cítrico',      effect: '+satisfacción' },
    vainilla: { name: 'Vainilla',     effect: '+precio' },
    picante:  { name: 'Picante',      effect: '+adicción' },
    dulce:    { name: 'Dulce',        effect: '+satisfacción' },
    herbal:   { name: 'Herbal',       effect: '+calidad' }
  };
  var BAD_PAIRS = [['picante', 'dulce'], ['menta', 'picante']];
  // Multiplicadores que aplica cada aditivo a los modificadores del producto.
  var EFFECTS = {
    menta:    { price: 1.15 },
    citrico:  { sat: 1.15 },
    vainilla: { price: 1.12 },
    picante:  { addict: 1.3, sat: 0.95 },
    dulce:    { sat: 1.2 },
    herbal:   { quality: 1, price: 1.08 }
  };
  var BASE_PRICE = { weed: 10, coca: 60 }; // precio base de referencia (bolsa 1g / producto)
  var MAX_ADDITIVES = 3;
  var PRODUCTS = { weed: 'Hierba', coca: 'Coca' };

  var _mixProduct = 'weed'; // producto seleccionado en el panel

  var G = (typeof window !== 'undefined') ? (window.G = window.G || {}) : {};

  function S() { return (G && G.state) ? G.state : null; }
  function F() { var s = S(); if (!s) return null; if (!s.flags) s.flags = {}; return s.flags; }
  function INV() { var s = S(); if (!s) return null; if (!s.inventory) s.inventory = {}; return s.inventory; }
  function toast(m) {
    if (G && typeof G.toast === 'function') G.toast(m);
    else if (G && G.ui && typeof G.ui.toast === 'function') G.ui.toast(m);
  }
  function showPanel(title, html) {
    if (G && G.ui && typeof G.ui.showPanel === 'function') G.ui.showPanel(title, html);
  }
  function panelOpen() {
    if (typeof document === 'undefined') return false;
    var el = document.getElementById('panel');
    return !!(el && el.classList && el.classList.contains('open'));
  }
  function addXP(n) {
    if (G && typeof G.addXP === 'function') return G.addXP(n);
    var s = S(); if (s) s.xp = (s.xp || 0) + n; return s ? s.xp : 0;
  }
  function el(id) { return (typeof document !== 'undefined') ? document.getElementById(id) : null; }
  function round3(n) { return Math.round(n * 1000) / 1000; }

  function defaultMods() { return { additives: [], price: 1, sat: 1, addict: 1, quality: 0 }; }

  function modsFor(product) {
    var f = F(); if (!f) return defaultMods();
    if (!f.mixMods) f.mixMods = {};
    if (!f.mixMods[product]) f.mixMods[product] = defaultMods();
    var m = f.mixMods[product];
    if (!m.additives) m.additives = [];
    if (typeof m.price !== 'number') m.price = 1;
    if (typeof m.sat !== 'number') m.sat = 1;
    if (typeof m.addict !== 'number') m.addict = 1;
    if (typeof m.quality !== 'number') m.quality = 0;
    return m;
  }

  function recipes() {
    var f = F(); if (!f) return [];
    if (!f.recipes) f.recipes = [];
    return f.recipes;
  }

  function isBadPair(a, b) {
    var i, pair;
    for (i = 0; i < BAD_PAIRS.length; i++) {
      pair = BAD_PAIRS[i];
      if ((pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a)) return true;
    }
    return false;
  }

  // Aplica el efecto de un aditivo a los modificadores (sin consumir nada).
  // Devuelve true si la combinación era mala (penalización aplicada).
  function applyEffect(product, additive) {
    var m = modsFor(product);
    var bad = false, i;
    for (i = 0; i < m.additives.length; i++) {
      if (isBadPair(m.additives[i], additive)) { bad = true; break; }
    }
    if (bad) m.price = round3(m.price * 0.85);
    var eff = EFFECTS[additive] || {};
    if (eff.price) m.price = round3(m.price * eff.price);
    if (eff.sat) m.sat = round3(m.sat * eff.sat);
    if (eff.addict) m.addict = round3(m.addict * eff.addict);
    if (eff.quality) m.quality = (m.quality || 0) + eff.quality;
    m.additives.push(additive);
    return bad;
  }

  function hasProductStock(product) {
    var inv = INV(); if (!inv) return false;
    if (product === 'weed') return (inv.weedTrimmed || 0) >= 5 || (inv.bags1 || 0) + (inv.bags35 || 0) + (inv.bags7 || 0) > 0;
    return (inv.cocaProduct || 0) >= 1;
  }

  function mix(product, additive) {
    if (!PRODUCTS[product]) { toast('Producto desconocido.'); return false; }
    if (!ADDITIVES[additive]) { toast('Aditivo desconocido.'); return false; }
    var inv = INV(); if (!inv) return false;
    if (!inv.additives) inv.additives = {};
    if ((inv.additives[additive] || 0) < 1) {
      toast('No tienes ' + ADDITIVES[additive].name + '. Cómpralo en el supermercado.');
      return false;
    }
    if (!hasProductStock(product)) {
      toast('Necesitas producto para mezclar: ' + (product === 'weed' ? '5g de hierba manicurada o alguna bolsa.' : '1 de producto de coca.'));
      return false;
    }
    var m = modsFor(product);
    if (m.additives.length >= MAX_ADDITIVES) { toast('Esta mezcla ya lleva ' + MAX_ADDITIVES + ' aditivos. Límpiala para empezar otra.'); return false; }
    if (m.additives.indexOf(additive) !== -1) { toast(ADDITIVES[additive].name + ' ya está en la mezcla.'); return false; }
    inv.additives[additive] -= 1;
    var bad = applyEffect(product, additive);
    addXP(5);
    if (bad) toast('¡Mala combinación! ' + ADDITIVES[additive].name + ' no pega con lo que ya llevaba: precio ×0,85.');
    else toast(ADDITIVES[additive].name + ' añadido a ' + PRODUCTS[product] + ' (' + ADDITIVES[additive].effect + '). Precio efectivo ×' + modsFor(product).price + '.');
    if (panelOpen()) openMixPanel();
    return true;
  }

  function clearMix(product) {
    if (!PRODUCTS[product]) return false;
    var f = F(); if (!f) return false;
    if (!f.mixMods) f.mixMods = {};
    f.mixMods[product] = defaultMods();
    toast('Mezcla de ' + PRODUCTS[product] + ' limpiada.');
    if (panelOpen()) openMixPanel();
    return true;
  }

  function setProduct(product) {
    if (!PRODUCTS[product]) return false;
    _mixProduct = product;
    if (panelOpen()) openMixPanel();
    return true;
  }

  // Precio efectivo de venta de una unidad base del producto con la mezcla.
  function priceFor(product, base) {
    var m = modsFor(product);
    var b = (typeof base === 'number') ? base : (BASE_PRICE[product] || 10);
    return Math.round(b * (m.price || 1));
  }

  function saveRecipe(name) {
    var f = F(); if (!f) return false;
    var m = modsFor(_mixProduct);
    if (m.additives.length === 0) { toast('La mezcla está vacía: añade un aditivo antes de guardarla.'); return false; }
    var list = recipes();
    var clean = (name || '').toString().trim();
    if (!clean) clean = 'Mezcla ' + (list.length + 1);
    list.push({ name: clean, product: _mixProduct, additives: m.additives.slice() });
    addXP(5);
    toast('Receta "' + clean + '" guardada.');
    if (panelOpen()) openMixPanel();
    return true;
  }

  function applyRecipe(idx) {
    var list = recipes();
    var r = list[idx];
    if (!r) { toast('Esa receta no existe.'); return false; }
    var inv = INV(); if (!inv) return false;
    if (!inv.additives) inv.additives = {};
    var missing = [], i;
    for (i = 0; i < r.additives.length; i++) {
      if ((inv.additives[r.additives[i]] || 0) < 1) missing.push(ADDITIVES[r.additives[i]].name);
    }
    if (missing.length) { toast('Te faltan aditivos para "' + r.name + '": ' + missing.join(', ') + '.'); return false; }
    if (!hasProductStock(r.product)) { toast('Necesitas producto (' + PRODUCTS[r.product] + ') para aplicar la receta.'); return false; }
    var f = F();
    if (!f.mixMods) f.mixMods = {};
    f.mixMods[r.product] = defaultMods();
    for (i = 0; i < r.additives.length; i++) {
      inv.additives[r.additives[i]] -= 1;
      applyEffect(r.product, r.additives[i]);
    }
    addXP(5);
    toast('Receta "' + r.name + '" aplicada a ' + PRODUCTS[r.product] + '.');
    _mixProduct = r.product;
    if (panelOpen()) openMixPanel();
    return true;
  }

  function renameRecipe(idx, newName) {
    var list = recipes();
    var r = list[idx];
    if (!r) return false;
    var clean = (newName || '').toString().trim();
    if (!clean) { toast('El nombre no puede estar vacío.'); return false; }
    r.name = clean;
    toast('Receta renombrada a "' + clean + '".');
    if (panelOpen()) openMixPanel();
    return true;
  }

  function deleteRecipe(idx) {
    var list = recipes();
    if (!list[idx]) return false;
    var name = list[idx].name;
    list.splice(idx, 1);
    toast('Receta "' + name + '" eliminada.');
    if (panelOpen()) openMixPanel();
    return true;
  }

  function openMixPanel() {
    var s = S(); if (!s) return;
    var inv = INV();
    var owned = (inv && inv.additives) || {};
    var m = modsFor(_mixProduct);
    var html = '<p>Producto: ' +
      '<button onclick="G.mixing.setProduct(\'weed\')"' + (_mixProduct === 'weed' ? ' disabled' : '') + '>Hierba</button> ' +
      '<button onclick="G.mixing.setProduct(\'coca\')"' + (_mixProduct === 'coca' ? ' disabled' : '') + '>Coca</button></p>' +
      '<p>Mezcla actual de <b>' + PRODUCTS[_mixProduct] + '</b>: ' +
      (m.additives.length ? m.additives.map(function (a) { return ADDITIVES[a].name; }).join(' + ') : 'sin aditivos') + '</p>' +
      '<p class="muted">Precio ×' + m.price + ' · Satisfacción ×' + m.sat + ' · Adicción ×' + m.addict +
      ' · Calidad +' + m.quality + ' · Precio efectivo: <b>' + priceFor(_mixProduct) + ' €</b> por unidad base.</p>' +
      '<h3>Añadir aditivo</h3>';
    var k;
    for (k in ADDITIVES) {
      html += '<p><b>' + ADDITIVES[k].name + '</b> (' + ADDITIVES[k].effect + ') · Tienes: <b>' + (owned[k] || 0) + '</b> ' +
        '<button onclick="G.mixing.mix(\'' + _mixProduct + '\',\'' + k + '\')"' + ((owned[k] || 0) < 1 ? ' disabled' : '') + '>Añadir</button></p>';
    }
    html += '<p><button onclick="G.mixing.clearMix(\'' + _mixProduct + '\')">Limpiar mezcla</button></p>' +
      '<h3>Recetas guardadas</h3>' +
      '<p><input id="recipeName" type="text" placeholder="Nombre de la receta" style="width:60%;"> ' +
      '<button onclick="G.mixing.saveRecipe(document.getElementById(\'recipeName\').value)">Guardar mezcla</button></p>';
    var list = recipes();
    if (!list.length) {
      html += '<p class="muted">Aún no tienes recetas. Mezcla aditivos y guarda tu favorita.</p>';
    } else {
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        html += '<p><b>' + r.name + '</b> (' + PRODUCTS[r.product] + ': ' +
          r.additives.map(function (a) { return ADDITIVES[a].name; }).join(' + ') + ')<br>' +
          '<button onclick="G.mixing.applyRecipe(' + i + ')">Aplicar</button> ' +
          '<input id="rename' + i + '" type="text" value="' + r.name.replace(/"/g, '&quot;') + '" style="width:40%;"> ' +
          '<button onclick="G.mixing.renameRecipe(' + i + ',document.getElementById(\'rename' + i + '\').value)">Renombrar</button> ' +
          '<button onclick="G.mixing.deleteRecipe(' + i + ')">Eliminar</button></p>';
      }
    }
    html += '<p class="muted">Malas combinaciones: Picante + Dulce y Menta + Picante bajan el precio ×0,85.</p>' +
      '<p><button onclick="G.ui.hidePanel()">Cerrar</button></p>';
    showPanel('Mezclas', html);
  }

  var api = {
    additives: ADDITIVES,
    badPairs: BAD_PAIRS,
    mix: mix,
    clearMix: clearMix,
    setProduct: setProduct,
    priceFor: priceFor,
    modsFor: modsFor,
    saveRecipe: saveRecipe,
    applyRecipe: applyRecipe,
    renameRecipe: renameRecipe,
    deleteRecipe: deleteRecipe,
    openMixPanel: openMixPanel,
    open: openMixPanel
  };
  // Recetas vivas: el guardado solo serializa G.state, así que la lista
  // real vive en flags.recipes y este getter la devuelve siempre actual.
  Object.defineProperty(api, 'recipes', { get: function () { return recipes(); }, enumerable: true });
  G.mixing = api;
})();
