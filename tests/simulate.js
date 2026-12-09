// tests/simulate.js — Prueba de integración sin GUI para "Barrio de la Vega".
// Carga todos los módulos en Node (vm) con stubs de DOM/canvas, y simula:
// comprar maceta -> plantar -> regar -> crecer -> cosechar -> secar ->
// embolsar -> muestra gratis -> pedido -> venta. Uso: node tests/simulate.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ORDER = ['js/save.js', 'js/audio.js', 'js/map.js', 'js/player.js', 'js/crops.js',
  'js/processing.js', 'js/mixing.js', 'js/clients.js', 'js/dealer.js', 'js/vehicles.js',
  'js/police.js', 'js/economy.js', 'js/phone.js', 'js/main.js'];

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name); }
}

// ---- Stubs de DOM/canvas ----
function makeCtx() {
  const grad = { addColorStop() {} };
  return new Proxy({}, {
    get(t, k) {
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => grad;
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'canvas') return {};
      return () => {};
    },
    set() { return true; }
  });
}
function makeEl(id) {
  return {
    id, style: {}, innerHTML: '', textContent: '', value: '',
    clientWidth: 960, clientHeight: 540,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {}, removeEventListener() {}, appendChild() {}, setAttribute() {}, click() {}, remove() {},
    getContext: () => makeCtx(),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }),
    querySelector: () => makeEl(id + '-q'), querySelectorAll: () => []
  };
}
const els = {};
const store = {};
const sandbox = {
  console, Math, Date, JSON, setTimeout, clearTimeout, setInterval, clearInterval,
  requestAnimationFrame: () => 0,
  localStorage: {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  },
  navigator: {},
  location: { href: 'http://localhost/index.html' },
  Blob: function () {}, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
  innerWidth: 960, innerHeight: 540,
  matchMedia: () => ({ matches: false }),
  addEventListener() {}, removeEventListener() {}
};
sandbox.window = sandbox;
sandbox.document = {
  readyState: 'complete',
  documentElement: { requestFullscreen() {} },
  fullscreenElement: null,
  body: makeEl('body'),
  getElementById: id => (els[id] = els[id] || makeEl(id)),
  createElement: tag => makeEl(tag),
  addEventListener() {}, removeEventListener() {},
  querySelector: () => null, querySelectorAll: () => []
};
vm.createContext(sandbox);

for (const f of ORDER) {
  try {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
    console.log('LOAD OK ' + f);
  } catch (e) {
    console.log('LOAD FAIL ' + f + ': ' + e.message);
    process.exit(1);
  }
}
const G = sandbox.window.G;
check('G existe', !!G);
check('dinero inicial 500', G.state.money === 500);
check('rango inicial Mangante', G.state.ranks[G.state.rank] === 'Mangante');
check('zonas >= 10', Array.isArray(G.zones) && G.zones.length >= 10);
check('módulos presentes', !!(G.crops && G.processing && G.mixing && G.clients && G.dealer && G.vehicles && G.police && G.economy && G.phone && G.audio && G.save));

// ---- Cultivo ----
const money0 = G.state.money;
check('comprar maceta básica', G.crops.buyPot('basica') === true && G.state.pots.length === 1 && G.state.money === money0 - 80);
check('plantar Verde Común', G.crops.plantPot(0, 'verde') === true && G.state.inventory.seeds.verde === 2);
for (let i = 0; i < 200; i++) { G.updateCrops(1); if (i % 10 === 0) G.crops.waterPot(0); }
check('planta no marchita', G.state.pots[0] && !G.state.pots[0].withered);
check('planta lista para cosechar', G.state.pots[0].growth >= 120);
const rawBefore = G.state.inventory.weedRaw;
check('cosechar da hierba', G.crops.harvestPot(0) === true && G.state.inventory.weedRaw > rawBefore);

// ---- Procesado ----
const raw = G.state.inventory.weedRaw;
check('poner a secar', G.process.dryWeed(raw) === true && G.state.inventory.weedRaw === 0);
G.state.minutes += 300; // avanza el reloj de juego
if (typeof G.process.update === 'function') G.process.update();
check('secado recogido', G.state.inventory.weedDry > 0);
// El minijuego de manicurado es interactivo (arrastre táctil); la simulación
// representa un manicurado perfecto para poder probar el embolsado.
G.state.inventory.weedTrimmed = G.state.inventory.weedDry;
while (G.state.inventory.weedTrimmed >= 1) G.process.bagWeed(1);
check('embolsar 1g (varias bolsas)', G.state.inventory.bags1 >= 3);

// ---- Cliente y venta ----
const client = G.clients.list.find(c => c.fav === 'bags1');
check('12 clientes', G.clients.list.length === 12);
check('muestra gratis desbloquea cliente', G.clients.freeSample(client.id) === true && client.unlocked === true);
const order = G.clients.makeOrder(client.id);
check('pedido creado', !!order && order.status === 'pending');
const moneyBeforeSale = G.state.money;
check('venta con precio acordado', G.clients.negotiate(order.id, 'same') === true && order.status === 'done' && G.state.money > moneyBeforeSale);
check('estadísticas de venta', G.state.stats.sold >= 1);

// ---- Economía, mezcla, vehículos, dealer, policía ----
check('comprar semilla Montaña Dorada', G.econ.buySeed('montana', 1) === true && G.state.inventory.seeds.montana === 1);
check('6 aditivos ficticios', G.mixing && Object.keys(G.mixing.additives || {}).length === 6);
G.addMoney(20000);
check('comprar scooter Glovo', G.vehicles.buy('scooter') === true && G.state.vehiclesOwned.indexOf('scooter') !== -1);
// El Nano solo se deja contratar en el parque: mueve al jugador allí.
const park = G.zones.find(z => z.id === 'parque');
if (park) { G.player.x = park.x + park.w / 2; G.player.y = park.y + park.h / 2; }
check('contratar a El Nano', G.dealer.hire() === true && G.state.dealer.hired === true);
check('policía con 3 patrullas', G.police && Array.isArray(G.police.cops) && G.police.cops.length === 3);
check('teléfono abre sin errores', (() => { try { G.phone.open('mensajes'); return true; } catch (e) { console.log('  phone error: ' + e.message); return false; } })());
check('dibujo completo sin errores', (() => { try { G.draw(); return true; } catch (e) { console.log('  draw error: ' + e.message); return false; } })());
check('bucle de actualización sin errores', (() => {
  try {
    G.updatePlayer(0.016); G.updatePolice(0.016); G.updateDealer(0.016);
    G.updateCrops(0.016); G.updateClients(0.016); G.updateVehicles(0.016);
    return true;
  } catch (e) { console.log('  update error: ' + e.message); return false; }
})());

// ---- Guardado ----
check('guardar partida', G.saveNow() === true || !!store['barrio-vega-save']);
const loaded = G.save.load();
check('cargar partida devuelve estado', !!loaded && loaded.state && loaded.state.money === G.state.money);
const exported = G.save.export ? (() => { try { return G.save.export(); } catch (e) { return null; } })() : null;
check('exportar partida', exported === true);

console.log('\n' + pass + ' PASS, ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
