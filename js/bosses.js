// Процедурные текстуры и описание шарнирных деталей боссов секторов.
// Полип-страж рисуется в polyps.js, а здесь — два новых архетипа:
//   «Крейсер-скат» (boss-ray) — бронированный скат с крыльями, хвостом-хлыстом
//     и двумя жвалами-клешнями;
//   «Матка улья» (boss-hive) — раздутая матка с выводковыми капсулами,
//     четырьмя хватательными лапами, двумя яйцекладами и жвалами.
// Все детали вынесены в отдельные спрайты с шарнирами: в GameScene они
// собираются в цепочки и анимируются (у каждой детали своя степень свободы).
// Координаты ниже — в логических пикселях текстуры (умножаются на texScale).

// Палитры боссов: холодный хитин ската и болезненно-зелёная плоть матки.
const BOSS_SKINS = {
  ray: {
    top: 'rgb(82,102,86)',
    mid: 'rgb(40,54,44)',
    deep: 'rgb(9,13,11)',
    rim: 'rgba(212,232,196,0.55)',
    vein: 'rgba(155,255,77,0.55)',
    veinDot: 'rgba(190,255,120,0.9)',
    core: 'rgb(255,188,74)',
    coreDim: 'rgba(255,150,40,0.55)',
    dark: 'rgba(4,7,5,0.9)'
  },
  hive: {
    top: 'rgb(118,128,88)',
    mid: 'rgb(62,74,48)',
    deep: 'rgb(14,18,11)',
    rim: 'rgba(224,236,170,0.5)',
    vein: 'rgba(190,255,96,0.5)',
    veinDot: 'rgba(214,255,140,0.9)',
    pod: 'rgba(196,255,110,0.85)',
    podDim: 'rgba(120,190,60,0.25)',
    dark: 'rgba(5,8,4,0.92)'
  }
};

// Палитры супербосса «Гладилус»: каждый раз при появлении выбирается своя
// (сталь, ржавчина или холод) — внешность босса меняется от встречи к встрече.
const GLADIUS_SKINS = [
  {
    key: 'steel',
    top: 'rgb(112,126,110)',
    mid: 'rgb(56,68,56)',
    deep: 'rgb(11,15,11)',
    rim: 'rgba(224,238,208,0.55)',
    blade: 'rgb(188,204,176)',
    bladeEdge: 'rgba(240,255,225,0.95)',
    bladeDark: 'rgb(62,76,62)',
    vein: 'rgba(155,255,77,0.55)',
    veinDot: 'rgba(190,255,120,0.9)',
    glow: 0x9bff4d
  },
  {
    key: 'rust',
    top: 'rgb(136,110,86)',
    mid: 'rgb(72,54,42)',
    deep: 'rgb(16,11,9)',
    rim: 'rgba(238,214,180,0.5)',
    blade: 'rgb(206,174,136)',
    bladeEdge: 'rgba(255,236,196,0.95)',
    bladeDark: 'rgb(84,64,46)',
    vein: 'rgba(255,176,80,0.55)',
    veinDot: 'rgba(255,206,130,0.9)',
    glow: 0xffb04a
  },
  {
    key: 'cold',
    top: 'rgb(104,124,140)',
    mid: 'rgb(50,64,78)',
    deep: 'rgb(9,13,19)',
    rim: 'rgba(206,230,248,0.55)',
    blade: 'rgb(178,212,236)',
    bladeEdge: 'rgba(235,250,255,0.95)',
    bladeDark: 'rgb(58,78,96)',
    vein: 'rgba(120,210,255,0.55)',
    veinDot: 'rgba(170,230,255,0.9)',
    glow: 0x7fd0ff
  }
];

Art.GLADIUS_SKINS = GLADIUS_SKINS;

// --- Общие помощники объёмной отрисовки боссов ---
// Заклёпка/болт брони: тёмный ободок, тело и светлая точка-блик.
function bossBolt(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(16,22,18,0.95)';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(214,236,206,0.55)';
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,8,5,0.8)';
  ctx.lineWidth = Math.max(0.3, r * 0.28);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

// Ряд заклёпок вдоль отрезка
function bossRivets(ctx, x0, y0, x1, y1, n, r) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    bossBolt(ctx, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r);
  }
}

// Боевые царапины и выбоины: короткие светлые/тёмные штрихи
function bossScratches(ctx, list, color) {
  ctx.strokeStyle = color || 'rgba(226,244,210,0.28)';
  ctx.lineWidth = 0.55;
  ctx.lineCap = 'round';
  list.forEach((s) => {
    ctx.beginPath();
    ctx.moveTo(s[0], s[1]);
    ctx.lineTo(s[2], s[3]);
    ctx.stroke();
  });
}

// Многослойная пасть с двумя рядами клыков и влажным бликом.
// asp — сжатие по вертикали (1 — круг, 0.9 — эллипс).
function bossMaw(ctx, x, y, r, asp) {
  const a = asp || 0.9;
  // Тёмная полость
  ctx.fillStyle = 'rgb(2,4,3)';
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * a, 0, 0, Math.PI * 2);
  ctx.fill();
  // Кислотное горло
  const th = ctx.createRadialGradient(x, y, 0, x, y, r);
  th.addColorStop(0, 'rgba(226,255,170,0.96)');
  th.addColorStop(0.38, 'rgba(160,245,86,0.68)');
  th.addColorStop(0.8, 'rgba(90,180,40,0.22)');
  th.addColorStop(1, 'rgba(60,140,26,0)');
  ctx.fillStyle = th;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.84, r * a * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  // Дальний ряд мелких клыков
  const far = Math.max(10, Math.round(r * 1.05));
  ctx.fillStyle = 'rgba(128,162,112,0.8)';
  for (let i = 0; i < far; i++) {
    const ang = (i / far) * Math.PI * 2 + 0.15;
    const dw = (Math.PI * 2) / far / 3.0;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang - dw) * r * 0.9, y + Math.sin(ang - dw) * r * a * 0.86);
    ctx.lineTo(x + Math.cos(ang + dw) * r * 0.9, y + Math.sin(ang + dw) * r * a * 0.86);
    ctx.lineTo(x + Math.cos(ang) * r * 0.64, y + Math.sin(ang) * r * a * 0.6);
    ctx.closePath();
    ctx.fill();
  }
  // Ближний ряд крупных клыков
  const near = Math.max(7, Math.round(r * 0.72));
  for (let i = 0; i < near; i++) {
    const ang = (i / near) * Math.PI * 2;
    const dw = (Math.PI * 2) / near / 2.8;
    const gr = ctx.createLinearGradient(
      x + Math.cos(ang) * r, y + Math.sin(ang) * r * a,
      x + Math.cos(ang) * r * 0.5, y + Math.sin(ang) * r * a * 0.5
    );
    gr.addColorStop(0, 'rgba(238,250,222,0.97)');
    gr.addColorStop(1, 'rgba(170,198,140,0.85)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang - dw) * r * 0.98, y + Math.sin(ang - dw) * r * a * 0.94);
    ctx.lineTo(x + Math.cos(ang + dw) * r * 0.98, y + Math.sin(ang + dw) * r * a * 0.94);
    ctx.lineTo(x + Math.cos(ang) * r * 0.5, y + Math.sin(ang) * r * a * 0.46);
    ctx.closePath();
    ctx.fill();
  }
  // Влажный блик на верхней кромке пасти
  ctx.strokeStyle = 'rgba(230,248,214,0.5)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.02, r * a * 1.02, 0, Math.PI * 1.05, Math.PI * 1.7);
  ctx.stroke();
  // Внешний ободок-губа
  ctx.strokeStyle = 'rgba(212,236,192,0.32)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 1.2, r * a * 1.2, 0, 0, Math.PI * 2);
  ctx.stroke();
}

// Ветвящаяся кислотная прожилка
function bossVein(ctx, x, y, ang, len, depth, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.5 + depth * 0.25;
  ctx.beginPath();
  ctx.moveTo(x, y);
  const ex = x + Math.cos(ang) * len;
  const ey = y + Math.sin(ang) * len;
  ctx.quadraticCurveTo(
    x + Math.cos(ang + 0.3) * len * 0.5,
    y + Math.sin(ang + 0.3) * len * 0.5,
    ex,
    ey
  );
  ctx.stroke();
  if (depth > 0) {
    bossVein(ctx, ex, ey, ang + 0.55, len * 0.55, depth - 1, color);
    bossVein(ctx, ex, ey, ang - 0.5, len * 0.5, depth - 1, color);
  }
}

// Раскладка шарнирных деталей боссов.
// hx/hy — точка шарнира в координатах текстуры тела;
// base — базовый угол детали (радианы), dir — направление раскрыва/взмаха.
Art.BOSS_PARTS = {
  // Страж-полип: отдельная крупная текстура вместо масштабированного обычного
  polyp: {
    texW: 64,
    texH: 58,
    hitR: 24,
    tentKey: 'boss-polyp-tent',
    tentCount: 8,
    tentSegs: 3,
    ax: 22,
    ay: 17,
    muzzle: 12,
    tentSegScale: 0.95
  },
  ray: {
    texW: 84,
    texH: 40,
    hitR: 18,
    jawKey: 'boss-ray-jaw',
    jawOrigin: [0.925, 0.5],
    jaws: [
      { hx: 18, hy: 14.5, base: Math.PI - 0.30, dir: 1, segs: 1 },
      { hx: 18, hy: 25.5, base: Math.PI + 0.30, dir: -1, segs: 1 }
    ],
    wingSegKey: 'boss-ray-wing',
    wingOrigin: [0.07, 0.5],
    wingSegs: 3,
    wings: [
      { hx: 54, hy: 7.5, base: -1.30, dir: -1 },
      { hx: 54, hy: 32.5, base: 1.30, dir: 1 }
    ],
    tailRoot: { hx: 80, hy: 20 },
    tailSegKey: 'boss-ray-tail',
    tailTipKey: 'boss-ray-sting',
    tailSegs: 5,
    tailOrigin: [0.08, 0.5]
  },
  hive: {
    texW: 86,
    texH: 86,
    hitR: 31,
    jawKey: 'boss-hive-jaw',
    jawOrigin: [0.9, 0.5],
    jaws: [
      { hx: 24, hy: 33.5, base: Math.PI - 0.52, dir: 1, segs: 2 },
      { hx: 24, hy: 52.5, base: Math.PI + 0.52, dir: -1, segs: 2 }
    ],
    limbSegKey: 'boss-hive-limb',
    limbTipKey: 'boss-hive-claw',
    limbOrigin: [0.1, 0.5],
    limbs: [
      { hx: 48, hy: 17, base: -2.15, bendSign: -1, segs: 4, scale: 1.0 },
      { hx: 48, hy: 69, base: 2.15, bendSign: 1, segs: 4, scale: 1.0 },
      { hx: 64, hy: 11, base: -1.72, bendSign: -1, segs: 4, scale: 0.85 },
      { hx: 64, hy: 75, base: 1.72, bendSign: 1, segs: 4, scale: 0.85 }
    ],
    tendrilSegKey: 'boss-hive-tendril',
    tendrilTipKey: 'boss-hive-tendril-tip',
    tendrilOrigin: [0.08, 0.5],
    tendrils: [
      { hx: 38, hy: 70, base: 2.35 },
      { hx: 52, hy: 78, base: 1.85 }
    ],
    tendrilSegs: 6
  },
  gladius: {
    texW: 96,
    texH: 70,
    hitR: 30,
    jawOrigin: [0.9, 0.5],
    jaws: [
      { hx: 27, hy: 27, base: Math.PI - 0.5, dir: 1, segs: 2 },
      { hx: 27, hy: 43, base: Math.PI + 0.5, dir: -1, segs: 2 }
    ],
    armOrigin: [0.08, 0.5],
    // Две основные руки-клинка: по 2 сегмента руки и лезвие на конце
    arms: [
      { hx: 54, hy: 14, base: -2.35, swingDir: 1, segs: ['arm', 'arm', 'blade'], scale: 0.95 },
      { hx: 54, hy: 56, base: 2.35, swingDir: -1, segs: ['arm', 'arm', 'blade'], scale: 0.95 }
    ],
    finOrigin: [0.06, 0.5],
    finSegs: 3
  }
};

Object.assign(Art, {
  // --- Создание всех текстур боссов -------------------------------------
  _createBosses(scene) {
    if (scene.textures.exists('boss-ray')) return;
    this._drawBossPolyp(scene);
    this._drawBossRay(scene);
    this._drawBossHive(scene);
    this._createGladius(scene);
    this._drawAcidOrb(scene);
  },

  // --- Кислотный шарик босса (24x24): полупрозрачный светящийся пузырь ----
  _drawAcidOrb(scene) {
    const S = CFG.art.texScale;
    const W = 24;
    const H = 24;
    const { tex, ctx } = this._canvasTexture(scene, 'acid-orb', W * S, H * S);
    ctx.scale(S, S);
    const cx = W / 2;
    const cy = H / 2;

    // Бугристый контур пузыря: радиус с лёгкой волной
    ctx.beginPath();
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const rr = 10.4 + Math.sin(a * 5 + 0.8) * 0.7 + Math.sin(a * 3) * 0.4;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const mg = ctx.createLinearGradient(0, 2, 0, 22);
    mg.addColorStop(0, 'rgba(150,220,90,0.5)');
    mg.addColorStop(0.5, 'rgba(72,130,40,0.55)');
    mg.addColorStop(1, 'rgba(20,42,14,0.72)');
    ctx.fillStyle = mg;
    ctx.fill();

    // Внутреннее кислотное ядро
    const core = ctx.createRadialGradient(cx - 1.5, cy - 1.8, 0, cx, cy, 10);
    core.addColorStop(0, 'rgba(248,255,208,0.98)');
    core.addColorStop(0.35, 'rgba(196,255,104,0.9)');
    core.addColorStop(0.7, 'rgba(120,210,58,0.55)');
    core.addColorStop(1, 'rgba(50,110,24,0.1)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 8.6, 8.0, 0, 0, Math.PI * 2);
    ctx.fill();

    // Зародыш-сгусток внутри
    ctx.fillStyle = 'rgba(36,70,18,0.55)';
    ctx.beginPath();
    ctx.ellipse(cx + 1.2, cy + 1.0, 3.4, 2.8, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx - 2.4, cy + 2.2, 1.6, 1.2, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Пузырьки-вкрапления
    ctx.fillStyle = 'rgba(240,255,196,0.65)';
    [[cx - 4.4, cy + 0.4, 1.1], [cx + 3.8, cy - 4.2, 0.9], [cx + 4.6, cy + 3.2, 0.7]].forEach((b) => {
      ctx.beginPath();
      ctx.arc(b[0], b[1], b[2], 0, Math.PI * 2);
      ctx.fill();
    });

    // Влажный блик сверху-слева
    ctx.fillStyle = 'rgba(255,255,244,0.8)';
    ctx.beginPath();
    ctx.ellipse(cx - 4.2, cy - 4.6, 2.7, 1.7, -0.6, 0, Math.PI * 2);
    ctx.fill();

    // Мембрана-ободок
    ctx.strokeStyle = 'rgba(9,16,7,0.85)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Мелкие капельки, тянущиеся снизу
    ctx.fillStyle = 'rgba(150,240,80,0.7)';
    [[cx - 6.2, cy + 7.6, 1.0], [cx + 5.4, cy + 8.0, 0.8], [cx - 0.4, cy + 9.8, 0.9]].forEach((d) => {
      ctx.beginPath();
      ctx.arc(d[0], d[1], d[2], 0, Math.PI * 2);
      ctx.fill();
    });

    tex.refresh();
  },

  // --- Страж-полип: крупное тело-анемон с короной и щупальцами -----------
  _drawBossPolyp(scene) {
    const S = CFG.art.bossTexScale || CFG.art.texScale * 1.5;
    const skin = BOSS_SKINS.ray;
    const W = 64;
    const H = 58;
    {
      const { tex, ctx } = this._canvasTexture(scene, 'boss-polyp-body', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const path = (pts) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath();
      };

      // Силуэт: бронированный купол с шипастой короной по краю
      const dome = [
        [32, 3], [37, 4], [41, 7], [46, 8], [50, 12], [55, 15], [58, 20],
        [62, 25], [60, 31], [63, 37], [59, 43], [55, 48], [49, 50],
        [45, 55], [39, 54], [34, 57], [29, 54], [22, 55], [18, 50],
        [12, 48], [9, 42], [5, 37], [8, 31], [4, 25], [8, 20], [12, 15],
        [17, 12], [20, 8], [26, 7], [29, 4]
      ];
      const g = ctx.createLinearGradient(8, 4, 56, 54);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.42, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      path(dome);
      ctx.fill();

      // Панцирные пластины-лепестки вокруг купола
      ctx.strokeStyle = 'rgba(5,8,6,0.62)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(32, 30, 22, 20, 0, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(32, 29, 27, 24, 0, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      // Светлые кромки пластин
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(14, 16);
      ctx.quadraticCurveTo(19, 8, 29, 5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(13, 46);
      ctx.quadraticCurveTo(21, 53, 34, 55);
      ctx.stroke();

      // Бородавки-наросты на куполе (объём: тень + блик)
      const warts = [
        [20, 13, 2.4], [42, 12, 2.0], [50, 22, 2.6], [16, 25, 2.1],
        [51, 40, 2.2], [17, 43, 2.3], [37, 8, 1.7], [44, 47, 1.9]
      ];
      warts.forEach((w) => {
        ctx.fillStyle = 'rgba(8,13,8,0.65)';
        ctx.beginPath();
        ctx.arc(w[0] + 0.5, w[1] + 0.7, w[2], 0, Math.PI * 2);
        ctx.fill();
        const wg = ctx.createRadialGradient(w[0] - w[2] * 0.35, w[1] - w[2] * 0.4, 0, w[0], w[1], w[2]);
        wg.addColorStop(0, 'rgba(196,228,172,0.85)');
        wg.addColorStop(0.6, 'rgba(92,118,84,0.85)');
        wg.addColorStop(1, 'rgba(28,38,26,0.9)');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.arc(w[0], w[1], w[2] * 0.88, 0, Math.PI * 2);
        ctx.fill();
      });

      // Глаза-щели по верхней дуге купола
      ctx.fillStyle = skin.veinDot;
      [[23, 20, -0.7], [32, 15, 0], [41, 20, 0.7]].forEach((e) => {
        ctx.beginPath();
        ctx.ellipse(e[0], e[1], 2.8, 1.1, e[2], 0, Math.PI * 2);
        ctx.fill();
      });

      // Кислотные прожилки-ветви от пасти к краю
      bossVein(ctx, 32, 30, -0.6, 15, 1, skin.vein);
      bossVein(ctx, 32, 30, 0.65, 14, 1, skin.vein);
      bossVein(ctx, 32, 30, 2.5, 13, 1, skin.vein);
      bossVein(ctx, 32, 30, -2.45, 13, 1, skin.vein);

      // Слизистый блик по верхней левой кромке
      ctx.strokeStyle = 'rgba(236,252,224,0.4)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(17, 15);
      ctx.quadraticCurveTo(24, 7, 35, 5);
      ctx.stroke();

      // Большая пасть в центре
      bossMaw(ctx, 32, 30, 13, 0.9);

      // Контур
      ctx.strokeStyle = skin.dark;
      ctx.lineWidth = 1.6;
      path(dome);
      ctx.stroke();

      // Пара боевых царапин
      bossScratches(ctx, [[46, 30, 52, 34], [14, 30, 18, 27]], 'rgba(220,240,200,0.25)');
      tex.refresh();
    }

    // Щупальце-сегмент стража: толстое, с присосками и перетяжками
    {
      const TW = 18;
      const TH = 12;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-polyp-tent', TW * S, TH * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Основа-конус: корень слева, сужение вправо
      ctx.beginPath();
      ctx.moveTo(1, 3.2);
      ctx.quadraticCurveTo(8, 2.4, 16.6, 5.4);
      ctx.quadraticCurveTo(17.2, 6.4, 16.2, 7.4);
      ctx.quadraticCurveTo(8, 10.0, 1, 8.8);
      ctx.closePath();
      const tg = ctx.createLinearGradient(0, 2, 0, 10);
      tg.addColorStop(0, 'rgb(104,126,92)');
      tg.addColorStop(0.45, 'rgb(58,74,52)');
      tg.addColorStop(1, 'rgb(16,22,15)');
      ctx.fillStyle = tg;
      ctx.fill();
      // Перетяжки-кольца хитина
      ctx.strokeStyle = 'rgba(6,10,6,0.65)';
      ctx.lineWidth = 0.7;
      [5.5, 10, 14].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, 3.0);
        ctx.quadraticCurveTo(x + 0.8, 6, x, 9.0);
        ctx.stroke();
      });
      // Присоски снизу
      ctx.fillStyle = 'rgba(196,224,170,0.6)';
      [[4.5, 8.4], [8.2, 8.8], [11.8, 8.6]].forEach((p) => {
        ctx.beginPath();
        ctx.ellipse(p[0], p[1], 1.2, 0.8, 0.25, 0, Math.PI * 2);
        ctx.fill();
      });
      // Светлая верхняя кромка и кислотная жилка
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(2, 3.5);
      ctx.quadraticCurveTo(8, 2.8, 15.5, 5.5);
      ctx.stroke();
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(3, 6.2);
      ctx.quadraticCurveTo(8, 5.7, 14.5, 6.4);
      ctx.stroke();
      // Шарнирный узел у корня
      ctx.fillStyle = 'rgb(28,38,28)';
      ctx.beginPath();
      ctx.arc(2.6, 6, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,5,0.9)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(2.6, 6, 2.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(2.6, 6, 0.8, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }
  },

  // --- Крейсер-скат: тело, крыло, сегмент хвоста, жало, жвала ------------
  _drawBossRay(scene) {
    const S = CFG.art.bossTexScale || CFG.art.texScale * 1.5;
    const skin = BOSS_SKINS.ray;
    const path = (ctx, pts) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };

    // --- Тело (84x40): бронированный скат с рогами-плавниками, нос слева ---
    {
      const W = 84;
      const H = 40;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-ray', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Силуэт манты: заострённый нос, рога-плавники сверху/снизу, широкий торс
      const hull = [
        [2, 20], [7, 14], [13, 12], [9, 7], [18, 9], [26, 5], [36, 2.5],
        [48, 2], [60, 4], [70, 8], [79, 13], [82.5, 20], [79, 27],
        [70, 32], [60, 36], [48, 38], [36, 37.5], [26, 35], [18, 31],
        [9, 33], [13, 28], [7, 26]
      ];
      const g = ctx.createLinearGradient(4, 3, 78, 37);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.4, skin.mid);
      g.addColorStop(0.75, 'rgb(26,36,30)');
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      path(ctx, hull);
      ctx.fill();

      // Верхняя светлая кромка (объём) и нижняя тень
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(10, 8);
      ctx.quadraticCurveTo(34, 1.5, 62, 5.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(2,5,4,0.55)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(12, 32.5);
      ctx.quadraticCurveTo(44, 38.5, 76, 29.5);
      ctx.stroke();

      // Наложенные бронепластины панциря (сегменты с фаской)
      const plates = [
        [[30, 6.5], [44, 3.6], [56, 4.9], [56, 22], [44, 21], [30, 20]],
        [[56, 4.9], [68, 8.2], [78, 13.5], [80, 20], [80, 21], [68, 21], [56, 22]],
        [[30, 34], [44, 36.8], [56, 35.6], [56, 22], [44, 22], [30, 21]],
        [[56, 35.6], [68, 32.2], [78, 27], [80, 21], [68, 21], [56, 22]]
      ];
      plates.forEach((pl, pi) => {
        ctx.fillStyle = pi % 2 === 0
          ? 'rgba(120,146,116,0.20)'
          : 'rgba(20,30,24,0.25)';
        path(ctx, pl);
        ctx.fill();
        ctx.strokeStyle = 'rgba(4,8,6,0.58)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        // Фаска-блик по верхней кромке пластины
        ctx.strokeStyle = 'rgba(224,240,206,0.3)';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(pl[0][0], pl[0][1]);
        ctx.lineTo(pl[1][0], pl[1][1]);
        ctx.stroke();
      });
      // Заклёпки на стыках брони
      bossRivets(ctx, 33, 11, 52, 9, 4, 0.7);
      bossRivets(ctx, 60, 11, 76, 16, 3, 0.65);
      bossRivets(ctx, 33, 30, 52, 32, 4, 0.7);

      // Гнездо энергоядра: металлическое кольцо и янтарное свечение
      ctx.fillStyle = 'rgba(5,8,6,0.95)';
      ctx.beginPath();
      ctx.ellipse(26, 20, 9.4, 8.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(190,212,168,0.55)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(26, 20, 9.4, 8.0, 0, Math.PI * 1.05, Math.PI * 1.85);
      ctx.stroke();
      bossBolt(ctx, 26, 11.6, 0.9);
      bossBolt(ctx, 26, 28.4, 0.9);
      const core = ctx.createRadialGradient(26, 20, 0, 26, 20, 8.2);
      core.addColorStop(0, 'rgba(255,252,224,1)');
      core.addColorStop(0.28, 'rgba(255,214,120,0.96)');
      core.addColorStop(0.62, 'rgba(255,150,50,0.6)');
      core.addColorStop(1, 'rgba(255,110,20,0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.ellipse(26, 20, 7.4, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Блики-искры в ядре
      ctx.fillStyle = 'rgba(255,255,250,0.95)';
      ctx.beginPath();
      ctx.arc(24.4, 18.2, 1.3, 0, Math.PI * 2);
      ctx.fill();

      // Глаза-щели с тёмными глазницами
      [[15, 16], [15, 24]].forEach((e) => {
        ctx.fillStyle = 'rgba(4,7,5,0.85)';
        ctx.beginPath();
        ctx.ellipse(e[0], e[1], 3.2, 2.2, e[1] < 20 ? -0.4 : 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(204,255,140,0.95)';
        ctx.beginPath();
        ctx.ellipse(e[0] + 0.3, e[1], 1.5, 0.75, e[1] < 20 ? -0.4 : 0.4, 0, Math.PI * 2);
        ctx.fill();
      });

      // Сопла на корме: металлические решётки с янтарным отсветом
      [[66, 14.5], [69, 20], [66, 25.5]].forEach((v) => {
        ctx.fillStyle = 'rgba(6,10,8,0.85)';
        ctx.beginPath();
        ctx.ellipse(v[0], v[1], 2.4, 1.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,176,60,0.85)';
        ctx.beginPath();
        ctx.ellipse(v[0], v[1], 1.5, 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      });

      // Кислотные прожилки-ветви по броне
      bossVein(ctx, 40, 20, -0.9, 11, 1, skin.vein);
      bossVein(ctx, 54, 20, 0.7, 12, 1, skin.vein);
      ctx.fillStyle = skin.veinDot;
      [[42, 13], [48, 28], [60, 15], [66, 26], [36, 27]].forEach((p) => {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 0.85, 0, Math.PI * 2);
        ctx.fill();
      });

      // Боевые царапины
      bossScratches(ctx, [[58, 14, 66, 18], [60, 25, 67, 23], [36, 8, 41, 11]]);

      // Контур
      ctx.strokeStyle = skin.dark;
      ctx.lineWidth = 1.45;
      path(ctx, hull);
      ctx.stroke();

      tex.refresh();
    }

    // --- Крыло (22x11): бронированная ведущая кромка + мембрана -----------
    {
      const W = 22;
      const H = 11;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-ray-wing', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Перепонка с фестончатым задним краем
      ctx.beginPath();
      ctx.moveTo(1, 3.2);
      ctx.quadraticCurveTo(11, 0.4, 21, 4.3);
      ctx.quadraticCurveTo(17.4, 5.1, 16.6, 6.4);
      ctx.quadraticCurveTo(13.8, 5.6, 12.6, 7.6);
      ctx.quadraticCurveTo(9.6, 6.8, 8.6, 8.9);
      ctx.quadraticCurveTo(4.6, 8.5, 1, 7.6);
      ctx.closePath();
      const mg = ctx.createLinearGradient(0, 0, 0, 11);
      mg.addColorStop(0, 'rgba(118,146,120,0.95)');
      mg.addColorStop(0.45, 'rgba(54,74,60,0.95)');
      mg.addColorStop(1, 'rgba(16,24,18,0.98)');
      ctx.fillStyle = mg;
      ctx.fill();

      // Рёбра-спицы мембраны (идут от корня к фестонам)
      ctx.strokeStyle = 'rgba(6,11,7,0.6)';
      ctx.lineWidth = 0.65;
      [[8.6, 8.9], [12.6, 7.6], [16.6, 6.4]].forEach((tip) => {
        ctx.beginPath();
        ctx.moveTo(2.2, 5.4);
        ctx.quadraticCurveTo(tip[0] * 0.45, tip[1] * 0.75, tip[0], tip[1]);
        ctx.stroke();
      });
      // Тёмная перепонка между рёбрами (глубина)
      ctx.fillStyle = 'rgba(8,14,10,0.28)';
      ctx.beginPath();
      ctx.moveTo(2.5, 5.6);
      ctx.lineTo(12.6, 7.6);
      ctx.lineTo(8.6, 8.9);
      ctx.closePath();
      ctx.fill();

      // Бронированная ведущая кромка
      ctx.beginPath();
      ctx.moveTo(1, 3.1);
      ctx.quadraticCurveTo(11, 0.2, 21, 4.1);
      ctx.quadraticCurveTo(11.5, 2.3, 1.6, 5.0);
      ctx.closePath();
      const eg = ctx.createLinearGradient(0, 0, 22, 6);
      eg.addColorStop(0, 'rgb(60,78,64)');
      eg.addColorStop(0.5, 'rgb(112,138,112)');
      eg.addColorStop(1, 'rgb(76,96,78)');
      ctx.fillStyle = eg;
      ctx.fill();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(2, 2.8);
      ctx.quadraticCurveTo(11, 0.3, 20.4, 4.0);
      ctx.stroke();

      // Кислотная прожилка и блик
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(3, 5.4);
      ctx.quadraticCurveTo(11, 3.8, 18.6, 4.8);
      ctx.stroke();

      // Шарнир у корня с болтом
      const jg = ctx.createRadialGradient(1.9, 4.9, 0, 2.4, 5.4, 2.8);
      jg.addColorStop(0, 'rgb(120,146,118)');
      jg.addColorStop(1, 'rgb(26,38,30)');
      ctx.fillStyle = jg;
      ctx.beginPath();
      ctx.arc(2.4, 5.4, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(4,7,5,0.9)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(2.4, 5.4, 2.5, 0, Math.PI * 2);
      ctx.stroke();
      bossBolt(ctx, 2.4, 5.4, 0.95);

      ctx.strokeStyle = skin.dark;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(1, 3.1);
      ctx.quadraticCurveTo(11, 0.3, 21, 4.1);
      ctx.stroke();

      tex.refresh();
    }

    // --- Сегмент хвоста (18x9): бронепозвонок с шипом ----------------------
    {
      const W = 18;
      const H = 9;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-ray-tail', W * S, H * S);
      ctx.scale(S, S);
      ctx.beginPath();
      ctx.moveTo(0.8, 2.3);
      ctx.quadraticCurveTo(9, 1.2, 17.4, 4.4);
      ctx.quadraticCurveTo(9, 7.7, 0.8, 6.7);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 0, 8);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.45, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.fill();
      // Спинной шип-гребень
      ctx.fillStyle = 'rgba(30,42,34,0.95)';
      ctx.beginPath();
      ctx.moveTo(6.4, 1.8);
      ctx.lineTo(9.4, -0.1);
      ctx.lineTo(12.2, 2.6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(190,214,170,0.45)';
      ctx.lineWidth = 0.55;
      ctx.stroke();
      // Сегментные швы и заклёпка
      ctx.strokeStyle = 'rgba(5,9,6,0.68)';
      ctx.lineWidth = 0.7;
      [5.5, 11].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, 1.9);
        ctx.quadraticCurveTo(x + 1.2, 4.5, x, 7.1);
        ctx.stroke();
      });
      bossBolt(ctx, 3.2, 4.5, 0.75);
      // Кислотная жилка и светлая верхняя кромка
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(2, 4.9);
      ctx.quadraticCurveTo(9, 4.2, 16, 4.7);
      ctx.stroke();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(1.5, 2.1);
      ctx.quadraticCurveTo(9, 1.1, 16.5, 4.0);
      ctx.stroke();
      tex.refresh();
    }

    // --- Жало (22x10): серп с долом и кислотным остриём --------------------
    {
      const W = 22;
      const H = 10;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-ray-sting', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(1, 3.1);
      ctx.quadraticCurveTo(9, 0.9, 16, 2.2);
      ctx.quadraticCurveTo(21, 3.3, 21.6, 8.9);
      ctx.quadraticCurveTo(17, 5.0, 12, 5.1);
      ctx.quadraticCurveTo(5, 5.3, 1, 6.9);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 22, 9);
      g.addColorStop(0, skin.mid);
      g.addColorStop(0.5, skin.top);
      g.addColorStop(1, 'rgb(30,44,36)');
      ctx.fillStyle = g;
      ctx.fill();
      // Дол (тёмная выемка вдоль лезвия)
      ctx.strokeStyle = 'rgba(4,8,5,0.55)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(4, 3.6);
      ctx.quadraticCurveTo(13, 2.6, 19.5, 5.6);
      ctx.stroke();
      // Яркая режущая кромка
      ctx.strokeStyle = skin.bladeEdge;
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(17, 4.9);
      ctx.quadraticCurveTo(20.4, 6.0, 21.4, 8.7);
      ctx.stroke();
      // Кислотная жилка и капля на острие
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(2.5, 4.7);
      ctx.quadraticCurveTo(12, 3.4, 19.6, 6.4);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(20.6, 8.3, 0.85, 0, Math.PI * 2);
      ctx.fill();
      // Шарнир у корня
      bossBolt(ctx, 2.4, 4.8, 1.1);
      ctx.strokeStyle = skin.dark;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(1, 3.1);
      ctx.quadraticCurveTo(9, 0.9, 16, 2.2);
      ctx.stroke();
      tex.refresh();
    }

    // --- Жвала (20x9): серповидный клык с зубцами, шарнир справа --------
    {
      const W = 20;
      const H = 9;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-ray-jaw', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(18.5, 2.1);
      ctx.quadraticCurveTo(10, 1.0, 1.5, 4.1);
      ctx.lineTo(5.2, 4.6);
      ctx.lineTo(3.1, 6.2);
      ctx.lineTo(7.8, 5.0);
      ctx.lineTo(6.1, 7.4);
      ctx.lineTo(11.4, 5.6);
      ctx.lineTo(10.6, 8.0);
      ctx.lineTo(16.2, 6.8);
      ctx.lineTo(18.5, 6.8);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 20, 8);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.5, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.fill();
      // Светлая кромка и внутренний блик
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(17.5, 2.5);
      ctx.quadraticCurveTo(10, 1.6, 2.5, 3.9);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(216,240,198,0.35)';
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(15.5, 4.0);
      ctx.quadraticCurveTo(9, 4.6, 4.6, 5.2);
      ctx.stroke();
      // Кончик-капля
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(2.1, 4.2, 0.85, 0, Math.PI * 2);
      ctx.fill();
      // Шарнир с болтом
      ctx.fillStyle = 'rgb(32,44,36)';
      ctx.beginPath();
      ctx.arc(18.1, 4.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(4,7,5,0.9)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(18.1, 4.5, 2.4, 0, Math.PI * 2);
      ctx.stroke();
      bossBolt(ctx, 18.1, 4.5, 0.85);
      tex.refresh();
    }
  },

  // --- Матка улья: тело, лапа, клешня, жвалы, яйцеклад -------------------
  _drawBossHive(scene) {
    const S = CFG.art.bossTexScale || CFG.art.texScale * 1.5;
    const skin = BOSS_SKINS.hive;
    const path = (ctx, pts) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };

    // --- Тело (86x86): многодольная раздутая матка, пасть слева -----------
    {
      const W = 86;
      const H = 86;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-hive', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Бугристый силуэт: голова-пасть слева, три выводковых доли справа
      const body = [
        [8, 43], [10, 34], [14, 26], [20, 19], [27, 13], [34, 9], [42, 7],
        [50, 5], [57, 6], [63, 4], [69, 8], [75, 11], [80, 17], [84, 24],
        [82, 30], [85, 37], [83, 43], [86, 50], [83, 57], [79, 64],
        [82, 71], [75, 77], [67, 75], [60, 81], [51, 83], [42, 80],
        [34, 81], [26, 77], [19, 71], [13, 62], [9, 53], [8, 48]
      ];
      const g = ctx.createLinearGradient(6, 6, 82, 82);
      g.addColorStop(0, 'rgb(146,156,104)');
      g.addColorStop(0.32, skin.top);
      g.addColorStop(0.62, skin.mid);
      g.addColorStop(0.85, 'rgb(38,48,30)');
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      path(ctx, body);
      ctx.fill();

      // Объёмные доли брюха: собственные градиенты-выпуклости
      const lobes = [
        [56, 22, 16, 'rgba(176,188,126,0.4)'],
        [72, 44, 17, 'rgba(150,164,106,0.28)'],
        [61, 63, 16, 'rgba(120,136,86,0.24)']
      ];
      lobes.forEach((lb) => {
        const lg = ctx.createRadialGradient(lb[0] - 5, lb[1] - 6, 1, lb[0], lb[1], lb[2]);
        lg.addColorStop(0, lb[3]);
        lg.addColorStop(1, 'rgba(14,20,10,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lb[0], lb[1], lb[2], 0, Math.PI * 2);
        ctx.fill();
      });

      // Головной воротник из наложенных хитиновых пластин слева
      const collar = [
        [[10, 43], [14, 28], [24, 18], [34, 14], [30, 30], [20, 44], [14, 56]],
        [[12, 43], [20, 44], [30, 30], [34, 14], [42, 12], [42, 32], [30, 48], [16, 60]],
        [[12, 43], [16, 60], [30, 48], [42, 32], [44, 48], [34, 66], [20, 72]]
      ];
      collar.forEach((pl, i) => {
        ctx.fillStyle = i === 1 ? 'rgba(180,192,130,0.22)' : 'rgba(20,28,14,0.28)';
        path(ctx, pl);
        ctx.fill();
        ctx.strokeStyle = 'rgba(6,10,5,0.55)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(228,238,186,0.32)';
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.moveTo(pl[1][0], pl[1][1]);
        ctx.lineTo(pl[2][0], pl[2][1]);
        ctx.stroke();
      });
      bossRivets(ctx, 20, 34, 26, 22, 3, 0.75);
      bossRivets(ctx, 21, 50, 29, 62, 3, 0.7);

      // Скопления бородавок и мокрых пор на брюхе
      const warts = [
        [46, 16, 1.6], [58, 14, 1.3], [70, 22, 1.8], [78, 34, 1.5],
        [74, 54, 1.7], [66, 68, 1.4], [52, 74, 1.6], [42, 68, 1.3],
        [36, 20, 1.2], [32, 60, 1.5], [76, 66, 1.2]
      ];
      warts.forEach((w) => {
        ctx.fillStyle = 'rgba(8,12,6,0.55)';
        ctx.beginPath();
        ctx.arc(w[0] + 0.4, w[1] + 0.5, w[2], 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(206,224,164,0.5)';
        ctx.beginPath();
        ctx.arc(w[0] - w[2] * 0.3, w[1] - w[2] * 0.3, w[2] * 0.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Сквозные складки-мембраны с тенью и светлой кромкой
      const folds = [
        [[32, 12], [46, 26], [44, 44], [36, 68]],
        [[54, 8], [68, 26], [64, 46], [56, 76]],
        [[74, 18], [82, 38], [78, 56], [70, 70]]
      ];
      folds.forEach((f) => {
        ctx.strokeStyle = 'rgba(5,9,4,0.55)';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(f[0][0], f[0][1]);
        ctx.quadraticCurveTo(f[1][0] + 2, f[1][1], f[2][0], f[2][1]);
        ctx.quadraticCurveTo(f[3][0] + 1, f[3][1] - 4, f[3][0], f[3][1]);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(214,232,168,0.22)';
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.moveTo(f[0][0] + 1.4, f[0][1] + 1);
        ctx.quadraticCurveTo(f[1][0] + 3.4, f[1][1] + 1, f[2][0] + 1.4, f[2][1] + 1);
        ctx.stroke();
      });

      // Выводковые капсулы: светящиеся яйца с зародышем и бликом
      const pods = [
        [53, 25, 9.2, 7.6], [69, 40, 8.2, 9.8], [59, 58, 9.4, 8.2],
        [43, 67, 7.6, 7.4], [75, 59, 6.4, 7.0], [64, 20, 5.2, 4.8]
      ];
      pods.forEach((pod) => {
        const px = pod[0];
        const py = pod[1];
        const rx = pod[2];
        const ry = pod[3];
        // Тёмное гнездо под капсулой
        ctx.fillStyle = 'rgba(10,16,6,0.6)';
        ctx.beginPath();
        ctx.ellipse(px + 0.8, py + 1.2, rx + 1.2, ry + 1.2, 0.2, 0, Math.PI * 2);
        ctx.fill();
        const podG = ctx.createRadialGradient(px - rx * 0.3, py - ry * 0.35, 0, px, py, rx);
        podG.addColorStop(0, 'rgba(246,255,206,0.98)');
        podG.addColorStop(0.4, 'rgba(198,255,110,0.88)');
        podG.addColorStop(0.85, 'rgba(96,150,48,0.5)');
        podG.addColorStop(1, 'rgba(40,64,20,0.15)');
        ctx.fillStyle = podG;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0.2, 0, Math.PI * 2);
        ctx.fill();
        // Мембрана-ободок
        ctx.strokeStyle = 'rgba(8,12,5,0.75)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, 0.2, 0, Math.PI * 2);
        ctx.stroke();
        // Зародыш внутри (свёрнутая тёмная личинка)
        ctx.fillStyle = 'rgba(26,40,14,0.62)';
        ctx.beginPath();
        ctx.ellipse(px + 0.8, py - 0.4, rx * 0.34, ry * 0.42, 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(px - rx * 0.15, py + ry * 0.12, rx * 0.2, ry * 0.24, 0.7, 0, Math.PI * 2);
        ctx.fill();
        // Влажный блик
        ctx.fillStyle = 'rgba(255,255,240,0.75)';
        ctx.beginPath();
        ctx.ellipse(px - rx * 0.36, py - ry * 0.42, rx * 0.26, ry * 0.2, -0.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Ветвящиеся кислотные прожилки по плоти
      bossVein(ctx, 12, 42, -0.5, 18, 1, skin.vein);
      bossVein(ctx, 12, 44, 0.6, 18, 1, skin.vein);
      bossVein(ctx, 36, 78, -0.3, 14, 1, skin.vein);
      ctx.fillStyle = skin.veinDot;
      [[28, 16], [44, 12], [70, 78], [36, 70], [80, 46]].forEach((p) => {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 0.9, 0, Math.PI * 2);
        ctx.fill();
      });

      // Пасть: многослойные клыки + мясистые ободки-складки
      bossMaw(ctx, 23, 43, 12, 0.94);
      ctx.strokeStyle = 'rgba(222,238,178,0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(23, 43, 15.4, Math.PI * 0.62, Math.PI * 1.38);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(8,12,6,0.45)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(23, 43, 16.8, Math.PI * 0.68, Math.PI * 1.32);
      ctx.stroke();

      // Слизистые потёки у пасти
      ctx.strokeStyle = 'rgba(190,240,120,0.45)';
      ctx.lineWidth = 0.8;
      [[17, 55, 15, 61], [29, 56, 31, 63]].forEach((d) => {
        ctx.beginPath();
        ctx.moveTo(d[0], d[1]);
        ctx.lineTo(d[2], d[3]);
        ctx.stroke();
      });

      // Боевые шрамы и царапины
      bossScratches(ctx, [[62, 34, 72, 30], [64, 48, 74, 50], [46, 78, 54, 72]]);

      // Контур и верхний блик-кромка
      ctx.strokeStyle = skin.dark;
      ctx.lineWidth = 1.6;
      path(ctx, body);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(238,248,200,0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(18, 22);
      ctx.quadraticCurveTo(38, 6, 66, 8);
      ctx.stroke();

      tex.refresh();
    }

    // --- Сегмент лапы (26x10): сегментированная хитиновая нога -----------
    {
      const W = 26;
      const H = 10;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-hive-limb', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(1.5, 3.1);
      ctx.quadraticCurveTo(12, 1.5, 25, 4.1);
      ctx.lineTo(25, 5.9);
      ctx.quadraticCurveTo(12, 8.5, 1.5, 6.9);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 0, 9);
      g.addColorStop(0, 'rgb(150,162,104)');
      g.addColorStop(0.42, skin.mid);
      g.addColorStop(1, 'rgb(16,22,12)');
      ctx.fillStyle = g;
      ctx.fill();
      // Наложенные хитиновые пластины
      ctx.fillStyle = 'rgba(190,204,138,0.18)';
      ctx.beginPath();
      ctx.moveTo(7, 2.6);
      ctx.quadraticCurveTo(12, 2.1, 15, 2.3);
      ctx.lineTo(15, 7.7);
      ctx.quadraticCurveTo(11, 7.8, 7, 7.0);
      ctx.closePath();
      ctx.fill();
      // Шипы на нижней стороне
      ctx.fillStyle = 'rgb(14,20,10)';
      [[7.5, 7.2], [13.5, 7.6], [19.5, 7.0]].forEach((sp) => {
        ctx.beginPath();
        ctx.moveTo(sp[0] - 1.9, sp[1]);
        ctx.lineTo(sp[0], sp[1] + 2.5);
        ctx.lineTo(sp[0] + 1.9, sp[1] - 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(208,228,162,0.3)';
        ctx.lineWidth = 0.45;
        ctx.beginPath();
        ctx.moveTo(sp[0] - 1.7, sp[1]);
        ctx.lineTo(sp[0], sp[1] + 2.3);
        ctx.stroke();
      });
      // Швы сегментов
      ctx.strokeStyle = 'rgba(5,8,4,0.68)';
      ctx.lineWidth = 0.8;
      [9, 17].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, 2.3);
        ctx.quadraticCurveTo(x + 0.8, 5, x, 7.8);
        ctx.stroke();
      });
      // Светлая верхняя кромка и кислотный шов
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(4, 3.0);
      ctx.quadraticCurveTo(13, 1.9, 23.4, 4.0);
      ctx.stroke();
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(6, 5.2);
      ctx.quadraticCurveTo(14, 4.6, 22, 5.2);
      ctx.stroke();
      // Шарнирный сустав с болтом
      const jg = ctx.createRadialGradient(2.4, 4.6, 0, 3, 5, 2.9);
      jg.addColorStop(0, 'rgb(146,160,102)');
      jg.addColorStop(1, 'rgb(26,36,18)');
      ctx.fillStyle = jg;
      ctx.beginPath();
      ctx.arc(3, 5, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,4,0.9)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(3, 5, 2.7, 0, Math.PI * 2);
      ctx.stroke();
      bossBolt(ctx, 3, 5, 0.9);
      tex.refresh();
    }

    // --- Клешня лапы (20x12): двузубый хватательный коготь ---------------
    {
      const W = 20;
      const H = 12;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-hive-claw', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const draw = (dir) => {
        ctx.beginPath();
        ctx.moveTo(1.8, 6);
        ctx.quadraticCurveTo(8.5, 6 + dir * 2.6, 18.6, 6 + dir * 4.7);
        ctx.quadraticCurveTo(11, 6 + dir * 1.3, 3.2, 6 - dir * 0.9);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, 1, 20, 11);
        g.addColorStop(0, skin.mid);
        g.addColorStop(0.55, skin.top);
        g.addColorStop(1, 'rgb(18,26,12)');
        ctx.fillStyle = g;
        ctx.fill();
        // Внутренние зубчики
        ctx.fillStyle = 'rgba(18,26,12,0.9)';
        [[8.2, dir * 2.2], [11.6, dir * 2.9], [15.0, dir * 3.7]].forEach((zz) => {
          ctx.beginPath();
          ctx.moveTo(zz[0] - 1.2, 6 + zz[1] * 0.9);
          ctx.lineTo(zz[0] + 0.2, 6 + zz[1] * 0.25);
          ctx.lineTo(zz[0] + 1.1, 6 + zz[1] * 0.95);
          ctx.closePath();
          ctx.fill();
        });
        ctx.strokeStyle = 'rgba(228,240,190,0.4)';
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.moveTo(2.6, 5.8 + dir * 0.3);
        ctx.quadraticCurveTo(9, 5.6 + dir * 2.2, 17.4, 6 + dir * 4.3);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(5,8,4,0.85)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      };
      draw(-1);
      draw(1);
      // Кислотные кончики-капли
      ctx.fillStyle = skin.veinDot;
      [[18.2, 1.6], [18.2, 10.4]].forEach((p) => {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 0.95, 0, Math.PI * 2);
        ctx.fill();
      });
      // Шарнир
      const jg = ctx.createRadialGradient(1.8, 5.4, 0, 2.4, 6, 2.9);
      jg.addColorStop(0, 'rgb(146,160,102)');
      jg.addColorStop(1, 'rgb(26,36,18)');
      ctx.fillStyle = jg;
      ctx.beginPath();
      ctx.arc(2.4, 6, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,4,0.9)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(2.4, 6, 2.7, 0, Math.PI * 2);
      ctx.stroke();
      bossBolt(ctx, 2.4, 6, 0.9);
      tex.refresh();
    }

    // --- Жвала матки (22x10): зубчатый серп с пластиной-основанием -------
    {
      const W = 22;
      const H = 10;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-hive-jaw', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(20.5, 2.3);
      ctx.quadraticCurveTo(11, 0.9, 1.6, 5.0);
      ctx.lineTo(5.6, 5.2);
      ctx.lineTo(3.6, 7.0);
      ctx.lineTo(8.6, 5.8);
      ctx.lineTo(7.0, 8.4);
      ctx.lineTo(12.8, 6.4);
      ctx.lineTo(12.2, 9.0);
      ctx.lineTo(17.2, 6.9);
      ctx.lineTo(20.5, 7.3);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 22, 9);
      g.addColorStop(0, 'rgb(148,160,102)');
      g.addColorStop(0.5, skin.mid);
      g.addColorStop(1, 'rgb(16,22,12)');
      ctx.fillStyle = g;
      ctx.fill();
      // Второй ряд зубчиков по внутренней стороне
      ctx.fillStyle = 'rgba(18,26,12,0.85)';
      [[10, 5.6], [14.6, 5.4], [18, 5.0]].forEach((z) => {
        ctx.beginPath();
        ctx.moveTo(z[0] - 1.0, z[1]);
        ctx.lineTo(z[0], z[1] - 1.9);
        ctx.lineTo(z[0] + 1.0, z[1] - 0.1);
        ctx.closePath();
        ctx.fill();
      });
      ctx.strokeStyle = 'rgba(232,244,194,0.42)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(19.5, 2.7);
      ctx.quadraticCurveTo(11, 1.5, 2.6, 4.8);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(2.2, 4.9, 0.95, 0, Math.PI * 2);
      ctx.fill();
      // Основание-пластина с болтом
      ctx.fillStyle = 'rgb(40,52,28)';
      ctx.beginPath();
      ctx.arc(20, 4.8, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,4,0.9)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(20, 4.8, 2.5, 0, Math.PI * 2);
      ctx.stroke();
      bossBolt(ctx, 20, 4.8, 0.85);
      tex.refresh();
    }

    // --- Сегмент яйцеклада (22x7): сегментированный хлыст ----------------
    {
      const W = 22;
      const H = 7;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-hive-tendril', W * S, H * S);
      ctx.scale(S, S);
      ctx.globalAlpha = 0.95;
      const g = ctx.createLinearGradient(0, 1, 0, 6);
      g.addColorStop(0, 'rgb(122,136,88)');
      g.addColorStop(0.45, 'rgb(52,66,40)');
      g.addColorStop(1, 'rgb(12,17,9)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0.8, 2.5);
      ctx.quadraticCurveTo(11, 1.5, 21, 3.15);
      ctx.lineTo(21, 3.85);
      ctx.quadraticCurveTo(11, 5.5, 0.8, 4.5);
      ctx.closePath();
      ctx.fill();
      // Кольца-перетяжки и утолщения-суставы
      ctx.strokeStyle = 'rgba(5,8,4,0.62)';
      ctx.lineWidth = 0.65;
      [5.5, 10.6, 15.8].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, 2.1);
        ctx.quadraticCurveTo(x + 0.7, 3.5, x, 4.9);
        ctx.stroke();
      });
      [[5.5, 3.5], [10.6, 3.5], [15.8, 3.5]].forEach((p) => {
        ctx.fillStyle = 'rgba(150,168,108,0.5)';
        ctx.beginPath();
        ctx.arc(p[0], p[1], 0.75, 0, Math.PI * 2);
        ctx.fill();
      });
      // Кислотная жилка и светлая верхняя кромка
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(1.5, 3.5);
      ctx.quadraticCurveTo(11, 2.8, 20, 3.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(226,240,186,0.42)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(2, 2.4);
      ctx.quadraticCurveTo(11, 1.6, 20, 3.1);
      ctx.stroke();
      tex.refresh();
    }

    // --- Наконечник яйцеклада (18x8): светящаяся капсула с зародышем -----
    {
      const W = 18;
      const H = 8;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-hive-tendril-tip', W * S, H * S);
      ctx.scale(S, S);
      // Стебель
      ctx.fillStyle = 'rgb(42,54,34)';
      ctx.beginPath();
      ctx.moveTo(0.8, 3.4);
      ctx.quadraticCurveTo(6, 2.6, 11, 4);
      ctx.quadraticCurveTo(6, 5.4, 0.8, 4.6);
      ctx.closePath();
      ctx.fill();
      // Тёмное гнездо капсулы
      ctx.fillStyle = 'rgba(8,12,5,0.75)';
      ctx.beginPath();
      ctx.ellipse(12.7, 4.1, 4.7, 3.7, 0, 0, Math.PI * 2);
      ctx.fill();
      // Светящаяся капсула
      const bulb = ctx.createRadialGradient(11.6, 3.2, 0, 12.6, 4, 5);
      bulb.addColorStop(0, 'rgba(250,255,220,0.99)');
      bulb.addColorStop(0.42, 'rgba(204,255,118,0.92)');
      bulb.addColorStop(1, 'rgba(92,154,46,0.2)');
      ctx.fillStyle = bulb;
      ctx.beginPath();
      ctx.ellipse(12.6, 4, 4.2, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Зародыш-личинка внутри
      ctx.fillStyle = 'rgba(26,40,14,0.6)';
      ctx.beginPath();
      ctx.ellipse(12.4, 4.2, 1.5, 1.9, 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(13.6, 3.2, 0.9, 1.1, 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,12,5,0.8)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.ellipse(12.6, 4, 4.2, 3.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Кислотная капля на кончике
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(16.4, 5.7, 1.0, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }
  },

  // --- Супербосс «Гладилус»: три палитры внешности ----------------------
  // Тело, сегмент руки, клинок, жвала и плавник-шип. Выбор палитры,
  // число плавников и дополнительных клинков на спине — случайные,
  // поэтому каждая встреча с Гладиусом выглядит по-своему.
  _createGladius(scene) {
    if (scene.textures.exists('gladius-body-steel')) return;
    GLADIUS_SKINS.forEach((skin) => this._drawGladiusSkin(scene, skin));
  },

  _drawGladiusSkin(scene, skin) {
    const S = CFG.art.bossTexScale || CFG.art.texScale * 1.5;
    const key = skin.key;
    const path = (ctx, pts) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };

    // --- Тело (96x70): бронированный гладиатор: шлем с гребнем, наплечники ---
    {
      const W = 96;
      const H = 70;
      const { tex, ctx } = this._canvasTexture(scene, 'gladius-body-' + key, W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Силуэт с выступами шлема, наплечников и сегментов брюха
      const body = [
        [4, 35], [6, 29], [10, 24], [14, 21], [11, 16], [17, 15], [19, 9],
        [25, 10], [29, 5], [36, 7], [42, 3.5], [50, 4], [56, 7], [62, 5],
        [68, 9], [75, 11], [82, 16], [89, 24], [93, 35], [89, 46],
        [82, 54], [75, 59], [68, 61], [62, 65], [56, 63], [50, 66],
        [42, 66.5], [36, 63], [29, 65], [25, 60], [19, 61], [17, 55],
        [11, 54], [14, 49], [10, 46], [6, 41]
      ];
      const g = ctx.createLinearGradient(8, 6, 86, 64);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.38, skin.mid);
      g.addColorStop(0.72, 'rgba(34,46,34,1)');
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      path(ctx, body);
      ctx.fill();

      // Шлем-«галея» слева: отдельная пластина с гребнем и визором
      const helm = [
        [5, 35], [7, 29], [11, 24], [15, 21], [19, 19], [27, 16],
        [33, 20], [33, 35], [33, 50], [27, 54], [19, 51], [15, 49],
        [11, 46], [7, 41]
      ];
      const hg = ctx.createLinearGradient(6, 18, 32, 52);
      hg.addColorStop(0, skin.top);
      hg.addColorStop(0.55, skin.mid);
      hg.addColorStop(1, skin.deep);
      ctx.fillStyle = hg;
      path(ctx, helm);
      ctx.fill();
      ctx.strokeStyle = 'rgba(4,7,5,0.75)';
      ctx.lineWidth = 1.1;
      path(ctx, helm);
      ctx.stroke();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(8, 31);
      ctx.quadraticCurveTo(10, 21, 22, 17.5);
      ctx.stroke();
      // Гребень шлема (острые зубцы над головой)
      ctx.fillStyle = 'rgba(22,32,24,0.95)';
      [[11, 16], [19, 9], [29, 5]].forEach((base) => {
        ctx.beginPath();
        ctx.moveTo(base[0] - 2.2, base[1] + 4.5);
        ctx.lineTo(base[0] - 0.6, base[1] - 3.4);
        ctx.lineTo(base[0] + 2.6, base[1] + 4.0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = skin.rim;
        ctx.lineWidth = 0.55;
        ctx.stroke();
      });
      // Глаза-визоры (три светящиеся щели)
      ctx.fillStyle = 'rgba(4,7,5,0.9)';
      [[16, 26, -0.5], [12.5, 35, 0], [16, 44, 0.5]].forEach((e) => {
        ctx.beginPath();
        ctx.ellipse(e[0], e[1], 4.2, 2.3, e[2], 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = skin.veinDot;
      [[16, 26, -0.5], [12.5, 35, 0], [16, 44, 0.5]].forEach((e) => {
        ctx.beginPath();
        ctx.ellipse(e[0] + 0.2, e[1], 2.2, 0.95, e[2], 0, Math.PI * 2);
        ctx.fill();
      });

      // Наплечники у гнёзд рук-клинков (54,14) и (54,56)
      [[54, 14, -1], [54, 56, 1]].forEach((sock) => {
        const sy = sock[1];
        const dir = sock[2];
        // Внешняя пластина наплечника
        const pg = ctx.createRadialGradient(sock[0] - 3, sy - 3 * dir, 1, sock[0], sy, 13);
        pg.addColorStop(0, 'rgb(132,152,128)');
        pg.addColorStop(0.55, skin.mid);
        pg.addColorStop(1, skin.deep);
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse(sock[0], sy, 12.5, 6.2, dir * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(4,7,5,0.8)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.strokeStyle = skin.rim;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(sock[0] - 1, sy - 1.5 * dir, 10, 4.2, dir * 0.16, Math.PI * 1.05, Math.PI * 1.85);
        ctx.stroke();
        // Шип на наплечнике
        ctx.fillStyle = 'rgba(24,34,26,0.95)';
        ctx.beginPath();
        ctx.moveTo(sock[0] - 4, sy + dir * 4.5);
        ctx.lineTo(sock[0] + 1, sy + dir * 10.5);
        ctx.lineTo(sock[0] + 5.5, sy + dir * 4.0);
        ctx.closePath();
        ctx.fill();
        // Шарнирное гнездо с болтами
        ctx.fillStyle = 'rgb(22,32,24)';
        ctx.beginPath();
        ctx.arc(sock[0], sy, 4.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(4,7,5,0.9)';
        ctx.lineWidth = 1.0;
        ctx.stroke();
        bossBolt(ctx, sock[0], sy, 1.5);
        bossRivets(ctx, sock[0] - 7, sy + dir * 3.2, sock[0] + 7, sy + dir * 3.2, 3, 0.65);
      });

      // Нагрудник: центральная щитовая пластина с выдавленным знаком-клинком
      const chest = [
        [34, 22], [44, 18], [56, 20], [63, 27], [62, 44], [54, 52],
        [44, 54], [35, 49], [31, 35]
      ];
      const cg = ctx.createLinearGradient(34, 20, 60, 52);
      cg.addColorStop(0, 'rgba(180,200,172,0.22)');
      cg.addColorStop(0.5, 'rgba(90,110,90,0.10)');
      cg.addColorStop(1, 'rgba(6,10,8,0.34)');
      ctx.fillStyle = cg;
      path(ctx, chest);
      ctx.fill();
      ctx.strokeStyle = 'rgba(4,7,5,0.7)';
      ctx.lineWidth = 0.95;
      path(ctx, chest);
      ctx.stroke();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(35, 24);
      ctx.quadraticCurveTo(44, 17.5, 57, 21);
      ctx.stroke();
      // Выдавленный клинок-эмблема
      ctx.strokeStyle = 'rgba(214,236,200,0.45)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(46, 26);
      ctx.lineTo(46, 45);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(41, 38);
      ctx.lineTo(51, 38);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(46, 45);
      ctx.lineTo(43.4, 50);
      ctx.moveTo(46, 45);
      ctx.lineTo(48.6, 50);
      ctx.stroke();
      bossRivets(ctx, 36, 30, 36, 46, 3, 0.7);
      bossRivets(ctx, 59, 29, 59, 45, 3, 0.7);

      // Сегменты брюха справа: наложенные пластины с фаской
      [[68, 22], [78, 30], [82, 40]] .forEach((seg, i) => {
        ctx.beginPath();
        ctx.ellipse(seg[0] + i * 1.5, 35, 7.5, 19 - i * 3.2, 0.14, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(20,30,22,0.28)' : 'rgba(130,152,126,0.16)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(4,7,5,0.6)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(214,234,200,0.28)';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.ellipse(seg[0] + i * 1.5 - 0.6, 35, 6.5, 17 - i * 3.2, 0.14, Math.PI * 1.06, Math.PI * 1.8);
        ctx.stroke();
      });

      // Кислотные прожилки по швам брони
      bossVein(ctx, 34, 35, -0.85, 12, 1, skin.vein);
      bossVein(ctx, 34, 35, 0.9, 12, 1, skin.vein);
      bossVein(ctx, 64, 27, 0.4, 11, 1, skin.vein);
      bossVein(ctx, 64, 45, -0.4, 11, 1, skin.vein);
      ctx.fillStyle = skin.veinDot;
      [[28, 18], [30, 51], [72, 17], [80, 46], [66, 58]].forEach((p) => {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 0.9, 0, Math.PI * 2);
        ctx.fill();
      });

      // Пасть в головной части
      bossMaw(ctx, 28, 35, 9.5, 0.88);

      // Боевые царапины
      bossScratches(ctx, [[40, 14, 48, 19], [70, 30, 79, 27], [58, 54, 65, 50], [82, 36, 88, 40]]);

      // Контур и светлые кромки
      ctx.strokeStyle = 'rgba(4,7,4,0.95)';
      ctx.lineWidth = 1.55;
      path(ctx, body);
      ctx.stroke();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(20, 12);
      ctx.quadraticCurveTo(42, 2.4, 66, 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(20, 58);
      ctx.quadraticCurveTo(42, 67.5, 66, 62);
      ctx.stroke();

      tex.refresh();
    }

    // --- Сегмент руки (28x12): бронированная рука с налокотником ----------
    {
      const W = 28;
      const H = 12;
      const { tex, ctx } = this._canvasTexture(scene, 'gladius-arm-' + key, W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Основа-сегмент
      ctx.beginPath();
      ctx.moveTo(2, 4.0);
      ctx.quadraticCurveTo(13, 1.9, 26.5, 4.5);
      ctx.lineTo(26.5, 7.5);
      ctx.quadraticCurveTo(13, 10.2, 2, 8.0);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 2, 0, 10);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.45, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.fill();
      // Наложенная бронепластина
      ctx.fillStyle = 'rgba(190,210,178,0.16)';
      ctx.beginPath();
      ctx.moveTo(9, 2.4);
      ctx.quadraticCurveTo(15, 2.1, 19, 2.7);
      ctx.lineTo(19, 8.8);
      ctx.quadraticCurveTo(14, 9.0, 9, 8.4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,6,0.6)';
      ctx.lineWidth = 0.6;
      ctx.stroke();
      // Шип-налокотник сверху
      ctx.fillStyle = 'rgb(22,32,24)';
      ctx.beginPath();
      ctx.moveTo(11.5, 2.4);
      ctx.lineTo(14.5, -0.6);
      ctx.lineTo(17.5, 2.6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.45;
      ctx.stroke();
      // Швы сегментов
      ctx.strokeStyle = 'rgba(5,8,6,0.65)';
      ctx.lineWidth = 0.75;
      [9, 19].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, 2.5);
        ctx.quadraticCurveTo(x + 0.8, 6, x, 9.5);
        ctx.stroke();
      });
      // Светлая кромка и кислотный шов
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(4, 3.8);
      ctx.quadraticCurveTo(14, 2.2, 25, 4.4);
      ctx.stroke();
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(5, 6.2);
      ctx.quadraticCurveTo(14, 5.5, 24, 6.2);
      ctx.stroke();
      // Шарнир с болтом
      const jg = ctx.createRadialGradient(2.6, 5.2, 0, 3.4, 6, 3.2);
      jg.addColorStop(0, 'rgb(140,162,136)');
      jg.addColorStop(1, 'rgb(22,32,24)');
      ctx.fillStyle = jg;
      ctx.beginPath();
      ctx.arc(3.4, 6, 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,6,0.9)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(3.4, 6, 3.1, 0, Math.PI * 2);
      ctx.stroke();
      bossBolt(ctx, 3.4, 6, 1.1);
      tex.refresh();
    }

    // --- Клинок (46x14): меч с долом, зеркальной кромкой и насечками ------
    {
      const W = 46;
      const H = 14;
      const { tex, ctx } = this._canvasTexture(scene, 'gladius-blade-' + key, W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Основа клинка с шипами у гарды
      ctx.beginPath();
      ctx.moveTo(4.2, 3.8);
      ctx.quadraticCurveTo(20, 1.2, 39, 3.2);
      ctx.quadraticCurveTo(45, 4.2, 45.8, 7.3);
      ctx.quadraticCurveTo(41, 10.4, 32, 10.8);
      ctx.lineTo(27, 8.5);
      ctx.lineTo(23, 11.6);
      ctx.lineTo(18, 9.6);
      ctx.quadraticCurveTo(10, 10.5, 4.2, 9.9);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 2, 0, 12);
      g.addColorStop(0, skin.bladeDark);
      g.addColorStop(0.38, skin.blade);
      g.addColorStop(0.62, skin.blade);
      g.addColorStop(1, skin.bladeDark);
      ctx.fillStyle = g;
      ctx.fill();
      // Дол: тёмная выемка вдоль клинка
      ctx.strokeStyle = 'rgba(6,10,8,0.55)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(8, 6.8);
      ctx.quadraticCurveTo(24, 5.8, 40, 6.2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(8, 6.2);
      ctx.quadraticCurveTo(24, 5.2, 39, 5.6);
      ctx.stroke();
      // Зеркальная режущая кромка по низу
      const eg = ctx.createLinearGradient(6, 8, 44, 8);
      eg.addColorStop(0, 'rgba(255,255,255,0.35)');
      eg.addColorStop(0.5, skin.bladeEdge);
      eg.addColorStop(1, 'rgba(255,255,255,0.9)');
      ctx.strokeStyle = eg;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(7, 8.8);
      ctx.quadraticCurveTo(24, 9.4, 43.8, 7.2);
      ctx.stroke();
      // Насечки-зазубрины на обухе
      ctx.fillStyle = 'rgba(8,12,9,0.75)';
      [[12, 2.3], [19, 2.0], [26, 2.2]].forEach((n) => {
        ctx.beginPath();
        ctx.moveTo(n[0] - 1.4, n[1]);
        ctx.lineTo(n[0], n[1] + 2.2);
        ctx.lineTo(n[0] + 1.4, n[1]);
        ctx.closePath();
        ctx.fill();
      });
      // Кислотная прожилка к острию
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(8, 5.2);
      ctx.quadraticCurveTo(24, 4.2, 42, 5.1);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      [[16, 5.1], [26, 4.9], [36, 5.0], [41.5, 5.8]].forEach((p) => {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 0.75, 0, Math.PI * 2);
        ctx.fill();
      });
      // Гарда-гарнитура у рукояти
      ctx.fillStyle = 'rgb(34,46,36)';
      ctx.beginPath();
      ctx.ellipse(5.6, 6.9, 2.8, 4.2, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,6,0.9)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      bossBolt(ctx, 5.6, 6.9, 1.15);
      // Блики на лезвии
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      [[30, 4.3, 2.4, 0.7], [37, 4.2, 1.6, 0.55]].forEach((gl) => {
        ctx.beginPath();
        ctx.ellipse(gl[0], gl[1], gl[2], gl[3], -0.08, 0, Math.PI * 2);
        ctx.fill();
      });
      // Контур
      ctx.strokeStyle = 'rgba(4,7,5,0.9)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(4.2, 3.8);
      ctx.quadraticCurveTo(20, 1.2, 39, 3.2);
      ctx.quadraticCurveTo(45, 4.2, 45.8, 7.3);
      ctx.stroke();
      tex.refresh();
    }

    // --- Жвала (24x12): серп с зубьями и основанием-пластиной ---------------
    {
      const W = 24;
      const H = 12;
      const { tex, ctx } = this._canvasTexture(scene, 'gladius-jaw-' + key, W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(22.5, 2.6);
      ctx.quadraticCurveTo(12, 1.0, 1.6, 5.4);
      ctx.lineTo(6.0, 5.8);
      ctx.lineTo(3.8, 8.0);
      ctx.lineTo(9.4, 6.6);
      ctx.lineTo(7.6, 9.8);
      ctx.lineTo(14.0, 7.4);
      ctx.lineTo(13.4, 10.7);
      ctx.lineTo(19.6, 8.2);
      ctx.lineTo(22.5, 8.6);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 24, 11);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.5, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.fill();
      // Второй ряд зубьев
      ctx.fillStyle = 'rgba(16,24,18,0.85)';
      [[11, 7.0], [16, 6.4], [20, 5.6]].forEach((z) => {
        ctx.beginPath();
        ctx.moveTo(z[0] - 1.1, z[1]);
        ctx.lineTo(z[0], z[1] - 2.2);
        ctx.lineTo(z[0] + 1.1, z[1] - 0.1);
        ctx.closePath();
        ctx.fill();
      });
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(21.5, 3.0);
      ctx.quadraticCurveTo(12, 1.6, 2.8, 5.0);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(226,244,214,0.3)';
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(18, 5.0);
      ctx.quadraticCurveTo(10, 5.4, 5, 6.0);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(2.4, 5.3, 1.0, 0, Math.PI * 2);
      ctx.fill();
      // Основание-пластина с болтом
      ctx.fillStyle = 'rgb(32,44,34)';
      ctx.beginPath();
      ctx.arc(22, 5.6, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,6,0.9)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(22, 5.6, 2.7, 0, Math.PI * 2);
      ctx.stroke();
      bossBolt(ctx, 22, 5.6, 0.95);
      tex.refresh();
    }

    // --- Плавник-шип (22x10): гребень с мембраной и рёбрами ----------------
    {
      const W = 22;
      const H = 10;
      const { tex, ctx } = this._canvasTexture(scene, 'gladius-fin-' + key, W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(1.2, 3.3);
      ctx.quadraticCurveTo(9, 1.0, 20.8, 2.5);
      ctx.quadraticCurveTo(14, 5.0, 15.4, 6.4);
      ctx.quadraticCurveTo(10, 6.4, 9.6, 8.2);
      ctx.quadraticCurveTo(5, 7.6, 1.2, 6.8);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 22, 9);
      g.addColorStop(0, skin.mid);
      g.addColorStop(0.5, skin.top);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.fill();
      // Рёбра мембраны
      ctx.strokeStyle = 'rgba(5,8,6,0.65)';
      ctx.lineWidth = 0.6;
      [[6.4, 1.8, 5.6, 7.4], [11, 1.6, 10.8, 7.6], [15.6, 2.0, 15.4, 6.2]].forEach((r) => {
        ctx.beginPath();
        ctx.moveTo(r[0], r[1]);
        ctx.lineTo(r[2], r[3]);
        ctx.stroke();
      });
      // Тёмная перепонка между рёбрами
      ctx.fillStyle = 'rgba(10,16,12,0.24)';
      ctx.beginPath();
      ctx.moveTo(10.8, 2.0);
      ctx.lineTo(15.4, 2.4);
      ctx.lineTo(15.4, 6.0);
      ctx.lineTo(10.8, 7.4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(2, 3.1);
      ctx.quadraticCurveTo(9, 1.4, 19.6, 2.5);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(19.6, 2.9, 0.82, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgb(30,42,32)';
      ctx.beginPath();
      ctx.arc(2.2, 5.0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,6,0.9)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      tex.refresh();
    }
  }
});
