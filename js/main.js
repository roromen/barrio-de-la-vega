// main.js — Núcleo de "Barrio de la Vega" (ficción, sin química real).
// Estado global, bucle de juego, HUD, entrada táctil/teclado y dibujo general.
// Se carga el último: los módulos opcionales (audio, crops, police...) se
// comprueban con typeof antes de llamarlos, así el núcleo funciona solo.
(function () {
  'use strict';

  var G = window.G = window.G || {};

  // ---------- Estado ----------
  function defaultState() {
    return {
      money: 500,
      xp: 0,
      rank: 0,
      ranks: ['Mangante', 'Camello', 'Repartidor', 'Distribuidor', 'Capo'],
      day: 1,
      minutes: 480, // 08:00
      heat: 0,
      inventory: {
        seeds: { verde: 3, montana: 0, niebla: 0, coca: 0 },
        weedRaw: 0, weedDry: 0, weedTrimmed: 0,
        bags1: 0, bags35: 0, bags7: 0,
        cocaLeaf: 0, cocaProduct: 0,
        additives: {}, cash: 500
      },
      pots: [],
      vehiclesOwned: [],
      currentVehicle: null,
      dealer: { hired: false, loyalty: 50, carrying: 0, product: null, cashBox: 0, jailedDays: 0 },
      clientsUnlocked: [],
      messages: [],
      orders: [],
      stats: { earned: 0, sold: 0, harvested: 0 },
      flags: {},
      gas: 100
    };
  }

  G.state = G.state || defaultState();
  // Rellena campos que falten si se cargó una partida antigua.
  G.ensureState = function () {
    var fresh = defaultState();
    var s = G.state || {};
    Object.keys(fresh).forEach(function (k) {
      if (s[k] === undefined) s[k] = fresh[k];
    });
    s.inventory = Object.assign(fresh.inventory, s.inventory || {});
    s.inventory.seeds = Object.assign(fresh.inventory.seeds, (s.inventory && s.inventory.seeds) || {});
    s.dealer = Object.assign(fresh.dealer, s.dealer || {});
    s.stats = Object.assign(fresh.stats, s.stats || {});
    s.ranks = fresh.ranks;
    G.state = s;
  };
  G.ensureState();

  G.player = G.player || { x: 220, y: 980, dir: 1, walking: false, running: false, bob: 0, step: 0 };
  G.cam = G.cam || { x: 0, y: 0, ox: 0, oy: 0 };
  G.input = G.input || { move: { x: 0, y: 0 }, run: false };
  G.zones = G.zones || [];
  G.map = G.map || { w: 1800, h: 1300 };
  G.npcs = G.npcs || [];

  // ---------- Utilidades / log / toast ----------
  var toastTimer = null;
  G.log = function (msg) {
    if (typeof console !== 'undefined' && console.log) console.log('[Barrio de la Vega] ' + msg);
  };
  G.toast = function (msg) {
    G.log(msg);
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  };

  G.addMoney = function (n) {
    G.state.money += n;
    if (n > 0) G.state.stats.earned += n;
    if (G.state.inventory) G.state.inventory.cash = G.state.money;
    updateHUD();
    return G.state.money;
  };

  var XP_PER_RANK = [0, 100, 300, 700, 1500];
  G.addXP = function (n) {
    G.state.xp += n;
    var newRank = G.state.rank;
    for (var i = XP_PER_RANK.length - 1; i >= 0; i--) {
      if (G.state.xp >= XP_PER_RANK[i]) { newRank = i; break; }
    }
    if (newRank > G.state.rank) {
      G.state.rank = newRank;
      G.toast('¡Subiste de rango! Ahora eres ' + G.state.ranks[newRank] + '.');
      if (G.audio && typeof G.audio.rankUp === 'function') G.audio.rankUp();
    }
    updateHUD();
    return G.state.rank;
  };

  // ---------- UI: panel / teléfono / minijuego ----------
  G.ui = {
    showPanel: function (title, html) {
      var overlay = document.getElementById('panel');
      var titleEl = document.getElementById('panel-title');
      var bodyEl = document.getElementById('panel-body');
      if (!overlay || !titleEl || !bodyEl) return;
      titleEl.textContent = title;
      bodyEl.innerHTML = html || '';
      overlay.classList.add('open');
    },
    hidePanel: function () {
      var overlay = document.getElementById('panel');
      if (overlay) overlay.classList.remove('open');
    },
    toast: G.toast,
    showPhone: function () {
      var el = document.getElementById('phone');
      if (el) el.classList.add('open');
      if (G.phone && typeof G.phone.render === 'function') G.phone.render();
    },
    hidePhone: function () {
      var el = document.getElementById('phone');
      if (el) el.classList.remove('open');
    },
    showMinigame: function (title, html) {
      var overlay = document.getElementById('minigame');
      var titleEl = document.getElementById('minigame-title');
      var bodyEl = document.getElementById('minigame-body');
      if (!overlay || !titleEl || !bodyEl) return;
      titleEl.textContent = title;
      bodyEl.innerHTML = html || '';
      overlay.classList.add('open');
    },
    hideMinigame: function () {
      var el = document.getElementById('minigame');
      if (el) el.classList.remove('open');
    }
  };

  // ---------- Guardado ----------
  G.saveNow = function () {
    if (G.save && typeof G.save.save === 'function') return G.save.save();
    try {
      localStorage.setItem('barrio-vega-save', JSON.stringify({ version: 1, state: G.state, player: G.player, cam: G.cam }));
      return true;
    } catch (e) { return false; }
  };
  G.loadGame = function () {
    var data = null;
    if (G.save && typeof G.save.load === 'function') data = G.save.load();
    if (!data) {
      try {
        var raw = localStorage.getItem('barrio-vega-save');
        if (raw) data = JSON.parse(raw);
      } catch (e) { data = null; }
    }
    if (data && data.state) {
      G.state = data.state;
      if (data.player) G.player = data.player;
      if (data.cam) G.cam = data.cam;
      G.ensureState();
      updateHUD();
      return true;
    }
    return false;
  };

  // ---------- HUD ----------
  function fmtTime(minutes) {
    var h = Math.floor(minutes / 60) % 24;
    var m = Math.floor(minutes % 60);
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }
  function updateHUD() {
    var s = G.state;
    var set = function (id, text) { var el = document.getElementById(id); if (el) el.textContent = text; };
    set('hud-money', s.money + ' €');
    set('hud-time', fmtTime(s.minutes));
    set('hud-day', 'Día ' + s.day);
    set('hud-rank', s.ranks[Math.min(s.rank, s.ranks.length - 1)] + ' · ' + s.xp + ' XP');
    var heatEl = document.getElementById('hud-heat');
    if (heatEl) {
      heatEl.textContent = 'Calor ' + s.heat + '%';
      heatEl.classList.toggle('high', s.heat >= 70);
      heatEl.classList.toggle('mid', s.heat >= 35 && s.heat < 70);
    }
    set('hud-gas', '⛽ ' + Math.round(s.gas) + '%');
  }
  G.updateHUD = updateHUD;
  G.fmtTime = fmtTime;

  // ---------- Canvas y cámara ----------
  var canvas = null, ctx = null;
  function resizeCanvas() {
    if (!canvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvas.clientWidth * dpr);
    canvas.height = Math.floor(canvas.clientHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function updateCamera() {
    if (!canvas || !G.player) return;
    var vw = canvas.clientWidth, vh = canvas.clientHeight;
    var tx = G.player.x - vw / 2 + (G.cam.ox || 0);
    var ty = G.player.y - vh / 2 + (G.cam.oy || 0);
    G.cam.x = Math.max(0, Math.min(G.map.w - vw, tx));
    G.cam.y = Math.max(0, Math.min(G.map.h - vh, ty));
    if (G.map.w <= vw) G.cam.x = (G.map.w - vw) / 2;
    if (G.map.h <= vh) G.cam.y = (G.map.h - vh) / 2;
  }

  // ---------- Dibujo ----------
  function nightAlpha(minutes) {
    // 06:00-19:00 día, 20:00-05:00 noche plena, transiciones al amanecer/atardecer.
    var h = (minutes / 60) % 24;
    if (h >= 7 && h < 18) return 0;
    if (h >= 20 || h < 5) return 0.42;
    if (h >= 18 && h < 20) return 0.22; // atardecer
    if (h >= 5 && h < 7) return 0.20;   // amanecer
    return 0;
  }
  G.nightAlpha = nightAlpha;

  G.draw = function () {
    if (!ctx || !canvas) return;
    var vw = canvas.clientWidth, vh = canvas.clientHeight;
    ctx.clearRect(0, 0, vw, vh);
    ctx.save();
    ctx.translate(-G.cam.x, -G.cam.y);

    if (typeof G.drawMap === 'function') G.drawMap(ctx);
    else { ctx.fillStyle = '#7a8a5d'; ctx.fillRect(0, 0, G.map.w, G.map.h); }

    // Cultivos (si el módulo existe)
    if (typeof G.drawCrops === 'function') G.drawCrops(ctx);
    // NPCs
    if (typeof G.drawNPCs === 'function') G.drawNPCs(ctx);
    // Clientes, policía y dealer (sus draw viven en sus módulos).
    if (G.clients && typeof G.clients.drawClients === 'function') G.clients.drawClients(ctx);
    if (G.police && typeof G.police.drawPolice === 'function') G.police.drawPolice(ctx);
    if (G.dealer && typeof G.dealer.drawDealer === 'function') G.dealer.drawDealer(ctx);
    // Vehículos aparcados / del jugador (el jugador en vehículo se dibuja en drawPlayer)
    if (G.vehicles && typeof G.vehicles.drawAll === 'function') G.vehicles.drawAll(ctx);
    // Jugador
    if (typeof G.drawPlayer === 'function') G.drawPlayer(ctx);

    ctx.restore();

    // Overlay nocturno + halos de farola
    var na = nightAlpha(G.state.minutes);
    if (na > 0) {
      ctx.fillStyle = 'rgba(10,10,30,' + na + ')';
      ctx.fillRect(0, 0, vw, vh);
      if (G.lamps) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var i = 0; i < G.lamps.length; i++) {
          var lamp = G.lamps[i];
          var sx = lamp.x - G.cam.x, sy = lamp.y - G.cam.y;
          if (sx < -80 || sx > vw + 80 || sy < -80 || sy > vh + 80) continue;
          var grad = ctx.createRadialGradient(sx, sy - 28, 4, sx, sy - 28, 70);
          grad.addColorStop(0, 'rgba(242,217,138,0.35)');
          grad.addColorStop(1, 'rgba(242,217,138,0)');
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.arc(sx, sy - 28, 70, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }
    drawMinimap();
  };

  // Minimapa circular: dibuja zonas y jugador a escala.
  function drawMinimap() {
    var mm = document.getElementById('minimap');
    if (!mm) return;
    var mctx = mm.getContext('2d');
    if (!mctx) return;
    var size = mm.width || 96;
    if (mm.width !== mm.clientWidth) { mm.width = mm.clientWidth; mm.height = mm.clientHeight; }
    size = mm.width;
    var s = size / Math.max(G.map.w, G.map.h);
    mctx.clearRect(0, 0, size, size);
    mctx.save();
    mctx.beginPath(); mctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); mctx.clip();
    mctx.fillStyle = '#2e3a2e'; mctx.fillRect(0, 0, size, size);
    mctx.fillStyle = '#4a4a55';
    mctx.fillRect(0, 280 * s, size, 90 * s);
    mctx.fillRect(0, 800 * s, size, 90 * s);
    mctx.fillRect(420 * s, 0, 90 * s, size);
    mctx.fillRect(1330 * s, 0, 90 * s, size);
    var zoneColors = { home: '#e8a54d', plaza: '#c9b98a', shop: '#7ab87a', police: '#5d7ad9', supplier: '#c95d7a', park: '#4d8a4d', dealer: '#d9c95d', gas: '#8a8a8a', lab: '#b07ad9' };
    for (var i = 0; i < G.zones.length; i++) {
      var z = G.zones[i];
      mctx.fillStyle = zoneColors[z.kind] || '#b8ad9a';
      mctx.fillRect(z.x * s, z.y * s, Math.max(3, z.w * s), Math.max(3, z.h * s));
    }
    // Jugador
    mctx.fillStyle = '#fff';
    mctx.beginPath(); mctx.arc(G.player.x * s, G.player.y * s, 4, 0, Math.PI * 2); mctx.fill();
    mctx.strokeStyle = '#1a1626'; mctx.lineWidth = 1.5; mctx.stroke();
    mctx.restore();
  }

  // ---------- Interacción ----------
  G.interact = function () {
    var near = (typeof G.nearestZone === 'function') ? G.nearestZone(G.player.x, G.player.y) : null;
    if (!near || near.dist > 90) {
      G.toast('No hay nada cerca. Acércate a un edificio o a la plaza.');
      return;
    }
    var z = near.zone;
    G.toast('Estás en: ' + z.name);
    // Delegación por zona a los módulos que existan; si no, panel genérico.
    if (z.id === 'casa' && G.crops && typeof G.crops.open === 'function') { G.crops.open(); return; }
    if (z.id === 'laboratorio' && G.processing && typeof G.processing.open === 'function') { G.processing.open(); return; }
    if ((z.kind === 'shop') && G.economy && typeof G.economy.openShop === 'function') { G.economy.openShop(z.id); return; }
    if (z.id === 'callejon' && G.economy && typeof G.economy.openSupplier === 'function') { G.economy.openSupplier(); return; }
    if (z.id === 'concesionario' && G.vehicles && typeof G.vehicles.openShop === 'function') { G.vehicles.openShop(); return; }
    if (z.id === 'gasolinera' && G.vehicles && typeof G.vehicles.refuel === 'function') { G.vehicles.refuel(); return; }
    if (z.id === 'plaza' && G.clients && typeof G.clients.open === 'function') { G.clients.open(); return; }
    if (z.id === 'comisaria') {
      G.ui.showPanel('Comisaría', '<p>Mejor no entrar por la puerta grande con calor encima.</p><p class="muted">Calor actual: ' + G.state.heat + '%</p>');
      return;
    }
    G.ui.showPanel(z.name, '<p>' + zoneHint(z) + '</p><p class="muted">Este lugar tendrá más opciones cuando se activen sus módulos.</p>');
  };

  function zoneHint(z) {
    var hints = {
      casa: 'Tu casa. Aquí está el patio de cultivo y el laboratorio.',
      parque: 'El parque. Un sitio tranquilo para quedar con clientes.',
      plaza: 'La plaza. Gente pasando todo el día: clientes potenciales.',
      jardineria: 'Tienda de jardinería: macetas, tierra y semillas.',
      ferreteria: 'Ferretería: herramientas y material.',
      supermercado: 'Supermercado: bolsas, básculas y consumibles.',
      callejon: 'El callejón del proveedor. Aquí se consiguen cosas que no venden en tiendas.',
      concesionario: 'Concesionario: bicis, motos y coches.',
      gasolinera: 'Gasolinera: reposta para no quedarte tirado.',
      laboratorio: 'El laboratorio, dentro de casa. Secado, manicurado y mezclas.',
      comisaria: 'Comisaría. Evítala si llevas calor.'
    };
    return hints[z.id] || 'Un rincón del barrio.';
  }

  // ---------- Entrada: teclado ----------
  var keys = {};
  function applyKeys() {
    var x = 0, y = 0;
    if (keys['arrowleft'] || keys['a']) x -= 1;
    if (keys['arrowright'] || keys['d']) x += 1;
    if (keys['arrowup'] || keys['w']) y -= 1;
    if (keys['arrowdown'] || keys['s']) y += 1;
    if (x !== 0 || y !== 0) {
      var len = Math.sqrt(x * x + y * y);
      G.input.move.x = x / len;
      G.input.move.y = y / len;
    } else if (!touchActive) {
      G.input.move.x = 0;
      G.input.move.y = 0;
    }
    if (keys['shift']) G.input.run = true;
    else if (!touchRun) G.input.run = false;
  }

  // ---------- Entrada: táctil por mitades ----------
  var touchActive = false;
  var touchRun = false;
  var joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, lastTap: 0 };
  var camDrag = { id: null, lx: 0, ly: 0 };

  function isInteractiveTarget(t) {
    if (!t) return false;
    return !!t.closest('button, a, input, select, textarea, .overlay, #hud, #touch-buttons, #btn-fullscreen, #minimap');
  }

  function onTouchStart(e) {
    if (!canvas) return;
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (isInteractiveTarget(t.target)) continue;
      var rect = canvas.getBoundingClientRect();
      var cx = t.clientX - rect.left, cy = t.clientY - rect.top;
      if (cx < rect.width / 2) {
        // Mitad izquierda: joystick flotante.
        var now = Date.now();
        if (now - joy.lastTap < 300) touchRun = true;
        joy.lastTap = now;
        joy.id = t.identifier;
        joy.ox = cx; joy.oy = cy; joy.x = cx; joy.y = cy;
        touchActive = true;
        showJoystick(cx, cy);
      } else {
        // Mitad derecha: arrastre de cámara.
        camDrag.id = t.identifier;
        camDrag.lx = t.clientX; camDrag.ly = t.clientY;
      }
    }
    if (touchActive || camDrag.id !== null) e.preventDefault();
  }

  function onTouchMove(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (joy.id === t.identifier) {
        var rect = canvas.getBoundingClientRect();
        var cx = t.clientX - rect.left, cy = t.clientY - rect.top;
        joy.x = cx; joy.y = cy;
        var dx = cx - joy.ox, dy = cy - joy.oy;
        var len = Math.sqrt(dx * dx + dy * dy);
        var max = 60;
        if (len > max) { dx = dx / len * max; dy = dy / len * max; }
        G.input.move.x = dx / max;
        G.input.move.y = dy / max;
        moveJoystick(joy.ox + dx, joy.oy + dy);
        e.preventDefault();
      } else if (camDrag.id === t.identifier) {
        var ddx = t.clientX - camDrag.lx, ddy = t.clientY - camDrag.ly;
        camDrag.lx = t.clientX; camDrag.ly = t.clientY;
        G.cam.ox = Math.max(-260, Math.min(260, (G.cam.ox || 0) - ddx));
        G.cam.oy = Math.max(-200, Math.min(200, (G.cam.oy || 0) - ddy));
        e.preventDefault();
      }
    }
  }

  function onTouchEnd(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (joy.id === t.identifier) {
        joy.id = null;
        touchActive = false;
        touchRun = false;
        G.input.move.x = 0; G.input.move.y = 0;
        G.input.run = false;
        hideJoystick();
        applyKeys();
      } else if (camDrag.id === t.identifier) {
        camDrag.id = null;
        // La cámara se recentra al soltar.
        G.cam.ox = 0; G.cam.oy = 0;
      }
    }
  }

  function showJoystick(x, y) {
    var el = document.getElementById('joystick');
    if (!el) return;
    el.style.display = 'block';
    el.style.left = (x - 28) + 'px';
    el.style.top = (y - 28) + 'px';
  }
  function moveJoystick(x, y) {
    var el = document.getElementById('joystick');
    if (!el) return;
    el.style.left = (x - 28) + 'px';
    el.style.top = (y - 28) + 'px';
  }
  function hideJoystick() {
    var el = document.getElementById('joystick');
    if (el) el.style.display = 'none';
  }

  // ---------- Bucle principal ----------
  var last = 0;
  var autosaveAcc = 0;
  var hudAcc = 0;

  function loop(ts) {
    requestAnimationFrame(loop);
    if (!last) last = ts;
    var dt = Math.min((ts - last) / 1000, 0.1);
    last = ts;

    // Tiempo: 1 día de juego = 10 min reales → 2,4 min de juego por segundo.
    G.state.minutes += dt * 2.4;
    if (G.state.minutes >= 1440) {
      G.state.minutes -= 1440;
      G.state.day += 1;
      G.toast('Día ' + G.state.day + ' en el barrio.');
      if (typeof G.onNewDay === 'function') G.onNewDay();
    }

    // Actualizaciones por módulo (con guarda: el núcleo funciona sin ellos).
    if (typeof G.updatePlayer === 'function') G.updatePlayer(dt);
    if (typeof G.updatePolice === 'function') G.updatePolice(dt);
    if (typeof G.updateDealer === 'function') G.updateDealer(dt);
    if (typeof G.updateCrops === 'function') G.updateCrops(dt);
    if (typeof G.updateClients === 'function') G.updateClients(dt);
    if (typeof G.updateVehicles === 'function') G.updateVehicles(dt);
    if (G.audio && typeof G.audio.update === 'function') G.audio.update(dt);

    updateCamera();
    G.draw();

    hudAcc += dt;
    if (hudAcc > 0.25) { hudAcc = 0; updateHUD(); }

    autosaveAcc += dt;
    if (autosaveAcc >= 30) {
      autosaveAcc = 0;
      if (G.save && typeof G.save.save === 'function') G.save.save();
      else G.saveNow();
    }
  }

  // ---------- Arranque ----------
  function init() {
    canvas = document.getElementById('game');
    if (!canvas) { G.log('No se encontró #game'); return; }
    ctx = canvas.getContext('2d');
    G.canvas = canvas;
    G.ctx = ctx;

    // Cargar partida si existe (sin borrar el estado por defecto si no hay).
    G.loadGame();
    updateHUD();
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', function () { setTimeout(resizeCanvas, 200); });

    // Teclado
    window.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      keys[k] = true;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) !== -1) e.preventDefault();
      if (k === 'e' || k === 'enter') G.interact();
      if (k === 'escape') { G.ui.hidePanel(); G.ui.hidePhone(); G.ui.hideMinigame(); }
      applyKeys();
    });
    window.addEventListener('keyup', function (e) {
      keys[e.key.toLowerCase()] = false;
      applyKeys();
    });

    // Táctil sobre el canvas (los botones/paneles no llegan aquí como joystick).
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: false });
    // Ratón: clic en el canvas también mueve la cámara con arrastre (mitad derecha).
    canvas.addEventListener('mousedown', function (e) {
      var rect = canvas.getBoundingClientRect();
      if (e.clientX - rect.left >= rect.width / 2) {
        camDrag.id = 'mouse'; camDrag.lx = e.clientX; camDrag.ly = e.clientY;
      }
    });
    window.addEventListener('mousemove', function (e) {
      if (camDrag.id !== 'mouse') return;
      G.cam.ox = Math.max(-260, Math.min(260, (G.cam.ox || 0) - (e.clientX - camDrag.lx)));
      G.cam.oy = Math.max(-200, Math.min(200, (G.cam.oy || 0) - (e.clientY - camDrag.ly)));
      camDrag.lx = e.clientX; camDrag.ly = e.clientY;
    });
    window.addEventListener('mouseup', function () {
      if (camDrag.id === 'mouse') { camDrag.id = null; G.cam.ox = 0; G.cam.oy = 0; }
    });

    // Botones
    var bind = function (id, fn) { var el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    bind('btn-interact', function () { G.interact(); });
    bind('btn-phone', function () { G.ui.showPhone(); });
    bind('btn-vehicle', function () {
      if (G.vehicles && typeof G.vehicles.toggle === 'function') G.vehicles.toggle();
      else if (G.state.vehiclesOwned.length) G.toast('Vehículos: ' + G.state.vehiclesOwned.join(', '));
      else G.toast('No tienes vehículo. Visita el concesionario.');
    });
    bind('btn-fullscreen', function () {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
    });
    bind('panel-close', function () { G.ui.hidePanel(); });
    bind('phone-close', function () { G.ui.hidePhone(); });
    bind('minigame-close', function () { G.ui.hideMinigame(); });

    // Aviso de orientación en vertical (solo informativo, no bloquea).
    if (window.matchMedia && window.matchMedia('(orientation: portrait)').matches && window.innerWidth < 700) {
      G.toast('Gira el móvil: el juego se juega en horizontal.');
    }

    // Service worker (PWA), sin romper el juego si falla.
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* sin SW, el juego sigue */ });
    }

    G.log('Barrio de la Vega listo. Día ' + G.state.day + ', ' + G.state.money + ' €.');
    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
