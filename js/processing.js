// processing.js — Laboratorio (ficción, sin química real).
// Solo mecánicas abstractas de juego: secado con cola por tiempo, minijuego
// táctil de manicurado, embolsado y proceso de coca en 3 pasos abstractos
// (Mezclar / Calentar / Filtrar) con barra de precisión. Sin química real.
// Acceso perezoso a window.G: G.state lo crea main.js, que carga el último.
(function () {
  'use strict';

  var EQUIP_NAMES = {
    mesa: 'Mesa de manicurado', bascula: 'Báscula de precisión', secadero: 'Secadero',
    mezclador: 'Mezclador', envasado: 'Envasadora'
  };
  var EQUIP_BASE_COST = { mesa: 150, bascula: 120, secadero: 200, mezclador: 250, envasado: 180 };
  var EQUIP_MAX = 5;
  var EQUIP = { mesa: 1, bascula: 1, secadero: 1, mezclador: 1, envasado: 1 };
  var BAG_KEYS = { 1: 'bags1', 3.5: 'bags35', 7: 'bags7' };
  var BAG_NAMES = { 1: 'Bolsa 1g', 3.5: 'Bolsa 3,5g', 7: 'Bolsa 7g' };
  var COCA_STEPS = ['Mezclar', 'Calentar', 'Filtrar'];

  // Estado transitorio de los minijuegos (no se guarda en la partida).
  var _trim = { cuts: 0, target: 5, tLeft: 20, timer: null, active: false, dragging: false, swipes: 0, finished: false };
  var _coca = { step: 0, scores: [], pos: 0, dir: 1, timer: null, green: { left: 30, width: 22 } };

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
  function showGame(title, html) {
    if (G && G.ui && typeof G.ui.showMinigame === 'function') G.ui.showMinigame(title, html);
    else showPanel(title, html);
  }
  function hideGame() {
    if (G && G.ui && typeof G.ui.hideMinigame === 'function') G.ui.hideMinigame();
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
  function nowMin() { var s = S(); return s ? (s.day || 0) * 1440 + (s.minutes || 0) : 0; }
  function fmtTime(mins) {
    if (G && typeof G.fmtTime === 'function') return G.fmtTime(mins);
    var h = Math.floor(mins / 60) % 24, m = Math.floor(mins % 60);
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }
  function el(id) { return (typeof document !== 'undefined') ? document.getElementById(id) : null; }

  // El equipo persiste en flags (el guardado solo serializa G.state).
  function syncEquip() {
    var f = F(); if (!f) return EQUIP;
    if (f.equip) {
      var k; for (k in EQUIP) if (typeof f.equip[k] === 'number') EQUIP[k] = f.equip[k];
    } else {
      f.equip = {};
      var k2; for (k2 in EQUIP) f.equip[k2] = EQUIP[k2];
    }
    return EQUIP;
  }
  function dryQueue() { var f = F(); if (!f) return []; if (!f.dryQueue) f.dryQueue = []; return f.dryQueue; }
  function dryTimeMin() {
    syncEquip();
    var t = Math.round(120 / Math.max(1, EQUIP.secadero));
    var f = F();
    if (f && f.lab2) t = Math.round(t * 0.66); // Laboratorio 2
    return Math.max(15, t);
  }

  // ---------- Secado ----------

  function collectDrying(silent) {
    var f = F(); if (!f) return 0;
    var q = dryQueue();
    var now = nowMin(), got = 0, i;
    for (i = q.length - 1; i >= 0; i--) {
      if (q[i].readyAt <= now) {
        got += q[i].amount;
        q.splice(i, 1);
      }
    }
    if (got > 0) {
      var inv = INV();
      inv.weedDry = (inv.weedDry || 0) + got;
      if (!silent) toast('Secado listo: +' + got + 'g de hierba seca.');
    }
    return got;
  }

  function dryWeed(amount) {
    var inv = INV(); if (!inv) return false;
    collectDrying(true);
    var raw = inv.weedRaw || 0;
    if (raw < 1) { toast('No tienes hierba sin secar. Cosecha primero en el patio.'); return false; }
    var n = Math.min(raw, amount || 10);
    if (n < 1) n = 1;
    inv.weedRaw = raw - n;
    var dur = dryTimeMin();
    dryQueue().push({ amount: n, readyAt: nowMin() + dur });
    toast('Secando ' + n + 'g (' + dur + ' min de juego). Estará listo a las ' + fmtTime((nowMin() + dur) % 1440) + '.');
    if (panelOpen()) openLabPanel();
    return true;
  }

  // El núcleo (o el panel) puede llamarlo para recoger secados terminados.
  function update() { collectDrying(true); }

  // ---------- Manicurado (minijuego táctil) ----------

  function stopTrim() {
    if (_trim.timer) { clearInterval(_trim.timer); _trim.timer = null; }
    _trim.active = false; _trim.dragging = false;
  }

  function trimGame() {
    var inv = INV(); if (!inv) return false;
    if ((inv.weedDry || 0) < 1) { toast('No tienes hierba seca para manicurar. Seca primero.'); return false; }
    stopTrim();
    syncEquip();
    _trim.cuts = 0; _trim.target = 5; _trim.swipes = 0; _trim.finished = false;
    _trim.tLeft = 20 + (EQUIP.mesa - 1) * 3; // la mesa da más tiempo
    _trim.active = true;
    var leaves = '', i, lx, ly;
    for (i = 0; i < 5; i++) {
      lx = 8 + Math.floor(Math.random() * 78);
      ly = 10 + Math.floor(Math.random() * 68);
      leaves += '<div class="trim-leaf" data-cut="0" style="position:absolute;left:' + lx + '%;top:' + ly +
        '%;font-size:34px;cursor:pointer;user-select:none;">🌿</div>';
    }
    var html =
      '<p>Arrastra el dedo (o el ratón) sobre las hojas para cortarlas. ' +
      'Corta las <b>5 hojas</b> antes de que se acabe el tiempo.</p>' +
      '<p>Tiempo: <b id="trimTimer">' + _trim.tLeft + 's</b> · Cortes: <b id="trimCuts">0/5</b></p>' +
      '<div id="trimArea" style="position:relative;width:100%;height:260px;background:#2d3a2d;' +
      'border-radius:8px;overflow:hidden;touch-action:none;">' + leaves + '</div>' +
      '<p class="muted">Cada corte convierte 1g de hierba seca en hierba manicurada. 5/5 da propina.</p>';
    showGame('Manicurado', html);
    // Enganchar puntero cuando el DOM del minijuego ya existe.
    setTimeout(function () {
      var area = el('trimArea');
      if (!area) return;
      area.addEventListener('pointerdown', function (e) {
        if (!_trim.active) return;
        _trim.dragging = true; _trim.swipes += 1;
        cutAt(e.clientX, e.clientY);
        if (e.preventDefault) e.preventDefault();
      });
      area.addEventListener('pointermove', function (e) {
        if (!_trim.active || !_trim.dragging) return;
        cutAt(e.clientX, e.clientY);
      });
      var end = function () { _trim.dragging = false; };
      area.addEventListener('pointerup', end);
      area.addEventListener('pointercancel', end);
    }, 0);
    _trim.timer = setInterval(function () {
      _trim.tLeft -= 1;
      var t = el('trimTimer');
      if (t) t.textContent = Math.max(0, _trim.tLeft) + 's';
      if (_trim.tLeft <= 0 || _trim.cuts >= _trim.target) finishTrim();
    }, 1000);
    return true;
  }

  function cutAt(x, y) {
    if (!_trim.active || typeof document === 'undefined' || !document.elementFromPoint) return;
    var target = document.elementFromPoint(x, y);
    if (!target || !target.classList || !target.classList.contains('trim-leaf')) return;
    if (target.getAttribute('data-cut') === '1') return;
    target.setAttribute('data-cut', '1');
    target.textContent = '✂️';
    target.style.opacity = '0.45';
    _trim.cuts += 1;
    var c = el('trimCuts');
    if (c) c.textContent = _trim.cuts + '/5';
    if (_trim.cuts >= _trim.target) finishTrim();
  }

  function finishTrim() {
    if (_trim.finished) return;
    _trim.finished = true;
    var wasActive = _trim.active;
    stopTrim();
    if (!wasActive && _trim.cuts === 0) return;
    var inv = INV(); if (!inv) return;
    var used = Math.min(_trim.cuts, inv.weedDry || 0);
    var bonus = 0;
    if (_trim.cuts >= 5) bonus = 2 + Math.max(0, EQUIP.envasado - 1); // 5/5 + envasadora
    inv.weedDry = (inv.weedDry || 0) - used;
    inv.weedTrimmed = (inv.weedTrimmed || 0) + used + bonus;
    addXP(5 + _trim.cuts);
    var msg = 'Manicurado: +' + (used + bonus) + 'g de hierba manicurada (' + _trim.cuts + '/5 cortes';
    if (bonus > 0) msg += ', bonus +' + bonus + 'g';
    msg += ').';
    toast(msg);
    showPanel('Manicurado terminado',
      '<p>' + msg + '</p><p>Hierba manicurada: <b>' + (inv.weedTrimmed || 0) + 'g</b></p>' +
      '<p><button onclick="G.process.openLabPanel()">Volver al laboratorio</button></p>');
  }

  // ---------- Embolsado ----------

  function bagWeed(size) {
    var key = BAG_KEYS[size];
    if (!key) { toast('Tamaño no válido. Usa 1, 3,5 o 7 g.'); return false; }
    var inv = INV(); if (!inv) return false;
    if ((inv.weedTrimmed || 0) < size) {
      toast('Te faltan ' + (size - (inv.weedTrimmed || 0)) + 'g de hierba manicurada para una ' + BAG_NAMES[size] + '.');
      return false;
    }
    syncEquip();
    inv.weedTrimmed -= size;
    inv[key] = (inv[key] || 0) + 1;
    // La báscula precisa ahorra recortes: cada 10g embolsados, +1g manicurada.
    var f = F();
    if (EQUIP.bascula >= 3 && f) {
      f.baggedTotal = (f.baggedTotal || 0) + size;
      var before = Math.floor(((f.baggedTotal || 0) - size) / 10);
      var after = Math.floor((f.baggedTotal || 0) / 10);
      if (after > before) { inv.weedTrimmed += 1; toast('La báscula precisa te ahorra 1g de recortes.'); }
    }
    addXP(2);
    toast('Embolsada 1 × ' + BAG_NAMES[size] + '.');
    if (panelOpen()) openLabPanel();
    return true;
  }

  // ---------- Proceso de coca (3 pasos abstractos) ----------

  function stopCoca() {
    if (_coca.timer) { clearInterval(_coca.timer); _coca.timer = null; }
  }

  function cocaSteps() {
    var f = F(); if (!f) return false;
    if (!f.cocaUnlocked) { toast('La coca está bloqueada: llega a Distribuidor y paga la tarifa de confianza (2000 €).'); return false; }
    var inv = INV(); if (!inv) return false;
    if ((inv.cocaLeaf || 0) < 5) { toast('Necesitas 5 hojas de coca para un proceso. Tienes ' + (inv.cocaLeaf || 0) + '.'); return false; }
    stopCoca();
    inv.cocaLeaf -= 5;
    _coca.step = 0; _coca.scores = []; _coca.pos = 0; _coca.dir = 1;
    renderCocaStep();
    return true;
  }

  function renderCocaStep() {
    _coca.green = { left: 25 + Math.floor(Math.random() * 35), width: 22 };
    _coca.pos = 0; _coca.dir = 1;
    var stepName = COCA_STEPS[_coca.step];
    var html =
      '<p>Paso <b>' + (_coca.step + 1) + '/3: ' + stepName + '</b>. Pulsa <b>¡Ahora!</b> cuando el marcador esté en verde.</p>' +
      '<div style="position:relative;height:26px;background:#3a3a4a;border-radius:6px;overflow:hidden;">' +
      '<div style="position:absolute;left:' + _coca.green.left + '%;width:' + _coca.green.width + '%;height:100%;background:#4da64d;"></div>' +
      '<div id="coca-marker" style="position:absolute;left:0%;top:0;width:6px;height:100%;background:#fff;"></div>' +
      '</div>' +
      '<p style="margin-top:12px;"><button onclick="G.process.cocaHit()">¡Ahora!</button> ' +
      '<button onclick="G.process.stopCocaGame()">Cancelar</button></p>';
    showGame('Proceso de coca — ' + stepName, html);
    stopCoca();
    _coca.timer = setInterval(function () {
      _coca.pos += _coca.dir * 2.5;
      if (_coca.pos >= 100) { _coca.pos = 100; _coca.dir = -1; }
      if (_coca.pos <= 0) { _coca.pos = 0; _coca.dir = 1; }
      var m = el('coca-marker');
      if (m) m.style.left = _coca.pos + '%';
    }, 40);
  }

  function cocaHit() {
    var g = _coca.green;
    var center = g.left + g.width / 2;
    var dist = Math.abs(_coca.pos - center);
    var score;
    if (_coca.pos >= g.left && _coca.pos <= g.left + g.width) score = 100;
    else score = Math.max(0, Math.round(100 - (dist - g.width / 2) * 2));
    _coca.scores.push(score);
    stopCoca();
    toast(COCA_STEPS[_coca.step] + ': precisión ' + score + '%.');
    _coca.step += 1;
    if (_coca.step < 3) { renderCocaStep(); return true; }
    finishCoca();
    return true;
  }

  function finishCoca() {
    stopCoca();
    syncEquip();
    var avg = Math.round((_coca.scores[0] + _coca.scores[1] + _coca.scores[2]) / 3);
    var purity = Math.min(100, avg + (EQUIP.mezclador - 1) * 5 + ((F() && F().lab2) ? 5 : 0));
    var product = Math.max(1, Math.round(2 * purity / 100));
    var inv = INV();
    inv.cocaProduct = (inv.cocaProduct || 0) + product;
    var f = F();
    if (f) f.lastPurity = purity;
    addXP(15);
    hideGame();
    showPanel('Proceso terminado',
      '<p>Precisión por paso: ' + _coca.scores.join('%, ') + '%.</p>' +
      '<p>Pureza media: <b>' + purity + '%</b> → <b>+' + product + ' de producto</b>.</p>' +
      '<p><button onclick="G.process.openLabPanel()">Volver al laboratorio</button></p>');
  }

  function stopCocaGame() {
    stopCoca();
    hideGame();
    openLabPanel();
  }

  // ---------- Equipo ----------

  function buyUpgrade(piece) {
    if (!EQUIP_NAMES[piece]) { toast('Pieza desconocida.'); return false; }
    syncEquip();
    var s = S(); if (!s) return false;
    var lvl = EQUIP[piece];
    if (lvl >= EQUIP_MAX) { toast(EQUIP_NAMES[piece] + ' ya está al máximo (nivel ' + EQUIP_MAX + ').'); return false; }
    var cost = EQUIP_BASE_COST[piece] * lvl;
    if ((s.money || 0) < cost) { toast('Te faltan ' + (cost - (s.money || 0)) + ' € para mejorar ' + EQUIP_NAMES[piece] + '.'); return false; }
    addMoney(-cost);
    EQUIP[piece] = lvl + 1;
    var f = F();
    if (f) { if (!f.equip) f.equip = {}; f.equip[piece] = EQUIP[piece]; }
    addXP(5);
    toast(EQUIP_NAMES[piece] + ' mejorada a nivel ' + EQUIP[piece] + '.');
    if (panelOpen()) openLabPanel();
    return true;
  }

  function equipEffect(piece) {
    return {
      mesa: 'Más tiempo en el minijuego de manicurado (+3 s por nivel).',
      bascula: 'Nivel 3+: ahorra 1g de recortes cada 10g embolsados.',
      secadero: 'Secado más rápido (120 min ÷ nivel).',
      mezclador: 'Pureza del proceso +5% por nivel.',
      envasado: 'Bonus de manicurado perfecto +1g por nivel.'
    }[piece] || '';
  }

  // ---------- Panel ----------

  function openLabPanel() {
    var s = S(); if (!s) return;
    syncEquip();
    collectDrying(true);
    var inv = INV();
    var f = F();
    var q = dryQueue();
    var html = '<p>Sin secar: <b>' + (inv.weedRaw || 0) + 'g</b> · Seca: <b>' + (inv.weedDry || 0) + 'g</b> · ' +
      'Manicurada: <b>' + (inv.weedTrimmed || 0) + 'g</b></p>' +
      '<p>Bolsas: 1g <b>' + (inv.bags1 || 0) + '</b> · 3,5g <b>' + (inv.bags35 || 0) + '</b> · 7g <b>' + (inv.bags7 || 0) + '</b></p>' +
      '<p>Hoja de coca: <b>' + (inv.cocaLeaf || 0) + '</b> · Producto: <b>' + (inv.cocaProduct || 0) + '</b>' +
      ((f && f.lastPurity) ? ' · Última pureza: <b>' + f.lastPurity + '%</b>' : '') + '</p>';
    if (q.length) {
      html += '<p><b>Secando:</b></p>';
      var i;
      for (i = 0; i < q.length; i++) {
        html += '<p class="muted">' + q[i].amount + 'g listos a las ' + fmtTime(q[i].readyAt % 1440) + ' (día ' + Math.floor(q[i].readyAt / 1440) + ').</p>';
      }
    }
    html += '<p><button onclick="G.process.dryWeed(10)"' + ((inv.weedRaw || 0) < 1 ? ' disabled' : '') + '>Secar 10g (' + dryTimeMin() + ' min)</button> ' +
      '<button onclick="G.process.trimGame()"' + ((inv.weedDry || 0) < 1 ? ' disabled' : '') + '>Manicurar (minijuego)</button></p>' +
      '<p><b>Embolsar:</b> ' +
      '<button onclick="G.process.bagWeed(1)"' + ((inv.weedTrimmed || 0) < 1 ? ' disabled' : '') + '>1g</button> ' +
      '<button onclick="G.process.bagWeed(3.5)"' + ((inv.weedTrimmed || 0) < 3.5 ? ' disabled' : '') + '>3,5g</button> ' +
      '<button onclick="G.process.bagWeed(7)"' + ((inv.weedTrimmed || 0) < 7 ? ' disabled' : '') + '>7g</button></p>' +
      '<p><button onclick="G.process.cocaSteps()"' + ((!f || !f.cocaUnlocked || (inv.cocaLeaf || 0) < 5) ? ' disabled' : '') + '>Proceso de coca (3 pasos)</button> ' +
      '<span class="muted">' + ((f && f.cocaUnlocked) ? '5 hojas por proceso.' : 'Bloqueado: rango Distribuidor + 2000 €.') + '</span></p>' +
      '<h3>Equipo</h3>';
    var piece;
    for (piece in EQUIP_NAMES) {
      var lvl = EQUIP[piece];
      var cost = lvl >= EQUIP_MAX ? null : EQUIP_BASE_COST[piece] * lvl;
      html += '<p><b>' + EQUIP_NAMES[piece] + '</b> · Nivel ' + lvl + '/' + EQUIP_MAX +
        '<br><span class="muted">' + equipEffect(piece) + '</span><br>' +
        (cost !== null
          ? '<button onclick="G.process.buyUpgrade(\'' + piece + '\')">Mejorar (' + cost + ' €)</button>'
          : '<span class="muted">Nivel máximo.</span>') + '</p>';
    }
    html += '<p><button onclick="G.ui.hidePanel()">Cerrar</button></p>';
    showPanel('Laboratorio', html);
  }

  var api = {
    equipment: EQUIP,
    dryWeed: dryWeed,
    collectDrying: collectDrying,
    update: update,
    trimGame: trimGame,
    finishTrim: finishTrim,
    bagWeed: bagWeed,
    cocaSteps: cocaSteps,
    cocaHit: cocaHit,
    stopCocaGame: stopCocaGame,
    buyUpgrade: buyUpgrade,
    openLabPanel: openLabPanel,
    open: openLabPanel,
    dryTimeMin: dryTimeMin
  };
  G.process = api;
  G.processing = api; // el núcleo usa G.processing
})();
