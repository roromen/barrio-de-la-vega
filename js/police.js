// police.js — Policía del barrio (ficción, sin química real).
// Patrullas con cono de visión: si te ven vender o llevas mucha carga,
// sube la sospecha. Con la sospecha llena o el calor alto te persiguen;
// si te cogen, multa, pérdida de lo que llevas y días en la comisaría.
// El calor sube con las ventas y baja con días sin actividad o pagando.
(function () {
  'use strict';

  var VIEW_DIST = 150;
  var VIEW_HALF_ANGLE = 0.55; // radianes a cada lado de la dirección
  var CHASE_SPEED = 62;
  var PATROL_SPEED = 26;
  var CATCH_DIST = 26;
  var RAID_HEAT = 70;

  function G() { return (typeof window !== 'undefined') ? window.G : null; }
  function S() { var g = G(); return (g && g.state) ? g.state : null; }
  function toast(m) {
    var g = G();
    if (g && g.ui && typeof g.ui.toast === 'function') g.ui.toast(m);
    else if (g && typeof g.toast === 'function') g.toast(m);
  }
  function addMoney(n) { var g = G(); if (g && typeof g.addMoney === 'function') g.addMoney(n); else { var s = S(); if (s) s.money = Math.max(0, (s.money || 0) + n); } }
  function rnd(a, b) { return a + Math.random() * (b - a); }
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
  function carryingTotal() {
    var s = S(); if (!s || !s.inventory) return 0;
    var total = 0;
    var keys = ['bags1', 'bags35', 'bags7', 'cocaProduct', 'weedTrimmed', 'weedDry', 'weedRaw'];
    for (var i = 0; i < keys.length; i++) {
      var v = s.inventory[keys[i]];
      if (typeof v === 'number') total += v;
    }
    return total;
  }

  var api = {
    suspicion: 0,
    chasing: false,
    lastSaleDay: -1,
    lastRaidDay: -1,
    cops: []
  };

  function makeCops() {
    var defs = [
      { patrolZone: 'plaza', speed: PATROL_SPEED },
      { patrolZone: 'parque', speed: PATROL_SPEED },
      { patrolZone: 'callejon', speed: PATROL_SPEED }
    ];
    return defs.map(function (d, i) {
      var c = zoneCenter(d.patrolZone);
      return {
        id: 'cop' + i, x: c.x + rnd(-40, 40), y: c.y + rnd(-30, 30),
        dir: rnd(0, Math.PI * 2), patrolZone: d.patrolZone,
        tx: c.x, ty: c.y, wait: 0, speed: d.speed, state: 'patrol'
      };
    });
  }

  function ensureCops() {
    if (!api.cops.length) api.cops = makeCops();
    return api.cops;
  }

  function addHeat(n) {
    var s = S(); if (!s) return;
    s.heat = Math.max(0, Math.min(100, (s.heat || 0) + n));
  }
  function addSuspicion(n) {
    api.suspicion = Math.max(0, Math.min(100, api.suspicion + n));
  }
  function heatOf() { var s = S(); return s ? (s.heat || 0) : 0; }

  function inCone(cop, px, py) {
    var dx = px - cop.x, dy = py - cop.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > VIEW_DIST || dist < 1) return dist < 1;
    var ang = Math.atan2(dy, dx);
    var diff = ang - cop.dir;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff) < VIEW_HALF_ANGLE;
  }

  function busted(cop) {
    var s = S(); if (!s) return;
    var heat = heatOf();
    var fine = Math.min(s.money || 0, 150 + Math.round(heat * 2));
    addMoney(-fine);
    // Pierdes la mitad de lo que llevas encima.
    var lost = [];
    if (s.inventory) {
      ['bags1', 'bags35', 'bags7', 'cocaProduct', 'weedTrimmed', 'weedDry'].forEach(function (k) {
        var n = s.inventory[k] || 0;
        if (n > 0) {
          var l = Math.ceil(n / 2);
          s.inventory[k] = n - l;
          lost.push(l + ' x ' + k);
        }
      });
    }
    // Días en la comisaría: avanza el tiempo al día siguiente, 8:00.
    s.day = (s.day || 0) + 1;
    s.minutes = 480;
    s.heat = Math.max(0, heat - 30);
    api.suspicion = 0;
    api.chasing = false;
    api.cops.forEach(function (c) { c.state = 'patrol'; });
    var g = G();
    if (g && g.player) { var c0 = zoneCenter('comisaria'); g.player.x = c0.x; g.player.y = c0.y + 120; }
    if (g && g.dealer && typeof g.dealer.onArrested === 'function') {
      // Si el camello llevaba carga y la policía está encima, también cae él.
      if (Math.random() < 0.5) g.dealer.onArrested();
    }
    toast('¡Te han pillado! Multa de ' + fine + ' €' + (lost.length ? ', pierdes: ' + lost.join(', ') : ', no llevabas nada') + '. Pasas la noche en la comisaría.');
    if (g && g.audio) g.audio.siren();
  }

  function raid() {
    var s = S(); if (!s) return false;
    if (heatOf() <= RAID_HEAT) { toast('El calor está bajo (' + Math.round(heatOf()) + '%). No hay redada.'); return false; }
    if ((s.day || 0) === api.lastRaidDay) { toast('Ya ha habido una redada hoy.'); return false; }
    api.lastRaidDay = s.day || 0;
    // Redada en casa: pierdes un 30% del alijo guardado.
    var lost = [];
    if (s.inventory) {
      ['weedRaw', 'weedDry', 'weedTrimmed', 'bags1', 'bags35', 'bags7', 'cocaProduct', 'cocaLeaf'].forEach(function (k) {
        var n = s.inventory[k] || 0;
        if (n > 0) {
          var l = Math.floor(n * 0.3);
          if (l > 0) { s.inventory[k] = n - l; lost.push(l + ' x ' + k); }
        }
      });
    }
    s.heat = 40;
    api.suspicion = 0;
    toast('¡REDADA en tu casa! La policía se lleva el 30% de tu alijo' + (lost.length ? ': ' + lost.join(', ') : '') + '. El calor baja al 40%.');
    var g = G();
    if (g && g.audio) g.audio.siren();
    return true;
  }

  function payBribe(amount) {
    var s = S(); if (!s) return false;
    amount = Math.floor(amount);
    if (!amount || amount <= 0) { toast('Indica una cantidad mayor que 0.'); return false; }
    if ((s.money || 0) < amount) { toast('No tienes ' + amount + ' € para pagar.'); return false; }
    addMoney(-amount);
    s.heat = Math.max(0, heatOf() - Math.round(amount / 5));
    api.suspicion = Math.max(0, api.suspicion - amount / 4);
    toast('Has pagado ' + amount + ' € para enfriar las cosas. Calor: ' + Math.round(heatOf()) + '%.');
    return true;
  }

  function updatePolice(dt) {
    var s = S(); var g = G();
    if (!dt || dt <= 0) return;
    ensureCops();
    // El calor baja con los días sin actividad (sin ventas).
    if (s) {
      var day = s.day || 0;
      if (api.lastSaleDay >= 0 && day > api.lastSaleDay) {
        addHeat(-dt * 0.15);
      }
      // Posible redada aleatoria si el calor es alto.
      if (heatOf() > RAID_HEAT && day !== api.lastRaidDay && Math.random() < dt * 0.002) raid();
    }
    var p = g ? g.player : null;
    var selling = !!(g && g.flags && g.flags.selling);
    var carrying = carryingTotal();
    var heat = heatOf();
    var inVehicle = !!(g && g.currentVehicle);
    var discretionBonus = 1;
    if (inVehicle && g.vehicles) {
      var def = g.vehicles.defs[g.currentVehicle];
      if (def) {
        if (def.discretion === 'alta') discretionBonus = 0.5;
        else if (def.discretion === 'media') discretionBonus = 0.8;
        else discretionBonus = 1.4;
      }
    }
    var seen = false;
    for (var i = 0; i < api.cops.length; i++) {
      var cop = api.cops[i];
      var wantChase = api.suspicion >= 100 || heat >= 85;
      if (wantChase) {
        api.chasing = true;
        cop.state = 'chase';
      } else if (cop.state === 'chase' && api.suspicion < 40 && heat < 60) {
        cop.state = 'patrol';
        if (!api.cops.some(function (c) { return c.state === 'chase'; })) api.chasing = false;
      }
      if (cop.state === 'chase' && p) {
        var dx = p.x - cop.x, dy = p.y - cop.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > 1) {
          cop.dir = Math.atan2(dy, dx);
          cop.x += (dx / dist) * CHASE_SPEED * dt;
          cop.y += (dy / dist) * CHASE_SPEED * dt;
        }
        if (dist < CATCH_DIST) { busted(cop); return; }
        continue;
      }
      // Patrulla: camina hacia su punto y elige otro al llegar.
      cop.state = 'patrol';
      var tdx = cop.tx - cop.x, tdy = cop.ty - cop.y;
      var tdist = Math.sqrt(tdx * tdx + tdy * tdy);
      if (tdist < 10) {
        cop.wait -= dt;
        if (cop.wait <= 0) {
          var z = zoneById(cop.patrolZone);
          if (z) { cop.tx = z.x + rnd(15, Math.max(16, z.w - 15)); cop.ty = z.y + rnd(15, Math.max(16, z.h - 15)); }
          cop.wait = rnd(2, 6);
        }
      } else {
        cop.dir = Math.atan2(tdy, tdx);
        cop.x += (tdx / tdist) * cop.speed * dt;
        cop.y += (tdy / tdist) * cop.speed * dt;
      }
      // Cono de visión.
      if (p && inCone(cop, p.x, p.y)) {
        var risk = 0;
        if (selling) risk += 22;
        if (carrying >= 30) risk += 14;
        else if (carrying >= 10) risk += 7;
        if (heat > 50) risk += 8;
        if (risk > 0) {
          seen = true;
          addSuspicion(risk * discretionBonus * dt);
        }
      }
    }
    if (!seen && api.suspicion > 0 && !api.chasing) addSuspicion(-dt * 4);
    if (api.suspicion >= 100) {
      var gg = G();
      if (gg && gg.audio) gg.audio.siren();
    }
  }

  function drawPolice(ctx) {
    if (!ctx) return;
    ensureCops();
    for (var i = 0; i < api.cops.length; i++) {
      var cop = api.cops[i];
      // Cono de visión semitransparente
      ctx.fillStyle = cop.state === 'chase' ? 'rgba(255,80,80,0.18)' : 'rgba(255,220,80,0.10)';
      ctx.beginPath();
      ctx.moveTo(cop.x, cop.y);
      ctx.arc(cop.x, cop.y, VIEW_DIST, cop.dir - VIEW_HALF_ANGLE, cop.dir + VIEW_HALF_ANGLE);
      ctx.closePath();
      ctx.fill();
      // Sombra
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(cop.x, cop.y + 17, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
      // Piernas
      ctx.fillStyle = '#1a1a2a';
      ctx.fillRect(cop.x - 8, cop.y + 2, 7, 14);
      ctx.fillRect(cop.x + 1, cop.y + 2, 7, 14);
      // Cuerpo azul policía
      ctx.fillStyle = '#2d4a8a';
      ctx.beginPath();
      ctx.moveTo(cop.x - 10, cop.y - 14); ctx.lineTo(cop.x + 10, cop.y - 14);
      ctx.lineTo(cop.x + 12, cop.y + 4); ctx.lineTo(cop.x - 12, cop.y + 4);
      ctx.closePath(); ctx.fill();
      // Placa
      ctx.fillStyle = '#ffd23d';
      ctx.fillRect(cop.x - 2, cop.y - 8, 5, 4);
      // Cabeza y gorra
      ctx.fillStyle = '#d9a07a';
      ctx.beginPath(); ctx.arc(cop.x, cop.y - 22, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a2a4a';
      ctx.beginPath(); ctx.arc(cop.x, cop.y - 25, 9, Math.PI, 0); ctx.fill();
      ctx.fillRect(cop.x - 2, cop.y - 27, 12, 4);
      if (cop.state === 'chase') {
        ctx.fillStyle = '#ff5040';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('¡ALTO!', cop.x, cop.y - 38);
        ctx.textAlign = 'left';
      }
    }
  }

  function markSale() { var s = S(); if (s) api.lastSaleDay = s.day || 0; }

  api.cops = []; // se crean perezosamente en ensureCops (zonas ya cargadas)
  api.suspicion = 0;
  api.chasing = false;
  api.updatePolice = updatePolice;
  api.drawPolice = drawPolice;
  api.draw = drawPolice;
  api.addHeat = addHeat;
  api.addSuspicion = addSuspicion;
  api.heatOf = heatOf;
  api.busted = busted;
  api.raid = raid;
  api.payBribe = payBribe;
  api.markSale = markSale;
  api.inCone = inCone;

  function install(g) {
    if (!g.police) g.police = api;
    if (typeof g.updatePolice !== 'function') g.updatePolice = updatePolice;
    ensureCops();
  }
  if (typeof window !== 'undefined') {
    window.G = window.G || {};
    install(window.G);
    window.__G_MODULES__ = window.__G_MODULES__ || [];
    window.__G_MODULES__.push(install);
  }
})();
