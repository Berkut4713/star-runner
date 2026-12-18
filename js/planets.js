// Процедурные планеты для параллаксного фона.
// Отдельный модуль: здесь самая «тяжёлая» графика, чтобы ui.js оставался читаемым.
// Все методы подмешиваются в объект Art (загружается после js/ui.js).

Object.assign(Art, {
  // Планеты: плотные тела с деталями поверхности и явной тёмной стороной.
  // Атмосфера рисуется только у освещённой кромки: свечение по всему кругу
  // превращало планету в мыльный пузырь.
  _createPlanets(scene) {
    this._makeGasGiant(scene, 'planet-0');
    this._makeRingedPlanet(scene, 'planet-1');
    this._makeRockyMoon(scene, 'planet-2');
  },

  // Зернистость поверхности: множество мелких полупрозрачных точек.
  // Даёт «пыльную» фактуру вместо плоской заливки.
  _speckle(ctx, cx, cy, radius, count, colors) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * radius;
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      const r = Math.random() * 1.6 + 0.4;
      ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  // Газовая планета: турбулентные полосы, вихрь и тонкая атмосферная кромка
  _makeGasGiant(scene, key) {
    const radius = 130;
    const pad = 10;
    const size = radius * 2 + pad * 2;
    const c = size / 2;
    const S = CFG.art.planetScale;
    const { tex, ctx } = this._canvasTexture(scene, key, size * S, size * S);
    ctx.scale(S, S);

    const lightX = c - radius * 0.42;
    const lightY = c - radius * 0.45;

    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.clip();

    // Основа: тёплый градиент от освещённой стороны
    const base = ctx.createRadialGradient(lightX, lightY, radius * 0.05, c, c, radius * 1.45);
    base.addColorStop(0, '#f0d0a4');
    base.addColorStop(0.45, '#cf9a6c');
    base.addColorStop(0.8, '#8a6244');
    base.addColorStop(1, '#4c3626');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    // Волнистые полосы: края гуляют по синусоиде, как настоящая турбулентность
    const bands = [
      { y: 0.08, h: 0.05, col: 'rgba(122,64,40,0.50)', amp: 5, ph: 0.0 },
      { y: 0.16, h: 0.035, col: 'rgba(245,222,190,0.38)', amp: 4, ph: 1.1 },
      { y: 0.25, h: 0.06, col: 'rgba(150,78,48,0.52)', amp: 6, ph: 2.2 },
      { y: 0.35, h: 0.04, col: 'rgba(250,230,200,0.34)', amp: 5, ph: 0.6 },
      { y: 0.44, h: 0.055, col: 'rgba(134,70,44,0.55)', amp: 7, ph: 3.1 },
      { y: 0.53, h: 0.035, col: 'rgba(244,216,182,0.30)', amp: 4, ph: 1.7 },
      { y: 0.60, h: 0.05, col: 'rgba(160,84,52,0.50)', amp: 6, ph: 2.8 },
      { y: 0.70, h: 0.04, col: 'rgba(238,208,176,0.30)', amp: 5, ph: 0.3 },
      { y: 0.78, h: 0.05, col: 'rgba(140,74,46,0.48)', amp: 6, ph: 1.9 },
      { y: 0.88, h: 0.04, col: 'rgba(246,222,192,0.28)', amp: 4, ph: 2.5 }
    ];

    bands.forEach((b) => {
      const y0 = c - radius + radius * 2 * b.y;
      const hh = radius * 2 * b.h;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 4) {
        const wave = Math.sin(x * 0.035 + b.ph) * b.amp + Math.sin(x * 0.012 + b.ph * 2) * b.amp * 0.7;
        ctx.lineTo(x, y0 + wave);
      }
      for (let x = size; x >= 0; x -= 4) {
        const wave = Math.sin(x * 0.031 + b.ph + 0.8) * b.amp + Math.sin(x * 0.015 + b.ph * 2) * b.amp * 0.6;
        ctx.lineTo(x, y0 + hh + wave);
      }
      ctx.closePath();
      ctx.fillStyle = b.col;
      ctx.fill();
    });

    // Мелкая турбулентность: короткие штрихи вдоль полос
    for (let i = 0; i < 260; i++) {
      const bx = Math.random() * size;
      const by = c - radius * 0.92 + Math.random() * radius * 1.84;
      const len = 8 + Math.random() * 34;
      const light = Math.random() > 0.5;
      ctx.strokeStyle = light ? 'rgba(255,238,210,0.12)' : 'rgba(92,52,34,0.14)';
      ctx.lineWidth = 1 + Math.random();
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + len, by + (Math.random() - 0.5) * 2);
      ctx.stroke();
    }

    // Большой вихрь: тёмное овальное пятно с закрученными краями
    const sx = c + radius * 0.16;
    const sy = c - radius * 0.02;
    const storm = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius * 0.17);
    storm.addColorStop(0, 'rgba(170,56,40,0.55)');
    storm.addColorStop(0.6, 'rgba(200,92,58,0.38)');
    storm.addColorStop(1, 'rgba(200,120,80,0)');
    ctx.fillStyle = storm;
    ctx.beginPath();
    ctx.ellipse(sx, sy, radius * 0.18, radius * 0.12, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,180,0.22)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(
        sx,
        sy,
        radius * (0.06 + i * 0.04),
        radius * (0.04 + i * 0.026),
        0.12,
        0.3,
        Math.PI * 1.5
      );
      ctx.stroke();
    }

    // Терминатор и тень
    const shade = ctx.createRadialGradient(lightX, lightY, radius * 0.25, lightX, lightY, radius * 1.55);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(0.45, 'rgba(0,0,0,0.12)');
    shade.addColorStop(0.75, 'rgba(0,0,0,0.55)');
    shade.addColorStop(1, 'rgba(0,0,0,0.92)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, size, size);

    // Пыльная фактура поверхности
    this._speckle(ctx, c, c, radius * 0.95, 320, [
      'rgba(255,240,215,0.10)',
      'rgba(110,64,42,0.12)',
      'rgba(240,200,165,0.10)'
    ]);

    ctx.restore();

    // Атмосферная кромка только на освещённой стороне
    ctx.beginPath();
    ctx.arc(c, c, radius + 0.6, Math.PI * 0.95, Math.PI * 1.95);
    ctx.strokeStyle = 'rgba(255,214,170,0.38)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c, c, radius + 0.6, Math.PI * 1.95, Math.PI * 0.95);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.stroke();

    tex.refresh();
  },

  // Кольцевая планета: полосы, кольца с делением Кассини и тенью планеты
  _makeRingedPlanet(scene, key) {
    const radius = 75;
    const pad = 10;
    const ringOuter = radius * 2.45;
    const size = Math.round(ringOuter * 2 + pad * 2);
    const c = size / 2;
    const S = CFG.art.planetScale;
    const { tex, ctx } = this._canvasTexture(scene, key, size * S, size * S);
    ctx.scale(S, S);

    const lightX = c - radius * 0.42;
    const lightY = c - radius * 0.45;
    const tilt = -0.26;
    const squash = 0.19;

    // Кольца: набор тонких эллипсов с провалом Кассини
    const drawRings = (alphaMul, clipTop) => {
      ctx.save();
      ctx.beginPath();
      if (clipTop) ctx.rect(0, 0, size, c);
      else ctx.rect(0, c, size, size);
      ctx.clip();

      // Колец немного, но они контрастные — на экране не превращаются в туман
      for (let i = 0; i < 20; i++) {
        const t = i / 19;
        // Деление Кассини: тёмная зона ближе к внешнему краю
        const gap = t > 0.56 && t < 0.67;
        if (gap) continue;
        const rr = ringOuter * (0.58 + t * 0.42);
        const a = (0.1 + (1 - Math.abs(t - 0.25)) * 0.32) * alphaMul;
        ctx.strokeStyle = 'rgba(232,220,192,' + a.toFixed(3) + ')';
        ctx.lineWidth = Math.max(1.5, ringOuter * 0.032);
        ctx.beginPath();
        ctx.ellipse(c, c, rr, rr * squash, tilt, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    };

    // 1. Кольца за планетой
    drawRings(0.75, true);

    // 2. Тело планеты
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.clip();

    const base = ctx.createRadialGradient(lightX, lightY, radius * 0.1, c, c, radius * 1.4);
    base.addColorStop(0, '#f4e6c2');
    base.addColorStop(0.5, '#d9c294');
    base.addColorStop(0.85, '#9c845c');
    base.addColorStop(1, '#5c4a32');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    // Мягкие полосы
    for (let i = 0; i < 9; i++) {
      const by = c - radius * 0.8 + radius * 1.6 * (i / 8);
      const hh = radius * (0.025 + (i % 3) * 0.016);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(132,106,72,0.3)' : 'rgba(252,240,212,0.26)';
      ctx.beginPath();
      ctx.ellipse(c, by, radius * 0.96, hh, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Тень колец на планете: тёмная полоса поперёк диска
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(tilt);
    ctx.fillStyle = 'rgba(26,20,12,0.16)';
    ctx.beginPath();
    ctx.ellipse(0, -radius * 0.36, radius * 1.05, radius * 0.032, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Терминатор
    const shade = ctx.createRadialGradient(lightX, lightY, radius * 0.3, lightX, lightY, radius * 1.5);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(0.5, 'rgba(0,0,0,0.1)');
    shade.addColorStop(0.8, 'rgba(0,0,0,0.5)');
    shade.addColorStop(1, 'rgba(0,0,0,0.9)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, size, size);

    this._speckle(ctx, c, c, radius * 0.95, 160, [
      'rgba(255,246,220,0.10)',
      'rgba(120,96,64,0.10)'
    ]);
    ctx.restore();

    // 3. Кольца перед планетой
    drawRings(1, false);

    // Контур планеты и освещённая кромка
    ctx.beginPath();
    ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(96,78,50,0.7)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c, c, radius + 0.5, Math.PI * 0.95, Math.PI * 1.9);
    ctx.strokeStyle = 'rgba(255,242,205,0.4)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    tex.refresh();
  },

  // Каменистая луна: тёмные моря, кратеры с валами и подсветкой
  _makeRockyMoon(scene, key) {
    const radius = 100;
    const pad = 10;
    const size = radius * 2 + pad * 2;
    const c = size / 2;
    const S = CFG.art.planetScale;
    const { tex, ctx } = this._canvasTexture(scene, key, size * S, size * S);
    ctx.scale(S, S);

    const lightX = c - radius * 0.42;
    const lightY = c - radius * 0.45;

    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.clip();

    const base = ctx.createRadialGradient(lightX, lightY, radius * 0.1, c, c, radius * 1.4);
    base.addColorStop(0, '#c4c6c2');
    base.addColorStop(0.5, '#9a9c98');
    base.addColorStop(0.85, '#66696a');
    base.addColorStop(1, '#3c4042');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    // Морские равнины с мягкими краями
    [
      { x: 0.46, y: 0.54, r: 0.34 },
      { x: 0.26, y: 0.36, r: 0.2 },
      { x: 0.66, y: 0.34, r: 0.16 }
    ].forEach((m) => {
      const mx = c + radius * (m.x - 0.5);
      const my = c + radius * (m.y - 0.5);
      const g = ctx.createRadialGradient(mx, my, 0, mx, my, radius * m.r);
      g.addColorStop(0, 'rgba(54,58,62,0.42)');
      g.addColorStop(1, 'rgba(54,58,62,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(mx, my, radius * m.r, radius * m.r * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Кратер: тёмное дно, светлый вал, внутренняя тень
    const crater = (px, py, r) => {
      const floor = ctx.createRadialGradient(px - r * 0.15, py - r * 0.15, 0, px, py, r);
      floor.addColorStop(0, 'rgba(52,55,58,0.75)');
      floor.addColorStop(0.75, 'rgba(62,66,70,0.55)');
      floor.addColorStop(1, 'rgba(70,74,78,0)');
      ctx.fillStyle = floor;
      ctx.beginPath();
      ctx.ellipse(px, py, r * 0.92, r * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      // Вал: светлый серп с освещённой стороны
      ctx.strokeStyle = 'rgba(210,214,214,0.45)';
      ctx.lineWidth = Math.max(1, r * 0.14);
      ctx.beginPath();
      ctx.ellipse(px, py, r * 0.9, r * 0.76, 0, Math.PI * 0.95, Math.PI * 1.95);
      ctx.stroke();
      // Внутренняя тень
      ctx.strokeStyle = 'rgba(30,32,34,0.5)';
      ctx.lineWidth = Math.max(1, r * 0.1);
      ctx.beginPath();
      ctx.ellipse(px + r * 0.08, py + r * 0.08, r * 0.72, r * 0.6, 0, 0, Math.PI * 2);
      ctx.stroke();
    };

    const craters = [
      { x: 0.50, y: 0.52, r: 0.2 },
      { x: 0.31, y: 0.33, r: 0.12 },
      { x: 0.69, y: 0.37, r: 0.1 },
      { x: 0.40, y: 0.65, r: 0.08 },
      { x: 0.58, y: 0.70, r: 0.06 },
      { x: 0.44, y: 0.34, r: 0.045 },
      { x: 0.73, y: 0.56, r: 0.05 },
      { x: 0.23, y: 0.54, r: 0.035 },
      { x: 0.77, y: 0.45, r: 0.04 },
      { x: 0.15, y: 0.31, r: 0.03 }
    ];
    craters.forEach((cr) => {
      crater(c + radius * (cr.x - 0.5), c + radius * (cr.y - 0.5), radius * cr.r);
    });

    // Мелкие кратеры и пыль
    this._speckle(ctx, c, c, radius * 0.92, 260, [
      'rgba(60,64,68,0.22)',
      'rgba(212,214,212,0.14)'
    ]);

    // Терминатор
    const shade = ctx.createRadialGradient(lightX, lightY, radius * 0.25, lightX, lightY, radius * 1.5);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(0.5, 'rgba(0,0,0,0.1)');
    shade.addColorStop(0.78, 'rgba(0,0,0,0.45)');
    shade.addColorStop(1, 'rgba(0,0,0,0.88)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, size, size);

    ctx.restore();

    ctx.beginPath();
    ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(60,64,68,0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c, c, radius + 0.5, Math.PI * 0.95, Math.PI * 1.9);
    ctx.strokeStyle = 'rgba(214,220,220,0.35)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    tex.refresh();
  }
});
