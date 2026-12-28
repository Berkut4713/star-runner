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

// Раскладка шарнирных деталей боссов.
// hx/hy — точка шарнира в координатах текстуры тела;
// base — базовый угол детали (радианы), dir — направление раскрыва/взмаха.
Art.BOSS_PARTS = {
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
    this._drawBossRay(scene);
    this._drawBossHive(scene);
    this._createGladius(scene);
  },

  // --- Крейсер-скат: тело, крыло, сегмент хвоста, жало, жвала ------------
  _drawBossRay(scene) {
    const S = CFG.art.texScale;
    const skin = BOSS_SKINS.ray;
    const path = (ctx, pts) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };

    // --- Тело (84x40): бронированный скат, нос слева ---
    {
      const W = 84;
      const H = 40;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-ray', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const hull = [
        [4, 20], [10, 13], [22, 9], [38, 6], [56, 5], [70, 8], [79, 14],
        [82, 20], [79, 26], [70, 32], [56, 35], [38, 34], [22, 31], [10, 27]
      ];
      const g = ctx.createLinearGradient(0, 5, 0, 35);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.45, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      path(ctx, hull);
      ctx.fill();

      // Сегменты панциря — поперечные тёмные швы
      ctx.strokeStyle = 'rgba(4,7,5,0.7)';
      ctx.lineWidth = 1;
      [30, 43, 56, 68].forEach((sx, i) => {
        ctx.beginPath();
        ctx.moveTo(sx, 8 + (i > 1 ? 1 : 0));
        ctx.quadraticCurveTo(sx + 3, 20, sx, 32 - (i > 1 ? 1 : 0));
        ctx.stroke();
      });

      // Продольное ребро и светлые кромки брони
      ctx.strokeStyle = 'rgba(6,10,7,0.65)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(13, 20);
      ctx.quadraticCurveTo(42, 17.5, 78, 20);
      ctx.stroke();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(13, 12.5);
      ctx.quadraticCurveTo(44, 5.6, 76, 12);
      ctx.stroke();

      // Кислотные прожилки по броне
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(34, 12);
      ctx.quadraticCurveTo(44, 22, 34, 31);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(58, 9);
      ctx.quadraticCurveTo(65, 20, 58, 32);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      [[44, 20], [50, 15], [50, 26], [68, 17], [68, 24]].forEach((p) => {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 0.9, 0, Math.PI * 2);
        ctx.fill();
      });

      // Глаза-щели у носа
      ctx.fillStyle = 'rgba(190,255,120,0.9)';
      ctx.beginPath();
      ctx.ellipse(15.5, 15.2, 1.5, 0.9, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(15.5, 24.8, 1.5, 0.9, 0.4, 0, Math.PI * 2);
      ctx.fill();

      // Энергоядро: тёмная ниша и янтарное свечение
      ctx.fillStyle = 'rgba(6,8,6,0.85)';
      ctx.beginPath();
      ctx.ellipse(27, 20, 8.6, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      const core = ctx.createRadialGradient(27, 20, 0, 27, 20, 7.2);
      core.addColorStop(0, 'rgba(255,244,200,0.98)');
      core.addColorStop(0.4, 'rgba(255,196,80,0.9)');
      core.addColorStop(1, 'rgba(255,120,20,0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.ellipse(27, 20, 7, 5.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Сопла-вырезы на корме с янтарным отсветом
      ctx.strokeStyle = 'rgba(255,176,60,0.75)';
      ctx.lineWidth = 1.1;
      [[73, 15], [75, 20], [73, 25]].forEach((v) => {
        ctx.beginPath();
        ctx.moveTo(v[0], v[1]);
        ctx.lineTo(v[0] + 4, v[1]);
        ctx.stroke();
      });

      // Контур
      ctx.strokeStyle = skin.dark;
      ctx.lineWidth = 1.4;
      path(ctx, hull);
      ctx.stroke();

      tex.refresh();
    }

    // --- Крыло (22x11): бронированное лезвие-плавник, корень слева ---
    {
      const W = 22;
      const H = 11;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-ray-wing', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo(1, 3.4);
      ctx.quadraticCurveTo(11, 0.4, 21, 4.4);
      ctx.lineTo(17.2, 5.6);
      ctx.lineTo(18.2, 7.0);
      ctx.lineTo(13.6, 7.0);
      ctx.lineTo(14.0, 8.5);
      ctx.lineTo(9.2, 8.4);
      ctx.quadraticCurveTo(4.4, 8.2, 1, 7.4);
      ctx.closePath();

      const g = ctx.createLinearGradient(0, 1, 22, 10);
      g.addColorStop(0, skin.mid);
      g.addColorStop(0.55, skin.top);
      g.addColorStop(1, skin.mid);
      ctx.fillStyle = g;
      ctx.fill();

      // Рёбра жёсткости крыла
      ctx.strokeStyle = 'rgba(5,8,6,0.65)';
      ctx.lineWidth = 0.7;
      [5, 10, 15].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, 3.2 - x * 0.06);
        ctx.quadraticCurveTo(x + 1.4, 5.6, x, 8.0);
        ctx.stroke();
      });
      // Кислотная прожилка и светлая ведущая кромка
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(2.5, 5.4);
      ctx.quadraticCurveTo(11, 4.0, 19, 4.8);
      ctx.stroke();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(2, 3.0);
      ctx.quadraticCurveTo(11, 0.6, 19.5, 4.0);
      ctx.stroke();
      // Шарнирный сустав у корня
      ctx.fillStyle = 'rgb(30,40,33)';
      ctx.beginPath();
      ctx.arc(2.2, 5.4, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(4,7,5,0.9)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(2.2, 5.4, 2.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(2.2, 5.4, 0.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = skin.dark;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(1, 3.4);
      ctx.quadraticCurveTo(11, 0.4, 21, 4.4);
      ctx.stroke();

      tex.refresh();
    }

    // --- Сегмент хвоста (18x9) и жало (22x10) ---
    {
      const W = 18;
      const H = 9;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-ray-tail', W * S, H * S);
      ctx.scale(S, S);
      ctx.beginPath();
      ctx.moveTo(0.8, 2.4);
      ctx.quadraticCurveTo(9, 1.3, 17.4, 4.4);
      ctx.quadraticCurveTo(9, 7.7, 0.8, 6.6);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 0, 8);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.5, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,6,0.7)';
      ctx.lineWidth = 0.7;
      [5.5, 11].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, 1.8);
        ctx.quadraticCurveTo(x + 1.2, 4.5, x, 7.2);
        ctx.stroke();
      });
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(2, 4.5);
      ctx.quadraticCurveTo(9, 4.0, 16, 4.5);
      ctx.stroke();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(1.5, 2.2);
      ctx.quadraticCurveTo(9, 1.2, 16.5, 4.0);
      ctx.stroke();
      tex.refresh();
    }
    {
      const W = 22;
      const H = 10;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-ray-sting', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(1, 3.2);
      ctx.quadraticCurveTo(9, 1.0, 16, 2.4);
      ctx.quadraticCurveTo(21, 3.4, 21.6, 8.8);
      ctx.quadraticCurveTo(17, 5.0, 12, 5.2);
      ctx.quadraticCurveTo(5, 5.4, 1, 6.8);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 22, 9);
      g.addColorStop(0, skin.mid);
      g.addColorStop(0.6, skin.top);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(3, 4.6);
      ctx.quadraticCurveTo(13, 3.4, 20, 6.6);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(20.6, 8.2, 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = skin.dark;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(1, 3.2);
      ctx.quadraticCurveTo(9, 1.0, 16, 2.4);
      ctx.stroke();
      tex.refresh();
    }

    // --- Жвала (20x9): серповидный клык, шарнир справа ---
    {
      const W = 20;
      const H = 9;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-ray-jaw', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(18.5, 2.2);
      ctx.quadraticCurveTo(10, 1.2, 1.6, 4.2);
      ctx.lineTo(5.2, 4.6);
      ctx.lineTo(3.2, 6.2);
      ctx.lineTo(7.8, 5.0);
      ctx.lineTo(6.2, 7.4);
      ctx.lineTo(11.4, 5.6);
      ctx.lineTo(10.6, 8.0);
      ctx.lineTo(18.5, 6.8);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 20, 8);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.55, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(17.5, 2.6);
      ctx.quadraticCurveTo(10, 1.7, 2.6, 4.0);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(2.2, 4.3, 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgb(34,46,37)';
      ctx.beginPath();
      ctx.arc(18.2, 4.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(4,7,5,0.9)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(18.2, 4.5, 2.4, 0, Math.PI * 2);
      ctx.stroke();
      tex.refresh();
    }
  },

  // --- Матка улья: тело, лапа, клешня, жвалы, яйцеклад -------------------
  _drawBossHive(scene) {
    const S = CFG.art.texScale;
    const skin = BOSS_SKINS.hive;
    const path = (ctx, pts) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };

    // --- Тело (86x86): раздутая матка, пасть слева, капсулы справа ---
    {
      const W = 86;
      const H = 86;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-hive', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const body = [
        [10, 43], [12, 34], [16, 27], [24, 20], [34, 13], [46, 9], [58, 8],
        [70, 12], [79, 22], [82, 32], [80, 40], [83, 47], [81, 56], [77, 66],
        [68, 75], [56, 80], [44, 82], [32, 78], [22, 70], [15, 60], [12, 51]
      ];
      const g = ctx.createLinearGradient(8, 8, 80, 82);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.45, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      path(ctx, body);
      ctx.fill();

      // Складки-мембраны на брюхе
      ctx.strokeStyle = 'rgba(5,8,4,0.6)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(36, 12);
      ctx.quadraticCurveTo(52, 30, 50, 44);
      ctx.quadraticCurveTo(48, 62, 34, 78);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(58, 9);
      ctx.quadraticCurveTo(70, 30, 64, 46);
      ctx.quadraticCurveTo(60, 66, 54, 80);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(44, 82);
      ctx.quadraticCurveTo(46, 58, 48, 44);
      ctx.stroke();

      // Выводковые капсулы — светящиеся яйца внутри плоти
      const pods = [
        [54, 27, 8.5, 7], [68, 39, 7.5, 9], [60, 57, 8.5, 7.5],
        [45, 66, 7, 7], [72, 57, 6, 6.5]
      ];
      pods.forEach((p) => {
        const podG = ctx.createRadialGradient(p[0] - 1.6, p[1] - 1.6, 0, p[0], p[1], p[2]);
        podG.addColorStop(0, 'rgba(238,255,190,0.95)');
        podG.addColorStop(0.45, 'rgba(186,255,100,0.8)');
        podG.addColorStop(1, 'rgba(70,120,36,0.25)');
        ctx.fillStyle = podG;
        ctx.beginPath();
        ctx.ellipse(p[0], p[1], p[2], p[3], 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(8,12,6,0.7)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(p[0], p[1], p[2], p[3], 0.2, 0, Math.PI * 2);
        ctx.stroke();
        // Тёмная жилка-зародыш внутри
        ctx.fillStyle = 'rgba(24,36,16,0.55)';
        ctx.beginPath();
        ctx.ellipse(p[0] + 1, p[1] - 0.5, p[2] * 0.32, p[3] * 0.38, 0.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Кислотные прожилки по краям тела
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(20, 28);
      ctx.quadraticCurveTo(32, 14, 52, 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(22, 66);
      ctx.quadraticCurveTo(40, 80, 62, 74);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      [[30, 18], [44, 12], [36, 73], [52, 77], [68, 68]].forEach((p) => {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 0.9, 0, Math.PI * 2);
        ctx.fill();
      });

      // Пасть: тёмная глотка, кислотное горло и радиальные клыки
      const mx = 24;
      const my = 43;
      const mr = 12;
      ctx.fillStyle = 'rgb(3,5,2)';
      ctx.beginPath();
      ctx.ellipse(mx, my, mr, mr * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      const throat = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 0.95);
      throat.addColorStop(0, 'rgba(190,255,110,0.95)');
      throat.addColorStop(0.55, 'rgba(130,235,70,0.45)');
      throat.addColorStop(1, 'rgba(96,190,40,0)');
      ctx.fillStyle = throat;
      ctx.beginPath();
      ctx.ellipse(mx, my, mr * 0.86, mr * 0.76, 0, 0, Math.PI * 2);
      ctx.fill();
      // Клыки от края к центру
      ctx.fillStyle = 'rgba(224,244,206,0.9)';
      const teeth = 12;
      for (let i = 0; i < teeth; i++) {
        const a = (i / teeth) * Math.PI * 2;
        const dw = (Math.PI * 2) / teeth / 2.8;
        ctx.beginPath();
        ctx.moveTo(mx + Math.cos(a - dw) * mr * 0.96, my + Math.sin(a - dw) * mr * 0.86);
        ctx.lineTo(mx + Math.cos(a + dw) * mr * 0.96, my + Math.sin(a + dw) * mr * 0.86);
        ctx.lineTo(mx + Math.cos(a) * mr * 0.55, my + Math.sin(a) * mr * 0.48);
        ctx.closePath();
        ctx.fill();
      }
      // Мясистый ободок пасти
      ctx.strokeStyle = 'rgba(226,240,186,0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(mx, my, mr + 1.6, mr * 0.9 + 1.6, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Контур и светлая кромка сверху
      ctx.strokeStyle = skin.dark;
      ctx.lineWidth = 1.5;
      path(ctx, body);
      ctx.stroke();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(18, 25);
      ctx.quadraticCurveTo(40, 8, 68, 12);
      ctx.stroke();

      tex.refresh();
    }

    // --- Сегмент лапы (26x10): хитиновая нога с шипами, сустав слева ---
    {
      const W = 26;
      const H = 10;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-hive-limb', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(1.5, 3.2);
      ctx.quadraticCurveTo(12, 1.6, 25, 4.2);
      ctx.lineTo(25, 5.8);
      ctx.quadraticCurveTo(12, 8.4, 1.5, 6.8);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 0, 9);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.5, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.fill();
      // Шипы на нижней стороне
      ctx.fillStyle = 'rgb(18,24,14)';
      [[8, 7.2], [15, 7.4], [21, 6.8]].forEach((sp) => {
        ctx.beginPath();
        ctx.moveTo(sp[0] - 1.8, sp[1]);
        ctx.lineTo(sp[0], sp[1] + 2.6);
        ctx.lineTo(sp[0] + 1.8, sp[1]);
        ctx.closePath();
        ctx.fill();
      });
      // Кольца сегментов и прожилка
      ctx.strokeStyle = 'rgba(6,9,5,0.65)';
      ctx.lineWidth = 0.8;
      [9, 17].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, 2.4);
        ctx.lineTo(x, 7.6);
        ctx.stroke();
      });
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(4, 3.0);
      ctx.quadraticCurveTo(13, 2.0, 23, 4.0);
      ctx.stroke();
      ctx.fillStyle = 'rgb(32,42,24)';
      ctx.beginPath();
      ctx.arc(3, 5, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,4,0.9)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(3, 5, 2.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(3, 5, 0.8, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }

    // --- Клешня лапы (20x12): двузубый хватательный коготь, корень слева ---
    {
      const W = 20;
      const H = 12;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-hive-claw', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const draw = (dir) => {
        ctx.beginPath();
        ctx.moveTo(1.5, 6);
        ctx.quadraticCurveTo(9, 6 + dir * 2.4, 18.6, 6 + dir * 4.4);
        ctx.quadraticCurveTo(11, 6 + dir * 1.4, 3, 6 - dir * 0.9);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, 1, 20, 11);
        g.addColorStop(0, skin.mid);
        g.addColorStop(0.6, skin.top);
        g.addColorStop(1, skin.deep);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = 'rgba(5,8,4,0.85)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      };
      draw(-1);
      draw(1);
      // Кислотные кончики
      ctx.fillStyle = skin.veinDot;
      [[18.2, 1.6], [18.2, 10.4]].forEach((p) => {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 0.9, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = 'rgb(30,40,22)';
      ctx.beginPath();
      ctx.arc(2.4, 6, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,4,0.9)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(2.4, 6, 2.6, 0, Math.PI * 2);
      ctx.stroke();
      tex.refresh();
    }

    // --- Жвала матки (22x10): зубчатый серп, шарнир справа ---
    {
      const W = 22;
      const H = 10;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-hive-jaw', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(20.5, 2.4);
      ctx.quadraticCurveTo(11, 1.0, 1.6, 4.6);
      ctx.lineTo(5.6, 5.0);
      ctx.lineTo(3.6, 6.8);
      ctx.lineTo(8.6, 5.6);
      ctx.lineTo(7.0, 8.2);
      ctx.lineTo(12.8, 6.2);
      ctx.lineTo(12.2, 8.8);
      ctx.lineTo(20.5, 7.2);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 22, 9);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.55, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(19.5, 2.8);
      ctx.quadraticCurveTo(11, 1.6, 2.6, 4.4);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(2.2, 4.6, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgb(32,42,24)';
      ctx.beginPath();
      ctx.arc(20, 4.8, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,4,0.9)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(20, 4.8, 2.4, 0, Math.PI * 2);
      ctx.stroke();
      tex.refresh();
    }

    // --- Сегмент яйцеклада (22x7) и его светящийся наконечник (18x8) ---
    {
      const W = 22;
      const H = 7;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-hive-tendril', W * S, H * S);
      ctx.scale(S, S);
      ctx.globalAlpha = 0.9;
      const g = ctx.createLinearGradient(0, 1, 0, 6);
      g.addColorStop(0, 'rgb(96,110,70)');
      g.addColorStop(0.5, 'rgb(42,54,34)');
      g.addColorStop(1, 'rgb(12,16,10)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0.8, 2.6);
      ctx.quadraticCurveTo(11, 1.6, 21, 3.2);
      ctx.lineTo(21, 3.8);
      ctx.quadraticCurveTo(11, 5.4, 0.8, 4.4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(1.5, 3.5);
      ctx.quadraticCurveTo(11, 2.8, 20, 3.5);
      ctx.stroke();
      // Кольца-перетяжки
      ctx.strokeStyle = 'rgba(6,9,4,0.6)';
      ctx.lineWidth = 0.7;
      [6.5, 12.5, 18].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, 2.2);
        ctx.lineTo(x, 4.8);
        ctx.stroke();
      });
      tex.refresh();
    }
    {
      const W = 18;
      const H = 8;
      const { tex, ctx } = this._canvasTexture(scene, 'boss-hive-tendril-tip', W * S, H * S);
      ctx.scale(S, S);
      ctx.fillStyle = 'rgb(38,50,32)';
      ctx.beginPath();
      ctx.moveTo(0.8, 3.4);
      ctx.quadraticCurveTo(6, 2.6, 11, 4);
      ctx.quadraticCurveTo(6, 5.4, 0.8, 4.6);
      ctx.closePath();
      ctx.fill();
      // Светящаяся капсула-яйцеклад на конце
      const bulb = ctx.createRadialGradient(12.4, 4, 0, 12.4, 4, 5);
      bulb.addColorStop(0, 'rgba(240,255,200,0.98)');
      bulb.addColorStop(0.45, 'rgba(190,255,100,0.9)');
      bulb.addColorStop(1, 'rgba(96,160,50,0.15)');
      ctx.fillStyle = bulb;
      ctx.beginPath();
      ctx.ellipse(12.6, 4, 4.4, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,12,5,0.8)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.ellipse(12.6, 4, 4.4, 3.4, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Кислотная капля на кончике
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(16.6, 5.6, 1.0, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }
  },

  // --- Супербосс «Гладилус»: три палитры внешности ----------------------
  // Тело, сегмент руки, клинок, жвала и плавник-шип. Выбор палитры,
  // число плавников и дополнительных клинков на спине — случайные,
  // поэтому каждая встреча с Гладилусом выглядит по-своему.
  _createGladius(scene) {
    if (scene.textures.exists('gladius-body-steel')) return;
    GLADIUS_SKINS.forEach((skin) => this._drawGladiusSkin(scene, skin));
  },

  _drawGladiusSkin(scene, skin) {
    const S = CFG.art.texScale;
    const key = skin.key;
    const path = (ctx, pts) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };

    // --- Тело (96x70): бронированный торс-гладиатор, морда слева ---
    {
      const W = 96;
      const H = 70;
      const { tex, ctx } = this._canvasTexture(scene, 'gladius-body-' + key, W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const body = [
        [6, 35], [10, 24], [18, 16], [28, 10], [40, 7], [54, 6], [68, 9],
        [80, 15], [90, 25], [93, 35], [90, 45], [80, 55], [68, 61],
        [54, 64], [40, 63], [28, 60], [18, 54], [10, 46]
      ];
      const g = ctx.createLinearGradient(10, 6, 86, 64);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.45, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      path(ctx, body);
      ctx.fill();

      // Панцирные пластины: дуги поперёк торса
      ctx.strokeStyle = 'rgba(5,8,6,0.65)';
      ctx.lineWidth = 1.1;
      [38, 50, 62, 74].forEach((x, i) => {
        ctx.beginPath();
        ctx.moveTo(x, 9 + i * 1.2);
        ctx.quadraticCurveTo(x + 5, 35, x, 61 - i * 1.2);
        ctx.stroke();
      });
      // Продольный гребень и рёбра
      ctx.strokeStyle = 'rgba(6,10,7,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(30, 35);
      ctx.quadraticCurveTo(60, 32, 90, 35);
      ctx.stroke();
      // Светлая кромка сверху и снизу
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(16, 20);
      ctx.quadraticCurveTo(46, 5.5, 80, 16);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(16, 50);
      ctx.quadraticCurveTo(46, 64.5, 80, 54);
      ctx.stroke();

      // Плечевые гнёзда под руки-клинки
      [[54, 14], [54, 56]].forEach((sock) => {
        ctx.fillStyle = 'rgb(24,32,24)';
        ctx.beginPath();
        ctx.arc(sock[0], sock[1], 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(5,8,6,0.9)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(sock[0], sock[1], 4.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = skin.veinDot;
        ctx.beginPath();
        ctx.arc(sock[0], sock[1], 1.2, 0, Math.PI * 2);
        ctx.fill();
      });

      // Кислотные прожилки и узелки на панцире
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(40, 18);
      ctx.quadraticCurveTo(52, 30, 46, 44);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(66, 12);
      ctx.quadraticCurveTo(74, 30, 68, 54);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      [[42, 20], [49, 34], [44, 50], [70, 18], [73, 36], [69, 52]].forEach((p) => {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 0.9, 0, Math.PI * 2);
        ctx.fill();
      });

      // Три светящихся глаза-щели на «шлеме» слева
      ctx.fillStyle = skin.veinDot;
      [[19, 25, -0.5], [15.5, 35, 0], [19, 45, 0.5]].forEach((e) => {
        ctx.beginPath();
        ctx.ellipse(e[0], e[1], 2.6, 1.0, e[2], 0, Math.PI * 2);
        ctx.fill();
      });

      // Пасть: тёмная полость, кислотное горло, клыки
      const mx = 28;
      const my = 35;
      const mr = 10;
      ctx.fillStyle = 'rgb(3,5,3)';
      ctx.beginPath();
      ctx.ellipse(mx, my, mr, mr * 0.88, 0, 0, Math.PI * 2);
      ctx.fill();
      const throat = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 0.95);
      throat.addColorStop(0, 'rgba(200,255,120,0.95)');
      throat.addColorStop(0.55, 'rgba(130,235,70,0.45)');
      throat.addColorStop(1, 'rgba(96,190,40,0)');
      ctx.fillStyle = throat;
      ctx.beginPath();
      ctx.ellipse(mx, my, mr * 0.84, mr * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(228,246,212,0.92)';
      const teeth = 11;
      for (let i = 0; i < teeth; i++) {
        const a = (i / teeth) * Math.PI * 2;
        const dw = (Math.PI * 2) / teeth / 2.8;
        ctx.beginPath();
        ctx.moveTo(mx + Math.cos(a - dw) * mr * 0.96, my + Math.sin(a - dw) * mr * 0.84);
        ctx.lineTo(mx + Math.cos(a + dw) * mr * 0.96, my + Math.sin(a + dw) * mr * 0.84);
        ctx.lineTo(mx + Math.cos(a) * mr * 0.54, my + Math.sin(a) * mr * 0.46);
        ctx.closePath();
        ctx.fill();
      }

      // Контур
      ctx.strokeStyle = 'rgba(4,7,4,0.95)';
      ctx.lineWidth = 1.5;
      path(ctx, body);
      ctx.stroke();

      tex.refresh();
    }

    // --- Сегмент руки (28x12): хитиновая броня с суставом слева ---
    {
      const W = 28;
      const H = 12;
      const { tex, ctx } = this._canvasTexture(scene, 'gladius-arm-' + key, W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(2, 4.2);
      ctx.quadraticCurveTo(13, 2.0, 26.5, 4.8);
      ctx.lineTo(26.5, 7.2);
      ctx.quadraticCurveTo(13, 10.2, 2, 7.8);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 2, 0, 10);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.5, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,6,0.65)';
      ctx.lineWidth = 0.8;
      [10, 18].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, 2.6);
        ctx.lineTo(x, 9.4);
        ctx.stroke();
      });
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(4, 4.0);
      ctx.quadraticCurveTo(14, 2.4, 25, 4.6);
      ctx.stroke();
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(5, 6.2);
      ctx.quadraticCurveTo(14, 5.6, 24, 6.2);
      ctx.stroke();
      // Шарнирный сустав
      ctx.fillStyle = 'rgb(28,38,28)';
      ctx.beginPath();
      ctx.arc(3.4, 6, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,6,0.9)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(3.4, 6, 3.0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(3.4, 6, 1.0, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }

    // --- Клинок (46x14): длинное лезвие с яркой режущей кромкой ---
    {
      const W = 46;
      const H = 14;
      const { tex, ctx } = this._canvasTexture(scene, 'gladius-blade-' + key, W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Основа клинка
      ctx.beginPath();
      ctx.moveTo(4, 4.0);
      ctx.quadraticCurveTo(20, 1.4, 39, 3.4);
      ctx.quadraticCurveTo(45, 4.4, 45.6, 7.4);
      ctx.quadraticCurveTo(41, 10.2, 32, 10.6);
      ctx.lineTo(27, 8.6);
      ctx.lineTo(23, 11.4);
      ctx.lineTo(18, 9.6);
      ctx.quadraticCurveTo(10, 10.4, 4, 9.8);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 2, 0, 11);
      g.addColorStop(0, skin.bladeDark);
      g.addColorStop(0.5, skin.blade);
      g.addColorStop(1, skin.bladeDark);
      ctx.fillStyle = g;
      ctx.fill();
      // Режущая кромка — светлая полоса по низу
      ctx.strokeStyle = skin.bladeEdge;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(7, 8.6);
      ctx.quadraticCurveTo(24, 9.2, 43.5, 7.2);
      ctx.stroke();
      // Тёмное ребро жёсткости и насечки
      ctx.strokeStyle = 'rgba(5,8,6,0.6)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(6, 5.4);
      ctx.quadraticCurveTo(22, 3.6, 40, 5.0);
      ctx.stroke();
      // Кислотная прожилка к острию
      ctx.strokeStyle = skin.vein;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(8, 6.8);
      ctx.quadraticCurveTo(24, 6.4, 40, 6.0);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      [[18, 6.4], [28, 6.2], [38, 5.8]].forEach((p) => {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 0.8, 0, Math.PI * 2);
        ctx.fill();
      });
      // Крепление к руке
      ctx.fillStyle = 'rgb(30,40,30)';
      ctx.beginPath();
      ctx.arc(3.6, 7, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,6,0.9)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(3.6, 7, 3.0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(4,7,4,0.9)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(4, 4.0);
      ctx.quadraticCurveTo(20, 1.4, 39, 3.4);
      ctx.quadraticCurveTo(45, 4.4, 45.6, 7.4);
      ctx.stroke();
      tex.refresh();
    }

    // --- Жвала (24x12): серп с зубьями, шарнир справа ---
    {
      const W = 24;
      const H = 12;
      const { tex, ctx } = this._canvasTexture(scene, 'gladius-jaw-' + key, W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(22.5, 2.6);
      ctx.quadraticCurveTo(12, 1.0, 1.6, 5.2);
      ctx.lineTo(6.0, 5.6);
      ctx.lineTo(3.8, 7.8);
      ctx.lineTo(9.4, 6.4);
      ctx.lineTo(7.6, 9.6);
      ctx.lineTo(14.0, 7.2);
      ctx.lineTo(13.4, 10.4);
      ctx.lineTo(22.5, 8.4);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 24, 11);
      g.addColorStop(0, skin.top);
      g.addColorStop(0.55, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(21.5, 3.0);
      ctx.quadraticCurveTo(12, 1.6, 2.8, 4.8);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(2.4, 5.0, 1.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgb(30,40,28)';
      ctx.beginPath();
      ctx.arc(22, 5.4, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,6,0.9)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(22, 5.4, 2.8, 0, Math.PI * 2);
      ctx.stroke();
      tex.refresh();
    }

    // --- Плавник-шип (22x10): гребень на спине ---
    {
      const W = 22;
      const H = 10;
      const { tex, ctx } = this._canvasTexture(scene, 'gladius-fin-' + key, W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(1.2, 3.4);
      ctx.quadraticCurveTo(9, 1.2, 20.6, 2.6);
      ctx.quadraticCurveTo(13, 6.2, 1.2, 6.6);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 1, 22, 9);
      g.addColorStop(0, skin.mid);
      g.addColorStop(0.55, skin.top);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,6,0.65)';
      ctx.lineWidth = 0.6;
      [7, 12, 17].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, 1.8);
        ctx.lineTo(x - 1, 6.0);
        ctx.stroke();
      });
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(2, 3.2);
      ctx.quadraticCurveTo(9, 1.6, 19.5, 2.6);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(19.6, 3.0, 0.8, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
    }
  }
});
