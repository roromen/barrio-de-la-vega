// crops.js — Cultivo en el patio de casa (ficción, sin química real).
// Solo mecánicas abstractas de juego: macetas, semillas, riego, plagas y cosecha.
// No toca window.G en carga: G existe (lo crea map.js) pero G.state lo crea
// main.js, que se carga el último. Todo acceso al estado es perezoso,
// dentro de las funciones. El núcleo llama a G.updateCrops(dt) con dt en
// segundos reales y a G.drawCrops(ctx) en cada fotograma.
(function () {
  'use strict';

  var SEED_INFO = {
    verde:   { name: 'Verde Común',    price: 25,  growMin: 120, quality: 1, yield: 4 },
    montana: { name: 'Montaña Dorada', price: 60,  growMin: 180, quality: 2, yield: 5 },
    niebla:  { name: 'Niebla Púrpura', price: 120, growMin: 260, quality: 3, yield: 6 },
    coca:    { name: 'Hoja de coca',   price: 200, growMin: 320, quality: 3, yield: 5 }
  };
  var POT_TYPES = {
    basica: { name: 'Maceta básica', price: 80,  yieldBonus: 0, speed: 1 },
    grande: { name: 'Maceta grande', price: 200, yieldBonus: 1, speed: 1 },
    hidro:  { name: 'Hidroponía',    price: 450, yieldBonus: 1, speed: 1.5 }
  };
  var QUALITY_NAMES = ['Baja', 'Media', 'Alta', 'Premium'];
  var QUALITY_MULT = [0.8, 1, 1.25, 1.5];
  var WATER_DRAIN_PER_MIN = 0.3; // el agua baja con los minutos de juego
  var WITHER_MIN = 45;           // minutos con agua a 0 antes de marchitarse
  var PEST_CHANCE_PER_MIN = 0.0001;

  // Estado transitorio del minijuego de fumigar (no se guarda).
  var _fum = { timer: null, pos: 50, dir: 1, pot: -1 };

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
  function el(id) { return (typeof document !== 'undefined') ? document.getElementById(id) : null; }

  function patioZone() {
    if (!G || !G.zones) return null;
    var i, z, casa = null;
    for (i = 0; i < G.zones.length; i++) {
      z = G.zones[i];
      if (z.id === 'patio') return z;
      if (z.id === 'casa') casa = z;
    }
    return casa; // el patio es la zona de la casa
  }

  function ensurePots() { var s = S(); if (!s) return []; if (!s.pots) s.pots = []; return s.pots; }
  function newPot(type) {
    return { type: type || 'basica', seed: null, growth: 0, water: 0, fert: 0,
             withered: false, pest: false, witherT: 0, qScore: 0 };
  }
  function potSpeed(p) {
    var t = POT_TYPES[p.type] || POT_TYPES.basica;
    var sp = t.speed;
    var f = F();
    if (f && f.lamp) sp *= 1.25; // lámpara de cultivo de la jardinería
    return sp;
  }
  function phaseOf(p) {
    if (!p.seed) return 'vacia';
    if (p.withered) return 'marchita';
    var info = SEED_INFO[p.seed];
    if (!info) return 'vacia';
    var frac = p.growth / info.growMin;
    if (frac >= 1) return 'lista';
    if (frac >= 0.6) return 'adulta';
    if (frac >= 0.25) return 'joven';
    return 'brote';
  }
  function phaseName(ph) {
    return { vacia: 'Vacía', brote: 'Brote', joven: 'Joven', adulta: 'Adulta',
             lista: '¡Lista!', marchita: 'Marchita' }[ph] || ph;
  }
  function qualityOf(p) {
    var info = SEED_INFO[p.seed];
    if (!info) return 0;
    var avg = Math.min(1, p.qScore / Math.max(1, info.growMin));
    var score = avg + (p.fert || 0) * 0.15;
    if (score >= 1.0) return 3;
    if (score >= 0.75) return 2;
    if (score >= 0.45) return 1;
    return 0;
  }
  function stopFum() {
    if (_fum.timer) { clearInterval(_fum.timer); _fum.timer = null; }
    _fum.pot = -1;
  }

  // ---------- API pública ----------

  function maxPots() { var f = F(); return (f && f.pots12) ? 12 : 4; }

  function buyPot(type) {
    type = POT_TYPES[type] ? type : 'basica';
    var s = S(); if (!s) return false;
    var pots = ensurePots();
    if (pots.length >= maxPots()) { toast('No caben más macetas. Amplía la casa para tener hasta 12.'); return false; }
    var price = POT_TYPES[type].price;
    if ((s.money || 0) < price) { toast('Te faltan ' + (price - (s.money || 0)) + ' € para la ' + POT_TYPES[type].name + '.'); return false; }
    addMoney(-price);
    pots.push(newPot(type));
    addXP(2);
    toast('Maceta comprada: ' + POT_TYPES[type].name + ' (' + pots.length + '/' + maxPots() + ').');
    return true;
  }

  function plantPot(i, seed) {
    var s = S(); if (!s) return false;
    var pots = ensurePots();
    var p = pots[i];
    if (!p) { toast('Esa maceta no existe.'); return false; }
    if (!SEED_INFO[seed]) { toast('Semilla desconocida.'); return false; }
    if (seed === 'coca' && !(F() && F().cocaUnlocked)) {
      toast('La hoja de coca está bloqueada: llega a Distribuidor y paga la tarifa de confianza (2000 €).');
      return false;
    }
    if (p.seed) { toast('Esa maceta ya tiene una planta.'); return false; }
    if (p.withered) { toast('La planta está marchita: límpiala antes de plantar.'); return false; }
    var inv = INV();
    if (!inv.seeds) inv.seeds = {};
    if ((inv.seeds[seed] || 0) < 1) { toast('No tienes semillas de ' + SEED_INFO[seed].name + '. Cómpralas en la jardinería o a Ramiro.'); return false; }
    inv.seeds[seed] -= 1;
    p.seed = seed; p.growth = 0; p.water = 100; p.fert = 0;
    p.withered = false; p.pest = false; p.witherT = 0; p.qScore = 0;
    addXP(2);
    toast('Plantaste ' + SEED_INFO[seed].name + '. Riégala y vigila el agua.');
    if (panelOpen()) openPotsPanel();
    return true;
  }

  function waterPot(i) {
    var pots = ensurePots();
    var p = pots[i];
    if (!p) return false;
    if (!p.seed) { toast('Nada que regar: la maceta está vacía.'); return false; }
    if (p.withered) { toast('Está marchita: el agua ya no la salva. Límpiala.'); return false; }
    p.water = 100; p.witherT = 0;
    addXP(1);
    toast('Regada. Agua al 100%.');
    if (panelOpen()) openPotsPanel();
    return true;
  }

  function fertilizePot(i) {
    var pots = ensurePots();
    var p = pots[i];
    if (!p) return false;
    if (!p.seed) { toast('Nada que fertilizar: la maceta está vacía.'); return false; }
    if (p.withered) { toast('Está marchita: el fertilizante no la salva.'); return false; }
    if ((p.fert || 0) >= 3) { toast('Ya lleva el máximo fertilizante (3).'); return false; }
    var inv = INV();
    if ((inv.fertilizer || 0) < 1) { toast('No tienes fertilizante. Cómpralo en la jardinería (15 €).'); return false; }
    inv.fertilizer -= 1;
    p.fert = (p.fert || 0) + 1;
    addXP(1);
    toast('Fertilizante aplicado (' + p.fert + '/3). Crece más rápido y con mejor calidad.');
    if (panelOpen()) openPotsPanel();
    return true;
  }

  function clearPot(i) {
    var pots = ensurePots();
    var p = pots[i];
    if (!p) return false;
    pots[i] = newPot(p.type);
    toast('Maceta limpiada y lista para plantar.');
    if (panelOpen()) openPotsPanel();
    return true;
  }

  function harvestPot(i) {
    var s = S(); if (!s) return false;
    var pots = ensurePots();
    var p = pots[i];
    if (!p || !p.seed) { toast('No hay nada que cosechar.'); return false; }
    if (p.withered) { clearPot(i); return true; }
    var info = SEED_INFO[p.seed];
    if (p.growth < info.growMin) {
      toast('Aún no está lista (' + Math.floor(100 * p.growth / info.growMin) + '%).');
      return false;
    }
    var q = qualityOf(p);
    var bonus = (POT_TYPES[p.type] || POT_TYPES.basica).yieldBonus;
    var amount = Math.max(1, Math.round((info.yield + bonus) * QUALITY_MULT[q]));
    var inv = INV();
    if (p.seed === 'coca') inv.cocaLeaf = (inv.cocaLeaf || 0) + amount;
    else inv.weedRaw = (inv.weedRaw || 0) + amount;
    s.stats = s.stats || {};
    s.stats.harvested = (s.stats.harvested || 0) + amount;
    addXP(10);
    toast('Cosecha: +' + amount + ' de ' + info.name + ' (calidad ' + QUALITY_NAMES[q] + ').');
    pots[i] = newPot(p.type);
    if (panelOpen()) openPotsPanel();
    return true;
  }

  // dtMin: minutos de juego transcurridos.
  function updateCrops(dtMin) {
    if (!dtMin || dtMin <= 0) return;
    var s = S(); if (!s) return;
    var f = F();
    var pots = ensurePots();
    var i, p, info;
    for (i = 0; i < pots.length; i++) {
      p = pots[i];
      if (!p.seed || p.withered) continue;
      info = SEED_INFO[p.seed];
      if (!info) continue;
      // El agua cae con el tiempo; el riego automático la repone.
      p.water = Math.max(0, (p.water || 0) - dtMin * WATER_DRAIN_PER_MIN);
      if (f && f.autoWater && p.water < 40) p.water = 100;
      if (p.water <= 0) {
        p.witherT = (p.witherT || 0) + dtMin;
        if (p.witherT >= WITHER_MIN) {
          p.withered = true;
          toast('Una planta se ha marchitado por falta de agua.');
        }
        continue;
      }
      p.witherT = 0;
      // Plaga rara: detiene el crecimiento hasta fumigar.
      if (!p.pest && p.growth < info.growMin) {
        var chance = dtMin * PEST_CHANCE_PER_MIN * ((f && f.uvLight) ? 0.5 : 1);
        if (Math.random() < chance) {
          p.pest = true;
          toast('¡Plaga en una maceta de ' + info.name + '! Fumígala a tiempo.');
        }
      }
      if (p.pest) continue;
      p.growth = (p.growth || 0) + dtMin * potSpeed(p) * (1 + 0.2 * (p.fert || 0));
      p.qScore = (p.qScore || 0) + (p.water / 100) * dtMin;
    }
  }

  // Minijuego de fumigar: pulsa el botón cuando el marcador esté en verde.
  function fumigatePot(i) {
    var pots = ensurePots();
    var p = pots[i];
    if (!p || !p.pest) { toast('Esa maceta no tiene plaga.'); return false; }
    stopFum();
    _fum.pot = i; _fum.pos = 50; _fum.dir = 1;
    var html =
      '<p>La plaga se come la planta. Pulsa <b>¡Fumigar!</b> cuando el marcador esté en la zona verde.</p>' +
      '<div style="position:relative;height:26px;background:#3a3a4a;border-radius:6px;overflow:hidden;">' +
      '<div style="position:absolute;left:35%;width:30%;height:100%;background:#4da64d;"></div>' +
      '<div id="fum-marker" style="position:absolute;left:50%;top:0;width:6px;height:100%;background:#fff;"></div>' +
      '</div>' +
      '<p style="margin-top:12px;"><button onclick="G.crops.fumigateTry()">¡Fumigar!</button> ' +
      '<button onclick="G.crops.openPotsPanel()">Cancelar</button></p>';
    if (G && G.ui && typeof G.ui.showMinigame === 'function') G.ui.showMinigame('Fumigar plaga', html);
    else showPanel('Fumigar plaga', html);
    _fum.timer = setInterval(function () {
      _fum.pos += _fum.dir * 3;
      if (_fum.pos >= 100) { _fum.pos = 100; _fum.dir = -1; }
      if (_fum.pos <= 0) { _fum.pos = 0; _fum.dir = 1; }
      var m = el('fum-marker');
      if (m) m.style.left = _fum.pos + '%';
    }, 50);
    return true;
  }

  function fumigateTry() {
    if (_fum.pot < 0) return false;
    var pots = ensurePots();
    var p = pots[_fum.pot];
    if (!p || !p.pest) { stopFum(); return false; }
    if (_fum.pos >= 35 && _fum.pos <= 65) {
      stopFum();
      p.pest = false;
      addXP(5);
      toast('Plaga eliminada. La planta vuelve a crecer.');
      if (G && G.ui && typeof G.ui.hideMinigame === 'function') G.ui.hideMinigame();
      openPotsPanel();
      return true;
    }
    toast('Fallaste el tiro: el marcador estaba al ' + Math.round(_fum.pos) + '%. ¡Otra vez!');
    return false;
  }

  function drawPots(ctx) {
    if (!ctx) return;
    var zone = patioZone();
    if (!zone) return;
    var pots = ensurePots();
    var max = maxPots();
    // Franja del patio bajo la parte construida de la casa.
    var ax = zone.x + 8, ay = zone.y + 150, aw = zone.w - 16, ah = Math.max(60, zone.h - 160);
    var cols = 4, rows = Math.max(1, Math.ceil(max / cols));
    var cw = aw / cols, ch = ah / rows;
    var i, p, cx, cy, info, frac, ph;
    // Huecos vacíos (capacidad disponible).
    ctx.save();
    for (i = 0; i < max; i++) {
      cx = ax + (i % cols) * cw + cw / 2;
      cy = ay + Math.floor(i / cols) * ch + ch / 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(cx - 20, cy - 14, 40, 28);
      ctx.setLineDash([]);
    }
    for (i = 0; i < pots.length; i++) {
      p = pots[i];
      cx = ax + (i % cols) * cw + cw / 2;
      cy = ay + Math.floor(i / cols) * ch + ch / 2;
      // Maceta (trapecio marrón) y tierra.
      ctx.fillStyle = '#8a5a3a';
      ctx.beginPath();
      ctx.moveTo(cx - 17, cy - 8); ctx.lineTo(cx + 17, cy - 8);
      ctx.lineTo(cx + 13, cy + 12); ctx.lineTo(cx - 13, cy + 12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4a3220';
      ctx.fillRect(cx - 17, cy - 11, 34, 5);
      if (!p.seed) continue;
      info = SEED_INFO[p.seed] || SEED_INFO.verde;
      frac = Math.min(1, p.growth / info.growMin);
      ph = phaseOf(p);
      if (p.withered) {
        // Planta marchita: tallo gris caído.
        ctx.strokeStyle = '#6a5a3a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, cy - 10); ctx.lineTo(cx + 6, cy - 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx, cy - 10); ctx.lineTo(cx - 7, cy - 4); ctx.stroke();
      } else {
        // Tallo y hojas según la fase.
        var h = ph === 'brote' ? 8 : ph === 'joven' ? 14 : ph === 'adulta' ? 20 : 24;
        var green = p.seed === 'niebla' ? '#9a6ac9' : p.seed === 'montana' ? '#c9a54d' : '#4da64d';
        ctx.strokeStyle = '#2d7a2d'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, cy - 10); ctx.lineTo(cx, cy - 10 - h); ctx.stroke();
        ctx.fillStyle = green;
        var leaves = ph === 'brote' ? 2 : ph === 'joven' ? 4 : 6;
        for (var l = 0; l < leaves; l++) {
          var lx = cx + (l % 2 === 0 ? -7 : 7);
          var ly = cy - 12 - Math.floor(l / 2) * 6;
          ctx.beginPath(); ctx.arc(lx, ly, 4, 0, Math.PI * 2); ctx.fill();
        }
        if (frac >= 1) {
          // Lista: cogollos/hojas doradas y brillo.
          ctx.fillStyle = '#e8c95d';
          ctx.beginPath(); ctx.arc(cx, cy - 10 - h, 5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(232,201,93,0.8)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(cx, cy - 10 - h, 9, 0, Math.PI * 2); ctx.stroke();
        }
      }
      if (p.pest) {
        ctx.fillStyle = '#d93a3a';
        ctx.beginPath(); ctx.arc(cx - 10, cy - 18, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + 11, cy - 14, 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif';
        ctx.fillText('!', cx + 8, cy - 20);
      }
      // Barra de agua.
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(cx - 15, cy + 15, 30, 4);
      ctx.fillStyle = '#4da6e8';
      ctx.fillRect(cx - 15, cy + 15, 30 * Math.max(0, Math.min(1, (p.water || 0) / 100)), 4);
    }
    ctx.restore();
  }

  function openPotsPanel() {
    stopFum();
    var s = S(); if (!s) return;
    var pots = ensurePots();
    var inv = INV();
    var seeds = (inv && inv.seeds) || {};
    var html = '<p>Macetas: <b>' + pots.length + '/' + maxPots() + '</b> · Fertilizante: <b>' +
      (inv.fertilizer || 0) + '</b> · Semillas: Verde ' + (seeds.verde || 0) +
      ' · Montaña ' + (seeds.montana || 0) + ' · Niebla ' + (seeds.niebla || 0) +
      ' · Coca ' + (seeds.coca || 0) + '</p>';
    var i, p, info, ph, pct, btns, opts, k;
    for (i = 0; i < pots.length; i++) {
      p = pots[i];
      info = p.seed ? SEED_INFO[p.seed] : null;
      ph = phaseOf(p);
      pct = info ? Math.min(100, Math.floor(100 * p.growth / info.growMin)) : 0;
      html += '<div style="border:1px solid #555;border-radius:8px;padding:8px;margin:8px 0;">' +
        '<b>Maceta ' + (i + 1) + ' · ' + (POT_TYPES[p.type] || POT_TYPES.basica).name + '</b> — ' +
        (info ? info.name : 'Vacía') + ' · ' + phaseName(ph);
      if (p.pest) html += ' · <b style="color:#e85d5d;">¡PLAGA!</b>';
      if (info) {
        html += '<div style="background:#3a3a4a;height:10px;border-radius:5px;margin:6px 0;">' +
          '<div style="background:#4da64d;height:10px;border-radius:5px;width:' + pct + '%;"></div></div>' +
          '<div style="background:#3a3a4a;height:8px;border-radius:4px;margin:4px 0;">' +
          '<div style="background:#4da6e8;height:8px;border-radius:4px;width:' + Math.round(p.water || 0) + '%;"></div></div>' +
          '<p class="muted">Crecimiento ' + pct + '% · Agua ' + Math.round(p.water || 0) + '% · Fertilizante ' + (p.fert || 0) + '/3</p>';
      }
      btns = '';
      if (!p.seed) {
        opts = '';
        for (k in SEED_INFO) {
          if ((seeds[k] || 0) > 0) opts += '<option value="' + k + '">' + SEED_INFO[k].name + ' (' + seeds[k] + ')</option>';
        }
        if (opts) {
          btns += '<select id="seedSel' + i + '">' + opts + '</select> ' +
            '<button onclick="G.crops.plantPot(' + i + ',document.getElementById(\'seedSel' + i + '\').value)">Plantar</button>';
        } else {
          btns += '<span class="muted">Sin semillas: compra en la jardinería o a Ramiro.</span>';
        }
      } else if (p.withered) {
        btns += '<button onclick="G.crops.clearPot(' + i + ')">Limpiar maceta</button>';
      } else {
        btns += '<button onclick="G.crops.waterPot(' + i + ')">Regar</button> ' +
          '<button onclick="G.crops.fertilizePot(' + i + ')">Fertilizar</button> ';
        if (p.pest) btns += '<button onclick="G.crops.fumigatePot(' + i + ')">Fumigar plaga</button> ';
        btns += '<button onclick="G.crops.harvestPot(' + i + ')"' + (ph === 'lista' ? '' : ' disabled') + '>Cosechar</button>';
      }
      html += '<p>' + btns + '</p></div>';
    }
    if (pots.length < maxPots()) {
      html += '<p><b>Comprar maceta:</b> ' +
        '<button onclick="G.crops.buyPot(\'basica\');G.crops.openPotsPanel()">Básica 80 €</button> ' +
        '<button onclick="G.crops.buyPot(\'grande\');G.crops.openPotsPanel()">Grande 200 € (+1 cosecha)</button> ' +
        '<button onclick="G.crops.buyPot(\'hidro\');G.crops.openPotsPanel()">Hidroponía 450 € (×1,5 velocidad)</button></p>';
    } else {
      html += '<p class="muted">Patio lleno. La ampliación de la casa permite hasta 12 macetas.</p>';
    }
    html += '<p><button onclick="G.ui.hidePanel()">Cerrar</button></p>';
    showPanel('Patio de cultivo', html);
  }

  G.crops = {
    potTypes: POT_TYPES,
    seedInfo: SEED_INFO,
    maxPots: maxPots,
    buyPot: buyPot,
    plantPot: plantPot,
    waterPot: waterPot,
    fertilizePot: fertilizePot,
    clearPot: clearPot,
    harvestPot: harvestPot,
    updateCrops: updateCrops,
    update: updateCrops,
    fumigatePot: fumigatePot,
    fumigateTry: fumigateTry,
    drawPots: drawPots,
    openPotsPanel: openPotsPanel,
    open: openPotsPanel,
    phaseOf: phaseOf,
    qualityOf: qualityOf
  };
  // Adaptadores que usa el núcleo (main.js).
  G.drawCrops = function (ctx) { drawPots(ctx); };
  // El bucle pasa segundos reales; 1 s real = 2,4 min de juego.
  G.updateCrops = function (dtSec) { updateCrops((dtSec || 0) * 2.4); };
})();
