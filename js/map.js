// map.js — Mapa del barrio: zonas, sólidos, dibujo low-poly y consultas.
// Coordenadas en píxeles del mundo (1800 x 1300). Ficción, sin química real.
(function () {
  var G = window.G = window.G || {};

  G.map = G.map || { w: 1800, h: 1300 };

  // Zonas del barrio. id, nombre, rectángulo y tipo de interacción.
  G.zones = [
    { id: 'casa',        name: 'Casa (patio de cultivo)', x: 80,   y: 950,  w: 320, h: 280, kind: 'home' },
    { id: 'laboratorio', name: 'Laboratorio (dentro de casa)', x: 140, y: 1010, w: 140, h: 110, kind: 'lab' },
    { id: 'plaza',       name: 'Plaza',                   x: 700,  y: 550,  w: 300, h: 220, kind: 'plaza' },
    { id: 'jardineria',  name: 'Tienda de jardinería',   x: 700,  y: 80,   w: 220, h: 140, kind: 'shop' },
    { id: 'ferreteria',  name: 'Ferretería',              x: 960,  y: 80,   w: 220, h: 140, kind: 'shop' },
    { id: 'supermercado',name: 'Supermercado',            x: 1220, y: 80,   w: 220, h: 140, kind: 'shop' },
    { id: 'callejon',    name: 'Callejón del proveedor',  x: 1550, y: 550,  w: 180, h: 200, kind: 'supplier' },
    { id: 'parque',      name: 'Parque',                  x: 80,   y: 450,  w: 260, h: 280, kind: 'park' },
    { id: 'comisaria',   name: 'Comisaría',               x: 1400, y: 950,  w: 300, h: 220, kind: 'police' },
    { id: 'concesionario', name: 'Concesionario',         x: 700,  y: 1050, w: 300, h: 160, kind: 'dealer' },
    { id: 'gasolinera',  name: 'Gasolinera',              x: 1150, y: 1050, w: 180, h: 120, kind: 'gas' }
  ];

  // Rectángulos sólidos: no se pueden atravesar (edificios y fuente).
  // El patio de la casa y el laboratorio son transitables por dentro.
  G.solids = [
    { x: 80,  y: 950,  w: 180, h: 130 },   // parte construida de la casa
    { x: 700, y: 80,   w: 220, h: 140 },   // jardinería
    { x: 960, y: 80,   w: 220, h: 140 },   // ferretería
    { x: 1220,y: 80,   w: 220, h: 140 },   // supermercado
    { x: 1400,y: 950,  w: 300, h: 220 },   // comisaría
    { x: 700, y: 1050, w: 300, h: 160 },   // concesionario
    { x: 1150,y: 1050, w: 180, h: 120 },   // gasolinera (edificio)
    { x: 830, y: 620,  w: 40,  h: 40 },    // fuente de la plaza
    { x: 1560,y: 560,  w: 60,  h: 90 },    // contenedores / muro del callejón
    { x: 100, y: 470,  w: 60,  h: 60 }     // quiosco del parque
  ];

  // Farolas (para el dibujo y el overlay nocturno).
  G.lamps = [
    { x: 420, y: 300 }, { x: 900, y: 300 }, { x: 1350, y: 300 },
    { x: 420, y: 800 }, { x: 1350, y: 800 }, { x: 900, y: 900 },
    { x: 200, y: 900 }, { x: 1650, y: 900 }, { x: 900, y: 1200 }
  ];

  // Coches aparcados decorativos.
  G.parkedCars = [
    { x: 500, y: 330, c: '#7a6a8a' }, { x: 620, y: 330, c: '#5d7a6a' },
    { x: 1100, y: 330, c: '#8a6a5d' }, { x: 1500, y: 330, c: '#4a5a7a' },
    { x: 500, y: 870, c: '#6a5a4a' }, { x: 1500, y: 870, c: '#7a7a6a' }
  ];

  // Árboles decorativos.
  G.trees = [
    { x: 140, y: 520 }, { x: 280, y: 680 }, { x: 180, y: 720 },
    { x: 760, y: 580 }, { x: 950, y: 740 }, { x: 1080, y: 1020 },
    { x: 1380, y: 520 }, { x: 1620, y: 300 }, { x: 420, y: 1080 }
  ];

  function zoneCenter(z) { return { x: z.x + z.w / 2, y: z.y + z.h / 2 }; }

  G.zoneAt = function (x, y) {
    for (var i = 0; i < G.zones.length; i++) {
      var z = G.zones[i];
      if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z;
    }
    return null;
  };

  G.nearestZone = function (x, y) {
    var best = null, bestD = Infinity;
    for (var i = 0; i < G.zones.length; i++) {
      var z = G.zones[i];
      var c = zoneCenter(z);
      var dx = c.x - x, dy = c.y - y;
      var d = Math.sqrt(dx * dx + dy * dy);
      // Distancia al borde del rectángulo (0 si está dentro).
      var ex = Math.max(z.x - x, 0, x - (z.x + z.w));
      var ey = Math.max(z.y - y, 0, y - (z.y + z.h));
      var edge = Math.sqrt(ex * ex + ey * ey);
      if (edge < bestD) { bestD = edge; best = z; }
    }
    return best ? { zone: best, dist: bestD } : null;
  };

  // ¿El rectángulo (x,y,w,h) choca con algún sólido?
  G.hitsSolid = function (x, y, w, h) {
    for (var i = 0; i < G.solids.length; i++) {
      var s = G.solids[i];
      if (x < s.x + s.w && x + w > s.x && y < s.y + s.h && y + h > s.y) return s;
    }
    return null;
  };

  function building(ctx, x, y, w, h, wall, roof) {
    // Sombra
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x + 8, y + 10, w, h);
    // Paredes
    ctx.fillStyle = wall;
    ctx.fillRect(x, y, w, h);
    // Tejado
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.lineTo(x + w / 2, y - 26);
    ctx.lineTo(x + w + 6, y);
    ctx.closePath();
    ctx.fill();
    // Ventanas
    ctx.fillStyle = '#f2d98a';
    var n = Math.max(1, Math.floor(w / 70));
    for (var i = 0; i < n; i++) {
      ctx.fillRect(x + 16 + i * 70, y + 18, 30, 26);
    }
    // Puerta
    ctx.fillStyle = '#3a2f45';
    ctx.fillRect(x + w / 2 - 14, y + h - 42, 28, 42);
  }

  function tree(ctx, x, y) {
    ctx.fillStyle = '#5a3a28';
    ctx.fillRect(x - 3, y, 6, 14);
    ctx.fillStyle = '#4a7a4a';
    ctx.beginPath(); ctx.arc(x, y - 8, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5d8a4d';
    ctx.beginPath(); ctx.arc(x - 7, y - 2, 10, 0, Math.PI * 2); ctx.fill();
  }

  function parkedCar(ctx, c) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(c.x + 4, c.y + 5, 52, 24);
    ctx.fillStyle = c.c;
    ctx.fillRect(c.x, c.y, 52, 24);
    ctx.fillStyle = '#cfe8f2';
    ctx.fillRect(c.x + 10, c.y + 4, 18, 16);
    ctx.fillStyle = '#1a1626';
    ctx.beginPath(); ctx.arc(c.x + 12, c.y + 24, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(c.x + 40, c.y + 24, 6, 0, Math.PI * 2); ctx.fill();
  }

  G.drawMap = function (ctx) {
    var W = G.map.w, H = G.map.h;
    // Suelo base (hierba / tierra apagada)
    ctx.fillStyle = '#7a8a5d';
    ctx.fillRect(0, 0, W, H);

    // Calles horizontales y verticales
    ctx.fillStyle = '#4a4a55';
    ctx.fillRect(0, 280, W, 90);    // calle norte
    ctx.fillRect(0, 800, W, 90);    // calle sur
    ctx.fillRect(420, 0, 90, H);    // avenida oeste
    ctx.fillRect(1330, 0, 90, H);   // avenida este
    // Aceras
    ctx.fillStyle = '#8a8a85';
    ctx.fillRect(0, 270, W, 10); ctx.fillRect(0, 370, W, 10);
    ctx.fillRect(0, 790, W, 10); ctx.fillRect(0, 890, W, 10);
    ctx.fillRect(410, 0, 10, H); ctx.fillRect(510, 0, 10, H);
    ctx.fillRect(1320, 0, 10, H); ctx.fillRect(1420, 0, 10, H);
    // Líneas discontinuas de la calle
    ctx.fillStyle = '#e8d98a';
    for (var x = 20; x < W; x += 80) {
      ctx.fillRect(x, 322, 40, 5);
      ctx.fillRect(x, 842, 40, 5);
    }
    for (var y = 20; y < H; y += 80) {
      ctx.fillRect(462, y, 5, 40);
      ctx.fillRect(1372, y, 5, 40);
    }

    // Parque oeste
    ctx.fillStyle = '#5d8a4d';
    ctx.fillRect(80, 450, 260, 280);
    ctx.fillStyle = '#c9b98a';
    ctx.fillRect(180, 450, 30, 280); // sendero
    ctx.fillRect(80, 580, 260, 24);

    // Plaza centro
    ctx.fillStyle = '#b8a88a';
    ctx.fillRect(700, 550, 300, 220);
    ctx.fillStyle = '#8a7a5d';
    ctx.fillRect(700, 550, 300, 10); ctx.fillRect(700, 760, 300, 10);
    // Fuente
    ctx.fillStyle = '#5a7a8a';
    ctx.beginPath(); ctx.arc(850, 640, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cfe8f2';
    ctx.beginPath(); ctx.arc(850, 640, 14, 0, Math.PI * 2); ctx.fill();

    // Patio de la casa (cultivo)
    ctx.fillStyle = '#6a5a3d';
    ctx.fillRect(260, 950, 140, 280);
    ctx.strokeStyle = '#4a3d28'; ctx.lineWidth = 2;
    for (var r = 0; r < 4; r++) {
      ctx.beginPath(); ctx.moveTo(270, 970 + r * 60); ctx.lineTo(390, 970 + r * 60); ctx.stroke();
    }

    // Edificios
    building(ctx, 80, 950, 180, 130, '#c9a88a', '#8a5a4a');   // casa
    building(ctx, 700, 80, 220, 140, '#a8b8a0', '#5d6a4d');   // jardinería
    building(ctx, 960, 80, 220, 140, '#b8a88a', '#6a5a4a');   // ferretería
    building(ctx, 1220, 80, 220, 140, '#a0b0c0', '#4d5d6a');  // supermercado
    building(ctx, 1400, 950, 300, 220, '#8a94a8', '#3d4a5d'); // comisaría
    building(ctx, 700, 1050, 300, 160, '#c0b090', '#5d4d3d'); // concesionario
    building(ctx, 1150, 1050, 180, 120, '#b0a0a0', '#6a4d4d');// gasolinera

    // Callejón este: muro y contenedores
    ctx.fillStyle = '#6a6a72';
    ctx.fillRect(1550, 550, 180, 200);
    ctx.fillStyle = '#4d7a4d'; ctx.fillRect(1560, 560, 60, 40);
    ctx.fillStyle = '#7a4d4d'; ctx.fillRect(1630, 560, 60, 40);
    ctx.fillStyle = '#4d5d7a'; ctx.fillRect(1560, 610, 60, 40);

    // Grafitis (rectángulos de color, sin texto real)
    ctx.fillStyle = '#c95d7a'; ctx.fillRect(520, 300, 60, 18);
    ctx.fillStyle = '#5dc98a'; ctx.fillRect(1420, 420, 70, 16);
    ctx.fillStyle = '#e8a54d'; ctx.fillRect(1080, 800, 56, 16);
    ctx.fillStyle = '#7a5dc9'; ctx.fillRect(300, 900, 50, 14);

    // Árboles
    for (var t = 0; t < G.trees.length; t++) tree(ctx, G.trees[t].x, G.trees[t].y);

    // Coches aparcados
    for (var p = 0; p < G.parkedCars.length; p++) parkedCar(ctx, G.parkedCars[p]);

    // Farolas
    for (var l = 0; l < G.lamps.length; l++) {
      var lamp = G.lamps[l];
      ctx.fillStyle = '#3a3a42';
      ctx.fillRect(lamp.x - 2, lamp.y - 26, 4, 26);
      ctx.fillStyle = '#f2d98a';
      ctx.beginPath(); ctx.arc(lamp.x, lamp.y - 28, 6, 0, Math.PI * 2); ctx.fill();
    }

    // Etiquetas de zona (solo texto de juego, sin imágenes)
    ctx.fillStyle = 'rgba(26,22,38,0.75)';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    var labels = [
      { x: 240, y: 1245, t: 'Casa' }, { x: 850, y: 660, t: 'Plaza' },
      { x: 810, y: 70, t: 'Jardinería' }, { x: 1070, y: 70, t: 'Ferretería' },
      { x: 1330, y: 70, t: 'Supermercado' }, { x: 1640, y: 760, t: 'Callejón' },
      { x: 210, y: 440, t: 'Parque' }, { x: 1550, y: 1180, t: 'Comisaría' },
      { x: 850, y: 1225, t: 'Concesionario' }, { x: 1240, y: 1180, t: 'Gasolinera' }
    ];
    for (var i2 = 0; i2 < labels.length; i2++) {
      ctx.fillText(labels[i2].t, labels[i2].x, labels[i2].y);
    }
    ctx.textAlign = 'left';
  };
})();
