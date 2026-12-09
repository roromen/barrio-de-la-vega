// player.js — Movimiento, colisiones y dibujo del jugador.
// El jugador es un muñeco low-poly dibujado con canvas, sin imágenes externas.
(function () {
  var G = window.G = window.G || {};

  var WALK_SPEED = 130;
  var RUN_SPEED = 240;
  var HALF_W = 13;
  var HALF_H = 16;

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  G.updatePlayer = function (dt) {
    if (!G.player || !G.input) return;
    var p = G.player;
    var mv = G.input.move || { x: 0, y: 0 };
    var len = Math.sqrt(mv.x * mv.x + mv.y * mv.y);
    var moving = len > 0.12;
    p.walking = moving;
    p.running = moving && !!G.input.run;

    if (!moving) return;

    var nx = mv.x, ny = mv.y;
    if (len > 1) { nx = mv.x / len; ny = mv.y / len; }
    if (nx !== 0) p.dir = nx > 0 ? 1 : -1;

    var speed = p.running ? RUN_SPEED : WALK_SPEED;
    // Si lleva vehículo, el vehículo manda en la velocidad (módulo vehicles).
    if (G.currentVehicle && G.vehicles && typeof G.vehicles.speedFor === 'function') {
      speed = G.vehicles.speedFor(G.currentVehicle, p.running);
    }

    var dx = nx * speed * dt;
    var dy = ny * speed * dt;

    // Movimiento por ejes para deslizarse por las paredes de los sólidos.
    var newX = clamp(p.x + dx, HALF_W, G.map.w - HALF_W);
    if (!G.hitsSolid || !G.hitsSolid(newX - HALF_W, p.y - HALF_H, HALF_W * 2, HALF_H * 2)) {
      p.x = newX;
    }
    var newY = clamp(p.y + dy, HALF_H, G.map.h - HALF_H);
    if (!G.hitsSolid || !G.hitsSolid(p.x - HALF_W, newY - HALF_H, HALF_W * 2, HALF_H * 2)) {
      p.y = newY;
    }

    // Animación de caminar: balanceo.
    p.bob = (p.bob || 0) + dt * (p.running ? 14 : 9);
    p.step = Math.sin(p.bob || 0);
  };

  // Dibuja un muñeco low-poly: cabeza, cuerpo, piernas y brazos.
  // Ropa distinta según el rango: cambia el color de la chaqueta.
  G.drawPlayer = function (ctx) {
    if (!G.player) return;
    var p = G.player;
    var x = p.x, y = p.y;
    var bobY = p.walking ? Math.abs(Math.sin(p.bob || 0)) * -3 : 0;
    var step = p.walking ? (p.step || 0) : 0;
    var jacket = ['#7a5d8a', '#8a6a3d', '#4d7a5d', '#8a4d4d', '#3d3d5d'][Math.min(G.state ? G.state.rank : 0, 4)];
    var pants = '#3a3a4a';
    var skin = '#d9a07a';

    // Si va en vehículo, dibuja el vehículo (o un rect con ruedas) y al jugador encima.
    if (G.currentVehicle) {
      if (G.vehicles && typeof G.vehicles.draw === 'function') {
        G.vehicles.draw(ctx, G.currentVehicle, x, y, p.dir);
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(x - 26, y + 2, 52, 18);
        ctx.fillStyle = '#5d6a7a';
        ctx.fillRect(x - 26, y - 6, 52, 18);
        ctx.fillStyle = '#1a1626';
        ctx.beginPath(); ctx.arc(x - 16, y + 12, 7, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 16, y + 12, 7, 0, Math.PI * 2); ctx.fill();
      }
    }

    var top = y + bobY;
    // Piernas (separadas al caminar)
    ctx.fillStyle = pants;
    var legSwing = step * 7;
    ctx.fillRect(x - 8 + legSwing * 0.4, top + 2, 7, 14);
    ctx.fillRect(x + 1 - legSwing * 0.4, top + 2, 7, 14);
    // Brazos
    ctx.fillStyle = jacket;
    ctx.fillRect(x - 14 + step * 2, top - 12, 6, 14);
    ctx.fillRect(x + 8 - step * 2, top - 12, 6, 14);
    // Cuerpo / chaqueta
    ctx.fillStyle = jacket;
    ctx.fillRect(x - 10, top - 14, 20, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x - 10, top - 14, 20, 4);
    // Cabeza
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(x, top - 22, 9, 0, Math.PI * 2); ctx.fill();
    // Gorra
    ctx.fillStyle = '#2d2d3a';
    ctx.beginPath(); ctx.arc(x, top - 24, 9, Math.PI, 0); ctx.fill();
    ctx.fillRect(x + (p.dir > 0 ? 2 : -12), top - 26, 10, 4);
    // Sombra
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(x, y + 18, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
  };

  // Dibuja NPCs genéricos si algún módulo los registra en G.npcs.
  G.drawNPCs = function (ctx) {
    if (!G.npcs || !G.npcs.length) return;
    for (var i = 0; i < G.npcs.length; i++) {
      var n = G.npcs[i];
      if (typeof n.draw === 'function') { n.draw(ctx); continue; }
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(n.x, n.y + 16, 11, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = n.color || '#8a7a5d';
      ctx.fillRect(n.x - 9, n.y - 12, 18, 16);
      ctx.fillStyle = '#d9a07a';
      ctx.beginPath(); ctx.arc(n.x, n.y - 20, 8, 0, Math.PI * 2); ctx.fill();
    }
  };
})();
