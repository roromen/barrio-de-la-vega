// vehicles.js — Vehículos del barrio (ficción, sin química real).
// Scooter de reparto, Seat León amarillo y furgoneta. Se compran en el
// concesionario, tienen maletero, gasolina y discreción distintos, y se
// pueden personalizar (pintura, matrícula falsa, motor).
(function () {
  'use strict';

  var DEFS = {
    scooter:    { name: 'Scooter Glovo',      price: 900,   trunk: 40,  speed: 1.2, gas: 0.5, discretion: 'alta',  fragile: true,  color: '#e86a6a', w: 34, h: 16 },
    leon:       { name: 'Seat León Amarillo', price: 7500,  trunk: 150, speed: 1.8, gas: 1,   discretion: 'baja', fragile: false, color: '#ffd23d', w: 52, h: 24 },
    furgoneta:  { name: 'Furgoneta',          price: 18000, trunk: 500, speed: 0.9, gas: 1.8, discretion: 'media', fragile: false, color: '#c9c9c9', w: 64, h: 28 }
  };
  var PAINT_COLORS = ['#e86a6a', '#ffd23d', '#5d8ac9', '#4d7a5d', '#7a5dc9', '#1a1a1a', '#c9c9c9'];
  var PAINT_COST = 200;
  var PLATE_COST = 150;
  var ENGINE_COST = 1200;
  var FUEL_PRICE_PER_UNIT = 2; // € por punto de gasolina
  var WALK_SPEED = 130;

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

  function vehicleState() {
    var s = S(); if (!s) return null;
    if (!s.vehiclesOwned) s.vehiclesOwned = [];
    if (!s.vehicleGas) s.vehicleGas = {};
    if (!s.vehicleMods) s.vehicleMods = {};
    if (!s.vehicleCargo) s.vehicleCargo = {};
    return s;
  }

  function owned(id) {
    var s = vehicleState(); if (!s) return false;
    return s.vehiclesOwned.indexOf(id) !== -1;
  }
  function mods(id) {
    var s = vehicleState();
    if (!s.vehicleMods[id]) s.vehicleMods[id] = { color: null, fakePlate: false, engine: 0 };
    return s.vehicleMods[id];
  }
  function gasOf(id) {
    var s = vehicleState();
    if (s.vehicleGas[id] == null) s.vehicleGas[id] = 100;
    return s.vehicleGas[id];
  }
  function colorOf(id) {
    var m = mods(id);
    return m.color || DEFS[id].color;
  }

  function buy(id) {
    var s = vehicleState(); if (!s) return false;
    var def = DEFS[id];
    if (!def) { toast('Vehículo desconocido.'); return false; }
    if (owned(id)) { toast('Ya tienes ' + def.name + '.'); return false; }
    if ((s.money || 0) < def.price) { toast(def.name + ' cuesta ' + def.price + ' €. Tienes ' + (s.money || 0) + ' €.'); return false; }
    addMoney(-def.price);
    s.vehiclesOwned.push(id);
    s.vehicleGas[id] = 100;
    s.vehicleMods[id] = { color: null, fakePlate: false, engine: 0 };
    addXP(20);
    toast('Has comprado: ' + def.name + ' (' + def.price + ' €). Está aparcado en el concesionario.');
    return true;
  }

  function enterVehicle(id) {
    var g = G(); var s = vehicleState(); if (!s) return false;
    if (!owned(id)) { toast('No tienes ese vehículo. Cómpralo en el concesionario.'); return false; }
    if (gasOf(id) <= 0) { toast(DEFS[id].name + ' no tiene gasolina. Reposta en la gasolinera.'); return false; }
    if (g) g.currentVehicle = id;
    if (s) s.currentVehicle = id;
    if (s) s.gas = gasOf(id);
    if (g && g.audio) g.audio.click();
    toast('Te subes a ' + DEFS[id].name + '.');
    return true;
  }

  function exitVehicle() {
    var g = G(); if (!g) return false;
    if (!g.currentVehicle) { toast('No estás en ningún vehículo.'); return false; }
    var name = DEFS[g.currentVehicle] ? DEFS[g.currentVehicle].name : g.currentVehicle;
    g.currentVehicle = null;
    var s = S(); if (s) s.currentVehicle = null;
    toast('Te bajas de ' + name + '. Queda aparcado aquí.');
    return true;
  }

  // Botón 🚗 del HUD: baja si vas montado, sube al último vehículo si no.
  function toggle() {
    var g = G();
    if (g && g.currentVehicle) return exitVehicle();
    var s = vehicleState(); if (!s) return false;
    if (!s.vehiclesOwned.length) { toast('No tienes vehículo. Visita el concesionario.'); return false; }
    return enterVehicle(s.vehiclesOwned[s.vehiclesOwned.length - 1]);
  }

  // Velocidad real en px/s (la usa player.js).
  function speedFor(id, running) {
    var def = DEFS[id];
    if (!def) return WALK_SPEED;
    var m = mods(id);
    var mult = def.speed + (m.engine || 0) * 0.3;
    var base = WALK_SPEED * mult;
    return running ? base * 1.25 : base;
  }

  function trunkUsed() {
    var s = S(); if (!s || !s.inventory) return 0;
    // Solo cantidades numéricas: seeds y additives son objetos en el núcleo.
    var keys = ['weedRaw', 'weedDry', 'weedTrimmed', 'bags1', 'bags35', 'bags7', 'cocaLeaf', 'cocaProduct'];
    var total = 0;
    for (var i = 0; i < keys.length; i++) {
      var v = s.inventory[keys[i]];
      if (typeof v === 'number') total += v;
    }
    return total;
  }
  function canCarry(id, qty) {
    var def = DEFS[id];
    if (!def) return false;
    return trunkUsed() + qty <= def.trunk;
  }

  function refuel(id) {
    var s = vehicleState(); if (!s) return false;
    // Sin argumento (lo llama el núcleo desde la gasolinera): el vehículo
    // actual, o el primero que tengas.
    if (!id) id = (G() && G().currentVehicle) || (s.vehiclesOwned[0] || null);
    if (!id) { toast('No tienes ningún vehículo que repostar.'); return false; }
    if (!playerInZone('gasolinera')) {
      var g = G();
      if (g && g.zones) { toast('Ve a la gasolinera para repostar.'); return false; }
    }
    var gas = gasOf(id);
    if (gas >= 100) { toast('El depósito ya está lleno.'); return false; }
    var need = Math.ceil(100 - gas);
    var cost = need * FUEL_PRICE_PER_UNIT;
    if ((s.money || 0) < cost) { toast('Llenar el depósito cuesta ' + cost + ' €. Tienes ' + (s.money || 0) + ' €.'); return false; }
    addMoney(-cost);
    s.vehicleGas[id] = 100;
    s.gas = 100; // el HUD del núcleo muestra state.gas
    toast('Depósito lleno (' + cost + ' €).');
    return true;
  }

  function customize(id, opt) {
    var s = vehicleState(); if (!s) return false;
    var def = DEFS[id];
    if (!def) { toast('Vehículo desconocido.'); return false; }
    if (!owned(id)) { toast('Primero compra ' + def.name + '.'); return false; }
    var m = mods(id);
    if (opt === 'paint') {
      if ((s.money || 0) < PAINT_COST) { toast('Pintarlo cuesta ' + PAINT_COST + ' €.'); return false; }
      var current = colorOf(id);
      var idx = PAINT_COLORS.indexOf(current);
      var next = PAINT_COLORS[(idx + 1) % PAINT_COLORS.length];
      addMoney(-PAINT_COST);
      m.color = next;
      toast(def.name + ' pintado de un nuevo color.');
      return true;
    }
    if (opt === 'plate') {
      if (m.fakePlate) { toast('Ya lleva matrícula falsa.'); return false; }
      if ((s.money || 0) < PLATE_COST) { toast('La matrícula falsa cuesta ' + PLATE_COST + ' €.'); return false; }
      addMoney(-PLATE_COST);
      m.fakePlate = true;
      toast('Matrícula falsa instalada: la policía te reconoce peor.');
      return true;
    }
    if (opt === 'engine') {
      if ((m.engine || 0) >= 2) { toast('El motor ya está al máximo.'); return false; }
      if ((s.money || 0) < ENGINE_COST) { toast('Mejorar el motor cuesta ' + ENGINE_COST + ' €.'); return false; }
      addMoney(-ENGINE_COST);
      m.engine = (m.engine || 0) + 1;
      toast('Motor mejorado (nivel ' + m.engine + '): +' + Math.round(0.3 * 100) / 100 + ' de velocidad.');
      return true;
    }
    toast('Extra desconocido.');
    return false;
  }

  function crashCheck(moving) {
    var g = G(); var s = S();
    if (!g || !g.currentVehicle || !moving) return;
    var def = DEFS[g.currentVehicle];
    if (!def || !def.fragile) return;
    if (Math.random() >= 0.02) return;
    // Choque con el scooter: la carga frágil se pierde en parte.
    if (!s || !s.inventory) return;
    var lost = [];
    ['bags1', 'bags35', 'bags7'].forEach(function (k) {
      var n = s.inventory[k] || 0;
      if (n > 0) {
        var l = Math.max(1, Math.floor(n * 0.2));
        s.inventory[k] = n - l;
        lost.push(l + ' x ' + k);
      }
    });
    if (lost.length) toast('¡Choque con el scooter! Has perdido parte de la carga: ' + lost.join(', ') + '.');
    else toast('¡Choque con el scooter! Por suerte no llevabas carga frágil.');
    if (g.audio) g.audio.beep(120, 0.3, 'sawtooth', 0.15);
  }

  function updateVehicle(dt) {
    var g = G(); var s = S();
    if (!g || !s || !g.currentVehicle || !dt || dt <= 0) return;
    var id = g.currentVehicle;
    var def = DEFS[id];
    if (!def) return;
    var mv = (g.input && g.input.move) || { x: 0, y: 0 };
    var moving = Math.sqrt(mv.x * mv.x + mv.y * mv.y) > 0.12;
    if (!moving) return;
    // La gasolina cae al circular.
    var gas = gasOf(id);
    gas = Math.max(0, gas - def.gas * dt * 0.6);
    s.vehicleGas[id] = gas;
    s.gas = gas; // el HUD del núcleo muestra state.gas
    if (gas <= 0) {
      toast(def.name + ' se ha quedado sin gasolina. Ve a pie hasta la gasolinera o cambia de vehículo.');
      exitVehicle();
      return;
    }
    crashCheck(moving);
    // La matrícula falsa reduce la sospecha mientras conduces.
    var m = mods(id);
    if (m.fakePlate && g.police && typeof g.police.addSuspicion === 'function') {
      g.police.addSuspicion(-dt * 1.5);
    }
  }

  // Dibuja un vehículo en (x,y), mirando a dir (1 derecha, -1 izquierda).
  function drawOne(ctx, id, x, y, dir) {
    var def = DEFS[id];
    if (!def) return;
    var color = colorOf(id);
    var w = def.w, h = def.h;
    var flip = (dir || 1) < 0;
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.scale(-1, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(-w / 2 + 3, -h / 2 + 6, w, h);
    ctx.fillStyle = color;
    if (id === 'scooter') {
      ctx.fillRect(-w / 2, -4, w, 10);
      ctx.fillStyle = '#1a1626';
      ctx.beginPath(); ctx.arc(-w / 2 + 5, 8, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(w / 2 - 5, 8, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8e8e8';
      ctx.fillRect(w / 2 - 12, -12, 10, 8); // caja Glovo
      ctx.fillStyle = '#2d2d3a';
      ctx.fillRect(-2, -14, 4, 12);
    } else {
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = '#cfe8f2';
      ctx.fillRect(-w / 2 + 8, -h / 2 + 4, w / 3, h - 8);
      ctx.fillStyle = '#1a1626';
      ctx.beginPath(); ctx.arc(-w / 2 + 10, h / 2, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(w / 2 - 10, h / 2, 6, 0, Math.PI * 2); ctx.fill();
      if (id === 'furgoneta') {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, 5);
      }
    }
    ctx.restore();
  }

  // draw(ctx) dibuja los vehículos aparcados y el actual.
  // draw(ctx, id, x, y, dir) dibuja un vehículo concreto (lo usa player.js).
  function draw(ctx, id, x, y, dir) {
    if (!ctx) return;
    var g = G();
    if (typeof id === 'string' && typeof x === 'number') {
      drawOne(ctx, id, x, y, dir);
      return;
    }
    var s = S();
    var z = zoneById('concesionario');
    var bx = z ? z.x + 40 : 740;
    var by = z ? z.y + 60 : 1100;
    if (s && s.vehiclesOwned) {
      for (var i = 0; i < s.vehiclesOwned.length; i++) {
        var vid = s.vehiclesOwned[i];
        if (g && g.currentVehicle === vid) continue; // el actual lo dibuja el jugador
        drawOne(ctx, vid, bx + i * 90, by, 1);
      }
    }
    if (g && g.currentVehicle && g.player) drawOne(ctx, g.currentVehicle, g.player.x, g.player.y, g.player.dir);
  }

  function openVehiclesPanel() {
    var s = vehicleState();
    var html = '<p><b>Concesionario del barrio.</b> El maletero limita cuánto producto puedes llevar encima; la discreción afecta a cuánto te mira la policía.</p>';
    html += '<div style="display:flex;flex-direction:column;gap:10px">';
    Object.keys(DEFS).forEach(function (id) {
      var def = DEFS[id];
      var has = owned(id);
      html += '<div style="border:1px solid #555;border-radius:8px;padding:8px">' +
        '<b>' + esc(def.name) + '</b> <span style="display:inline-block;width:14px;height:14px;background:' + colorOf(id) + ';border:1px solid #000;border-radius:3px"></span><br>' +
        '<small>Precio: ' + def.price + ' € · Maletero: ' + def.trunk + ' · Velocidad: x' + def.speed + ' · Gasolina: x' + def.gas + ' · Discreción: ' + esc(def.discretion) + (def.fragile ? ' · Frágil: pierde carga en choques' : '') + '</small><br>' +
        (has
          ? '<small>Gasolina: ' + Math.round(gasOf(id)) + '% · Maletero usado: ' + trunkUsed() + '/' + def.trunk + (mods(id).fakePlate ? ' · Matrícula falsa' : '') + (mods(id).engine ? ' · Motor nivel ' + mods(id).engine : '') + '</small><br>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' +
            '<button onclick="G.vehicles.enterVehicle(\'' + id + '\')">Subirse</button>' +
            '<button onclick="G.vehicles.refuel(\'' + id + '\')">Repostar</button>' +
            '<button onclick="G.vehicles.customize(\'' + id + '\',\'paint\')">Pintura (' + PAINT_COST + ' €)</button>' +
            '<button onclick="G.vehicles.customize(\'' + id + '\',\'plate\')">Matrícula falsa (' + PLATE_COST + ' €)</button>' +
            '<button onclick="G.vehicles.customize(\'' + id + '\',\'engine\')">Motor (' + ENGINE_COST + ' €)</button>' +
            '</div>'
          : '<button onclick="G.vehicles.buy(\'' + id + '\')">Comprar por ' + def.price + ' €</button>') +
        '</div>';
    });
    html += '</div>';
    var g = G();
    if (g && g.currentVehicle) html += '<p>Estás en: <b>' + esc(DEFS[g.currentVehicle].name) + '</b> <button onclick="G.vehicles.exitVehicle()">Bajarse</button></p>';
    showPanel('Concesionario', html);
  }

  var api = {
    defs: DEFS,
    buy: buy,
    enterVehicle: enterVehicle,
    exitVehicle: exitVehicle,
    toggle: toggle,
    updateVehicle: updateVehicle,
    customize: customize,
    refuel: refuel,
    speedFor: speedFor,
    trunkUsed: trunkUsed,
    canCarry: canCarry,
    owned: owned,
    gasOf: gasOf,
    colorOf: colorOf,
    draw: draw,
    drawAll: draw,
    openVehiclesPanel: openVehiclesPanel,
    openShop: openVehiclesPanel,
    open: openVehiclesPanel
  };

  function install(g) {
    if (!g.vehicles) g.vehicles = api;
    if (typeof g.updateVehicles !== 'function') g.updateVehicles = updateVehicle;
  }
  if (typeof window !== 'undefined') {
    window.G = window.G || {};
    install(window.G);
    window.__G_MODULES__ = window.__G_MODULES__ || [];
    window.__G_MODULES__.push(install);
  }
})();
