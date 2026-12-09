// phone.js — Teléfono del jugador (ficción, sin química real).
// Apps: Mensajes, Mapa, Estadísticas, Pedidos y Tienda online.
// El minimapa circular se dibuja en el canvas desde main.js; aquí va
// solo el mapa grande del teléfono, con zonas calientes y tranquilas.
(function () {
  'use strict';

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
  function hidePanel() {
    var g = G();
    if (g && g.ui && typeof g.ui.hidePanel === 'function') g.ui.hidePanel();
  }
  function addMoney(n) { var g = G(); if (g && typeof g.addMoney === 'function') g.addMoney(n); else { var s = S(); if (s) s.money = Math.max(0, (s.money || 0) + n); } }
  function addXP(n) { var g = G(); if (g && typeof g.addXP === 'function') g.addXP(n); else { var s = S(); if (s) s.xp = (s.xp || 0) + n; } }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function nowMin() { var s = S(); return s ? (s.day || 0) * 1440 + (s.minutes || 0) : 0; }
  function fmtTime(totalMin) {
    var m = ((totalMin % 1440) + 1440) % 1440;
    var h = Math.floor(m / 60), mm = m % 60;
    return (h < 10 ? '0' : '') + h + ':' + (mm < 10 ? '0' : '') + mm;
  }

  function ensurePhoneState() {
    var s = S(); if (!s) return null;
    if (!s.messages) s.messages = [];
    if (!s.orders) s.orders = [];
    if (!s.stats) s.stats = {};
    return s;
  }

  function addMessage(from, text) {
    var s = ensurePhoneState(); if (!s) return null;
    var msg = { from: from, text: text, day: s.day || 0, minutes: s.minutes || 0, read: false };
    s.messages.push(msg);
    if (s.messages.length > 60) s.messages.splice(0, s.messages.length - 60);
    return msg;
  }

  function markAllRead() {
    var s = S(); if (!s || !s.messages) return;
    s.messages.forEach(function (m) { m.read = true; });
  }

  // ---- App: Mensajes ----
  function renderMessages() {
    var s = ensurePhoneState();
    var html = '<p><button onclick="G.phone.open(\'home\')">← Volver al teléfono</button></p>';
    if (!s || !s.messages.length) return html + '<p>No tienes mensajes. Consigue el número de un cliente con una muestra gratis.</p>';
    var list = s.messages.slice().reverse();
    html += '<div style="display:flex;flex-direction:column;gap:8px">';
    list.forEach(function (m, i) {
      var idx = s.messages.length - 1 - i;
      html += '<div style="border:1px solid #555;border-radius:8px;padding:8px' + (m.read ? '' : ';background:#2a2a3d') + '">' +
        '<b>' + esc(m.from) + '</b> <small>día ' + (m.day + 1) + ' · ' + fmtTime(m.minutes) + '</small><br>' +
        esc(m.text) +
        (m.orderRef ? '<br><button onclick="G.phone.acceptMessageOrder(' + idx + ')">Aceptar el pedido</button>' : '') +
        '</div>';
    });
    html += '</div>';
    markAllRead();
    return html;
  }

  // Acepta un pedido que llegó por mensaje (p. ej. de Don Ramiro).
  function acceptMessageOrder(idx) {
    var s = ensurePhoneState(); if (!s) return false;
    var m = s.messages[idx];
    if (!m || !m.orderRef) { toast('Ese mensaje no trae ningún pedido.'); return false; }
    var ref = m.orderRef;
    var g = G();
    if (g && g.clients && typeof g.clients.makeOrder === 'function') {
      var order = g.clients.makeOrder(ref.clientId);
      if (order) {
        if (ref.qty) order.qty = ref.qty;
        if (ref.maxPrice) order.maxPrice = ref.maxPrice;
        m.orderRef = null;
        toast('Pedido aceptado: ' + order.qty + ' x ' + order.product + ' para ' + order.clientName + '.');
        open('pedidos');
        return true;
      }
      return false;
    }
    // Sin módulo de clientes: crea el pedido directamente.
    var order2 = {
      id: 'ped_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 999),
      clientId: ref.clientId || 'ramiro', clientName: m.from,
      product: ref.product || 'bags1', qty: ref.qty || 1, maxPrice: ref.maxPrice || 10,
      deadlineMin: nowMin() + 240, status: 'pending', createdDay: s.day || 0
    };
    s.orders.push(order2);
    m.orderRef = null;
    toast('Pedido aceptado para ' + m.from + '.');
    open('pedidos');
    return true;
  }

  // Don Ramiro (u otro cliente) te escribe un pedido directamente.
  function incomingOrder(from, clientId, product, qty, maxPrice) {
    addMessage(from, 'Necesito ' + qty + ' x ' + product + '. Te pago hasta ' + maxPrice + ' €. ¿Te lo apuntas?');
    var s = S();
    if (s && s.messages.length) s.messages[s.messages.length - 1].orderRef = { clientId: clientId, product: product, qty: qty, maxPrice: maxPrice };
    toast('Nuevo mensaje de ' + from + ': te pide un encargo.');
  }

  // ---- App: Mapa ----
  function zoneHeat(zoneId) {
    // Caliente si hay policías patrullando o el calor general es alto.
    var g = G(); var s = S();
    var heat = s ? (s.heat || 0) : 0;
    var policeHere = false;
    if (g && g.police && g.police.cops) {
      policeHere = g.police.cops.some(function (c) { return c.patrolZone === zoneId; });
    }
    if (policeHere && heat > 50) return 'hot';
    if (policeHere || heat > 50) return 'warm';
    return 'calm';
  }
  function renderMap() {
    var g = G();
    var html = '<p><button onclick="G.phone.open(\'home\')">← Volver al teléfono</button></p>';
    html += '<p>Rojo: zona caliente (policía + calor). Amarillo: ojo. Verde: tranquila. Toca una zona para ver el detalle.</p>';
    if (!g || !g.zones) return html + '<p>Mapa no disponible.</p>';
    var W = 1800, H = 1300, scale = 100 / W;
    html += '<div onclick="G.phone.mapTap(event)" style="position:relative;width:100%;max-width:520px;height:' + Math.round(H * scale * 5.2) + 'px;background:#5d6a4d;border:2px solid #333;border-radius:10px;overflow:hidden">';
    g.zones.forEach(function (z) {
      var heat = zoneHeat(z.id);
      var bg = heat === 'hot' ? 'rgba(220,60,60,0.75)' : heat === 'warm' ? 'rgba(230,190,60,0.75)' : 'rgba(90,180,90,0.65)';
      var left = (z.x / W * 100).toFixed(1);
      var top = (z.y / H * 100).toFixed(1);
      var w = (z.w / W * 100).toFixed(1);
      var h = (z.h / H * 100).toFixed(1);
      html += '<div data-zone="' + esc(z.id) + '" data-name="' + esc(z.name) + '" data-heat="' + heat + '" title="' + esc(z.name) + '" style="position:absolute;left:' + left + '%;top:' + top + '%;width:' + w + '%;height:' + h + '%;background:' + bg + ';border:1px solid #222;border-radius:4px;display:flex;align-items:center;justify-content:center;overflow:hidden">' +
        '<span style="font-size:10px;color:#fff;text-shadow:0 1px 2px #000;text-align:center;padding:1px">' + esc(z.name) + '</span></div>';
    });
    var p = g.player;
    if (p) {
      html += '<div style="position:absolute;left:' + (p.x / W * 100).toFixed(1) + '%;top:' + (p.y / H * 100).toFixed(1) + '%;width:12px;height:12px;margin:-6px 0 0 -6px;background:#fff;border:2px solid #222;border-radius:50%"></div>';
    }
    html += '</div>';
    return html;
  }
  function mapTap(event) {
    if (!event || !event.target) return;
    var el = event.target;
    while (el && !el.getAttribute('data-zone')) el = el.parentElement;
    if (!el) return;
    var heatTxt = el.getAttribute('data-heat') === 'hot' ? 'CALIENTE: hay policía y el calor es alto. No vendas aquí.'
      : el.getAttribute('data-heat') === 'warm' ? 'Con ojo: hay policía por la zona o el calor sube.'
      : 'Tranquila: buen sitio para moverte y vender.';
    toast(el.getAttribute('data-name') + ' — ' + heatTxt);
  }

  // ---- App: Estadísticas ----
  function renderStats() {
    var s = ensurePhoneState();
    var g = G();
    var st = (s && s.stats) || {};
    var ranks = (s && s.ranks) || (g && g.ranks) || ['Mangante', 'Camello', 'Repartidor', 'Distribuidor', 'Capo'];
    var rankName = ranks[Math.min(s ? (s.rank || 0) : 0, ranks.length - 1)];
    var html = '<p><button onclick="G.phone.open(\'home\')">← Volver al teléfono</button></p>';
    html += '<div style="display:flex;flex-direction:column;gap:6px">' +
      '<div>Dinero: <b>' + (s ? (s.money || 0) : 0) + ' €</b></div>' +
      '<div>Dinero ganado en total: <b>' + (st.earned != null ? st.earned : (st.moneyEarned || 0)) + ' €</b></div>' +
      '<div>Ventas: <b>' + (st.sold != null ? st.sold : (st.sales || 0)) + '</b> · Muestras dadas: <b>' + (st.samplesGiven || 0) + '</b></div>' +
      '<div>Rango: <b>' + esc(rankName) + '</b> · XP: <b>' + (s ? (s.xp || 0) : 0) + '</b></div>' +
      '<div>Día: <b>' + ((s ? (s.day || 0) : 0) + 1) + '</b> · Hora: <b>' + fmtTime(s ? (s.minutes || 0) : 0) + '</b></div>' +
      '<div>Calor policial: <b>' + Math.round(s ? (s.heat || 0) : 0) + '%</b></div>' +
      '<div>Clientes: <b>' + (s ? (Array.isArray(s.clientsUnlocked) ? s.clientsUnlocked.length : (s.clientsUnlocked || 0)) : 0) + ' / 12</b></div>' +
      '<div>Vehículos: <b>' + (s && s.vehiclesOwned ? s.vehiclesOwned.length : 0) + '</b></div>' +
      '</div>';
    return html;
  }

  // ---- App: Pedidos ----
  function renderOrders() {
    var s = ensurePhoneState();
    var html = '<p><button onclick="G.phone.open(\'home\')">← Volver al teléfono</button></p>';
    if (!s || !s.orders.length) return html + '<p>No hay pedidos. Pídele un encargo a un cliente desde el panel de clientes.</p>';
    var now = nowMin();
    html += '<div style="display:flex;flex-direction:column;gap:8px">';
    s.orders.slice().reverse().forEach(function (o) {
      var remain = o.deadlineMin - now;
      var status = o.status === 'pending' ? (remain > 0 ? 'Quedan ' + remain + ' min' : 'Caducado') : o.status === 'done' ? 'Entregado (' + (o.paidPrice || o.maxPrice) + ' €)' : 'Caducado';
      html += '<div style="border:1px solid #555;border-radius:8px;padding:8px">' +
        '<b>' + esc(o.clientName || o.clientId) + '</b> · ' + o.qty + ' x ' + esc(o.product) + '<br>' +
        '<small>Máx. ' + o.maxPrice + ' € · ' + status + '</small>' +
        (o.status === 'pending' && remain > 0 ? '<br><button onclick="G.clients.deliverOrder(\'' + o.id + '\')">Entregar</button>' : '') +
        '</div>';
    });
    html += '</div>';
    return html;
  }

  // ---- App: Tienda online ----
  var SHOP_ITEMS = [
    { id: 'seeds',      name: 'Semillas (x5)',        price: 25,  give: { seeds: 5 } },
    { id: 'pots',       name: 'Maceta',               price: 15,  give: { pots: 1 } },
    { id: 'fertilizer', name: 'Fertilizante',         price: 20,  give: { additives: 2 } },
    { id: 'bags_pack',  name: 'Bolsas vacías (x20)',  price: 10,  give: { bagsEmpty: 20 } },
    { id: 'scale',      name: 'Báscula de precisión', price: 40,  give: { scale: 1 } },
    { id: 'lamp',       name: 'Lámpara de cultivo',   price: 120, give: { lamp: 1 } }
  ];
  function renderShop() {
    var s = ensurePhoneState();
    var html = '<p><button onclick="G.phone.open(\'home\')">← Volver al teléfono</button></p>';
    html += '<p>Tienda online del barrio. El pedido llega al momento (es un juego).</p>';
    html += '<p>Tu dinero: <b>' + (s ? (s.money || 0) : 0) + ' €</b></p>';
    html += '<div style="display:flex;flex-direction:column;gap:8px">';
    SHOP_ITEMS.forEach(function (it) {
      html += '<div style="border:1px solid #555;border-radius:8px;padding:8px">' +
        '<b>' + esc(it.name) + '</b> · ' + it.price + ' € ' +
        '<button onclick="G.phone.buyShopItem(\'' + it.id + '\')">Comprar</button></div>';
    });
    html += '</div>';
    return html;
  }
  function buyShopItem(itemId) {
    var s = ensurePhoneState(); if (!s) return false;
    var item = null;
    for (var i = 0; i < SHOP_ITEMS.length; i++) if (SHOP_ITEMS[i].id === itemId) item = SHOP_ITEMS[i];
    if (!item) { toast('Artículo desconocido.'); return false; }
    var g = G();
    // Si existe el módulo de economía, él gestiona la compra.
    if (g && g.econ && typeof g.econ.buy === 'function') {
      return g.econ.buy(itemId, item);
    }
    if ((s.money || 0) < item.price) { toast(item.name + ' cuesta ' + item.price + ' €. Tienes ' + (s.money || 0) + ' €.'); return false; }
    addMoney(-item.price);
    applyGive(s, item.give);
    addXP(3);
    toast('Has comprado: ' + item.name + ' (' + item.price + ' €).');
    open('tienda');
    return true;
  }

  // Entrega lo comprado respetando la forma real del inventario del núcleo:
  // seeds y additives son objetos, pots es un array, el resto son números.
  function applyGive(s, give) {
    if (!s.inventory) s.inventory = {};
    Object.keys(give).forEach(function (k) {
      var n = give[k];
      if (k === 'pots') {
        if (!Array.isArray(s.pots)) s.pots = [];
        for (var i = 0; i < n; i++) s.pots.push({ type: 'maceta' });
        return;
      }
      var cur = s.inventory[k];
      if (cur != null && typeof cur === 'object' && !Array.isArray(cur)) {
        if (k === 'seeds') cur.verde = (cur.verde || 0) + n;
        else if (k === 'additives') cur.comun = (cur.comun || 0) + n;
        else { var first = Object.keys(cur)[0]; if (first) cur[first] = (cur[first] || 0) + n; }
        return;
      }
      s.inventory[k] = (typeof cur === 'number' ? cur : 0) + n;
    });
  }

  // ---- Pantalla principal del teléfono ----
  function renderHome() {
    var s = S();
    var unread = 0;
    if (s && s.messages) s.messages.forEach(function (m) { if (!m.read) unread++; });
    var pending = 0;
    if (s && s.orders) s.orders.forEach(function (o) { if (o.status === 'pending') pending++; });
    var btn = 'display:block;width:100%;padding:12px;margin:6px 0;font-size:16px;text-align:left;border-radius:10px';
    return '<div>' +
      '<button style="' + btn + '" onclick="G.phone.open(\'mensajes\')">Mensajes' + (unread ? ' (' + unread + ' sin leer)' : '') + '</button>' +
      '<button style="' + btn + '" onclick="G.phone.open(\'mapa\')">Mapa del barrio</button>' +
      '<button style="' + btn + '" onclick="G.phone.open(\'stats\')">Estadísticas</button>' +
      '<button style="' + btn + '" onclick="G.phone.open(\'pedidos\')">Pedidos' + (pending ? ' (' + pending + ' pendientes)' : '') + '</button>' +
      '<button style="' + btn + '" onclick="G.phone.open(\'tienda\')">Tienda online</button>' +
      '<button style="' + btn + '" onclick="G.phone.closePhone()">Cerrar el teléfono</button>' +
      '</div>';
  }

  var TITLES = {
    home: 'Teléfono', mensajes: 'Teléfono — Mensajes', mapa: 'Teléfono — Mapa',
    stats: 'Teléfono — Estadísticas', pedidos: 'Teléfono — Pedidos', tienda: 'Teléfono — Tienda online'
  };

  function open(app) {
    app = app || 'home';
    var html;
    if (app === 'mensajes') html = renderMessages();
    else if (app === 'mapa') html = renderMap();
    else if (app === 'stats') html = renderStats();
    else if (app === 'pedidos') html = renderOrders();
    else if (app === 'tienda') html = renderShop();
    else html = renderHome();
    // Si existe el overlay del teléfono (#phone-body), dibuja ahí, que es
    // lo que espera el núcleo (G.ui.showPhone + G.phone.render).
    // Si no (p. ej. pruebas), usa el panel genérico.
    var bodyEl = (typeof document !== 'undefined') ? document.getElementById('phone-body') : null;
    if (bodyEl) {
      bodyEl.innerHTML = html;
      var phoneEl = document.getElementById('phone');
      if (phoneEl) phoneEl.classList.add('open');
      var titleEl = document.getElementById('phone-title');
      if (titleEl) titleEl.textContent = TITLES[app] || 'Teléfono';
    } else {
      showPanel(TITLES[app] || 'Teléfono', html);
    }
    var g = G();
    if (g && g.audio) g.audio.click();
    return true;
  }

  function openPhone() { return open('home'); }
  function closePhone() {
    if (typeof document !== 'undefined') {
      var phoneEl = document.getElementById('phone');
      if (phoneEl) phoneEl.classList.remove('open');
    }
    hidePanel();
  }

  var api = {
    open: open,
    render: open,
    openPhone: openPhone,
    closePhone: closePhone,
    addMessage: addMessage,
    incomingOrder: incomingOrder,
    acceptMessageOrder: acceptMessageOrder,
    buyShopItem: buyShopItem,
    mapTap: mapTap,
    shopItems: SHOP_ITEMS
  };

  function install(g) { if (!g.phone) g.phone = api; }
  if (typeof window !== 'undefined') {
    window.G = window.G || {};
    install(window.G);
    window.__G_MODULES__ = window.__G_MODULES__ || [];
    window.__G_MODULES__.push(install);
  }
})();
