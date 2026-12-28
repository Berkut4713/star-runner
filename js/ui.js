// Генерация текстур "на лету" (прототипная графика без картинок)
// и вспомогательные функции интерфейса.
//
// Стиль: военный индустриал «Колониальной морской пехоты» (Aliens, 1986).
// Оливково-серый металл, янтарные огни и терминал, кислотная биология
// ксеноморфов. Все текстуры рисуются кодом при запуске — внешних картинок нет.

const Art = {
  // Создаёт все текстуры, если они ещё не созданы
  createTextures(scene) {
    if (scene.textures.exists('ship')) return;

    this._createShip(scene);
    this._createFlame(scene);
    this._createDrone(scene);
    this._createDroneJaw(scene);
    this._createPolyp(scene);
    this._createBosses(scene);
    this._createAlienParts(scene);
    this._createBullets(scene);
    this._createPickups(scene);
    this._createMisc(scene);
    this._createEnemyShield(scene);

    // Мягкое свечение (используется для подсветки корабля и врагов)
    this._createGlow(scene);

    // Три слоя звёзд для параллакса
    this._createStars(scene, 'stars-far', 62, 1.0, 0.55);
    this._createStars(scene, 'stars-mid', 34, 1.6, 0.8);
    this._createStars(scene, 'stars-near', 14, 2.4, 1.0);

    // Обломки и астероиды — ближний слой параллакса
    this._createDebris(scene);

    // Canvas-планеты — запасной вариант. Если доступны шейдерные (WebGL),
    // текстуры создадим лениво при откате качества: экономия памяти и времени.
    const shaderPlanets = typeof shaderPlanetsAvailable === 'function' && shaderPlanetsAvailable(scene);
    if (!shaderPlanets) this._createPlanets(scene);

    // Туманности холодного индустриального космоса
    this._createNebulae(scene);

    // Пост-эффекты экрана: скан-линии и виньетка
    this._createScreenFx(scene);

    // Объёмное затенение спрайтов врагов и боссов (свет сверху-слева)
    this._applyVolumeShading(scene);
  },

  // --- Корабль игрока: десантный истребитель колониальной пехоты, нос вправо ---
  // Рисуем на canvas: градиенты, заклёпки, потёртости и трафареты —
  // Graphics таких мягких переходов не даёт.
  _createShip(scene) {
    const W = CFG.art.shipWidth; // 92
    const H = CFG.art.shipHeight; // 54
    const cy = H / 2; // 27
    const PH = [0x7b866c, 0x4d5849, 0x2b332a]; // светлый / средний / тёмный металл
    const S = CFG.art.texScale;

    const { tex, ctx } = this._canvasTexture(scene, 'ship', W * S, H * S);
    ctx.scale(S, S);

    // Путь по точкам: общая функция для заливки и обводки
    const path = (pts) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };

    const metalGrad = (y0, y1) => {
      const gr = ctx.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, 'rgb(123,134,108)');
      gr.addColorStop(0.35, 'rgb(77,88,73)');
      gr.addColorStop(0.75, 'rgb(52,60,48)');
      gr.addColorStop(1, 'rgb(33,40,32)');
      return gr;
    };

    // 1. Хвостовое оперение (кили) — тёмный силуэт под крыльями
    const tailTop = [[24, cy - 11], [7, 3], [3, 7], [11, 14], [22, cy - 6]];
    const tailBottom = tailTop.map((p) => [p[0], H - p[1]]);
    ctx.fillStyle = 'rgb(46,54,44)';
    path(tailTop); ctx.fill();
    path(tailBottom); ctx.fill();

    // 2. Крылья: стреловидные, с жёлтой предупреждающей полосой на законцовке
    const wingTop = [[62, cy - 7], [31, 1], [12, 9], [30, cy - 14]];
    const wingBottom = wingTop.map((p) => [p[0], H - p[1]]);
    [wingTop, wingBottom].forEach((wing, idx) => {
      ctx.save();
      path(wing);
      ctx.clip();
      ctx.fillStyle = metalGrad(idx === 0 ? 0 : cy, idx === 0 ? cy : H);
      ctx.fillRect(0, 0, W, H);

      // Диагональные предупреждающие полосы на законцовке
      ctx.strokeStyle = 'rgba(224,168,48,0.55)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 5; i++) {
        const ox = 6 + i * 5;
        ctx.beginPath();
        ctx.moveTo(ox, idx === 0 ? 0 : H);
        ctx.lineTo(ox + 14, idx === 0 ? cy : cy);
        ctx.stroke();
      }

      // Грязь и потёртости у корня крыла
      ctx.fillStyle = 'rgba(20,24,18,0.22)';
      ctx.beginPath();
      ctx.ellipse(48, cy - 4 + idx * 8, 14, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Кромка крыла — светлый металл
      ctx.strokeStyle = 'rgba(170,184,152,0.55)';
      ctx.lineWidth = 1.2;
      path(wing);
      ctx.stroke();

      // Расшивка и клёпки на плоскости крыла
      ctx.strokeStyle = 'rgba(10,14,10,0.35)';
      ctx.lineWidth = 0.4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(24 + i * 8, idx === 0 ? cy - 12 : cy + 12);
        ctx.lineTo(40 + i * 8, idx === 0 ? cy - 4 : cy + 4);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(206,218,190,0.35)';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(28 + i * 5, idx === 0 ? cy - 11 + i * 0.9 : cy + 11 - i * 0.9, 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });

    // 3. Фюзеляж с объёмом
    const hull = [
      [W - 1, cy],
      [64, cy - 10],
      [34, cy - 15],
      [19, cy - 12],
      [13, cy - 6],
      [13, cy + 6],
      [19, cy + 12],
      [34, cy + 15],
      [64, cy + 10]
    ];
    ctx.fillStyle = metalGrad(cy - 15, cy + 15);
    path(hull);
    ctx.fill();

    // Верхняя светлая грань — заставляет корпус «блестеть»
    ctx.save();
    path(hull);
    ctx.clip();
    const topLight = ctx.createLinearGradient(0, cy - 15, 0, cy - 2);
    topLight.addColorStop(0, 'rgba(196,208,180,0.45)');
    topLight.addColorStop(1, 'rgba(196,208,180,0)');
    ctx.fillStyle = topLight;
    ctx.fillRect(0, 0, W, cy);
    // Тёмное брюхо
    const belly = ctx.createLinearGradient(0, cy + 2, 0, cy + 16);
    belly.addColorStop(0, 'rgba(0,0,0,0)');
    belly.addColorStop(1, 'rgba(8,12,8,0.55)');
    ctx.fillStyle = belly;
    ctx.fillRect(0, cy, W, H);
    ctx.restore();

    // Панельные швы и заклёпки (поперёк фюзеляжа)
    [38, 52, 66].forEach((x, i) => {
      ctx.strokeStyle = 'rgba(8,12,8,0.55)';
      ctx.lineWidth = 1;
      const halfH = i === 0 ? 12 : i === 1 ? 9 : 7;
      ctx.beginPath();
      ctx.moveTo(x, cy - halfH);
      ctx.lineTo(x, cy + halfH);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(180,194,160,0.18)';
      ctx.beginPath();
      ctx.moveTo(x + 1, cy - halfH);
      ctx.lineTo(x + 1, cy + halfH);
      ctx.stroke();
      // Заклёпки рядом со швом
      ctx.fillStyle = 'rgba(200,212,184,0.55)';
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.arc(x - 3, cy + k * 4, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Потёртости и грязные подтёки по низу корпуса
    ctx.fillStyle = 'rgba(16,20,14,0.30)';
    ctx.beginPath();
    ctx.ellipse(44, cy + 10, 16, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,30,22,0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) {
      const sx = 30 + i * 7;
      ctx.beginPath();
      ctx.moveTo(sx, cy + 6 + (i % 3));
      ctx.lineTo(sx + 4, cy + 10 + (i % 4));
      ctx.stroke();
    }

    // Мелкая расшивка: блоки оборудования на фюзеляже
    ctx.strokeStyle = 'rgba(10,14,10,0.65)';
    ctx.lineWidth = 0.5;
    const greebles = [
      [40, cy - 6.5, 6, 3],
      [48, cy - 6.5, 4, 2],
      [56, cy - 5.5, 7, 3],
      [36, cy + 3, 5, 3],
      [44, cy + 4, 8, 2],
      [54, cy + 3, 4, 3],
      [33, cy - 3.5, 3, 1.6],
      [43, cy + 0.5, 2.4, 1.4],
      [60, cy - 3, 3, 2]
    ];
    greebles.forEach((b) => {
      ctx.strokeRect(b[0], b[1], b[2], b[3]);
      ctx.fillStyle = 'rgba(186,202,168,0.13)';
      ctx.fillRect(b[0] + 0.3, b[1] + 0.3, b[2] - 0.6, b[3] / 2);
    });

    // Антенна на спине с янтарным огоньком
    ctx.strokeStyle = 'rgba(186,202,168,0.6)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(30, cy - 14);
    ctx.lineTo(23, cy - 20.5);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,176,0,0.9)';
    ctx.beginPath();
    ctx.arc(23, cy - 20.5, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Пилоны с ракетами под крыльями
    ctx.fillStyle = 'rgba(26,32,26,0.95)';
    ctx.fillRect(30, cy - 15.5, 9, 2.6);
    ctx.fillRect(30, cy + 12.9, 9, 2.6);
    ctx.fillStyle = 'rgba(196,208,180,0.4)';
    ctx.fillRect(31, cy - 15.2, 3.4, 2);
    ctx.fillRect(31, cy + 13.2, 3.4, 2);

    // Мелкие люки и трубки вдоль фюзеляжа
    ctx.strokeStyle = 'rgba(10,14,10,0.6)';
    ctx.lineWidth = 0.4;
    [
      [30, cy - 12, 30, cy - 9.5],
      [33, cy - 12, 33, cy - 9.5],
      [46, cy + 7.5, 46, cy + 10],
      [49, cy + 7.5, 49, cy + 10]
    ].forEach((l) => {
      ctx.beginPath();
      ctx.moveTo(l[0], l[1]);
      ctx.lineTo(l[2], l[3]);
      ctx.stroke();
    });
    // Крышки люков
    ctx.strokeStyle = 'rgba(12,16,12,0.55)';
    ctx.lineWidth = 0.5;
    [[26, cy - 4, 3.4], [28, cy + 4, 2.8]].forEach((h) => {
      ctx.beginPath();
      ctx.arc(h[0], h[1], h[2], 0, Math.PI * 2);
      ctx.stroke();
    });

    // Навигационные огни: янтарные точки по борту
    ctx.fillStyle = 'rgba(255,190,70,0.9)';
    [[24, cy - 9], [52, cy - 6], [52, cy + 6]].forEach((n) => {
      ctx.beginPath();
      ctx.arc(n[0], n[1], 0.7, 0, Math.PI * 2);
      ctx.fill();
    });

    // Трафаретная надпись на борту
    ctx.save();
    ctx.fillStyle = 'rgba(214,226,198,0.38)';
    ctx.font = 'bold 3.4px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('USCM', 44, cy + 1.6);
    ctx.restore();

    // Сколы краски и мелкая грязь
    for (let i = 0; i < 26; i++) {
      const px = 20 + Math.random() * 55;
      const py = cy - 11 + Math.random() * 22;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(10,14,10,0.35)' : 'rgba(190,204,172,0.18)';
      ctx.fillRect(px, py, 0.8 + Math.random() * 1.6, 0.5 + Math.random() * 0.9);
    }

    // 4. Кабина: тёмное стекло с янтарным отблеском и металлической рамой
    ctx.fillStyle = 'rgb(18,22,18)';
    ctx.beginPath();
    ctx.ellipse(66, cy, 12, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    const glass = ctx.createLinearGradient(58, cy - 8, 74, cy + 8);
    glass.addColorStop(0, 'rgb(38,46,38)');
    glass.addColorStop(0.45, 'rgb(16,20,18)');
    glass.addColorStop(1, 'rgb(10,14,12)');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.ellipse(66, cy, 9.5, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();
    // Янтарные приборные блики на стекле
    ctx.strokeStyle = 'rgba(255,180,60,0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(62, cy - 3);
    ctx.lineTo(70, cy - 4.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,210,122,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(65, cy + 1, 5, Math.PI * 1.05, Math.PI * 1.55);
    ctx.stroke();
    // Рама кабины
    ctx.strokeStyle = 'rgba(40,48,38,0.95)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(66, cy, 12, 9, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Носовой сенсор — маленький янтарный огонёк
    ctx.fillStyle = 'rgba(255,176,0,0.95)';
    ctx.beginPath();
    ctx.arc(W - 4, cy, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,230,180,0.5)';
    ctx.beginPath();
    ctx.arc(W - 4, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    // 5. Сопла двигателей: металлические гнёзда и голубое свечение
    ctx.fillStyle = 'rgb(44,52,42)';
    ctx.fillRect(9, cy - 13, 12, 9);
    ctx.fillRect(9, cy + 4, 12, 9);
    ctx.strokeStyle = 'rgba(140,154,128,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(9.5, cy - 12.5, 11, 8);
    ctx.strokeRect(9.5, cy + 4.5, 11, 8);
    [cy - 9, cy + 8].forEach((ny) => {
      const ng = ctx.createRadialGradient(11, ny, 0, 11, ny, 6);
      ng.addColorStop(0, 'rgba(232,251,255,0.95)');
      ng.addColorStop(0.45, 'rgba(111,211,255,0.8)');
      ng.addColorStop(1, 'rgba(40,120,180,0)');
      ctx.fillStyle = ng;
      ctx.fillRect(5, ny - 6, 12, 12);
    });

    // Решётки воздухозаборников по бокам фюзеляжа
    ctx.strokeStyle = 'rgba(8,12,8,0.5)';
    ctx.lineWidth = 0.4;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(34 + i * 1.8, cy - 7.5);
      ctx.lineTo(35 + i * 1.8, cy - 3.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(34 + i * 1.8, cy + 3.5);
      ctx.lineTo(35 + i * 1.8, cy + 7.5);
      ctx.stroke();
    }

    // 6. Предупреждающая маркировка на корме (жёлто-чёрные косые полосы)
    ctx.save();
    ctx.beginPath();
    ctx.rect(36, cy - 4, 18, 8);
    ctx.clip();
    ctx.fillStyle = 'rgba(224,168,48,0.6)';
    for (let i = -2; i < 6; i++) {
      ctx.save();
      ctx.translate(36 + i * 5, cy);
      ctx.rotate(-0.6);
      ctx.fillRect(-1, -8, 2, 16);
      ctx.restore();
    }
    ctx.restore();

    // 7. Обводка силуэта и блик по верхней кромке
    ctx.strokeStyle = 'rgba(10,14,10,0.9)';
    ctx.lineWidth = 1.4;
    path(hull);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(210,222,196,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W - 6, cy - 1);
    ctx.lineTo(64, cy - 10);
    ctx.lineTo(34, cy - 15);
    ctx.lineTo(20, cy - 12);
    ctx.stroke();

    tex.refresh();
  },

  // --- Пламя двигателя: холодные голубые языки с белым сердечником ---
  _createFlame(scene) {
    const W = 40;
    const H = 30;
    const cy = H / 2;
    const S = CFG.art.texScale;
    const { tex, ctx } = this._canvasTexture(scene, 'flame', W * S, H * S);
    ctx.scale(S, S);

    // Язык пламени: основание у правого края, хвост уходит влево
    const tongue = (fromX, halfH, colorStops) => {
      const gr = ctx.createLinearGradient(W, cy, fromX, cy);
      colorStops.forEach((s) => gr.addColorStop(s[0], s[1]));
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(W, cy - halfH);
      ctx.quadraticCurveTo(W * 0.55, cy - halfH * 0.8, fromX, cy);
      ctx.quadraticCurveTo(W * 0.55, cy + halfH * 0.8, W, cy + halfH);
      ctx.closePath();
      ctx.fill();
    };

    // Внешний факел
    tongue(0, 14, [
      [0, 'rgba(40,120,190,0)'],
      [0.35, 'rgba(70,170,230,0.35)'],
      [0.8, 'rgba(111,211,255,0.75)'],
      [1, 'rgba(200,240,255,0.85)']
    ]);
    // Средний слой
    tongue(7, 9, [
      [0, 'rgba(111,211,255,0)'],
      [0.4, 'rgba(150,230,255,0.55)'],
      [1, 'rgba(220,248,255,0.95)']
    ]);
    // Раскалённый сердечник
    tongue(16, 4, [
      [0, 'rgba(232,251,255,0)'],
      [0.5, 'rgba(232,251,255,0.85)'],
      [1, 'rgba(255,255,255,1)']
    ]);

    tex.refresh();
  },

  // Текстуры ксеноморфов создаются в js/aliens.js.

  // Пост-эффекты: скан-линии ЭЛТ-терминала и виньетки.
  // Скан-линии — тайл 4x4 с одной тёмной строкой, растягивается на экран.
  _createScreenFx(scene) {
    const vigW = 480;
    const vigH = 270;

    // 2. Обычная виньетка (затемнение краёв)
    const vig = this._canvasTexture(scene, 'vignette', vigW, vigH);
    const vg = vig.ctx.createRadialGradient(vigW / 2, vigH / 2, 70, vigW / 2, vigH / 2, 300);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.55, 'rgba(0,0,0,0.10)');
    vg.addColorStop(1, 'rgba(0,0,0,0.72)');
    vig.ctx.fillStyle = vg;
    vig.ctx.fillRect(0, 0, vigW, vigH);
    vig.tex.refresh();

    // 3. Красная тревожная виньетка
    const alert = this._canvasTexture(scene, 'vignette-alert', vigW, vigH);
    const ag = alert.ctx.createRadialGradient(vigW / 2, vigH / 2, 80, vigW / 2, vigH / 2, 300);
    ag.addColorStop(0, 'rgba(255,40,30,0)');
    ag.addColorStop(0.6, 'rgba(255,40,30,0.18)');
    ag.addColorStop(1, 'rgba(255,40,30,0.75)');
    alert.ctx.fillStyle = ag;
    alert.ctx.fillRect(0, 0, vigW, vigH);
    alert.tex.refresh();

    // 4. Кислотная виньетка — вспышка, когда рядом лопается ксеноморф
    const acid = this._canvasTexture(scene, 'vignette-acid', vigW, vigH);
    const cg = acid.ctx.createRadialGradient(vigW / 2, vigH / 2, 90, vigW / 2, vigH / 2, 300);
    cg.addColorStop(0, 'rgba(140,255,80,0)');
    cg.addColorStop(0.65, 'rgba(140,255,80,0.22)');
    cg.addColorStop(1, 'rgba(120,240,60,0.7)');
    acid.ctx.fillStyle = cg;
    acid.ctx.fillRect(0, 0, vigW, vigH);
    acid.tex.refresh();
  },

  // --- Мягкое круглое свечение для подсветки объектов ---
  // Радиальный градиент: у Graphics нет радиальных переходов.
  _createGlow(scene) {
    const size = 128;
    const c = size / 2;
    const { tex, ctx } = this._canvasTexture(scene, 'glow', size, size);
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.08)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    tex.refresh();
  },

  // --- Снаряды ---
  _createBullets(scene) {
    // Пуля игрока: плазменный болт с ярким ядром и хвостом
    let g = scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(CFG.colors.bullet, 0.22);
    g.fillRoundedRect(0, 0, 30, 12, 6);
    g.fillStyle(CFG.colors.bullet, 0.75);
    g.fillRoundedRect(3, 1, 24, 10, 5);
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(7, 3, 15, 6, 3);
    // Голубоватый шлейф слева
    g.fillStyle(CFG.colors.accent, 0.5);
    g.fillRoundedRect(0, 4, 8, 4, 2);
    g.generateTexture('bullet', 30, 12);
    g.destroy();

    // Самонаводящийся снаряд: голубая звёздочка с искрами
    {
      const W = 22;
      const H = 22;
      const { tex, ctx } = this._canvasTexture(scene, 'bullet-homing', W, H);
      const c = 11;
      const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
      grad.addColorStop(0, 'rgba(240,252,255,0.95)');
      grad.addColorStop(0.35, 'rgba(143,232,255,0.9)');
      grad.addColorStop(1, 'rgba(111,211,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      // Звезда: восемь лучей
      ctx.fillStyle = 'rgba(224,247,255,0.95)';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI / 4) * i;
        const rr = i % 2 === 0 ? 8 : 3.4;
        ctx.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,1)';
      ctx.beginPath();
      ctx.arc(c, c, 1.8, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }

    // Плазменный шар: красно-оранжевое ядро, кольцо и завихрения
    {
      const W = 34;
      const H = 34;
      const { tex, ctx } = this._canvasTexture(scene, 'bullet-orb', W, H);
      const c = 17;
      const glow = ctx.createRadialGradient(c, c, 2, c, c, 16);
      glow.addColorStop(0, 'rgba(255,246,230,0.95)');
      glow.addColorStop(0.4, 'rgba(255,138,80,0.9)');
      glow.addColorStop(0.75, 'rgba(255,90,50,0.55)');
      glow.addColorStop(1, 'rgba(255,60,30,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(c, c, 16, 0, Math.PI * 2);
      ctx.fill();
      // Ядро
      ctx.fillStyle = 'rgba(255,240,220,0.95)';
      ctx.beginPath();
      ctx.arc(c, c, 5.5, 0, Math.PI * 2);
      ctx.fill();
      // Кольцо и завихрения
      ctx.strokeStyle = 'rgba(255,150,90,0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(c, c, 11, 6.5, -0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,200,150,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(c, c, 8, 11, 0.6, 0, Math.PI * 2);
      ctx.stroke();
      tex.refresh();
    }

    // Снаряд врага: кислотная капля с рваным контуром, хвостом и брызгами
    const ebW = 34;
    const ebH = 20;
    const { tex, ctx } = this._canvasTexture(scene, 'ebullet', ebW, ebH);

    // Хвост: тонкая струйка кислоты, тянущаяся за каплей
    ctx.strokeStyle = 'rgba(130,210,60,0.55)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(16, 10);
    ctx.quadraticCurveTo(10, 9, 4, 11);
    ctx.stroke();

    // Брызги, отстающие от капли
    ctx.fillStyle = 'rgba(140,220,70,0.8)';
    [[7, 5.5, 1.5], [3, 8, 1], [10, 14.5, 1.2], [14, 3.4, 0.9]].forEach((d) => {
      ctx.beginPath();
      ctx.ellipse(d[0], d[1], d[2], d[2] * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Тело капли: неровный контур, вытянутый к носу
    const drop = [];
    const cx = 20;
    const cy = 10;
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      // Радиус гуляет: капля «дрожит», не выглядит ровным шаром
      const wobble = 1 + Math.sin(a * 3 + 1.7) * 0.12 + Math.cos(a * 5) * 0.07;
      const rx = 9.5 * wobble;
      const ry = 6.2 * wobble;
      drop.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry * (1 + Math.sin(a) * 0.12)]);
    }

    const bodyGrad = ctx.createLinearGradient(12, 2, 30, 18);
    bodyGrad.addColorStop(0, 'rgba(226,255,170,0.98)');
    bodyGrad.addColorStop(0.45, 'rgba(155,255,77,0.95)');
    bodyGrad.addColorStop(1, 'rgba(88,170,34,0.9)');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(drop[0][0], drop[0][1]);
    for (let i = 1; i < drop.length; i++) ctx.lineTo(drop[i][0], drop[i][1]);
    ctx.closePath();
    ctx.fill();

    // Носовой выступ — капля «летит» вперёд
    ctx.beginPath();
    ctx.moveTo(26, 6.5);
    ctx.quadraticCurveTo(34, 9, 26, 13.5);
    ctx.quadraticCurveTo(28, 10, 26, 6.5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(186,255,110,0.95)';
    ctx.fill();

    // Тёмная кромка снизу: читаемость на светлых планетах
    ctx.strokeStyle = 'rgba(60,120,20,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < drop.length; i++) {
      const p = drop[i];
      if (i === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    }
    ctx.closePath();
    ctx.stroke();

    // Блик и пузырьки внутри
    ctx.fillStyle = 'rgba(255,255,235,0.85)';
    ctx.beginPath();
    ctx.ellipse(17, 6.5, 2.2, 1.4, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(230,255,190,0.5)';
    [[22, 12.5, 1.1], [18, 13, 0.8], [24, 8.5, 0.7]].forEach((b) => {
      ctx.beginPath();
      ctx.ellipse(b[0], b[1], b[2], b[2], 0, 0, Math.PI * 2);
      ctx.fill();
    });

    tex.refresh();
  },

  // --- Бонусы ---
  _createPickups(scene) {
    // Щит: шестиугольное поле с ядром
    let g = scene.make.graphics({ x: 0, y: 0, add: false });
    const hex = (cx, cy, r) => {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      }
      return pts;
    };
    g.fillStyle(CFG.colors.shield, 0.16);
    g.fillPoints(hex(19, 19, 17), true);
    g.lineStyle(2.5, CFG.colors.shield, 0.95);
    g.strokePoints(hex(19, 19, 15), true);
    g.fillStyle(CFG.colors.shield, 0.35);
    g.fillCircle(19, 19, 7);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(19, 19, 4);
    g.generateTexture('pickup-shield', 38, 38);
    g.destroy();

    // Скорострельность: три восходящих штриха (ускорение)
    g = scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(CFG.colors.rapid, 0.16);
    g.fillCircle(19, 19, 17);
    g.lineStyle(2, CFG.colors.rapid, 0.9);
    g.strokeCircle(19, 19, 15);
    g.fillStyle(CFG.colors.rapid, 1);
    g.fillTriangle(11, 26, 17, 14, 17, 26);
    g.fillTriangle(18, 26, 24, 10, 24, 26);
    g.fillStyle(0xfff8d0, 0.95);
    g.fillTriangle(19, 24, 22, 16, 22, 24);
    g.generateTexture('pickup-rapid', 38, 38);
    g.destroy();

    // Веер: три расходящихся луча
    g = scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(CFG.colors.rapid, 0.14);
    g.fillCircle(19, 19, 17);
    g.lineStyle(2, CFG.colors.rapid, 0.9);
    g.strokeCircle(19, 19, 15);
    g.fillStyle(0xfff0b0, 0.95);
    [-1, 0, 1].forEach((k) => {
      g.fillTriangle(6, 19 + k * 6, 14, 19 + k * 9, 14, 19 + k * 3 + 3);
      g.fillRect(14, 18 + k * 6, 12, 2);
    });
    g.generateTexture('pickup-spread', 38, 38);
    g.destroy();

    // Самонаведение: голубая звезда в прицеле
    g = scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(CFG.colors.homing, 0.14);
    g.fillCircle(19, 19, 17);
    g.lineStyle(2, CFG.colors.homing, 0.9);
    g.strokeCircle(19, 19, 15);
    g.lineStyle(1.5, 0x8fe8ff, 0.8);
    g.strokeCircle(19, 19, 7);
    g.fillStyle(0xe8fbff, 0.95);
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      const r = i % 2 === 0 ? 8 : 3.4;
      g.fillTriangle(
        19 + Math.cos(a) * r, 19 + Math.sin(a) * r,
        19 + Math.cos(a + 0.4) * 2.6, 19 + Math.sin(a + 0.4) * 2.6,
        19 + Math.cos(a - 0.4) * 2.6, 19 + Math.sin(a - 0.4) * 2.6
      );
    }
    g.generateTexture('pickup-homing', 38, 38);
    g.destroy();

    // Плазма: красно-оранжевое ядро в кольце
    g = scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(CFG.colors.orbAmmo, 0.16);
    g.fillCircle(19, 19, 17);
    g.lineStyle(2, CFG.colors.orbAmmo, 0.9);
    g.strokeCircle(19, 19, 15);
    g.fillStyle(0xffb066, 0.55);
    g.fillCircle(19, 19, 9);
    g.fillStyle(0xfff0dc, 0.95);
    g.fillCircle(19, 19, 5);
    g.lineStyle(1.5, 0xff9a5c, 0.9);
    g.strokeEllipse(19, 19, 27, 12);
    g.generateTexture('pickup-orb', 38, 38);
    g.destroy();

    // Замедление времени: голубой циферблат с часовыми стрелками
    g = scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(CFG.colors.homing, 0.14);
    g.fillCircle(19, 19, 17);
    g.lineStyle(2, CFG.colors.homing, 0.9);
    g.strokeCircle(19, 19, 15);
    g.lineStyle(1.5, 0xe8fbff, 0.85);
    g.strokeCircle(19, 19, 10);
    // Стрелки часов
    g.lineStyle(2, 0xe8fbff, 0.95);
    g.lineBetween(19, 19, 19, 11);
    g.lineBetween(19, 19, 25, 22);
    // Часовые деления по четырём сторонам
    g.fillStyle(0xbfeeff, 0.9);
    g.fillCircle(19, 7.5, 1.1);
    g.fillCircle(19, 30.5, 1.1);
    g.fillCircle(7.5, 19, 1.1);
    g.fillCircle(30.5, 19, 1.1);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(19, 19, 1.8);
    g.generateTexture('pickup-slow', 38, 38);
    g.destroy();

    // Лазер: фиолетовый луч с ярким ядром и вспышкой
    g = scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(CFG.colors.laser, 0.14);
    g.fillCircle(19, 19, 17);
    g.lineStyle(2, CFG.colors.laser, 0.9);
    g.strokeCircle(19, 19, 15);
    // Широкое свечение луча
    g.lineStyle(5, CFG.colors.laser, 0.45);
    g.lineBetween(8, 19, 30, 19);
    // Яркое ядро
    g.lineStyle(1.5, 0xffffff, 0.95);
    g.lineBetween(8, 19, 31, 19);
    // Вспышка на конце
    g.fillStyle(0xf0d8ff, 0.85);
    g.fillCircle(30, 19, 3);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(30, 19, 1.4);
    // Излучатель слева
    g.fillStyle(CFG.colors.laser, 0.9);
    g.fillRect(6, 16, 3, 6);
    g.generateTexture('pickup-laser', 38, 38);
    g.destroy();

    // Ремонтный бокс: зелёный круг с крестом (восстанавливает корпус)
    g = scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0x9bff4d, 0.15);
    g.fillCircle(19, 19, 17);
    g.lineStyle(2, 0x9bff4d, 0.9);
    g.strokeCircle(19, 19, 15);
    g.fillStyle(0xdfffc8, 0.95);
    g.fillRect(16, 9, 6, 20);
    g.fillRect(9, 16, 20, 6);
    g.generateTexture('pickup-repair', 38, 38);
    g.destroy();
  },

  // Энергощит щитоносца: голубое кольцо с разрывами и мягким свечением
  _createEnemyShield(scene) {
    const size = 96;
    const { tex, ctx } = this._canvasTexture(scene, 'enemy-shield', size, size);
    const c = size / 2;

    // Мягкое свечение вокруг кольца
    const glow = ctx.createRadialGradient(c, c, 20, c, c, 46);
    glow.addColorStop(0, 'rgba(111,211,255,0)');
    glow.addColorStop(0.68, 'rgba(111,211,255,0.08)');
    glow.addColorStop(0.84, 'rgba(111,211,255,0.32)');
    glow.addColorStop(1, 'rgba(111,211,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c, c, 46, 0, Math.PI * 2);
    ctx.fill();

    // Основное кольцо: шесть дуг с разрывами (энергетический контур)
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(190,242,255,0.95)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a0 = (Math.PI / 3) * i + 0.13;
      const a1 = a0 + Math.PI / 3 - 0.26;
      ctx.beginPath();
      ctx.arc(c, c, 38, a0, a1);
      ctx.stroke();
    }

    // Внутреннее тонкое кольцо и короткие насечки
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(111,211,255,0.65)';
    ctx.beginPath();
    ctx.arc(c, c, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(232,251,255,0.85)';
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i + Math.PI / 6;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * 35, c + Math.sin(a) * 35);
      ctx.lineTo(c + Math.cos(a) * 42, c + Math.sin(a) * 42);
      ctx.stroke();
    }
    tex.refresh();
  },

  // --- Прочие мелочи: искра, иконка жизни ---
  _createMisc(scene) {
    // Искра для частиц: мягкое пятно вместо жёсткого круга
    let g = scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0xffffff, 0.25);
    g.fillCircle(6, 6, 6);
    g.fillStyle(0xffffff, 0.7);
    g.fillCircle(6, 6, 3.5);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(6, 6, 2);
    g.generateTexture('spark', 12, 12);
    g.destroy();

    // Иконка жизни: маленький силуэт истребителя
    g = scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(2, 8, 22, 2, 22, 14);
    g.fillStyle(0xffffff, 0.75);
    g.fillTriangle(2, 8, 14, 5, 14, 11);
    g.generateTexture('life', 24, 16);
    g.destroy();

    // Полоса-шлейф: мягкая горизонтальная искра для рывка/ускорения
    const streak = this._canvasTexture(scene, 'streak', 64, 10);
    const sg = streak.ctx.createLinearGradient(0, 0, 64, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    sg.addColorStop(0.75, 'rgba(255,255,255,0.95)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    streak.ctx.fillStyle = sg;
    streak.ctx.fillRect(0, 3, 64, 4);
    streak.ctx.fillStyle = 'rgba(255,255,255,0.65)';
    streak.ctx.fillRect(16, 4, 34, 2);
    streak.tex.refresh();

    // Капля кислоты: для брызг при уничтожении ксеноморфа
    const acid = this._canvasTexture(scene, 'acid', 12, 12);
    const grad = acid.ctx.createRadialGradient(6, 6, 1, 6, 6, 6);
    grad.addColorStop(0, 'rgba(240,255,190,0.95)');
    grad.addColorStop(0.45, 'rgba(155,255,77,0.9)');
    grad.addColorStop(1, 'rgba(94,190,40,0)');
    acid.ctx.fillStyle = grad;
    acid.ctx.fillRect(0, 0, 12, 12);
    acid.tex.refresh();
  },

  // Обломки: тайл с неровными камнями и подсвеченной кромкой
  _createDebris(scene) {
    const size = 512;
    const { tex, ctx } = this._canvasTexture(scene, 'debris', size, size);

    // Один камень: неправильный многоугольник с тенью и светлой гранью
    const rock = (cx, cy, r) => {
      const points = [];
      const sides = 6 + Math.floor(Math.random() * 4);
      for (let i = 0; i < sides; i++) {
        const a = (Math.PI * 2 * i) / sides + Math.random() * 0.3;
        const rr = r * (0.65 + Math.random() * 0.5);
        points.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8]);
      }
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
      ctx.closePath();

      const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      grad.addColorStop(0, 'rgba(66,74,66,0.95)');
      grad.addColorStop(0.45, 'rgba(36,42,38,0.95)');
      grad.addColorStop(1, 'rgba(14,18,16,0.95)');
      ctx.fillStyle = grad;
      ctx.fill();

      // Освещённая кромка сверху-слева
      ctx.strokeStyle = 'rgba(140,156,132,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < Math.ceil(points.length / 2); i++) {
        ctx.lineTo(points[i][0], points[i][1]);
      }
      ctx.stroke();
    };

    // Камни держим внутри тайла, чтобы швы не были заметны
    for (let i = 0; i < 12; i++) {
      const r = 2 + Math.random() * 11;
      const cx = r + 18 + Math.random() * (size - 2 * r - 36);
      const cy = r + 18 + Math.random() * (size - 2 * r - 36);
      rock(cx, cy, r);
    }

    // Пыль между камнями
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = 'rgba(150,160,148,' + (0.05 + Math.random() * 0.12).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, Math.random() * 1.2 + 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    tex.refresh();
  },

  _createStars(scene, key, count, maxSize, alpha) {
    const size = 512;
    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    for (let i = 0; i < count; i++) {
      const x = Phaser.Math.Between(0, size - 1);
      const y = Phaser.Math.Between(0, size - 1);
      const r = Phaser.Math.FloatBetween(0.6, maxSize);
      const a = Phaser.Math.FloatBetween(alpha * 0.4, alpha);
      const tint = Phaser.Math.RND.pick([0xffffff, 0xd6e6ff, 0xbfe9ff, 0xa9c2c8, 0xe8f4ff]);
      g.fillStyle(tint, a);
      g.fillCircle(x, y, r);
      // Лёгкое свечение у крупных звёзд
      if (r > maxSize * 0.7) {
        g.fillStyle(tint, a * 0.18);
        g.fillCircle(x, y, r * 2.6);
      }
    }
    g.generateTexture(key, size, size);
    g.destroy();
  },

  // Вспомогательное: создаёт canvas-текстуру и возвращает её 2D-контекст.
  // Нужно для мягких градиентов: Graphics не умеет радиальные переходы,
  // а без них получаются видимые контурные кольца.
  _canvasTexture(scene, key, w, h) {
    const tex = scene.textures.createCanvas(key, w, h);
    return { tex: tex, ctx: tex.getContext() };
  },

  // --- Объёмное затенение текстур врагов и боссов -------------------------
  // Проход по готовым canvas-текстурам: поверх только непрозрачных пикселей
  // (source-atop) накладывается направленный свет — тёплый блик сверху-слева
  // и глубокая тень снизу-справа. Даёт объём без перерисовки каждой детали
  // и работает для всех палитр сразу. Не трогает частицы, свечения и пули.
  _applyVolumeShading(scene) {
    const prefixes = ['drone', 'polyp-', 'boss-', 'gladius-'];
    const keys = scene.textures.getTextureKeys();
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      let strength = 0;
      for (let p = 0; p < prefixes.length; p++) {
        if (key.indexOf(prefixes[p]) === 0) {
          strength = 1;
          break;
        }
      }
      if (!strength && key === 'ship') strength = 0.55;
      if (!strength) continue;
      const tex = scene.textures.get(key);
      const img = tex && tex.getSourceImage ? tex.getSourceImage() : null;
      if (!img || !img.getContext) continue;
      const ctx = img.getContext('2d');
      const w = img.width;
      const h = img.height;
      ctx.save();
      // Текстуры рисовались с масштабом texScale — работаем в пикселях канвы
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-atop';

      // Основной градиент объёма: свет сверху-слева, тень снизу-справа
      const g = ctx.createLinearGradient(0, 0, w * 0.85, h);
      g.addColorStop(0, 'rgba(255,246,214,' + (0.24 * strength).toFixed(3) + ')');
      g.addColorStop(0.32, 'rgba(255,246,214,' + (0.08 * strength).toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(0,0,0,0)');
      g.addColorStop(0.78, 'rgba(0,3,8,' + (0.14 * strength).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(0,3,8,' + (0.42 * strength).toFixed(3) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Верхний контровой блик (объёмная кромка сверху)
      const top = ctx.createLinearGradient(0, 0, 0, h * 0.55);
      top.addColorStop(0, 'rgba(255,252,232,' + (0.20 * strength).toFixed(3) + ')');
      top.addColorStop(0.5, 'rgba(255,252,232,' + (0.05 * strength).toFixed(3) + ')');
      top.addColorStop(1, 'rgba(255,252,232,0)');
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, w, h);

      // Глубокая тень в правом нижнем углу (уход в темноту)
      const dark = ctx.createLinearGradient(w, h, w * 0.35, h * 0.35);
      dark.addColorStop(0, 'rgba(0,4,10,' + (0.32 * strength).toFixed(3) + ')');
      dark.addColorStop(0.55, 'rgba(0,4,10,' + (0.09 * strength).toFixed(3) + ')');
      dark.addColorStop(1, 'rgba(0,4,10,0)');
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, w, h);

      ctx.globalCompositeOperation = 'source-over';
      ctx.restore();
      if (tex.refresh) tex.refresh();
    }
  },

  // Переводит число 0xRRGGBB в строку rgb()
  _rgb(color) {
    return (
      'rgb(' + ((color >> 16) & 255) + ',' + ((color >> 8) & 255) + ',' + (color & 255) + ')'
    );
  },

  // Планеты создаются в js/planets.js (методы подмешиваются в Art).

  // Строка rgba из числа 0xRRGGBB
  _rgba(color, alpha) {
    return (
      'rgba(' +
      ((color >> 16) & 255) +
      ',' +
      ((color >> 8) & 255) +
      ',' +
      (color & 255) +
      ',' +
      alpha +
      ')'
    );
  },

  // Осветляет цвет (amount 0..1)
  _lighten(color, amount) {
    const r = (color >> 16) & 255;
    const g = (color >> 8) & 255;
    const b = color & 255;
    return (
      (Math.round(r + (255 - r) * amount) << 16) |
      (Math.round(g + (255 - g) * amount) << 8) |
      Math.round(b + (255 - b) * amount)
    );
  },

  // Затемняет цвет (amount 0..1)
  _darken(color, amount) {
    const r = (color >> 16) & 255;
    const g = (color >> 8) & 255;
    const b = color & 255;
    return (
      (Math.round(r * (1 - amount)) << 16) |
      (Math.round(g * (1 - amount)) << 8) |
      Math.round(b * (1 - amount))
    );
  },

  // Туманности: нейтральные белые пятна, цвет им задаёт палитра сектора
  // через setTint (так одна текстура работает для любой палитры).
  _createNebulae(scene) {
    const configs = [
      {
        key: 'nebula-cold',
        size: 460,
        blobs: [
          { x: 0.5, y: 0.5, r: 0.52, color: 'rgba(255,255,255,0.55)' },
          { x: 0.32, y: 0.62, r: 0.36, color: 'rgba(255,255,255,0.45)' },
          { x: 0.66, y: 0.36, r: 0.32, color: 'rgba(255,255,255,0.34)' },
          { x: 0.5, y: 0.34, r: 0.26, color: 'rgba(255,255,255,0.22)' }
        ]
      },
      {
        key: 'nebula-dust',
        size: 400,
        blobs: [
          { x: 0.5, y: 0.5, r: 0.5, color: 'rgba(255,255,255,0.4)' },
          { x: 0.34, y: 0.44, r: 0.34, color: 'rgba(255,255,255,0.32)' },
          { x: 0.66, y: 0.6, r: 0.3, color: 'rgba(255,255,255,0.26)' }
        ]
      }
    ];

    configs.forEach((cfg) => {
      const { tex, ctx } = this._canvasTexture(scene, cfg.key, cfg.size, cfg.size);

      // Каждое пятно — радиальный градиент от центра к полной прозрачности
      cfg.blobs.forEach((b) => {
        const cx = cfg.size * b.x;
        const cy = cfg.size * b.y;
        const r = cfg.size * b.r;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, b.color);
        grad.addColorStop(0.55, this._fadeColor(b.color, 0.45));
        grad.addColorStop(1, this._fadeColor(b.color, 0));
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, cfg.size, cfg.size);
      });

      tex.refresh();
    });

    // Большое белое световое пятно для цветного свечения сектора (ADD).
    // Красится в цвет палитры и рассеивает его по фону.
    {
      const size = 256;
      const { tex, ctx } = this._canvasTexture(scene, 'space-glow', size, size);
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, 'rgba(255,255,255,0.85)');
      g.addColorStop(0.45, 'rgba(255,255,255,0.4)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      tex.refresh();
    }
  },

  // Берёт rgba(...) строку и меняет прозрачность (множитель 0..1)
  _fadeColor(rgba, factor) {
    const m = rgba.match(/rgba\(([^)]+)\)/);
    if (!m) return rgba;
    const parts = m[1].split(',').map((s) => parseFloat(s));
    return 'rgba(' + parts[0] + ',' + parts[1] + ',' + parts[2] + ',' + (parts[3] * factor).toFixed(3) + ')';
  }
};

// --- Вспомогательные функции интерфейса ---

// Точки прямоугольника со скошенными углами — основа «военного терминала».
// Срез делается на двух противоположных углах (левый верхний и правый нижний).
function chamferPoints(x, y, w, h, cut) {
  const c = Math.min(cut || 0, Math.min(w, h) / 2 - 1);
  return [
    { x: x + c, y: y },
    { x: x + w, y: y },
    { x: x + w, y: y + h - c },
    { x: x + w - c, y: y + h },
    { x: x, y: y + h },
    { x: x, y: y + c }
  ];
}

// Панель HUD в стиле терминала: тёмная подложка, скошенные углы,
// тусклая металлическая рамка и янтарные угловые засечки.
function makePanel(scene, x, y, w, h, opts) {
  const o = opts || {};
  const cut = o.cut === undefined ? 10 : o.cut;
  const g = scene.add.graphics();
  const pts = chamferPoints(x, y, w, h, cut);

  g.fillStyle(o.fill === undefined ? CFG.colors.panel : o.fill, o.fillAlpha === undefined ? 0.85 : o.fillAlpha);
  g.fillPoints(pts, true);
  g.lineStyle(1, o.stroke === undefined ? CFG.colors.metalLight : o.stroke, o.strokeAlpha === undefined ? 0.5 : o.strokeAlpha);
  g.strokePoints(pts, true);

  // Янтарные засечки по углам — узнаваемый вид бортового терминала
  const tick = 10;
  g.lineStyle(2, o.accent === undefined ? CFG.colors.accent : o.accent, 0.9);
  g.lineBetween(x, y + cut, x, y + cut + tick);
  g.lineBetween(x + cut, y, x + cut + tick * 1.6, y);
  g.lineBetween(x + w - cut, y + h, x + w - cut - tick * 1.6, y + h);
  g.lineBetween(x + w, y + h - cut, x + w, y + h - cut - tick);

  return g;
}

// Создаёт текст с настройками по умолчанию
function makeText(scene, x, y, text, size, color, align) {
  return scene.add.text(x, y, text, {
    fontFamily: CFG.ui.font,
    fontSize: (size || 20) + 'px',
    color: color || '#d8e6c8',
    align: align || 'left'
  });
}

// Создаёт кнопку (контейнер с фоном и подписью).
// onClick вызывается по тапу/клику. Возвращает контейнер.
function makeButton(scene, x, y, label, onClick, width, height) {
  const w = width || 240;
  const h = height || 56;
  const container = scene.add.container(x, y);

  const bg = scene.add.graphics();
  const drawBg = (hover) => {
    bg.clear();
    const pts = chamferPoints(-w / 2, -h / 2, w, h, 8);
    // Подложка: тёмный металл, при наведении — чуть светлее
    bg.fillStyle(hover ? 0x1b221d : CFG.colors.panel, hover ? 0.96 : 0.92);
    bg.fillPoints(pts, true);
    bg.lineStyle(1.5, hover ? CFG.colors.accent : CFG.colors.metalLight, hover ? 0.95 : 0.55);
    bg.strokePoints(pts, true);
    // Янтарная засечка слева — общий акцент интерфейса
    bg.lineStyle(2, CFG.colors.accent, hover ? 1 : 0.55);
    bg.lineBetween(-w / 2 + 1, -h / 2 + 8, -w / 2 + 1, -h / 2 + 8 + h * 0.38);
  };
  drawBg(false);

  const caption = makeText(scene, 0, 0, label, 20, '#c4d3b8', 'center').setOrigin(0.5);

  container.add([bg, caption]);
  container.setSize(w, h);
  container.setInteractive({ useHandCursor: true });
  container.on('pointerover', () => {
    drawBg(true);
    caption.setColor('#ffd27a');
  });
  container.on('pointerout', () => {
    drawBg(false);
    caption.setColor('#c4d3b8');
  });
  container.on('pointerdown', () => {
    drawBg(true);
    Sfx.unlock();
    Sfx.ui();
    if (onClick) onClick();
  });
  container.on('pointerup', () => drawBg(false));

  return container;
}

// Пост-эффекты поверх сцены: виньетка и тревожные рамки.
// Возвращает объекты, чтобы сцена могла мигать красной или кислотной рамкой.
// Скан-линии убраны: на крупных планетах они читались как полосы.
function addScreenFx(scene, opts) {
  const o = opts || {};
  const depth = o.depth === undefined ? 90 : o.depth;

  const vignette = scene.add
    .image(0, 0, 'vignette')
    .setOrigin(0, 0)
    .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
    .setScrollFactor(0)
    .setDepth(depth + 1)
    .setAlpha(o.vignetteAlpha === undefined ? 0.95 : o.vignetteAlpha);

  const alert = scene.add
    .image(0, 0, 'vignette-alert')
    .setOrigin(0, 0)
    .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
    .setScrollFactor(0)
    .setDepth(depth + 2)
    .setAlpha(0);

  const acidVignette = scene.add
    .image(0, 0, 'vignette-acid')
    .setOrigin(0, 0)
    .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
    .setScrollFactor(0)
    .setDepth(depth + 3)
    .setAlpha(0);

  return { vignette: vignette, alert: alert, acid: acidVignette };
}

// Диалог ввода имени пилота: обычное HTML-поле поверх канваса.
// Нужно, чтобы на телефоне открывалась системная клавиатура и работал ввод
// кириллицы. Разметка диалога лежит в index.html (#name-dialog).
const ProfileDialog = {
  _els: null,
  _onSave: null,
  _onCancel: null,

  // Находит элементы диалога в DOM (один раз)
  _get() {
    if (this._els) return this._els;
    const root = document.getElementById('name-dialog');
    const form = document.getElementById('name-form');
    const input = document.getElementById('name-input');
    const error = document.getElementById('name-error');
    const cancel = document.getElementById('name-cancel');
    if (!root || !form || !input || !error || !cancel) return null;
    this._els = { root: root, form: form, input: input, error: error, cancel: cancel };
    return this._els;
  },

  // Открыт ли диалог прямо сейчас
  isOpen() {
    const els = this._get();
    return !!(els && !els.root.hidden);
  },

  // Открывает диалог.
  // onSave(name) должен вернуть текст ошибки или пустую строку (сохранено).
  open(opts) {
    const els = this._get();
    if (!els || this.isOpen()) return;
    const o = opts || {};
    this._onSave = o.onSave || null;
    this._onCancel = o.onCancel || null;

    els.input.value = '';
    els.error.textContent = '';
    els.root.hidden = false;

    // Сохранение: убираем лишние пробелы, режем длину
    const submit = (e) => {
      if (e) e.preventDefault();
      let name = String(els.input.value || '').replace(/\s+/g, ' ').trim();
      if (name.length > 12) name = name.slice(0, 12).trim();
      if (!name) {
        els.error.textContent = 'ВВЕДИТЕ ИМЯ';
        return;
      }
      let err = '';
      if (this._onSave) err = this._onSave(name) || '';
      if (err) {
        els.error.textContent = String(err);
        return;
      }
      this.close();
    };

    els.form.onsubmit = submit;
    els.cancel.onclick = () => {
      if (this._onCancel) this._onCancel();
      this.close();
    };

    // События с клавиатуры и мыши не должны доходить до Phaser:
    // иначе Enter запустил бы игру, а Esc закрыл лишнее
    els.root.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        els.cancel.click();
      }
    };
    els.root.onkeyup = (e) => e.stopPropagation();
    els.root.onpointerdown = (e) => e.stopPropagation();

    // Фокус в поле — сразу, чтобы клавиатура телефона открылась по нажатию кнопки
    setTimeout(() => {
      try {
        els.input.focus();
        els.input.select();
      } catch (e) {
        // фокус не критичен
      }
    }, 30);
  },

  // Закрывает диалог и снимает обработчики
  close() {
    const els = this._get();
    if (!els) return;
    els.root.hidden = true;
    els.form.onsubmit = null;
    els.cancel.onclick = null;
    els.root.onkeydown = null;
    els.root.onkeyup = null;
    els.root.onpointerdown = null;
    this._onSave = null;
    this._onCancel = null;
  }
};
