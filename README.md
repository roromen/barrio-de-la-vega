# Barrio de la Vega

Juego PWA de gestión y barrio, en horizontal, para móvil. Es **ficción**: no hay química real, solo mecánicas abstractas de cultivo, procesado, venta y gestión del barrio.

Empiezas como **Mangante** con 500 €, en tu casa del suroeste del barrio. Sube de rango (Camello → Repartidor → Distribuidor → Capo) ganando XP, gestiona el calor policial y haz crecer tu negocio.

## Cómo jugar

1. **Muévete por el barrio** (1800 × 1300 px): casa y patio al suroeste, plaza en el centro, tiendas al norte, callejón al este, parque al oeste, comisaría al sureste, concesionario y gasolinera al sur.
2. **Interactuar**: acércate a un lugar (a menos de 90 px) y pulsa **Interactuar** o la tecla **E**.
   - Casa: patio de cultivo y laboratorio.
   - Tiendas del norte: jardinería, ferretería y supermercado (material).
   - Callejón: proveedor.
   - Plaza: clientes.
   - Concesionario: vehículos. Gasolinera: repostar.
3. **Teléfono** (botón 📱): mensajes, contactos y pedidos.
4. **Vehículo** (botón 🚗): sube/baja de tu vehículo si tienes uno.
5. **Calor**: vigila el indicador del HUD. Con mucho calor, aléjate de la comisaría y baja el ritmo.
6. **Tiempo**: 1 día de juego dura 10 minutos reales. Hay ciclo día/noche: al anochecer se encienden las farolas.
7. **Guardado**: la partida se guarda sola cada 30 segundos en el navegador (`localStorage`, clave `barrio-vega-save`). También puedes exportarla/importarla como JSON desde el módulo de guardado (`G.save.export()` / `G.save.import(json)`).

## Controles

| Acción | Táctil | Teclado / ratón |
|---|---|---|
| Mover | Toca y arrastra en la **mitad izquierda** (joystick flotante donde toques) | WASD o flechas |
| Correr | Doble toque rápido en la mitad izquierda y mantener | Mayús (Shift) |
| Mover cámara | Arrastra en la **mitad derecha** (se recentra al soltar) | Arrastra con el ratón en la mitad derecha |
| Interactuar | Botón **Interactuar** | E o Enter |
| Teléfono / Vehículo | Botones inferiores derechos | — |
| Cerrar menús | Botón ✕ | Esc |
| Pantalla completa | Botón ⛶ arriba a la derecha | — |

Los botones tienen un mínimo de 48 px para poder pulsarlos bien con el dedo. El juego se juega en **horizontal**: si el móvil está en vertical aparece un aviso para girarlo.

## Instalar como PWA

El juego es una PWA sin imágenes externas: todo son canvas y CSS.

1. Sirve la carpeta con un servidor local, por ejemplo:
   ```bash
   cd barrio-de-la-vega
   python3 -m http.server 8000
   ```
   y abre `http://localhost:8000/`.
2. En **Android / Chrome**: menú ⋮ → **Instalar app** o **Añadir a pantalla de inicio**.
3. En **iPhone / Safari**: Compartir → **Añadir a pantalla de inicio**.
4. Se abre a pantalla completa (`display: standalone`) y en horizontal (`orientation: landscape`). El service worker (`sw.js`) guarda la app en caché para jugar sin conexión tras la primera visita.

> El service worker solo funciona con `http://localhost` o con HTTPS, no con `file://`. Sirve siempre la carpeta con un servidor.

## Subirlo a GitHub Pages

1. Crea un repositorio en GitHub, por ejemplo `barrio-de-la-vega`, y sube el contenido de esta carpeta a la rama principal:
   ```bash
   git init
   git add .
   git commit -m "Barrio de la Vega: núcleo PWA"
   git branch -M main
   git remote add origin https://github.com/TU-USUARIO/barrio-de-la-vega.git
   git push -u origin main
   ```
2. En GitHub, ve a **Settings → Pages**.
3. En **Build and deployment → Source**, elige **Deploy from a branch**.
4. Elige la rama `main` y la carpeta `/ (root)`. (También vale publicar desde la rama `gh-pages` si prefieres mantener el código y la web separados: crea la rama `gh-pages` con estos mismos archivos y elígela en Pages.)
5. Guarda. En un minuto la web estará en `https://TU-USUARIO.github.io/barrio-de-la-vega/`.
6. Abre esa URL desde el móvil y usa **Añadir a pantalla de inicio** para instalarla como app.

## Estructura

```
index.html            Pantalla, HUD, minimapa, botones y overlays
manifest.webmanifest  Datos PWA (nombre, standalone, landscape, iconos SVG data:)
sw.js                 Service worker cache-first
css/style.css         Estilos (paleta apagada / atardecer)
js/save.js            Guardado local + export/import JSON
js/audio.js           Sonido (módulo)
js/map.js             Zonas, sólidos y dibujo del mapa
js/player.js          Movimiento, colisiones y dibujo del jugador
js/crops.js           Cultivo (módulo)
js/processing.js      Secado / manicurado (módulo)
js/mixing.js          Mezclas (módulo)
js/clients.js         Clientes (módulo)
js/dealer.js          Camello / repartidor (módulo)
js/vehicles.js        Vehículos (módulo)
js/police.js          Policía y calor (módulo)
js/economy.js         Tiendas y proveedor (módulo)
js/phone.js           Teléfono (módulo)
js/main.js            Estado global, bucle, HUD, entrada y dibujo
```

El núcleo (`save.js`, `map.js`, `player.js`, `main.js`) funciona aunque los demás módulos aún no estén: `main.js` comprueba su existencia antes de llamarlos.
