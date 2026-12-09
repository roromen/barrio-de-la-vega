// economy.js — Economía del barrio (ficción, sin química real).
// Semillas con precio diario fluctuante, pedidos a Ramiro con entrega en el
// buzón del callejón, confianza, rangos, mejoras de casa, banco, blanqueo
// en el puesto de zumos, gasolinera, eventos aleatorios y tiendas.
// Acceso perezoso a window.G: G.state lo crea main.js, que carga el último.
(function () {
  'use strict';

  var SEED_BASE = { verde: 25, montana: 60, niebla: 120, coca: 200 };
  var SEED_NAMES = { verde: 'Verde Común', montana: 'Montaña Dorada', niebla: 'Niebla Púrpura', coca: 'Hoja de coca' };
  var XP_THRESHOLDS = [0, 100, 300, 700, 1500];
  var RANK_UNLOCKS = {
    1: 'Camello: ya puedes contratar a Yusef como camello y vender en la plaza.',
    2: 'Repartidor: puedes comprar vehículos en el concesionario.',
    3: 'Distribuidor: puedes desbloquear la coca pagando la tarifa de confianza (2000 €).',
    4: 'Capo: respeto total en el barrio. La policía te mira con otros ojos.'
  };
  var HOUSE_UPGRADES = {
    pots12:     { name: 'Ampliación de la casa', price: 800,  desc: 'Hasta 12 macetas en el patio (ahora 4).' },
    escondite:  { name: 'Escondite',             price: 500,  desc: 'Los atracos te roban la mitad y pierdes 5 de calor cada día.' },
    cajaFuerte: { name: 'Caja fuerte',           price: 600,  desc: 'El banco deja de hacer preguntas por depósitos grandes.' },
    lab2:       { name: 'Laboratorio 2',         price: 1500, desc: 'Secado un 33% más rápido y +5% de pureza en el proceso.' },
    seguridad:  { name: 'Seguridad',             price: 1200, desc: 'Cámaras y puerta blindada: los atracos quedan bloqueados.' }
  };
  var ADDITIVE_PRICES = { menta: 15, citrico: 12, vainilla: 25, picante: 10, dulce: 12, herbal: 20 };
  var ADDITIVE_NAMES = { menta: 'Menta Fresca', citrico: 'Cítrico', vainilla: 'Vainilla', picante: 'Picante', dulce: 'Dulce', herbal: 'Herbal' };
  var LAUNDER_LIMIT = 500;   // límite diario de blanqueo en el puesto de zumos
  var LAUNDER_FEE = 0.9;     // te quedas el 90% de lo blanqueado
  var COCA_FEE = 2000;
  var RAMIRO_DISCOUNT = 0.9; // Ramiro vende un 10% más barato que la tienda
  var EXPRESS_EXTRA = 1.3;   // entrega inmediata: +30%
  var DELIVERY_MIN = 240;    // 4 h de juego hasta el buzón del callejón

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
  function addMoney(n) {
    if (G && typeof G.addMoney === 'function') return G.addMoney(n);
    var s = S(); if (s) s.money = Math.max(0, (s.money || 0) + n); return s ? s.money : 0;
  }
  function addXP(n) {
    if (G && typeof G.addXP === 'function') return G.addXP(n);
    var s = S(); if (s) s.xp = (s.xp || 0) + n; return s ? s.xp : 0;
  }
  function addHeat(n) {
    var s = S(); if (!s) return;
    if (G && G.police && typeof G.police.addHeat === 'function') { G.police.addHeat(n); return; }
    s.heat = Math.max(0, Math.min(100, (s.heat || 0) + n));
  }
  function nowMin() { var s = S(); return s ? (s.day || 0) * 1440 + (s.minutes || 0) : 0; }
  function fmtTime(mins) {
    if (G && typeof G.fmtTime === 'function') return G.fmtTime(mins);
    var h = Math.floor(mins / 60) % 24, m = Math.floor(mins % 60);
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }
  function el(id) { return (typeof document !== 'undefined') ? document.getElementById(id) : null; }
  function pushMessage(from, text) {
    var g = G;
    if (g && g.phone && typeof g.phone.addMessage === 'function') { g.phone.addMessage(from, text); return; }
    var s = S(); if (!s) return;
    if (!s.messages) s.messages = [];
    s.messages.push({ from: from, text: text, day: s.day || 0, minutes: s.minutes || 0, read: false });
    if (s.messages.length > 60) s.messages.splice(0, s.messages.length - 60);
  }
  function hashStr(str) {
    var h = 0, i;
    for (i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 100000;
    return h;
  }
  function rankIdx() { var s = S(); return s ? (s.rank || 0) : 0; }
  function rankName() {
    var s = S();
    if (!s) return '';
    var ranks = s.ranks || ['Mangante', 'Camello', 'Repartidor', 'Distribuidor', 'Capo'];
    return ranks[Math.min(rankIdx(), ranks.length - 1)];
  }
  function trust() { var f = F(); return f ? (f.ramiroTrust || 0) : 0; }
  function addTrust(n) {
    var f = F(); if (!f) return 0;
    f.ramiroTrust = Math.max(0, Math.min(100, (f.ramiroTrust || 0) + n));
    return f.ramiroTrust;
  }
  // Descuento por confianza: hasta un 20% menos.
  function trustFactor() { return 1 - trust() * 0.002; }

  // ---------- Día nuevo / límites diarios ----------

  function checkDay() {
    var s = S(); if (!s) return;
    var f = F(); if (!f) return;
    if (f.lastEconDay !== s.day) {
      f.boughtToday = 0;
      f.launderedToday = 0;
      f.lastEconDay = s.day;
      if (f.ramiroOfferDay !== s.day) delete f.ramiroOffer;
    }
  }

  function dailyLimit() { return 20 + rankIdx() * 10; }

  function econNewDay() {
    checkDay();
    collectDeliveries();
    var f = F();
    if (f && f.escondite) { // el escondite enfría el barrio cada día
      var s = S();
      if (s && s.heat > 0) s.heat = Math.max(0, s.heat - 5);
    }
    checkRankRewards();
    if (Math.random() < 0.35) randomEvent();
  }

  // Encadena con el onNewDay que ya exista (otros módulos pueden usarlo).
  function installOnNewDay() {
    if (!G) return;
    var cur = G.onNewDay;
    if (cur && cur.__econWrapped) return;
    var prev = (typeof cur === 'function') ? cur : null;
    var fn = function () {
      try { if (prev) prev(); } catch (e) { /* el día sigue */ }
      econNewDay();
    };
    fn.__econWrapped = true;
    G.onNewDay = fn;
  }
  installOnNewDay();
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    // main.js y el resto de módulos cargan después; re-encadenar al final.
    window.addEventListener('load', installOnNewDay);
  }

  // ---------- Semillas ----------

  function seedPrice(type) {
    var s = S(); if (!s) return SEED_BASE[type] || 0;
    var f = F();
    var base = SEED_BASE[type];
    if (base == null) return 0;
    if (!f.priceSeed || f.priceSeed.day !== s.day) {
      // Precio fluctuante diario, determinista por día y semilla (±15%).
      var prices = {}, k;
      for (k in SEED_BASE) {
        var factor = 0.85 + (((s.day * 13 + hashStr(k)) % 31) / 100);
        prices[k] = Math.max(1, Math.round(SEED_BASE[k] * factor));
      }
      f.priceSeed = { day: s.day, prices: prices };
    }
    return f.priceSeed.prices[type] || base;
  }

  function buySeed(type, qty) {
    var s = S(); if (!s) return false;
    if (!SEED_BASE[type]) { toast('Semilla desconocida.'); return false; }
    qty = Math.max(1, Math.floor(qty || 1));
    checkDay();
    var f = F();
    if ((f.boughtToday || 0) + qty > dailyLimit()) {
      toast('Límite diario de compra: ' + dailyLimit() + ' semillas (llevas ' + (f.boughtToday || 0) + ' hoy). Sube de rango para comprar más.');
      return false;
    }
    var price = Math.round(seedPrice(type) * qty * trustFactor());
    if ((s.money || 0) < price) { toast('Te faltan ' + (price - (s.money || 0)) + ' € para ' + qty + ' × ' + SEED_NAMES[type] + '.'); return false; }
    addMoney(-price);
    var inv = INV();
    if (!inv.seeds) inv.seeds = {};
    inv.seeds[type] = (inv.seeds[type] || 0) + qty;
    f.boughtToday = (f.boughtToday || 0) + qty;
    addTrust(1);
    addXP(1);
    toast('Compraste ' + qty + ' × ' + SEED_NAMES[type] + ' por ' + price + ' €.');
    return true;
  }

  // ---------- Ramiro (proveedor del callejón) ----------

  function deliveries() { var f = F(); if (!f) return []; if (!f.deliveries) f.deliveries = []; return f.deliveries; }

  function orderRamiro(type, qty, express) {
    var s = S(); if (!s) return false;
    if (!SEED_BASE[type]) { toast('Ramiro no vende eso.'); return false; }
    qty = Math.max(1, Math.floor(qty || 1));
    checkDay();
    var f = F();
    if ((f.boughtToday || 0) + qty > dailyLimit()) {
      toast('Límite diario de compra: ' + dailyLimit() + ' semillas (llevas ' + (f.boughtToday || 0) + ' hoy).');
      return false;
    }
    var unit = Math.round(SEED_BASE[type] * RAMIRO_DISCOUNT * trustFactor());
    if (f.ramiroOffer && f.ramiroOfferDay === s.day) unit = Math.round(unit * (1 - f.ramiroOffer));
    var total = Math.round(unit * qty * (express ? EXPRESS_EXTRA : 1));
    if ((s.money || 0) < total) { toast('Te faltan ' + (total - (s.money || 0)) + ' € para el pedido a Ramiro.'); return false; }
    addMoney(-total);
    f.boughtToday = (f.boughtToday || 0) + qty;
    addTrust(2);
    var inv = INV();
    if (express) {
      if (!inv.seeds) inv.seeds = {};
      inv.seeds[type] = (inv.seeds[type] || 0) + qty;
      pushMessage('Ramiro', 'Entrega inmediata: ' + qty + ' × ' + SEED_NAMES[type] + ' por ' + total + ' €. Sin preguntas.');
      toast('Ramiro te lo trae al momento: +' + qty + ' × ' + SEED_NAMES[type] + ' (' + total + ' €).');
    } else {
      deliveries().push({ type: type, qty: qty, readyAt: nowMin() + DELIVERY_MIN });
      pushMessage('Ramiro', 'Pedido: ' + qty + ' × ' + SEED_NAMES[type] + ' por ' + total + ' €. Recógelo en el buzón del callejón en 4 h.');
      toast('Pedido a Ramiro: ' + qty + ' × ' + SEED_NAMES[type] + ' por ' + total + ' €. Llegará al buzón del callejón en 4 h.');
    }
    addXP(2);
    return true;
  }

  function collectDeliveries() {
    var f = F(); if (!f) return 0;
    var list = deliveries();
    var now = nowMin(), got = 0, i;
    var inv = INV();
    if (!inv.seeds) inv.seeds = {};
    for (i = list.length - 1; i >= 0; i--) {
      if (list[i].readyAt <= now) {
        inv.seeds[list[i].type] = (inv.seeds[list[i].type] || 0) + list[i].qty;
        got += list[i].qty;
        pushMessage('Ramiro', 'Tu pedido (' + list[i].qty + ' × ' + SEED_NAMES[list[i].type] + ') está en el buzón del callejón.');
        list.splice(i, 1);
      }
    }
    if (got > 0) toast('Entrega de Ramiro recogida del buzón: +' + got + ' semillas.');
    return got;
  }

  function update() {
    checkDay();
    collectDeliveries();
    checkRankRewards();
  }

  // ---------- Rangos ----------

  function xpForNext() {
    var s = S(); if (!s) return 0;
    var idx = rankIdx();
    if (idx >= XP_THRESHOLDS.length - 1) return 0;
    return XP_THRESHOLDS[idx + 1] - (s.xp || 0);
  }

  function checkRankRewards() {
    var s = S(); if (!s) return;
    var f = F(); if (!f) return;
    if (!f.rankRewarded) f.rankRewarded = {};
    var i;
    for (i = 1; i < XP_THRESHOLDS.length; i++) {
      if (rankIdx() >= i && !f.rankRewarded[i]) {
        f.rankRewarded[i] = true;
        var bonus = 100 * i;
        addMoney(bonus);
        toast('Rango ' + rankName() + ': bonus de ' + bonus + ' €. ' + (RANK_UNLOCKS[i] || ''));
        pushMessage('Barrio', 'Has subido a ' + rankName() + '. ' + (RANK_UNLOCKS[i] || ''));
      }
    }
  }

  // El núcleo ya sube el rango solo con addXP; rankUp reparte las
  // recompensas de cada rango la primera vez que se alcanza.
  function rankUp() {
    var s = S(); if (!s) return false;
    checkRankRewards();
    toast('Rango actual: ' + rankName() + ' (' + (s.xp || 0) + ' XP). Para el siguiente faltan ' + xpForNext() + ' XP.');
    return true;
  }

  function unlockCoca() {
    var s = S(); if (!s) return false;
    var f = F();
    if (f && f.cocaUnlocked) { toast('La coca ya está desbloqueada.'); return true; }
    if (rankIdx() < 3) {
      toast('Necesitas ser Distribuidor para desbloquear la coca. Ahora eres ' + rankName() + '.');
      return false;
    }
    if ((s.money || 0) < COCA_FEE) { toast('La tarifa de confianza son ' + COCA_FEE + ' €. Te faltan ' + (COCA_FEE - (s.money || 0)) + ' €.'); return false; }
    addMoney(-COCA_FEE);
    f.cocaUnlocked = true;
    addXP(20);
    addTrust(5);
    toast('Confianza pagada. Ya puedes plantar hoja de coca y procesarla en el laboratorio.');
    pushMessage('Ramiro', 'Trato hecho. La coca es cosa seria: no me falles.');
    return true;
  }

  // ---------- Mejoras de casa ----------

  function buyHouseUpgrade(id) {
    var up = HOUSE_UPGRADES[id];
    if (!up) { toast('Mejora desconocida.'); return false; }
    var s = S(); if (!s) return false;
    var f = F();
    if (f[id]) { toast('Ya tienes: ' + up.name + '.'); return false; }
    if ((s.money || 0) < up.price) { toast('Te faltan ' + (up.price - (s.money || 0)) + ' € para ' + up.name + '.'); return false; }
    addMoney(-up.price);
    f[id] = true;
    addXP(10);
    toast('Mejora comprada: ' + up.name + '. ' + up.desc);
    if (panelOpen()) openShopPanel('inmobiliaria');
    return true;
  }

  // ---------- Banco y blanqueo ----------

  function bankBalance() { var f = F(); return f ? (f.bank || 0) : 0; }
  function dirtyCash() { var f = F(); return f ? (f.dirtyCash || 0) : 0; }

  function deposit(amount) {
    var s = S(); if (!s) return false;
    var f = F();
    if (amount == null || amount <= 0) amount = s.money || 0;
    amount = Math.min(Math.floor(amount), s.money || 0);
    if (amount <= 0) { toast('No tienes dinero en mano para ingresar.'); return false; }
    addMoney(-amount);
    f.bank = (f.bank || 0) + amount;
    if (amount > 1000 && !f.cajaFuerte) {
      addHeat(5);
      toast('Ingresados ' + amount + ' €. El banco hace preguntas por cantidades grandes: +5 de calor. Una caja fuerte lo evitaría.');
    } else {
      toast('Ingresados ' + amount + ' € en el banco. Saldo: ' + f.bank + ' €.');
    }
    if (panelOpen()) openShopPanel('banco');
    return true;
  }

  function withdraw(amount) {
    var s = S(); if (!s) return false;
    var f = F();
    if (amount == null || amount <= 0) amount = f.bank || 0;
    amount = Math.min(Math.floor(amount), f.bank || 0);
    if (amount <= 0) { toast('El banco está vacío.'); return false; }
    f.bank -= amount;
    addMoney(amount);
    toast('Retirados ' + amount + ' €. Recuerda: el dinero en mano te lo pueden robar.');
    if (panelOpen()) openShopPanel('banco');
    return true;
  }

  // Puesto de zumos: blanquea dinero sucio (límite 500 €/día, te quedas el 90%).
  function launder(amount) {
    var s = S(); if (!s) return false;
    checkDay();
    var f = F();
    var dirty = f.dirtyCash || 0;
    var remaining = LAUNDER_LIMIT - (f.launderedToday || 0);
    if (dirty <= 0) { toast('No tienes dinero sucio que blanquear. Los clientes VIP pagan en efectivo sin justificar.'); return false; }
    if (remaining <= 0) { toast('Límite diario de blanqueo alcanzado (' + LAUNDER_LIMIT + ' €). Vuelve mañana.'); return false; }
    if (amount == null || amount <= 0) amount = Math.min(dirty, remaining);
    amount = Math.min(Math.floor(amount), dirty, remaining);
    if (amount <= 0) { toast('Nada que blanquear hoy.'); return false; }
    f.dirtyCash = dirty - amount;
    f.launderedToday = (f.launderedToday || 0) + amount;
    var clean = Math.round(amount * LAUNDER_FEE);
    addMoney(clean);
    addXP(3);
    toast('Blanqueados ' + amount + ' € en el puesto de zumos → +' + clean + ' € limpios. Hoy llevas ' + f.launderedToday + '/' + LAUNDER_LIMIT + ' €.');
    if (panelOpen()) openShopPanel('banco');
    return true;
  }

  // ---------- Gasolinera ----------

  function refuel() {
    var s = S(); if (!s) return false;
    if (G && G.vehicles && typeof G.vehicles.refuel === 'function') return G.vehicles.refuel();
    var gas = (typeof s.gas === 'number') ? s.gas : 100;
    if (gas >= 100) { toast('El depósito ya está lleno.'); return false; }
    var cost = Math.round((100 - gas) * 1.2);
    if ((s.money || 0) < cost) { toast('Repostar cuesta ' + cost + ' € y te faltan ' + (cost - (s.money || 0)) + ' €.'); return false; }
    addMoney(-cost);
    s.gas = 100;
    toast('Depósito lleno por ' + cost + ' €.');
    return true;
  }

  // ---------- Eventos aleatorios ----------

  function randomEvent() {
    var s = S(); if (!s) return null;
    var f = F();
    var roll = Math.random();
    var id;
    if (roll < 0.18) id = 'atraco';
    else if (roll < 0.34) id = 'impago';
    else if (roll < 0.48) id = 'plaga';
    else if (roll < 0.62) id = 'apagon';
    else if (roll < 0.78) id = 'oferta';
    else id = 'vip';

    if (id === 'atraco') {
      if (f.seguridad) {
        toast('Intentaron atracarte, pero las cámaras y la puerta blindada los espantaron.');
        pushMessage('Barrio', 'Unos mangantes merodeaban tu casa. La seguridad los echó.');
        return 'atraco-bloqueado';
      }
      var loot = Math.round((s.money || 0) * 0.15);
      if (f.escondite) loot = Math.round(loot / 2);
      if (loot > 0) addMoney(-loot);
      addHeat(5);
      toast('¡Atraco! Te han quitado ' + loot + ' € del dinero en mano. El banco habría estado a salvo.');
      pushMessage('Barrio', 'Te atracaron en el callejón. Perdiste ' + loot + ' €.');
      return 'atraco';
    }
    if (id === 'impago') {
      var loss = Math.min(50, s.money || 0);
      if (loss > 0) addMoney(-loss);
      if (s.orders && s.orders.length) s.orders.pop();
      toast('Un cliente se fue sin pagar: -' + loss + ' € y un pedido menos.');
      pushMessage('Barrio', 'Un cliente te dejó a deber. No todos pagan.');
      return 'impago';
    }
    if (id === 'plaga') {
      var pots = s.pots || [];
      var candidates = [];
      var i;
      for (i = 0; i < pots.length; i++) if (pots[i].seed && !pots[i].withered && !pots[i].pest) candidates.push(i);
      if (!candidates.length) return randomEventOferta();
      var pick = candidates[Math.floor(Math.random() * candidates.length)];
      pots[pick].pest = true;
      toast('¡Plaga! Una maceta se ha infestado. Ve al patio a fumigarla.');
      pushMessage('Barrio', 'Hay bichos en el cultivo. Fumiga antes de que se coma la planta.');
      return 'plaga';
    }
    if (id === 'apagon') {
      var q = (f && f.dryQueue) || [];
      for (var j = 0; j < q.length; j++) q[j].readyAt += 60;
      toast('Apagón en el barrio: el secado se retrasa 1 h.');
      pushMessage('Barrio', 'Se fue la luz. Todo lo que estaba secando tarda 1 h más.');
      return 'apagon';
    }
    if (id === 'oferta') return randomEventOferta();
    // VIP
    var dirty = 150 + Math.floor(Math.random() * 151);
    f.dirtyCash = (f.dirtyCash || 0) + dirty;
    var vipPrice = 110;
    if (G && G.mixing && typeof G.mixing.priceFor === 'function') vipPrice = G.mixing.priceFor('weed', 55) * 2;
    if (!s.orders) s.orders = [];
    s.orders.push({ clientName: 'Cliente VIP', product: 'bags7', qty: 2, price: vipPrice, day: s.day, minutes: s.minutes, status: 'pending' });
    toast('¡Cliente VIP! Quiere 2 bolsas de 7g por ' + vipPrice + ' € y paga ' + dirty + ' € en efectivo sucio. Revisa tus pedidos.');
    pushMessage('Cliente VIP', 'Tengo prisa y pago bien. 2 bolsas de 7g, ' + vipPrice + ' €. El efectivo te lo dejo aparte.');
    return 'vip';
  }

  function randomEventOferta() {
    var s = S(); if (!s) return 'oferta';
    var f = F();
    f.ramiroOffer = 0.2;
    f.ramiroOfferDay = s.day;
    toast('Oferta de Ramiro: 20% de descuento en sus pedidos solo por hoy.');
    pushMessage('Ramiro', 'Hoy te hago un 20%. Mañana, precio normal.');
    return 'oferta';
  }

  // ---------- Tiendas ----------

  function buyShopItem(shopId, itemId) {
    var s = S(); if (!s) return false;
    var inv = INV();
    var f = F();
    function pay(price, okMsg) {
      if ((s.money || 0) < price) { toast('Te faltan ' + (price - (s.money || 0)) + ' €.'); return false; }
      addMoney(-price);
      if (okMsg) toast(okMsg);
      return true;
    }
    var done = false;
    if (shopId === 'jardineria') {
      if (itemId === 'pot' || itemId === 'potGrande' || itemId === 'potHidro') {
        var type = itemId === 'potGrande' ? 'grande' : itemId === 'potHidro' ? 'hidro' : 'basica';
        if (G && G.crops && typeof G.crops.buyPot === 'function') done = G.crops.buyPot(type);
        else toast('El módulo de cultivo no está cargado.');
      } else if (itemId === 'fertilizer') {
        if (pay(15)) { inv.fertilizer = (inv.fertilizer || 0) + 1; toast('Fertilizante comprado. Tienes ' + inv.fertilizer + '.'); done = true; }
      } else if (itemId === 'lamp') {
        if (f.lamp) { toast('Ya tienes lámpara de cultivo.'); }
        else if (pay(250, 'Lámpara instalada: las plantas crecen un 25% más rápido.')) { f.lamp = true; done = true; }
      } else if (itemId === 'autowater') {
        if (f.autoWater) { toast('Ya tienes riego automático.'); }
        else if (pay(300, 'Riego automático instalado: el agua nunca baja del 40%.')) { f.autoWater = true; done = true; }
      }
    } else if (shopId === 'ferreteria') {
      if (itemId.indexOf('equip_') === 0) {
        var piece = itemId.slice(6);
        if (G && G.process && typeof G.process.buyUpgrade === 'function') done = G.process.buyUpgrade(piece);
        else toast('El módulo del laboratorio no está cargado.');
      } else if (itemId === 'uv') {
        if (f.uvLight) { toast('Ya tienes linterna UV.'); }
        else if (pay(60, 'Linterna UV: las plagas aparecen la mitad de veces.')) { f.uvLight = true; done = true; }
      }
    } else if (shopId === 'supermercado') {
      if (itemId.indexOf('add_') === 0) {
        var add = itemId.slice(4);
        var price = ADDITIVE_PRICES[add];
        if (price == null) { toast('Aditivo desconocido.'); }
        else if (pay(price, ADDITIVE_NAMES[add] + ' comprado.')) {
          if (!inv.additives) inv.additives = {};
          inv.additives[add] = (inv.additives[add] || 0) + 1;
          done = true;
        }
      }
    } else if (shopId === 'gasolinera') {
      if (itemId === 'fuel') { done = refuel(); }
      else if (itemId === 'jerrycan') {
        if (pay(30)) {
          s.gas = Math.min(100, (typeof s.gas === 'number' ? s.gas : 100) + 25);
          toast('Bidón usado: depósito al ' + Math.round(s.gas) + '%.');
          done = true;
        }
      }
    } else if (shopId === 'inmobiliaria') {
      done = buyHouseUpgrade(itemId);
    }
    if (done && panelOpen()) openShopPanel(shopId);
    return done;
  }

  function shopTitle(id) {
    return { jardineria: 'Tienda de jardinería', ferreteria: 'Ferretería', supermercado: 'Supermercado',
      gasolinera: 'Gasolinera', ramiro: 'Callejón del proveedor', callejon: 'Callejón del proveedor',
      banco: 'Banco y puesto de zumos', inmobiliaria: 'Inmobiliaria del barrio' }[id] || 'Tienda';
  }

  function openShopPanel(shopId) {
    var s = S(); if (!s) return;
    checkDay();
    if (Math.random() < 0.10) randomEvent(); // el barrio se mueve mientras compras
    if (!shopId) {
      var html = '<p>¿Dónde quieres ir?</p><p>' +
        '<button onclick="G.econ.openShopPanel(\'jardineria\')">Jardinería</button> ' +
        '<button onclick="G.econ.openShopPanel(\'ferreteria\')">Ferretería</button> ' +
        '<button onclick="G.econ.openShopPanel(\'supermercado\')">Supermercado</button></p><p>' +
        '<button onclick="G.econ.openShopPanel(\'ramiro\')">Proveedor (Ramiro)</button> ' +
        '<button onclick="G.econ.openShopPanel(\'banco\')">Banco / Zumos</button> ' +
        '<button onclick="G.econ.openShopPanel(\'inmobiliaria\')">Inmobiliaria</button> ' +
        '<button onclick="G.econ.openShopPanel(\'gasolinera\')">Gasolinera</button></p>' +
        '<p class="muted">El concesionario está aparte, en su propio edificio.</p>' +
        '<p><button onclick="G.ui.hidePanel()">Cerrar</button></p>';
      showPanel('Tiendas del barrio', html);
      return;
    }
    var f = F();
    var inv = INV();
    var h = '<p>Dinero: <b>' + (s.money || 0) + ' €</b> · Rango: <b>' + rankName() + '</b></p>';

    if (shopId === 'jardineria') {
      var pots = (s.pots || []).length;
      var max = (G && G.crops && typeof G.crops.maxPots === 'function') ? G.crops.maxPots() : 4;
      h += '<p>Macetas: ' + pots + '/' + max + ' · Fertilizante: ' + (inv.fertilizer || 0) + '</p>' +
        '<p><b>Maceta básica</b> — 80 € <button onclick="G.econ.buyShopItem(\'jardineria\',\'pot\')">Comprar</button></p>' +
        '<p><b>Maceta grande</b> — 200 € (+1 por cosecha) <button onclick="G.econ.buyShopItem(\'jardineria\',\'potGrande\')">Comprar</button></p>' +
        '<p><b>Hidroponía</b> — 450 € (crece ×1,5) <button onclick="G.econ.buyShopItem(\'jardineria\',\'potHidro\')">Comprar</button></p>' +
        '<p><b>Fertilizante</b> — 15 € <button onclick="G.econ.buyShopItem(\'jardineria\',\'fertilizer\')">Comprar</button></p>' +
        '<p><b>Lámpara de cultivo</b> — 250 € ' + (f.lamp ? '<span class="muted">Instalada.</span>' : '<button onclick="G.econ.buyShopItem(\'jardineria\',\'lamp\')">Comprar</button>') + '</p>' +
        '<p><b>Riego automático</b> — 300 € ' + (f.autoWater ? '<span class="muted">Instalado.</span>' : '<button onclick="G.econ.buyShopItem(\'jardineria\',\'autowater\')">Comprar</button>') + '</p>' +
        '<h3>Semillas (precio de hoy)</h3>';
      var k;
      for (k in SEED_BASE) {
        h += '<p><b>' + SEED_NAMES[k] + '</b> — ' + seedPrice(k) + ' € ' +
          '<button onclick="G.econ.buySeed(\'' + k + '\',1);G.econ.openShopPanel(\'jardineria\')">Comprar 1</button> ' +
          '<button onclick="G.econ.buySeed(\'' + k + '\',5);G.econ.openShopPanel(\'jardineria\')">Comprar 5</button></p>';
      }
      h += '<p class="muted">Límite diario: ' + dailyLimit() + ' semillas (hoy llevas ' + (f.boughtToday || 0) + '). Confianza con Ramiro: ' + trust() + '/100 (descuento hasta 20%).</p>';
    } else if (shopId === 'ferreteria') {
      h += '<p><b>Equipo del laboratorio</b> (mejoras en la ferretería):</p>';
      var equip = (G && G.process && G.process.equipment) || { mesa: 1, bascula: 1, secadero: 1, mezclador: 1, envasado: 1 };
      var names = { mesa: 'Mesa de manicurado', bascula: 'Báscula de precisión', secadero: 'Secadero', mezclador: 'Mezclador', envasado: 'Envasadora' };
      var costs = { mesa: 150, bascula: 120, secadero: 200, mezclador: 250, envasado: 180 };
      var piece;
      for (piece in names) {
        var lvl = equip[piece] || 1;
        h += '<p><b>' + names[piece] + '</b> · Nivel ' + lvl + '/5 — ' +
          (lvl >= 5 ? '<span class="muted">Máximo.</span>' : '<button onclick="G.econ.buyShopItem(\'ferreteria\',\'equip_' + piece + '\')">Mejorar (' + (costs[piece] * lvl) + ' €)</button>') + '</p>';
      }
      h += '<p><b>Linterna UV</b> — 60 € ' + (f.uvLight ? '<span class="muted">Ya la tienes.</span>' : '<button onclick="G.econ.buyShopItem(\'ferreteria\',\'uv\')">Comprar</button>') + '</p>' +
        '<p><b>Bolsas y básculas</b> — Las bolsas se hacen en el laboratorio con hierba manicurada; la báscula se mejora arriba.</p>';
    } else if (shopId === 'supermercado') {
      h += '<p><b>Aditivos para mezclas</b> (se usan en el laboratorio, menú Mezclas):</p>';
      var a;
      for (a in ADDITIVE_PRICES) {
        h += '<p><b>' + ADDITIVE_NAMES[a] + '</b> — ' + ADDITIVE_PRICES[a] + ' € · Tienes: ' + (((inv.additives || {})[a]) || 0) +
          ' <button onclick="G.econ.buyShopItem(\'supermercado\',\'add_' + a + '\')">Comprar</button></p>';
      }
    } else if (shopId === 'gasolinera') {
      h += '<p>Depósito: <b>' + Math.round(typeof s.gas === 'number' ? s.gas : 100) + '%</b></p>' +
        '<p><button onclick="G.econ.buyShopItem(\'gasolinera\',\'fuel\')">Repostar depósito lleno</button> ' +
        '<button onclick="G.econ.buyShopItem(\'gasolinera\',\'jerrycan\')">Bidón +25% (30 €)</button></p>' +
        '<p class="muted">Repostar cuesta 1,20 € por punto de depósito.</p>';
    } else if (shopId === 'ramiro' || shopId === 'callejon') {
      openSupplier();
      return;
    } else if (shopId === 'banco') {
      var amt = 100;
      h += '<p>Saldo en el banco: <b>' + bankBalance() + ' €</b> · Dinero en mano: <b>' + (s.money || 0) + ' €</b> (peligroso: te lo pueden robar).</p>' +
        '<p><input id="bankAmt" type="number" value="' + amt + '" min="1" style="width:90px;"> € ' +
        '<button onclick="G.econ.deposit(parseInt(document.getElementById(\'bankAmt\').value)||0)">Ingresar</button> ' +
        '<button onclick="G.econ.withdraw(parseInt(document.getElementById(\'bankAmt\').value)||0)">Retirar</button></p>' +
        '<p><button onclick="G.econ.deposit()">Ingresar todo</button> <button onclick="G.econ.withdraw()">Retirar todo</button></p>' +
        '<p class="muted">Ingresos de más de 1000 € de golpe suben el calor +5, salvo que tengas caja fuerte.</p>' +
        '<h3>Puesto de zumos (blanqueo)</h3>' +
        '<p>Dinero sucio: <b>' + dirtyCash() + ' €</b> · Blanqueado hoy: <b>' + (f.launderedToday || 0) + '/' + LAUNDER_LIMIT + ' €</b></p>' +
        '<p><input id="launderAmt" type="number" value="100" min="1" style="width:90px;"> € ' +
        '<button onclick="G.econ.launder(parseInt(document.getElementById(\'launderAmt\').value)||0)">Blanquear (te quedas el 90%)</button> ' +
        '<button onclick="G.econ.launder()">Blanquear todo lo posible</button></p>' +
        '<p class="muted">El dinero sucio llega de clientes VIP y tratos aparte. El puesto de zumos lo convierte en limpio, con un 10% de comisión.</p>';
    } else if (shopId === 'inmobiliaria') {
      h += '<p><b>Mejoras de casa</b> (se compran una vez):</p>';
      var id;
      for (id in HOUSE_UPGRADES) {
        var up = HOUSE_UPGRADES[id];
        h += '<p><b>' + up.name + '</b> — ' + up.price + ' €<br><span class="muted">' + up.desc + '</span><br>' +
          (f[id] ? '<span class="muted">Comprada.</span>' : '<button onclick="G.econ.buyShopItem(\'inmobiliaria\',\'' + id + '\')">Comprar</button>') + '</p>';
      }
    } else {
      h += '<p class="muted">Tienda desconocida.</p>';
    }
    h += '<p><button onclick="G.ui.hidePanel()">Cerrar</button></p>';
    showPanel(shopTitle(shopId), h);
  }

  function openSupplier() {
    var s = S(); if (!s) return;
    checkDay();
    collectDeliveries();
    var f = F();
    var list = deliveries();
    var h = '<p><b>Don Ramiro</b> — proveedor del callejón. Vende un 10% más barato que la tienda y la confianza baja el precio hasta un 20%.</p>' +
      '<p>Confianza: <b>' + trust() + '/100</b> · Límite diario: ' + dailyLimit() + ' semillas (hoy llevas ' + (f.boughtToday || 0) + ')' +
      ((f.ramiroOffer && f.ramiroOfferDay === s.day) ? ' · <b>OFERTA HOY: -20%</b>' : '') + '</p>' +
      '<p><select id="ramType">' +
      '<option value="verde">Verde Común</option><option value="montana">Montaña Dorada</option>' +
      '<option value="niebla">Niebla Púrpura</option><option value="coca">Hoja de coca</option></select> ' +
      '<input id="ramQty" type="number" value="5" min="1" max="50" style="width:60px;"> uds. ' +
      '<label><input id="ramExp" type="checkbox"> Exprés (+30%, al momento)</label></p>' +
      '<p><button onclick="G.econ.orderRamiro(document.getElementById(\'ramType\').value,parseInt(document.getElementById(\'ramQty\').value)||1,document.getElementById(\'ramExp\').checked);G.econ.openSupplier()">Pedir a Ramiro</button></p>';
    if (list.length) {
      h += '<p><b>Pedidos en camino al buzón del callejón:</b></p>';
      var i;
      for (i = 0; i < list.length; i++) {
        h += '<p class="muted">' + list[i].qty + ' × ' + SEED_NAMES[list[i].type] + ' — listo a las ' + fmtTime(list[i].readyAt % 1440) + ' (día ' + Math.floor(list[i].readyAt / 1440) + ').</p>';
      }
    } else {
      h += '<p class="muted">No hay pedidos en camino. Sin exprés, la entrega tarda 4 h de juego y aparece en el buzón del callejón.</p>';
    }
    h += '<p><button onclick="G.econ.collectDeliveries();G.econ.openSupplier()">Recoger entregas</button> ' +
      '<button onclick="G.ui.hidePanel()">Cerrar</button></p>';
    showPanel('Callejón del proveedor', h);
  }

  var api = {
    buySeed: buySeed,
    seedPrice: seedPrice,
    orderRamiro: orderRamiro,
    collectDeliveries: collectDeliveries,
    update: update,
    trust: trust,
    addTrust: addTrust,
    dailyLimit: dailyLimit,
    unlockCoca: unlockCoca,
    rankUp: rankUp,
    xpForNext: xpForNext,
    checkRankRewards: checkRankRewards,
    buyHouseUpgrade: buyHouseUpgrade,
    houseUpgrades: HOUSE_UPGRADES,
    bank: {
      balance: bankBalance,
      deposit: deposit,
      withdraw: withdraw
    },
    bankBalance: bankBalance,
    deposit: deposit,
    withdraw: withdraw,
    dirtyCash: dirtyCash,
    juiceStand: { launder: launder, limit: LAUNDER_LIMIT },
    launder: launder,
    refuel: refuel,
    randomEvent: randomEvent,
    openShopPanel: openShopPanel,
    openShop: openShopPanel,
    openSupplier: openSupplier,
    buyShopItem: buyShopItem,
    checkDay: checkDay,
    onNewDay: econNewDay
  };
  G.econ = api;
  G.economy = api; // el núcleo usa G.economy
})();
