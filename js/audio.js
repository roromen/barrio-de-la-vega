// audio.js — Sonidos del barrio con WebAudio, sin archivos externos.
// Contexto perezoso (se crea al primer sonido), efectos cortos y un
// ambiente suave de ciudad (ruido filtrado + zumbido grave en bucle).
(function () {
  'use strict';

  var api = {
    ctx: null,
    enabled: true,
    ambientNodes: null,
    master: null
  };

  function ensureCtx() {
    if (api.ctx) {
      if (api.ctx.state === 'suspended' && api.enabled) {
        api.ctx.resume().catch(function () { /* el navegador aún no permite audio */ });
      }
      return api.ctx;
    }
    try {
      var AC = (typeof window !== 'undefined') ? (window.AudioContext || window.webkitAudioContext) : null;
      if (!AC) return null;
      api.ctx = new AC();
      api.master = api.ctx.createGain();
      api.master.gain.value = 0.6;
      api.master.connect(api.ctx.destination);
      return api.ctx;
    } catch (e) {
      return null;
    }
  }

  // Pitido genérico con envolvente (ataque y caída suaves, sin chasquidos).
  function beep(freq, dur, type, vol) {
    if (!api.enabled) return false;
    var ctx = ensureCtx();
    if (!ctx) return false;
    try {
      type = type || 'sine';
      dur = dur || 0.12;
      vol = (vol == null) ? 0.12 : vol;
      var t = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(api.master || ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.05);
      return true;
    } catch (e) {
      return false;
    }
  }

  // Dos tonos seguidos (para secuencias cortas).
  function twoTone(f1, f2, dur, type, vol) {
    if (!api.enabled) return false;
    var ctx = ensureCtx();
    if (!ctx) return false;
    try {
      type = type || 'sine';
      dur = dur || 0.1;
      vol = (vol == null) ? 0.12 : vol;
      var t = ctx.currentTime;
      [f1, f2].forEach(function (f, i) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f, t + i * dur);
        gain.gain.setValueAtTime(0.0001, t + i * dur);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t + i * dur + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + (i + 1) * dur);
        osc.connect(gain);
        gain.connect(api.master || ctx.destination);
        osc.start(t + i * dur);
        osc.stop(t + (i + 1) * dur + 0.05);
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  function click() { return beep(650, 0.05, 'square', 0.05); }

  var stepHigh = false;
  function step() {
    stepHigh = !stepHigh;
    return beep(stepHigh ? 190 : 150, 0.04, 'triangle', 0.045);
  }

  // Caja registradora: "cling" agudo + "clong" grave.
  function cash() {
    twoTone(1180, 1560, 0.09, 'sine', 0.14);
    setTimeout(function () { beep(740, 0.12, 'triangle', 0.1); }, 180);
    return true;
  }

  // Sirena de policía: oscila entre 650 y 1150 Hz durante 2 segundos.
  function siren() {
    if (!api.enabled) return false;
    var ctx = ensureCtx();
    if (!ctx) return false;
    try {
      var t = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(650, t);
      osc.frequency.linearRampToValueAtTime(1150, t + 0.5);
      osc.frequency.linearRampToValueAtTime(650, t + 1);
      osc.frequency.linearRampToValueAtTime(1150, t + 1.5);
      osc.frequency.linearRampToValueAtTime(650, t + 2);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.09, t + 0.05);
      gain.gain.setValueAtTime(0.09, t + 1.9);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 2);
      osc.connect(gain);
      gain.connect(api.master || ctx.destination);
      osc.start(t);
      osc.stop(t + 2.05);
      return true;
    } catch (e) {
      return false;
    }
  }

  // Ruido blanco en bucle para el ambiente de ciudad.
  function noiseBuffer(ctx, seconds) {
    var len = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  // Arranca el ambiente; si ya suena, no hace nada. Devuelve true si suena.
  function ambient() {
    if (!api.enabled) return false;
    var ctx = ensureCtx();
    if (!ctx) return false;
    if (api.ambientNodes) return true;
    try {
      // 1) Murmullo de ciudad: ruido blanco con filtro paso-bajo, muy suave.
      var noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer(ctx, 2);
      noise.loop = true;
      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      var noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.035;
      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(api.master || ctx.destination);
      noise.start();
      // 2) Zumbido grave de tráfico lejano: oscilador de 55 Hz con LFO lento.
      var hum = ctx.createOscillator();
      hum.type = 'sine';
      hum.frequency.value = 55;
      var humGain = ctx.createGain();
      humGain.gain.value = 0.02;
      var lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.1;
      var lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.012;
      lfo.connect(lfoGain);
      lfoGain.connect(humGain.gain);
      hum.connect(humGain);
      humGain.connect(api.master || ctx.destination);
      hum.start();
      lfo.start();
      api.ambientNodes = { noise: noise, hum: hum, lfo: lfo, noiseGain: noiseGain, humGain: humGain };
      return true;
    } catch (e) {
      return false;
    }
  }

  function stopAmbient() {
    if (!api.ambientNodes) return false;
    try {
      api.ambientNodes.noise.stop();
      api.ambientNodes.hum.stop();
      api.ambientNodes.lfo.stop();
    } catch (e) { /* ya estaban parados */ }
    api.ambientNodes = null;
    return true;
  }

  // Activa o desactiva todo el sonido (y pausa el ambiente si se apaga).
  function toggle() {
    api.enabled = !api.enabled;
    if (!api.enabled) {
      stopAmbient();
      if (api.ctx && api.ctx.state === 'running') {
        api.ctx.suspend().catch(function () { /* sin permiso */ });
      }
    } else {
      ensureCtx();
    }
    return api.enabled;
  }

  // Subida de rango: arpegio ascendente alegre.
  function rankUp() {
    if (!api.enabled) return false;
    var ctx = ensureCtx();
    if (!ctx) return false;
    try {
      var t = ctx.currentTime;
      [523, 659, 784, 1047].forEach(function (f, i) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t + i * 0.09);
        gain.gain.setValueAtTime(0.0001, t + i * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.12, t + i * 0.09 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.16);
        osc.connect(gain);
        gain.connect(api.master || ctx.destination);
        osc.start(t + i * 0.09);
        osc.stop(t + i * 0.09 + 0.2);
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  // Gancho del bucle principal del núcleo: de momento no hay nada que
  // actualizar por fotograma; el ambiente suena solo una vez arrancado.
  function update(dt) { return true; }

  api.beep = beep;
  api.twoTone = twoTone;
  api.click = click;
  api.step = step;
  api.cash = cash;
  api.siren = siren;
  api.rankUp = rankUp;
  api.update = update;
  api.ambient = ambient;
  api.stopAmbient = stopAmbient;
  api.toggle = toggle;
  api.ensureCtx = ensureCtx;

  function install(g) { if (!g.audio) g.audio = api; }
  if (typeof window !== 'undefined') {
    window.G = window.G || {};
    install(window.G);
    window.__G_MODULES__ = window.__G_MODULES__ || [];
    window.__G_MODULES__.push(install);
  }
})();
