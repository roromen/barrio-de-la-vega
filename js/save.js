// save.js — Guardado local de "Barrio de la Vega" (ficción, sin química real).
// Persiste G.state en localStorage y permite exportar / importar la partida.
(function () {
  var KEY = 'barrio-vega-save';

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function save() {
    try {
      if (!window.G || !window.G.state) return false;
      var data = {
        version: 1,
        savedAt: new Date().toISOString(),
        state: clone(window.G.state),
        player: window.G.player ? clone(window.G.player) : null,
        cam: window.G.cam ? clone(window.G.cam) : null
      };
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      if (window.G && window.G.log) window.G.log('No se pudo guardar: ' + e.message);
      return false;
    }
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !data.state) return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function clearSave() {
    try { localStorage.removeItem(KEY); return true; } catch (e) { return false; }
  }

  function exportSave() {
    try {
      var data = load();
      if (!data) {
        // Si no hay guardado previo, guarda el estado actual y expórtalo.
        save();
        data = load();
      }
      if (!data) return false;
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'barrio-de-la-vega-partida.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      return true;
    } catch (e) {
      if (window.G && window.G.toast) window.G.toast('No se pudo exportar la partida.');
      return false;
    }
  }

  function importSave(json) {
    try {
      var data = (typeof json === 'string') ? JSON.parse(json) : json;
      if (!data || !data.state || typeof data.state.money !== 'number') return false;
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  }

  function applyLoaded(data) {
    if (!data || !data.state || !window.G) return false;
    window.G.state = data.state;
    if (data.player) window.G.player = data.player;
    if (data.cam) window.G.cam = data.cam;
    // Garantiza que los campos nuevos de versiones futuras existan.
    if (window.G.ensureState) window.G.ensureState();
    return true;
  }

  window.G = window.G || {};
  window.G.save = {
    key: KEY,
    save: save,
    load: load,
    clear: clearSave,
    export: exportSave,
    import: importSave,
    apply: applyLoaded
  };
})();
