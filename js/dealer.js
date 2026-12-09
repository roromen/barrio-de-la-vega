// dealer.js — Camello contratado (ficción, sin química real).
// Se contrata en el parque por 300 € + 20% de comisión. Vende solo en la
// zona asignada, guarda lo ganado en su caja y el jugador lo recoge.
// La lealtad baja si no se le paga: si cae demasiado puede robar y largarse.
// Si lo detiene la policía pierde la carga y pasa días en la comisaría.
(function () {
  'use strict';

  var HIRE_COST = 300;
  var COMMISSION = 0.20;
  var BASE_CAPACITY = 20;
  var PRICES = { bags1: 10, bags35: 30, bags7: 55, cocaProduct: 60 };
  var PRODUCT_NAMES = {
    bags1: 'Bolsa 1g', bags35: 'Bolsa 3,5g', bags7: 'Bolsa 7g',
    cocaProduct: 'Producto de coca', weedTrimmed: 'Hierba manicurada'
  };

  function G() { return (typeof window !== 'undefined') ? window.G : null; }
  function S() { var g = G(); return (g && g.state) ? g.state : null; }
  function toast(m) {
    var g = G();
    if (g && g.ui && typeof g.ui.toast === 'function') g.ui.toast(m);
    else if (g && typeof g.toast === 'function') g.toast(m);
  }
  function showPanel(title, html) {
    var g = G();
    if (g && g.ui && typeof g.ui.showPanel === 'function') g.ui.showPanel(title, html);
  }
  function addMoney(n) { var g = G(); if (g && typeof g.addMoney === 'function') g.addMoney(n); else { var s = S(); if (s) s.money = Math.max(0, (s.money || 0) + n); } }
  function addXP(n) { var g = G(); if (g && typeof g.addXP === 'function') g.addXP(n); else { var s = S(); if (s) s.xp = (s.xp || 0) + n; } }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function zoneById(id) {
    var g = G();
    if (!g || !g.zones) return null;
    for (var i = 0; i < g.zones.length; i++) if (g.zones[i].id === id) return g.zones[i];
    return null;
  }
  function playerInZone(id) {
    var g = G(); var z = zoneById(id);
    if (!g || !g.player || !z) return false;
    return g.player.x >= z.x && g.player.x <= z.x + z.w && g.player.y >= z.y && g.player.y <= z.y + z.h;
  }
  function unitPrice(product) {
    var g = G();
    if (g && g.clients && g.clients.PRICES && g.clients.PRICES[product] != null) return g.clients.PRICES[product];
    return PRICES[product] || 10;
  }
  function productName(p) {
    var g = G();
    if (g && g.clients && typeof g.clients.productName === 'function') return g.clients.productName(p);
    return PRODUCT_NAMES[p] || p;
  }
  function pushMessage(from, text) {
    var g = G();
    if (g && g.phone && typeof g.phone.addMessage === 'function') { g.phone.addMessage(from, text); return; }
    var s = S(); if (!s) return;
    if (!s.messages) s.messages = [];
    s.messages.push({ from: from, text: text, day: s.day || 0, minutes: s.minutes || 0, read: false });
  }

  function dealerState() {
    var s = S(); if (!s) return null;
    // Normaliza: el núcleo define dealer con solo 6 campos; aquí se
    // completan los que faltan sin borrar los que ya existen.
    var defaults = {
      hired: false, name: 'Yusef', loyalty: 70, carrying: 0, product: null,
      cashBox: 0, jailedDays: 0, zone: 'parque', capacity: BASE_CAPACITY,
      level: 1, sellTimer: 0, upgrades: { capacity: 0, speed: 0, discretion: 0 },
      lastDay: s.day || 0, x: 0, y: 0, paid: 0
    };
    if (!s.dealer || typeof s.dealer !== 'object') s.dealer = {};
    Object.keys(defaults).forEach(function (k) {
      if (s.dealer[k] === undefined) s.dealer[k] = defaults[k];
    });
    if (!s.dealer.upgrades || typeof s.dealer.upgrades !== 'object') s.dealer.upgrades = { capacity: 0, speed: 0, discretion: 0 };
    ['capacity', 'speed', 'discretion'].forEach(function (k) {
      if (s.dealer.upgrades[k] === undefined) s.dealer.upgrades[k] = 0;
    });
    return s.dealer;
  }

  function hire() {
    var s = S(); if (!s) return false;
    var d = dealerState();
    if (d.hired) { toast('Yusef ya trabaja para ti.'); return false; }
    if (d.jailedDays > 0) { toast('Yusef sigue en la comisaría (' + d.jailedDays + ' días). No puedes contratarlo aún.'); return false; }
    if (!playerInZone('parque')) {
      var g = G();
      if (g && g.zones) { toast('Ve al parque: Yusef solo se deja contratar allí.'); return false; }
    }
    if ((s.money || 0) < HIRE_COST) { toast('Contratar a Yusef cuesta ' + HIRE_COST + ' €. Tienes ' + (s.money || 0) + ' €.'); return false; }
    addMoney(-HIRE_COST);
    d.hired = true;
    d.loyalty = 70;
    d.carrying = 0;
    d.product = null;
    d.cashBox = 0;
    d.zone = 'parque';
    d.capacity = BASE_CAPACITY + d.upgrades.capacity * 10;
    var z = zoneById('parque');
    if (z) { d.x = z.x + z.w / 2; d.y = z.y + z.h / 2; }
    addXP(15);
    pushMessage('Yusef', 'Trato hecho, jefe. Me quedo con el 20% de cada venta. Dame producto y una zona y me pongo a ello.');
    toast('Yusef contratado: cuota de ' + HIRE_COST + ' € + 20% de comisión por venta.');
    return true;
  }

  function fire() {
    var d = dealerState(); if (!d) return false;
    if (!d.hired) { toast('No tienes ningún camello contratado.'); return false; }
    // Devuelve la carga al inventario antes de despedirlo.
    var s = S();
    if (d.carrying > 0 && d.product) {
      if (!s.inventory) s.inventory = {};
      s.inventory[d.product] = (s.inventory[d.product] || 0) + d.carrying;
    }
    d.hired = false;
    d.carrying = 0;
    d.product = null;
    toast('Has despedido a Yusef. Te ha devuelto la carga que llevaba.');
    return true;
  }

  function assign(product, qty, zone) {
    var s = S(); if (!s) return false;
    var d = dealerState();
    if (!d.hired) { toast('Primero contrata a Yusef en el parque.'); return false; }
    if (d.jailedDays > 0) { toast('Yusef está en la comisaría, no puede vender.'); return false; }
    qty = Math.floor(qty);
    if (!qty || qty <= 0) { toast('Indica una cantidad mayor que 0.'); return false; }
    if (!s.inventory) s.inventory = {};
    if ((s.inventory[product] || 0) < qty) { toast('No tienes tanto ' + productName(product) + ' (' + (s.inventory[product] || 0) + ').'); return false; }
    if (d.product && d.product !== product) { toast('Yusef ya lleva ' + productName(d.product) + '. Recoge esa carga antes de cambiar de producto.'); return false; }
    if (d.carrying + qty > d.capacity) { toast('Yusef solo puede llevar ' + d.capacity + ' unidades. Lleva ' + d.carrying + '.'); return false; }
    var z = zoneById(zone || d.zone);
    if (!z) { toast('Zona desconocida.'); return false; }
    s.inventory[product] -= qty;
    d.product = product;
    d.carrying += qty;
    d.zone = zone || d.zone;
    d.x = z.x + z.w / 2;
    d.y = z.y + z.h / 2;
    toast('Yusef lleva ahora ' + d.carrying + ' x ' + productName(product) + ' a ' + z.name + '.');
    return true;
  }

  function collectDealerCash() {
    var s = S(); if (!s) return 0;
    var d = dealerState();
    if (!d.hired && d.cashBox <= 0) { toast('No tienes camello ni caja que recoger.'); return 0; }
    if (d.cashBox <= 0) { toast('La caja de Yusef está vacía. Aún no ha vendido nada.'); return 0; }
    var amount = d.cashBox;
    d.cashBox = 0;
    addMoney(amount);
    if (s.stats) s.stats.moneyEarned = (s.stats.moneyEarned || 0) + amount;
    addXP(5);
    toast('Has recogido ' + amount + ' € de la caja de Yusef.');
    return amount;
  }

  function payDealer(amount) {
    var s = S(); if (!s) return false;
    var d = dealerState();
    if (!d.hired) { toast('No tienes camello al que pagar.'); return false; }
    amount = Math.floor(amount);
    if (!amount || amount <= 0) { toast('Indica una cantidad mayor que 0.'); return false; }
    if ((s.money || 0) < amount) { toast('No tienes ' + amount + ' € para pagarle.'); return false; }
    addMoney(-amount);
    d.loyalty = Math.min(100, d.loyalty + Math.round(amount / 5));
    d.paid = (d.paid || 0) + amount;
    toast('Le has pagado ' + amount + ' € a Yusef. Lealtad: ' + Math.round(d.loyalty) + '%.');
    return true;
  }

  // La policía llama a esto cuando detiene al camello.
  function onArrested() {
    var d = dealerState(); if (!d) return;
    if (!d.hired) return;
    var lost = d.carrying;
    d.carrying = 0;
    d.product = null;
    d.jailedDays = 3;
    d.loyalty = Math.max(0, d.loyalty - 15);
    pushMessage('Yusef', 'Jefe, me ha pillado la poli. Me han quitado todo lo que llevaba (' + lost + ' uds.) y me caen 3 días en la comisaría.');
    toast('¡La policía ha detenido a Yusef! Pierde la carga (' + lost + ' uds.) y pasa 3 días en la comisaría.');
  }

  function updateDealer(dt) {
    var s = S(); if (!s) return;
    var d = dealerState();
    if (!dt || dt <= 0) return;
    // Pasar de día reduce los días de cárcel.
    var day = s.day || 0;
    if (d.lastDay !== day) {
      if (d.jailedDays > 0) {
        d.jailedDays = Math.max(0, d.jailedDays - (day - d.lastDay));
        if (d.jailedDays === 0 && d.hired) {
          pushMessage('Yusef', 'Ya estoy fuera, jefe. Dame producto y vuelvo al tajo.');
          toast('Yusef ha salido de la comisaría y vuelve a estar disponible.');
        }
      }
      d.lastDay = day;
    }
    if (!d.hired || d.jailedDays > 0) return;
    // La lealtad cae poco a poco si no se le paga nada.
    d.loyalty = Math.max(0, d.loyalty - dt * 0.02);
    // Si la lealtad es muy baja, puede robar la caja y desaparecer.
    if (d.loyalty < 20 && d.cashBox > 0) {
      if (Math.random() < dt * 0.004) {
        var stolen = d.cashBox + d.carrying * unitPrice(d.product || 'bags1');
        d.cashBox = 0;
        d.carrying = 0;
        d.product = null;
        d.hired = false;
        pushMessage('Yusef', 'Me largo, jefe. Esto no me compensa.');
        toast('¡Yusef ha desaparecido con la caja (' + stolen + ' € en producto y efectivo)! Su lealtad era demasiado baja.');
        return;
      }
    }
    if (d.carrying <= 0 || !d.product) return;
    // Vende solo: más rápido con la mejora de velocidad.
    var interval = Math.max(8, 30 - d.upgrades.speed * 7);
    d.sellTimer += dt;
    if (d.sellTimer < interval) return;
    d.sellTimer = 0;
    var qty = 1 + Math.floor(Math.random() * 2);
    if (qty > d.carrying) qty = d.carrying;
    var price = unitPrice(d.product) * qty;
    var toBox = Math.round(price * (1 - COMMISSION));
    d.cashBox += toBox;
    d.carrying -= qty;
    if (d.carrying === 0) d.product = null;
    if (s.stats) { s.stats.sales = (s.stats.sales || 0) + qty; s.stats.sold = (s.stats.sold || 0) + qty; }
    // Vender en la calle sube el calor, menos si tiene mejora de discreción.
    var heatGain = Math.max(0.2, 0.6 - d.upgrades.discretion * 0.2);
    var g = G();
    if (g && g.police && typeof g.police.addHeat === 'function') g.police.addHeat(heatGain);
    else s.heat = Math.max(0, Math.min(100, (s.heat || 0) + heatGain));
    d.loyalty = Math.min(100, d.loyalty + 0.4);
    if (Math.random() < 0.25) toast('Yusef ha vendido ' + qty + ' x ' + productName(d.product || 'producto') + ' (+' + toBox + ' € en su caja).');
  }

  var UPGRADE_DEFS = {
    capacity:   { name: 'Mochila grande (+10 de capacidad)', cost: 500 },
    speed:      { name: 'Labia rápida (vende más deprisa)',  cost: 400 },
    discretion: { name: 'Discreción (menos calor por venta)', cost: 600 }
  };

  function upgradeDealer(stat) {
    var s = S(); if (!s) return false;
    var d = dealerState();
    if (!d.hired) { toast('Primero contrata a Yusef.'); return false; }
    var def = UPGRADE_DEFS[stat];
    if (!def) { toast('Mejora desconocida.'); return false; }
    var level = d.upgrades[stat] || 0;
    if (level >= 3) { toast(def.name + ' ya está al máximo (nivel 3).'); return false; }
    var cost = def.cost * (level + 1);
    if ((s.money || 0) < cost) { toast(def.name + ' nivel ' + (level + 1) + ' cuesta ' + cost + ' €. Tienes ' + (s.money || 0) + ' €.'); return false; }
    addMoney(-cost);
    d.upgrades[stat] = level + 1;
    if (stat === 'capacity') d.capacity = BASE_CAPACITY + d.upgrades.capacity * 10;
    addXP(10);
    toast('Mejora comprada: ' + def.name + ' (nivel ' + d.upgrades[stat] + ').');
    return true;
  }

  function drawDealer(ctx) {
    if (!ctx) return;
    var d = dealerState();
    if (!d || !d.hired || d.jailedDays > 0) return;
    var x = d.x || 210, y = d.y || 590;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(x, y + 17, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2d2d3a';
    ctx.fillRect(x - 8, y + 2, 7, 14);
    ctx.fillRect(x + 1, y + 2, 7, 14);
    ctx.fillStyle = '#4d5d7a';
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 14); ctx.lineTo(x + 10, y - 14);
    ctx.lineTo(x + 12, y + 4); ctx.lineTo(x - 12, y + 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d9a07a';
    ctx.beginPath(); ctx.arc(x, y - 22, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath(); ctx.arc(x, y - 25, 9, Math.PI, 0); ctx.fill();
    // Mochila con la carga
    if (d.carrying > 0) {
      ctx.fillStyle = '#8a6a3d';
      ctx.fillRect(x - 16, y - 12, 6, 14);
    }
    ctx.fillStyle = '#ffd23d';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Yusef · ' + d.carrying + ' uds.', x, y - 38);
    ctx.textAlign = 'left';
  }

  function openDealerPanel() {
    var s = ensureStateForPanel();
    var d = dealerState();
    var invObj = (s && s.inventory) || {};
    var html = '';
    if (!d.hired) {
      html += '<p><b>Yusef</b> merodea por el <b>parque</b>. Contratarlo cuesta <b>' + HIRE_COST + ' €</b> y se queda con el <b>20%</b> de cada venta.</p>';
      if (d.jailedDays > 0) html += '<p>Está en la comisaría: le quedan <b>' + d.jailedDays + ' días</b>.</p>';
      html += '<button onclick="G.dealer.hire()">Contratar a Yusef (' + HIRE_COST + ' €)</button>';
      html += '<p><small>Consejo: paga de vez en cuando. Si su lealtad baja de 20% puede largarse con la caja.</small></p>';
    } else {
      html += '<p><b>Yusef</b> · Lealtad: <b>' + Math.round(d.loyalty) + '%</b> · Zona: <b>' + esc(d.zone) + '</b></p>';
      html += '<p>Lleva: <b>' + d.carrying + ' / ' + d.capacity + ' uds.</b>' + (d.product ? ' de ' + esc(productName(d.product)) : '') + '</p>';
      html += '<p>En su caja: <b>' + d.cashBox + ' €</b> (recógelo antes de que se llene de tentaciones).</p>';
      if (d.jailedDays > 0) html += '<p style="color:#e86a6a"><b>En la comisaría: ' + d.jailedDays + ' días.</b></p>';
      html += '<div style="display:flex;gap:6px;flex-wrap:wrap">';
      html += '<button onclick="G.dealer.collectDealerCash()">Recoger la caja (' + d.cashBox + ' €)</button>';
      html += '<button onclick="G.dealer.payDealer(50)">Pagarle 50 €</button>';
      html += '<button onclick="G.dealer.payDealer(100)">Pagarle 100 €</button>';
      html += '<button onclick="G.dealer.fire()">Despedirlo</button>';
      html += '</div>';
      html += '<h3>Asignar producto</h3>';
      html += '<div style="display:flex;flex-direction:column;gap:8px">';
      PRODUCT_KEYS.forEach(function (pk) {
        html += '<div>' + esc(productName(pk)) + ' (tienes ' + (invObj[pk] || 0) + ') ' +
          '<button onclick="G.dealer.assign(\'' + pk + '\',5,G.dealer.state.zone)">Dar 5</button> ' +
          '<button onclick="G.dealer.assign(\'' + pk + '\',10,G.dealer.state.zone)">Dar 10</button></div>';
      });
      html += '<div>Zona: <select id="dealer-zone">' +
        ['parque', 'plaza', 'callejon'].map(function (z) {
          return '<option value="' + z + '"' + (d.zone === z ? ' selected' : '') + '>' + esc(z) + '</option>';
        }).join('') +
        '</select> <button onclick="G.dealer.setZone(document.getElementById(\'dealer-zone\').value)">Cambiar zona</button></div>';
      html += '</div>';
      html += '<h3>Mejoras</h3>';
      html += '<div style="display:flex;flex-direction:column;gap:6px">';
      Object.keys(UPGRADE_DEFS).forEach(function (k) {
        var def = UPGRADE_DEFS[k];
        var lvl = d.upgrades[k] || 0;
        html += '<div>' + esc(def.name) + ' · nivel ' + lvl + '/3 · siguiente: ' + (def.cost * (lvl + 1)) + ' € ' +
          '<button onclick="G.dealer.upgradeDealer(\'' + k + '\')">Mejorar</button></div>';
      });
      html += '</div>';
    }
    showPanel('Camello — Yusef', html);
  }

  function ensureStateForPanel() { var s = S(); return s; }
  function setZone(zone) {
    var d = dealerState(); if (!d) return false;
    if (!d.hired) { toast('Primero contrata a Yusef.'); return false; }
    var z = zoneById(zone);
    if (!z) { toast('Zona desconocida.'); return false; }
    d.zone = zone;
    d.x = z.x + z.w / 2;
    d.y = z.y + z.h / 2;
    toast('Yusef se mueve a ' + z.name + '.');
    return true;
  }

  var PRODUCT_KEYS = ['bags1', 'bags35', 'bags7', 'cocaProduct'];

  var api = {
    state: null, // se rellena en install con el estado vivo (ver getter abajo)
    HIRE_COST: HIRE_COST,
    COMMISSION: COMMISSION,
    hire: hire,
    fire: fire,
    assign: assign,
    collectDealerCash: collectDealerCash,
    payDealer: payDealer,
    onArrested: onArrested,
    updateDealer: updateDealer,
    upgradeDealer: upgradeDealer,
    setZone: setZone,
    drawDealer: drawDealer,
    draw: drawDealer,
    openDealerPanel: openDealerPanel,
    open: openDealerPanel
  };

  function install(g) {
    if (!g.dealer) g.dealer = api;
    if (typeof g.updateDealer !== 'function') g.updateDealer = updateDealer;
    // Expone el estado vivo del camello para los paneles (G.dealer.state).
    try {
      Object.defineProperty(g.dealer, 'state', {
        get: function () { return dealerState(); },
        configurable: true
      });
    } catch (e) {
      g.dealer.state = dealerState();
    }
  }
  if (typeof window !== 'undefined') {
    window.G = window.G || {};
    install(window.G);
    window.__G_MODULES__ = window.__G_MODULES__ || [];
    window.__G_MODULES__.push(install);
  }
})();
