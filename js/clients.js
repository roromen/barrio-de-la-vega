// clients.js — Clientes del barrio (ficción, sin química real).
// 12 NPC únicos con horarios, zonas, producto favorito y presupuesto.
// El jugador los desbloquea con una muestra gratis y luego les vende
// por pedido (con regateo) o en venta directa en la calle.
(function () {
  'use strict';

  var PRICES = { bags1: 10, bags35: 30, bags7: 55, cocaProduct: 60 };
  var PRODUCT_NAMES = {
    bags1: 'Bolsa 1g', bags35: 'Bolsa 3,5g', bags7: 'Bolsa 7g',
    cocaProduct: 'Producto de coca', weedTrimmed: 'Hierba manicurada'
  };
  var PRODUCT_KEYS = ['bags1', 'bags35', 'bags7', 'cocaProduct'];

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
  function addHeat(n) { var g = G(); if (g && g.police && typeof g.police.addHeat === 'function') g.police.addHeat(n); else { var s = S(); if (s) s.heat = Math.max(0, Math.min(100, (s.heat || 0) + n)); } }
  function nowMin() { var s = S(); return s ? (s.day || 0) * 1440 + (s.minutes || 0) : 0; }
  function hourNow() { var s = S(); return s ? Math.floor((s.minutes || 0) / 60) : 12; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function zoneById(id) {
    var g = G();
    if (!g || !g.zones) return null;
    for (var i = 0; i < g.zones.length; i++) if (g.zones[i].id === id) return g.zones[i];
    return null;
  }
  function zoneCenter(id) {
    var z = zoneById(id);
    if (z) return { x: z.x + z.w / 2, y: z.y + z.h / 2 };
    return { x: 850, y: 660 };
  }
  function inv() { var s = S(); if (!s) return {}; if (!s.inventory) s.inventory = {}; return s.inventory; }
  function ensureArrays() {
    var s = S(); if (!s) return null;
    if (!s.orders) s.orders = [];
    if (!s.messages) s.messages = [];
    if (!s.stats) s.stats = {};
    if (s.stats.sales == null) s.stats.sales = 0;
    if (s.stats.moneyEarned == null) s.stats.moneyEarned = 0;
    if (s.stats.samplesGiven == null) s.stats.samplesGiven = 0;
    if (s.clientsUnlocked == null) s.clientsUnlocked = 0;
    return s;
  }

  // ---- Definición de los 12 clientes ----
  // schedule: horas del día en las que está en su zona; fuera de ellas está en casa.
  var CLIENT_DEFS = [
    { id: 'ramiro',   name: 'Don Ramiro',  personality: 'Padrino del barrio. Habla poco, paga siempre y no perdona un desplante.', schedule: { start: 10, end: 22 }, zone: 'plaza',         fav: 'bags7',       budget: 200, addiction: 30, shirt: '#3d3d5d', pants: '#2a2a35', skin: '#d9a07a', hair: '#e8e8e8', hat: true },
    { id: 'lucia',    name: 'Lucía',       personality: 'Estudiante de arte. Curiosa, regatea con una sonrisa y recomienda a sus amigos.', schedule: { start: 12, end: 23 }, zone: 'parque',        fav: 'bags1',       budget: 40,  addiction: 45, shirt: '#c95d7a', pants: '#3a3a4a', skin: '#e8b88a', hair: '#3a2a1a', hat: false },
    { id: 'marcos',   name: 'Marcos',      personality: 'Currante del turno de noche. Compra poco pero cada semana, sin falta.', schedule: { start: 8,  end: 14 }, zone: 'supermercado', fav: 'bags35',      budget: 60,  addiction: 55, shirt: '#4d7a5d', pants: '#2d2d3a', skin: '#c98a5d', hair: '#1a1a1a', hat: true },
    { id: 'yasmina',  name: 'Yasmina',     personality: 'DJ de fin de semana. Quiere lo mejor y paga sin mirar el precio si le gusta.', schedule: { start: 18, end: 24 }, zone: 'plaza',         fav: 'cocaProduct', budget: 300, addiction: 40, shirt: '#7a5dc9', pants: '#1a1a2a', skin: '#b87a4d', hair: '#1a1a1a', hat: false },
    { id: 'paco',     name: 'Paco',        personality: 'Jubilado del barrio. Le gusta charlar más que comprar; la muestra le abre la puerta.', schedule: { start: 9,  end: 13 }, zone: 'parque',        fav: 'bags1',       budget: 25,  addiction: 20, shirt: '#8a8a7a', pants: '#4a4a55', skin: '#d9a07a', hair: '#e8e8e8', hat: true },
    { id: 'nadia',    name: 'Nadia',       personality: 'Enfermera. Discreta, puntual y muy exigente con la calidad.', schedule: { start: 15, end: 21 }, zone: 'jardineria',   fav: 'bags35',      budget: 90,  addiction: 35, shirt: '#5dc9a5', pants: '#3a3a4a', skin: '#c98a5d', hair: '#2a1a1a', hat: false },
    { id: 'kiko',     name: 'Kiko',        personality: 'Skater del parque. Siempre sin un duro, pero trae a tres amigos detrás.', schedule: { start: 11, end: 20 }, zone: 'parque',        fav: 'bags1',       budget: 30,  addiction: 60, shirt: '#e8a54d', pants: '#2d3a4d', skin: '#e8b88a', hair: '#4a2a1a', hat: true },
    { id: 'sara',     name: 'Sara',        personality: 'Camarera. Compra para el grupo del bar y negocia en serio.', schedule: { start: 17, end: 23 }, zone: 'callejon',     fav: 'bags35',      budget: 80,  addiction: 50, shirt: '#c95d5d', pants: '#1a1a2a', skin: '#e8b88a', hair: '#5d2a1a', hat: false },
    { id: 'dani',     name: 'Dani',        personality: 'Repartidor. Necesita rapidez: si tardas, se va con otro.', schedule: { start: 10, end: 18 }, zone: 'gasolinera',   fav: 'bags1',       budget: 35,  addiction: 65, shirt: '#5d8ac9', pants: '#3a3a4a', skin: '#d9a07a', hair: '#1a1a1a', hat: true },
    { id: 'aitana',   name: 'Aitana',      personality: 'Universitaria. Pregunta mucho la primera vez y luego es clienta fija.', schedule: { start: 13, end: 19 }, zone: 'plaza',         fav: 'bags1',       budget: 45,  addiction: 25, shirt: '#8ac9e8', pants: '#4a4a55', skin: '#e8b88a', hair: '#6a3a1a', hat: false },
    { id: 'rober',    name: 'Rober',       personality: 'Mecánico del concesionario. Paga en efectivo y sin preguntas.', schedule: { start: 9,  end: 19 }, zone: 'concesionario', fav: 'bags7',       budget: 150, addiction: 45, shirt: '#3a3a4a', pants: '#2d2d3a', skin: '#c98a5d', hair: '#1a1a1a', hat: true },
    { id: 'carmen',   name: 'Carmen',      personality: 'Dueña de la ferretería. Compra grande una vez al mes y no admite retrasos.', schedule: { start: 10, end: 16 }, zone: 'ferreteria',   fav: 'bags7',       budget: 180, addiction: 30, shirt: '#9a6ac9', pants: '#3a3a4a', skin: '#d9a07a', hair: '#7a7a7a', hat: false }
  ];

  function makeList() {
    return CLIENT_DEFS.map(function (d) {
      var c = zoneCenter(d.zone);
      return {
        id: d.id, name: d.name, personality: d.personality,
        schedule: { start: d.schedule.start, end: d.schedule.end },
        zone: d.zone, fav: d.fav, budget: d.budget, addiction: d.addiction,
        unlocked: false, phone: false, satisfaction: 50,
        shirt: d.shirt, pants: d.pants, skin: d.skin, hair: d.hair, hat: d.hat,
        x: c.x + rnd(-40, 40), y: c.y + rnd(-30, 30),
        tx: c.x, ty: c.y, wait: rnd(0, 3), bob: rnd(0, 6), step: 0
      };
    });
  }

  function findClient(id) {
    var list = api.list;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function pendingOrderFor(clientId) {
    var s = S(); if (!s || !s.orders) return null;
    for (var i = 0; i < s.orders.length; i++) {
      var o = s.orders[i];
      if (o.clientId === clientId && o.status === 'pending') return o;
    }
    return null;
  }
  function orderById(orderId) {
    var s = S(); if (!s || !s.orders) return null;
    for (var i = 0; i < s.orders.length; i++) if (s.orders[i].id === orderId) return s.orders[i];
    return null;
  }
  function unitPrice(product) {
    if (PRICES[product] != null) return PRICES[product];
    return 10;
  }
  function productName(product) { return PRODUCT_NAMES[product] || product; }
  function pushMessage(from, text) {
    var g = G();
    if (g && g.phone && typeof g.phone.addMessage === 'function') { g.phone.addMessage(from, text); return; }
    var s = ensureArrays(); if (!s) return;
    s.messages.push({ from: from, text: text, day: s.day || 0, minutes: s.minutes || 0, read: false });
    if (s.messages.length > 60) s.messages.splice(0, s.messages.length - 60);
  }

  // ---- Acciones del jugador ----
  function freeSample(clientId) {
    var s = ensureArrays(); if (!s) return false;
    var c = findClient(clientId);
    if (!c) { toast('Cliente desconocido.'); return false; }
    if (c.unlocked) { toast(c.name + ' ya es cliente tuyo.'); return false; }
    var invObj = inv();
    var sampleKey = (invObj.bags1 || 0) > 0 ? 'bags1' : ((invObj.weedTrimmed || 0) > 0 ? 'weedTrimmed' : null);
    if (!sampleKey) { toast('Necesitas una muestra: una bolsa de 1g o hierba manicurada.'); return false; }
    invObj[sampleKey]--;
    c.unlocked = true;
    c.phone = true;
    c.satisfaction = Math.min(100, c.satisfaction + 15);
    if (Array.isArray(s.clientsUnlocked)) { if (s.clientsUnlocked.indexOf(c.id) === -1) s.clientsUnlocked.push(c.id); }
    else s.clientsUnlocked = (s.clientsUnlocked || 0) + 1;
    s.stats.samplesGiven++;
    addXP(10);
    pushMessage(c.name, 'Gracias por la muestra, me ha gustado. Ya tienes mi número, escríbeme cuando tengas ' + productName(c.fav) + '.');
    toast(c.name + ' es ahora tu cliente. Te ha dado su número.');
    if (G() && G().audio) G().audio.cash();
    return true;
  }

  function makeOrder(clientId) {
    var s = ensureArrays(); if (!s) return null;
    var c = findClient(clientId);
    if (!c) { toast('Cliente desconocido.'); return null; }
    if (!c.unlocked) { toast('Primero dale una muestra gratis a ' + c.name + ' para conseguir su número.'); return null; }
    if (pendingOrderFor(clientId)) { toast(c.name + ' ya tiene un pedido pendiente.'); return pendingOrderFor(clientId); }
    var qty = 1;
    if (c.budget >= 90 && Math.random() < 0.6) qty = 2;
    if (c.budget >= 170 && Math.random() < 0.35) qty = 3;
    if (qty * unitPrice(c.fav) > c.budget) qty = Math.max(1, Math.floor(c.budget / unitPrice(c.fav)));
    var maxPrice = Math.round(qty * unitPrice(c.fav) * rnd(0.9, 1.1));
    var order = {
      id: 'ped_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 999),
      clientId: clientId, clientName: c.name,
      product: c.fav, qty: qty, maxPrice: maxPrice,
      deadlineMin: nowMin() + Math.round(rnd(120, 480)),
      status: 'pending', createdDay: s.day || 0
    };
    s.orders.push(order);
    pushMessage(c.name, 'Oye, ¿me consigues ' + qty + ' x ' + productName(c.fav) + '? Te pago hasta ' + maxPrice + ' €. No tardes mucho.');
    toast('Nuevo pedido de ' + c.name + ': ' + qty + ' x ' + productName(c.fav) + ' (máx. ' + maxPrice + ' €).');
    return order;
  }

  function completeSale(order, price, note) {
    var s = ensureArrays(); if (!s) return false;
    var invObj = inv();
    if ((invObj[order.product] || 0) < order.qty) { toast('No tienes suficiente ' + productName(order.product) + '.'); return false; }
    invObj[order.product] -= order.qty;
    addMoney(price);
    addXP(8 + order.qty * 2);
    s.stats.sales++;
    s.stats.sold = (s.stats.sold || 0) + order.qty;
    s.stats.moneyEarned += price;
    var c = findClient(order.clientId);
    if (c) {
      c.satisfaction = Math.max(0, Math.min(100, c.satisfaction + (note === 'barato' ? 8 : note === 'caro' ? -6 : 3)));
      c.addiction = Math.max(0, Math.min(100, c.addiction + 1));
    }
    order.status = 'done';
    order.paidPrice = price;
    addHeat(2);
    var g = G();
    if (g) g.flags = g.flags || {};
    if (g) g.flags.selling = true;
    setTimeout(function () { var gg = G(); if (gg && gg.flags) gg.flags.selling = false; }, 4000);
    if (g && g.audio) g.audio.cash();
    pushMessage(order.clientName, note === 'caro' ? 'Vaya precio... pero me lo llevo. La próxima vez no te pases.' : note === 'barato' ? '¡Buen precio! Eres un crack, repetiré seguro.' : 'Perfecto, gracias. Nos vemos pronto.');
    toast('Venta completada: +' + price + ' € con ' + order.clientName + '.');
    return true;
  }

  function negotiate(orderId, choice) {
    var order = orderById(orderId);
    if (!order) { toast('Pedido no encontrado.'); return false; }
    if (order.status !== 'pending') { toast('Ese pedido ya está cerrado.'); return false; }
    var c = findClient(order.clientId);
    var baseUnit = order.maxPrice / order.qty;
    if (choice === 'same') {
      return completeSale(order, order.maxPrice, 'normal');
    }
    if (choice === 'down') {
      var low = Math.round(order.maxPrice * 0.85);
      return completeSale(order, low, 'barato');
    }
    if (choice === 'up') {
      var high = Math.round(order.maxPrice * 1.25);
      if (high > (c ? c.budget : high)) {
        if (c) c.satisfaction = Math.max(0, c.satisfaction - 5);
        toast((c ? c.name : 'El cliente') + ' rechaza el precio: se pasa de su presupuesto (' + (c ? c.budget : '?') + ' €).');
        pushMessage(order.clientName, 'Ni de broma, eso se me va de precio. Déjalo en lo acordado o nada.');
        return false;
      }
      var accept = 0.35 + ((c ? c.satisfaction : 50) / 200) + ((c ? c.addiction : 40) / 300);
      if (Math.random() < accept) {
        return completeSale(order, high, 'caro');
      }
      if (c) c.satisfaction = Math.max(0, c.satisfaction - 5);
      toast((c ? c.name : 'El cliente') + ' no acepta subir el precio. Prueba a mantenerlo.');
      pushMessage(order.clientName, 'No, por ese precio no. Mantén lo acordado y trato hecho.');
      return false;
    }
    return false;
  }

  function deliverOrder(orderId) {
    var order = orderById(orderId);
    if (!order) { toast('Pedido no encontrado.'); return false; }
    if (order.status !== 'pending') { toast('Ese pedido ya está cerrado.'); return false; }
    var invObj = inv();
    if ((invObj[order.product] || 0) < order.qty) {
      toast('Te faltan ' + productName(order.product) + ' para este pedido (' + (invObj[order.product] || 0) + '/' + order.qty + ').');
      return false;
    }
    var c = findClient(order.clientId);
    var remain = order.deadlineMin - nowMin();
    var html = '<p><b>' + esc(order.clientName) + '</b> quiere <b>' + order.qty + ' x ' + esc(productName(order.product)) + '</b>.</p>' +
      '<p>Precio acordado (máx.): <b>' + order.maxPrice + ' €</b> · Presupuesto del cliente: <b>' + (c ? c.budget : '?') + ' €</b> · Satisfacción: <b>' + (c ? c.satisfaction : 50) + '%</b></p>' +
      '<p>Quedan <b>' + Math.max(0, remain) + ' min</b> de plazo.</p>' +
      '<p>¿Qué precio le pides?</p>' +
      '<div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">' +
      '<button onclick="G.clients.negotiate(\'' + order.id + '\',\'up\')">Subir el precio (+25%) — arriesgado</button>' +
      '<button onclick="G.clients.negotiate(\'' + order.id + '\',\'same\')">Mantener lo acordado (' + order.maxPrice + ' €)</button>' +
      '<button onclick="G.clients.negotiate(\'' + order.id + '\',\'down\')">Bajar el precio (-15%) — le caes mejor</button>' +
      '<button onclick="G.ui.hidePanel()">Cancelar</button>' +
      '</div>';
    showPanel('Entregar pedido', html);
    return true;
  }

  function streetSale(clientId) {
    var s = ensureArrays(); if (!s) return false;
    var c = findClient(clientId);
    if (!c) { toast('Cliente desconocido.'); return false; }
    if (!c.unlocked) { toast('Primero dale una muestra gratis a ' + c.name + '.'); return false; }
    var g = G();
    if (g && g.player) {
      var dx = g.player.x - c.x, dy = g.player.y - c.y;
      if (Math.sqrt(dx * dx + dy * dy) > 160) { toast('Acércate a ' + c.name + ' para venderle en la calle.'); return false; }
    }
    var invObj = inv();
    if ((invObj[c.fav] || 0) < 1) { toast('No tienes ' + productName(c.fav) + ' para vender.'); return false; }
    var price = Math.round(unitPrice(c.fav) * rnd(0.9, 1.2));
    if (price > c.budget) price = c.budget;
    invObj[c.fav]--;
    addMoney(price);
    addXP(5);
    s.stats.sales++;
    s.stats.sold = (s.stats.sold || 0) + 1;
    s.stats.moneyEarned += price;
    c.satisfaction = Math.max(0, Math.min(100, c.satisfaction + (price >= unitPrice(c.fav) ? 1 : 4)));
    c.addiction = Math.max(0, Math.min(100, c.addiction + 2));
    addHeat(3);
    if (g) g.flags = g.flags || {};
    if (g) g.flags.selling = true;
    setTimeout(function () { var gg = G(); if (gg && gg.flags) gg.flags.selling = false; }, 4000);
    if (g && g.audio) g.audio.cash();
    toast('Venta en la calle: +' + price + ' € a ' + c.name + '.');
    return true;
  }

  // ---- Movimiento y dibujo ----
  function homeTarget(c) {
    if (hourNow() >= c.schedule.start && hourNow() < c.schedule.end) return zoneCenter(c.zone);
    return zoneCenter('casa');
  }
  function updateClients(dt) {
    if (!dt || dt <= 0) return;
    var list = api.list;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.x == null) { var cc = zoneCenter(c.zone); c.x = cc.x; c.y = cc.y; }
      var target = homeTarget(c);
      var dx = target.x - c.x, dy = target.y - c.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 12) {
        c.wait -= dt;
        if (c.wait <= 0) {
          var z = zoneById((hourNow() >= c.schedule.start && hourNow() < c.schedule.end) ? c.zone : 'casa');
          if (z) { c.tx = z.x + rnd(20, Math.max(21, z.w - 20)); c.ty = z.y + rnd(20, Math.max(21, z.h - 20)); }
          else { c.tx = target.x + rnd(-50, 50); c.ty = target.y + rnd(-40, 40); }
          c.wait = rnd(2, 7);
        }
      } else {
        var sp = 16;
        c.x += (dx / dist) * sp * dt;
        c.y += (dy / dist) * sp * dt;
        c.bob = (c.bob || 0) + dt * 8;
        c.step = Math.sin(c.bob);
      }
      // Deambulación suave hacia su punto de espera dentro de la zona.
      var wx = (c.tx || target.x) - c.x, wy = (c.ty || target.y) - c.y;
      var wd = Math.sqrt(wx * wx + wy * wy);
      if (wd > 14 && dist < 60) {
        c.x += (wx / wd) * 10 * dt;
        c.y += (wy / wd) * 10 * dt;
      }
    }
    // Caducar pedidos fuera de plazo.
    var s = S();
    if (s && s.orders) {
      for (var j = 0; j < s.orders.length; j++) {
        var o = s.orders[j];
        if (o.status === 'pending' && o.deadlineMin < nowMin()) {
          o.status = 'expired';
          var cl = findClient(o.clientId);
          if (cl) cl.satisfaction = Math.max(0, cl.satisfaction - 8);
          pushMessage(o.clientName, 'Ya no me hace falta, llegaste tarde. La próxima vez avisa.');
          toast('El pedido de ' + o.clientName + ' ha caducado.');
        }
      }
    }
  }

  function drawClientFigure(ctx, c) {
    var x = c.x, y = c.y;
    var bobY = (c.step ? Math.abs(c.step) * -2 : 0);
    var top = y + bobY;
    var unlocked = c.unlocked;
    ctx.globalAlpha = unlocked ? 1 : 0.75;
    // Sombra
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(x, y + 17, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
    // Piernas
    ctx.fillStyle = c.pants;
    var swing = (c.step || 0) * 5;
    ctx.fillRect(x - 8 + swing * 0.4, top + 2, 7, 14);
    ctx.fillRect(x + 1 - swing * 0.4, top + 2, 7, 14);
    // Brazos
    ctx.fillStyle = c.shirt;
    ctx.fillRect(x - 14, top - 12, 6, 14);
    ctx.fillRect(x + 8, top - 12, 6, 14);
    // Cuerpo (chaqueta / camiseta distinta por NPC)
    ctx.fillStyle = c.shirt;
    ctx.beginPath();
    ctx.moveTo(x - 10, top - 14); ctx.lineTo(x + 10, top - 14);
    ctx.lineTo(x + 12, top + 4); ctx.lineTo(x - 12, top + 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x - 10, top - 14, 20, 4);
    // Cabeza
    ctx.fillStyle = c.skin;
    ctx.beginPath(); ctx.arc(x, top - 22, 9, 0, Math.PI * 2); ctx.fill();
    // Pelo
    ctx.fillStyle = c.hair;
    ctx.beginPath(); ctx.arc(x, top - 25, 9, Math.PI, 0); ctx.fill();
    if (c.hat) {
      ctx.fillStyle = '#2d2d3a';
      ctx.beginPath(); ctx.arc(x, top - 25, 9, Math.PI, 0); ctx.fill();
      ctx.fillRect(x - 2, top - 27, 12, 4);
    }
    ctx.globalAlpha = 1;
    // "!" si tiene un pedido pendiente
    if (pendingOrderFor(c.id)) {
      ctx.fillStyle = '#ffd23d';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', x, top - 38);
      ctx.textAlign = 'left';
    } else if (!unlocked) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('?', x, top - 38);
      ctx.textAlign = 'left';
    }
  }

  function drawClients(ctx) {
    if (!ctx) return;
    for (var i = 0; i < api.list.length; i++) {
      var c = api.list[i];
      if (c.x == null) { var cc = zoneCenter(c.zone); c.x = cc.x; c.y = cc.y; }
      drawClientFigure(ctx, c);
    }
  }

  function openClientsPanel() {
    var s = ensureArrays();
    var invObj = inv();
    var html = '<p>Toca un cliente para verlo. La <b>muestra gratis</b> cuesta 1 bolsa de 1g (o hierba manicurada) y te consigue su número.</p>';
    html += '<p>Tienes: ' + (invObj.bags1 || 0) + ' x Bolsa 1g · ' + (invObj.weedTrimmed || 0) + ' x hierba manicurada.</p>';
    html += '<div style="display:flex;flex-direction:column;gap:10px">';
    for (var i = 0; i < api.list.length; i++) {
      var c = api.list[i];
      var o = pendingOrderFor(c.id);
      var status = c.unlocked ? 'Cliente · Satisfacción ' + c.satisfaction + '%' : 'Desconocido — dale una muestra';
      html += '<div style="border:1px solid #555;border-radius:8px;padding:8px">' +
        '<b>' + esc(c.name) + '</b> <span style="color:' + c.shirt + '">●</span> ' +
        (o ? '<b style="color:#ffd23d">¡Pedido pendiente!</b> ' : '') +
        '<br><small>' + esc(c.personality) + '</small>' +
        '<br><small>Zona: ' + esc(c.zone) + ' · ' + c.schedule.start + ':00–' + c.schedule.end + ':00 · Le gusta: ' + esc(productName(c.fav)) + ' · Presupuesto: ' + c.budget + ' €</small>' +
        '<br><small>' + status + '</small>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">';
      if (!c.unlocked) {
        html += '<button onclick="G.clients.freeSample(\'' + c.id + '\')">Dar muestra gratis</button>';
      } else {
        if (o) html += '<button onclick="G.clients.deliverOrder(\'' + o.id + '\')">Entregar pedido (' + o.qty + ' x ' + esc(productName(o.product)) + ')</button>';
        else html += '<button onclick="G.clients.makeOrder(\'' + c.id + '\')">Pedirle un encargo</button>';
        html += '<button onclick="G.clients.streetSale(\'' + c.id + '\')">Venta directa en la calle</button>';
      }
      html += '</div></div>';
    }
    html += '</div>';
    showPanel('Clientes del barrio (' + (s ? (Array.isArray(s.clientsUnlocked) ? s.clientsUnlocked.length : (s.clientsUnlocked || 0)) : 0) + '/12)', html);
  }

  var api = {
    list: makeList(),
    PRICES: PRICES,
    productName: productName,
    unitPrice: unitPrice,
    freeSample: freeSample,
    makeOrder: makeOrder,
    deliverOrder: deliverOrder,
    negotiate: negotiate,
    streetSale: streetSale,
    updateClients: updateClients,
    drawClients: drawClients,
    draw: drawClients,
    openClientsPanel: openClientsPanel,
    open: openClientsPanel,
    find: findClient,
    pendingOrderFor: pendingOrderFor
  };

  function install(g) {
    if (!g.clients) g.clients = api;
    if (typeof g.updateClients !== 'function') g.updateClients = updateClients;
  }
  if (typeof window !== 'undefined') {
    window.G = window.G || {};
    install(window.G);
    window.__G_MODULES__ = window.__G_MODULES__ || [];
    window.__G_MODULES__.push(install);
  }
})();
