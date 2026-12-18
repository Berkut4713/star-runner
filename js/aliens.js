// Текстуры ксеноморфов: «бегун» и «воин».
// Отдельный модуль — твари рисуются в 2x разрешении (CFG.art.texScale),
// поэтому спрайты в игре показываются с масштабом 1/texScale.
// Все координаты ниже — в логических пикселях текстуры.

// Варианты окраса: тёмные, но заметно разные между собой.
// top/mid/deep — градиент хитина, rim — светлая кромка, vein — кислотные прожилки,
// pattern — рисунок панциря (полосы или крапины), glow — цвет свечения.
const ALIEN_SKINS = [
  {
    key: '',
    top: 'rgb(104,118,92)',
    mid: 'rgb(52,62,48)',
    deep: 'rgb(10,13,10)',
    rim: 'rgba(200,226,180,0.55)',
    vein: 'rgba(155,255,77,0.5)',
    veinDot: 'rgba(155,255,77,0.85)',
    pattern: 'none',
    band: 'rgba(0,0,0,0)',
    spotDark: 'rgba(0,0,0,0)',
    spotLight: 'rgba(0,0,0,0)',
    glow: 0x9bff4d
  },
  {
    // светлее, тёплый оливковый отлив, косые полосы по панцирю
    key: '-1',
    top: 'rgb(136,146,106)',
    mid: 'rgb(74,84,60)',
    deep: 'rgb(18,22,15)',
    rim: 'rgba(228,238,190,0.5)',
    vein: 'rgba(186,255,116,0.5)',
    veinDot: 'rgba(200,255,140,0.85)',
    pattern: 'bands',
    band: 'rgba(18,24,14,0.26)',
    spotDark: 'rgba(0,0,0,0)',
    spotLight: 'rgba(0,0,0,0)',
    glow: 0xc2ff6a
  },
  {
    // темнее и холоднее, мелкая крапина на хитине
    key: '-2',
    top: 'rgb(86,100,98)',
    mid: 'rgb(42,50,50)',
    deep: 'rgb(8,11,12)',
    rim: 'rgba(182,210,198,0.45)',
    vein: 'rgba(136,255,124,0.45)',
    veinDot: 'rgba(150,255,140,0.8)',
    pattern: 'spots',
    band: 'rgba(0,0,0,0)',
    spotDark: 'rgba(4,7,7,0.42)',
    spotLight: 'rgba(196,216,200,0.14)',
    glow: 0x8aff8a
  },
  {
    // тёплый бурый, с тёмными косыми полосами
    key: '-3',
    top: 'rgb(122,108,84)',
    mid: 'rgb(66,56,42)',
    deep: 'rgb(14,12,10)',
    rim: 'rgba(224,208,176,0.45)',
    vein: 'rgba(196,255,120,0.42)',
    veinDot: 'rgba(210,255,150,0.8)',
    pattern: 'bands',
    band: 'rgba(30,22,14,0.32)',
    spotDark: 'rgba(0,0,0,0)',
    spotLight: 'rgba(0,0,0,0)',
    glow: 0xd6ff5a
  }
];

// Сколько вариантов окраса доступно игре и сами данные (ключи, цвет свечения)
Art.ALIEN_SKINS = ALIEN_SKINS;
Art.ALIEN_SKIN_COUNT = ALIEN_SKINS.length;

// Геометрия пасти бегуна. Нижняя челюсть — отдельная текстура
// (drone-jaw), которая в игре вращается вокруг шарнира:
//   w, h   — размер текстуры в логических пикселях;
//   hx, hy — точка шарнира в тех же координатах (она же origin спрайта);
//   sign   — направление раскрыва: -1 морда смотрит влево, +1 вправо.
// Полость пасти на текстуре головы нарисована ровно по силуэту челюсти,
// поэтому в закрытом положении челюсть её полностью перекрывает.
Art.JAW = {
  drone: { w: 56, h: 38, hx: 20.5, hy: 17.5, sign: -1 },
};

// Изогнутый клык: dir = 1 вниз, -1 вверх.
// Форма с крючком на конце выглядит злее прямого треугольника.
function alienFang(ctx, x, y, w, h, dir) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + w * 0.18, y + dir * h * 0.72, x + w * 0.5, y + dir * h);
  ctx.quadraticCurveTo(x + w * 0.86, y + dir * h * 0.45, x + w, y);
  ctx.closePath();
  ctx.fill();
}

// Путь по точкам: общий помощник для всех текстур
function alienPath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

Object.assign(Art, {
  // Рисунок панциря (поверх заливки, с обрезкой по силуэту)
  _alienPattern(ctx, pts, skin) {
    if (!skin || skin.pattern === 'none') return;
    ctx.save();
    alienPath(ctx, pts);
    ctx.clip();

    if (skin.pattern === 'bands') {
      ctx.strokeStyle = skin.band;
      ctx.lineWidth = 3.2;
      for (let i = -4; i < 16; i++) {
        ctx.beginPath();
        ctx.moveTo(-12 + i * 7, -6);
        ctx.lineTo(i * 7 + 2, 62);
        ctx.stroke();
      }
    } else if (skin.pattern === 'spots') {
      for (let i = 0; i < 30; i++) {
        const x = Math.random() * 96;
        const y = Math.random() * 62;
        const r = 0.6 + Math.random() * 1.8;
        ctx.fillStyle = Math.random() > 0.45 ? skin.spotDark : skin.spotLight;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.8, Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  },

  // Мелкие хитиновые чешуйки: ряды коротких дуг по панцирю
  _alienScales(ctx, x0, x1, y0, y1, step, color) {
    ctx.lineWidth = 0.35;
    for (let y = y0; y <= y1; y += step) {
      for (let x = x0; x <= x1; x += step * 1.5) {
        // Каждая чешуйка чуть светлее сверху и темнее снизу
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, step * 0.42, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(198,220,180,0.10)';
        ctx.beginPath();
        ctx.arc(x, y - 0.15, step * 0.34, Math.PI * 0.2, Math.PI * 0.8);
        ctx.stroke();
      }
    }
  },

  // --- Лёгкий ксеноморф-«бегун»: голова смотрит влево -----------------
  // Вытянутый торс, длинный череп с распахнутой пастью, шипы по спине
  // и когтистые конечности. Для каждого окраса — своя текстура.
  _createDrone(scene) {
    ALIEN_SKINS.forEach((skin) => this._drawDroneSkin(scene, skin));
  },

  _drawDroneSkin(scene, skin) {
    const W = CFG.art.droneWidth; // 56
    const H = CFG.art.droneHeight; // 38
    const cy = H / 2; // 19
    const S = CFG.art.texScale;
    const { tex, ctx } = this._canvasTexture(scene, 'drone' + skin.key, W * S, H * S);

    ctx.scale(S, S);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const path = (pts) => alienPath(ctx, pts);

    // ===== Шипы по спине: чем дальше, тем острее =====
    ctx.fillStyle = 'rgb(22,28,22)';
    const spikes = [
      [30, cy - 7, 34, cy - 16, 38, cy - 6],
      [36, cy - 6, 41, cy - 15, 44, cy - 5],
      [42, cy - 5, 47, cy - 12, 49, cy - 3],
      [47, cy - 3, 52, cy - 9, 53, cy - 1]
    ];
    spikes.forEach((sp) => {
      path([[sp[0], sp[1]], [sp[2], sp[3]], [sp[4], sp[5]]]);
      ctx.fill();
    });

    // ===== Торс: низкий, вытянутый, с наклонными сегментами =====
    const body = [
      [22, cy - 5],
      [27, cy - 9],
      [34, cy - 8],
      [41, cy - 6],
      [47, cy - 4],
      [50, cy + 1],
      [47, cy + 5],
      [40, cy + 7],
      [31, cy + 6],
      [24, cy + 1]
    ];
    const shell = ctx.createLinearGradient(0, cy - 9, 0, cy + 7);
    shell.addColorStop(0, skin.top);
    shell.addColorStop(0.3, skin.mid);
    shell.addColorStop(1, skin.deep);
    ctx.fillStyle = shell;
    path(body);
    ctx.fill();

    // Индивидуальный рисунок панциря (полосы / крапины)
    this._alienPattern(ctx, body, skin);

    // Чешуйки на панцире (тонкая фактура хитина)
    this._alienScales(ctx, 26, 47, cy - 7, cy + 4, 2.6, 'rgba(6,9,7,0.32)');

    // Сегменты панциря: наклонные рёбра
    ctx.strokeStyle = 'rgba(4,6,4,0.9)';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 4; i++) {
      const x = 28 + i * 5;
      ctx.beginPath();
      ctx.moveTo(x, cy - 8 + i * 0.7);
      ctx.lineTo(x - 3, cy + 6 - i * 0.4);
      ctx.stroke();
    }

    // Микрошипы по кромке панциря
    ctx.fillStyle = 'rgba(22,28,22,0.9)';
    for (let i = 0; i < 6; i++) {
      const sx = 26 + i * 4;
      ctx.beginPath();
      ctx.moveTo(sx, cy - 7.6 + i * 0.5);
      ctx.lineTo(sx + 1.2, cy - 10.6 + i * 0.5);
      ctx.lineTo(sx + 2.6, cy - 7.2 + i * 0.5);
      ctx.closePath();
      ctx.fill();
    }

    // Кислотные прожилки вдоль панциря
    ctx.strokeStyle = skin.vein;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(27, cy - 3);
    ctx.lineTo(37, cy - 5);
    ctx.lineTo(47, cy - 2);
    ctx.stroke();
    // Ответвления прожилок
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(33, cy - 4);
    ctx.lineTo(35, cy - 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(42, cy - 4.5);
    ctx.lineTo(41, cy - 1);
    ctx.stroke();

    ctx.fillStyle = skin.veinDot;
    [[30, cy - 3.5], [40, cy - 4], [46, cy - 1.5], [35, cy - 1.2]].forEach((p) => {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 0.9, 0, Math.PI * 2);
      ctx.fill();
    });

    // ===== Шея: тёмный клин между головой и телом =====
    // Заходит под затылок, чтобы между черепом и торсом не было просвета
    ctx.fillStyle = 'rgb(14,18,14)';
    path([[17, cy - 4], [30, cy - 4], [30, cy + 7], [18, cy + 6]]);
    ctx.fill();

    // ===== Голова: длинный череп со сдвинутым назад гребнем =====
    // Нижняя челюсть — отдельная текстура 'drone-jaw': в игре она
    // вращается вокруг шарнира, поэтому пасть может открываться.
    const hingeX = 20.5;
    const hingeY = cy - 1.5;

    // Верхняя часть головы: вытянутый купол, переходящий назад в гребень,
    // узкая морда и верхняя челюсть. Длинный затылок — главный признак
    // ксеноморфа: короткий круглый череп сразу читался бы как морда зверя.
    const skull = [
      [-2, cy - 4.5],
      [4, cy - 10],
      [12, cy - 13],
      [22, cy - 13.5],
      [31, cy - 11.5],
      [35, cy - 8.5],
      [34, cy - 4.5],
      [30, cy - 1],
      [24, cy + 0.5],
      [hingeX, hingeY],
      [13, cy - 3.4],
      [4, cy - 4.3]
    ];
    const hg = ctx.createLinearGradient(0, cy - 13.5, 0, cy + 2);
    hg.addColorStop(0, skin.top);
    hg.addColorStop(0.45, skin.mid);
    hg.addColorStop(1, skin.deep);
    ctx.fillStyle = hg;
    path(skull);
    ctx.fill();
    ctx.strokeStyle = 'rgba(5,8,5,0.95)';
    ctx.lineWidth = 1.2;
    path(skull);
    ctx.stroke();

    // Продольные гребни вдоль купола — узнаваемый биомех
    ctx.strokeStyle = 'rgba(6,9,6,0.72)';
    ctx.lineWidth = 0.9;
    [[7, -11, 20, -13.2, 33, -9.5],
     [5, -9.2, 20, -11.4, 32, -7.2],
     [2, -6.8, 18, -9.2, 30, -5.2]].forEach((r) => {
      ctx.beginPath();
      ctx.moveTo(r[0], cy + r[1]);
      ctx.quadraticCurveTo(r[2], cy + r[3], r[4], cy + r[5]);
      ctx.stroke();
    });

    // Надбровный гребень над пастью
    ctx.strokeStyle = 'rgba(210,230,192,0.22)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0.5, cy - 6.2);
    ctx.quadraticCurveTo(11, cy - 7.4, 19.4, cy - 4.2);
    ctx.stroke();

    // ===== Пасть: тёмная полость повторяет силуэт нижней челюсти =====
    // Закрытая челюсть её полностью накрывает, при открытии видна глотка
    // с верхними клыками и внутренней челюстью.
    const jawSil = [
      [-2, cy - 4.5],
      [hingeX, hingeY],
      [19, cy + 5],
      [11, cy + 7.5],
      [3, cy + 6.5],
      [-2, cy + 4.5]
    ];
    ctx.fillStyle = 'rgb(3,5,3)';
    path(jawSil);
    ctx.fill();

    // Внутренние детали пасти — только внутри силуэта челюсти
    ctx.save();
    path(jawSil);
    ctx.clip();

    // Нёбо: багровые валики вдоль верхней челюсти
    ctx.strokeStyle = 'rgba(74,36,36,0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-2, cy - 2.4);
    ctx.quadraticCurveTo(9, cy + 0.4, 19.4, cy + 1.6);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(44,22,24,0.9)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-2, cy + 0.6);
    ctx.quadraticCurveTo(8, cy + 3.2, 17.6, cy + 3.8);
    ctx.stroke();

    // Кислотное горло — у шарнира, в глубине пасти
    const throat = ctx.createRadialGradient(16, cy + 2.5, 0, 16, cy + 2.5, 6.5);
    throat.addColorStop(0, 'rgba(155,255,77,0.7)');
    throat.addColorStop(1, 'rgba(155,255,77,0)');
    ctx.fillStyle = throat;
    ctx.beginPath();
    ctx.ellipse(16, cy + 2.5, 6, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Внутренняя челюсть: выдвигается из горла к кончику морды
    ctx.fillStyle = 'rgb(30,38,30)';
    path([[17, cy + 1.6], [6, cy + 0.6], [5, cy + 2.2], [17, cy + 3.6]]);
    ctx.fill();
    ctx.fillStyle = 'rgba(240,255,215,0.95)';
    for (let i = 0; i < 4; i++) {
      const tx = 7 + i * 2.4;
      const ty = cy + 0.8 + i * 0.14;
      alienFang(ctx, tx, ty, 1.3, 1.4, -1);
      alienFang(ctx, tx, ty + 1.6, 1.3, 1.0, 1);
    }
    ctx.restore();

    // Верхние клыки вдоль кромки верхней челюсти
    ctx.fillStyle = 'rgba(248,255,232,0.98)';
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const tx = 1 + t * 18;
      const ty = cy - 4.1 + t * 2.2;
      const len = 3.0 + 1.6 * Math.sin(t * Math.PI) - t * 0.4;
      alienFang(ctx, tx, ty, 1.8, len, 1);
    }
    // Клыки-«бивни» на углах пасти
    alienFang(ctx, -1.4, cy - 4.3, 2.3, 5.4, 1);
    alienFang(ctx, 18.6, cy - 2.2, 2.0, 4.0, 1);

    // Слюна: тонкие нити и капли под верхней челюстью
    ctx.strokeStyle = 'rgba(155,255,77,0.5)';
    ctx.lineWidth = 0.5;
    [[3, cy - 1.4, 3.6, cy + 1.6], [9.4, cy - 0.4, 9.8, cy + 2],
     [15, cy + 0.4, 14.6, cy + 2.6]].forEach((l) => {
      ctx.beginPath();
      ctx.moveTo(l[0], l[1]);
      ctx.lineTo(l[2], l[3]);
      ctx.stroke();
    });
    ctx.fillStyle = skin.veinDot;
    [[3.6, cy + 2.4], [9.8, cy + 2.8], [14.6, cy + 3.4]].forEach((p) => {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 0.7, 0, Math.PI * 2);
      ctx.fill();
    });

    // Блик по куполу черепа
    ctx.strokeStyle = skin.rim;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(1, cy - 6.4);
    ctx.quadraticCurveTo(13, cy - 12.8, 28, cy - 9.4);
    ctx.stroke();

    tex.refresh();
  },

  // --- Нижняя челюсть бегуна: отдельный спрайт с шарниром --------------
  // Силуэт в точности повторяет тёмную полость пасти на текстуре тела,
  // поэтому в закрытом положении пасть выглядит цельной.
  _createDroneJaw(scene) {
    ALIEN_SKINS.forEach((skin) => this._drawDroneJawSkin(scene, skin));
  },

  _drawDroneJawSkin(scene, skin) {
    const W = CFG.art.droneWidth; // 56
    const H = CFG.art.droneHeight; // 38
    const cy = H / 2; // 19
    const S = CFG.art.texScale;
    const { tex, ctx } = this._canvasTexture(scene, 'drone-jaw' + skin.key, W * S, H * S);

    ctx.scale(S, S);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const path = (pts) => alienPath(ctx, pts);
    const hingeX = 20.5;
    const hingeY = cy - 1.5;

    // Силуэт совпадает с полостью пасти на текстуре тела
    const jaw = [
      [-2, cy - 4.5],
      [hingeX, hingeY],
      [19, cy + 5],
      [11, cy + 7.5],
      [3, cy + 6.5],
      [-2, cy + 4.5]
    ];
    // Градиент — в тех же абсолютных координатах, что и у головы:
    // так на линии рта цвета стыкуются без шва.
    const jg = ctx.createLinearGradient(0, cy - 13.5, 0, cy + 2);
    jg.addColorStop(0, skin.top);
    jg.addColorStop(0.45, skin.mid);
    jg.addColorStop(1, skin.deep);
    ctx.fillStyle = jg;
    path(jaw);
    ctx.fill();
    ctx.strokeStyle = 'rgba(5,8,5,0.95)';
    ctx.lineWidth = 1.1;
    path(jaw);
    ctx.stroke();

    // Хитиновые рёбра вдоль челюсти
    ctx.strokeStyle = 'rgba(6,9,6,0.5)';
    ctx.lineWidth = 0.6;
    [[2, 4.2, 7, 6, 11, 5.4], [7, 6.4, 12, 7.8, 16, 6.2],
     [13, 6.2, 16, 7, 18.4, 4.6]].forEach((r) => {
      ctx.beginPath();
      ctx.moveTo(r[0], cy + r[1]);
      ctx.quadraticCurveTo(r[2], cy + r[3], r[4], cy + r[5]);
      ctx.stroke();
    });

    // Светлая кромка снизу
    ctx.strokeStyle = skin.rim;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-1, cy + 4.2);
    ctx.quadraticCurveTo(5, cy + 6.8, 11.5, cy + 7.2);
    ctx.quadraticCurveTo(16, cy + 6.8, 18.6, cy + 4.4);
    ctx.stroke();

    // Нижние клыки сидят внутри челюсти: в закрытом виде их не видно,
    // при раскрытии они цепляются за верхние.
    ctx.fillStyle = 'rgba(240,252,220,0.98)';
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const tx = 1.4 + t * 16.6;
      const ty = 15.36 + t * 2.22;
      const len = 1.0 + 0.5 * Math.sin(t * Math.PI);
      alienFang(ctx, tx, ty, 1.5, len, -1);
    }
    alienFang(ctx, -0.6, cy - 3.0, 1.8, 1.8, -1);
    alienFang(ctx, 18.6, cy - 1.0, 1.6, 1.6, -1);

    // Шарнир: тёмная складка хитина у угла пасти
    ctx.fillStyle = 'rgb(14,18,14)';
    ctx.beginPath();
    ctx.ellipse(hingeX - 1.2, hingeY + 1.1, 1.5, 1.7, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(196,220,178,0.18)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.arc(hingeX - 1.2, hingeY + 1.1, 1.5, -2.2, 0.6);
    ctx.stroke();

    // Подбородочные шипы и капли кислоты
    ctx.fillStyle = 'rgb(30,38,30)';
    [[6, cy + 6.8], [10.6, cy + 7.6], [14.6, cy + 6.8]].forEach((sp) => {
      ctx.beginPath();
      ctx.moveTo(sp[0], sp[1] - 1.2);
      ctx.lineTo(sp[0] + 1.1, sp[1] + 1.8);
      ctx.lineTo(sp[0] + 2.6, sp[1] - 0.6);
      ctx.closePath();
      ctx.fill();
    });
    ctx.fillStyle = skin.veinDot;
    [[5, cy + 6.4], [12, cy + 7], [17, cy + 5.4]].forEach((p) => {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 0.7, 0, Math.PI * 2);
      ctx.fill();
    });

    tex.refresh();
  },

  // --- Хвосты ксеноморфов и брызги кислоты -----------------------------
  // Хвосты — отдельные спрайты: они качаются в игре (анимация).
  _createAlienParts(scene) {
    const S = CFG.art.texScale;

    // Сегмент хвоста бегуна: утолщение слева, сужение вправо
    {
      const W = 16;
      const H = 10;
      const { tex, ctx } = this._canvasTexture(scene, 'drone-tail-seg', W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.fillStyle = 'rgb(28,35,27)';
      ctx.beginPath();
      ctx.moveTo(1, 5);
      ctx.quadraticCurveTo(6, 1.6, 16, 3.4);
      ctx.lineTo(16, 6.6);
      ctx.quadraticCurveTo(6, 8.4, 1, 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(168,194,152,0.35)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(1.5, 3.6);
      ctx.quadraticCurveTo(7, 1.2, 15.5, 2.9);
      ctx.stroke();
      // Хитиновые кольца
      ctx.strokeStyle = 'rgba(8,11,8,0.7)';
      ctx.lineWidth = 0.6;
      [5, 9, 13].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, 2.6 + (x - 5) * 0.08);
        ctx.lineTo(x, 7.4 - (x - 5) * 0.08);
        ctx.stroke();
      });
      tex.refresh();
    }

    // Кончик хвоста бегуна с кислотным жалом
    {
      const W = 18;
      const H = 12;
      const { tex, ctx } = this._canvasTexture(scene, 'drone-tail-tip', W * S, H * S);
      ctx.scale(S, S);
      ctx.fillStyle = 'rgb(24,30,24)';
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.quadraticCurveTo(6, 3.4, 14, 4.2);
      ctx.lineTo(14, 7.8);
      ctx.quadraticCurveTo(6, 8.6, 0, 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,186,146,0.32)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(1, 4.6);
      ctx.quadraticCurveTo(7, 3.2, 13.6, 3.9);
      ctx.stroke();
      // Жало
      ctx.fillStyle = 'rgba(155,255,77,0.9)';
      ctx.beginPath();
      ctx.moveTo(13, 4.4);
      ctx.lineTo(18, 6.2);
      ctx.lineTo(13, 7.4);
      ctx.closePath();
      ctx.fill();
      tex.refresh();
    }

    // Брызги кислоты на экране: ядро, лучи разлёта и мелкие капли
    {
      const W = 120;
      const H = 120;
      const c = W / 2;
      const { tex, ctx } = this._canvasTexture(scene, 'acid-splat', W * S, H * S);
      ctx.scale(S, S);

      const blob = (cx, cy, r, alpha) => {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, 'rgba(236,255,190,' + (alpha * 0.95).toFixed(2) + ')');
        g.addColorStop(0.55, 'rgba(155,255,77,' + (alpha * 0.7).toFixed(2) + ')');
        g.addColorStop(1, 'rgba(96,190,40,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 0.9, 0, 0, Math.PI * 2);
        ctx.fill();
      };

      // Ядро пятна
      blob(c, c + 2, 16, 1);
      blob(c - 6, c - 2, 9, 0.9);
      blob(c + 7, c + 6, 7, 0.8);

      // Лучи разлёта: сужающиеся к концу
      ctx.strokeStyle = 'rgba(155,255,77,0.8)';
      ctx.lineCap = 'round';
      const rays = [
        [c, c, c - 34, c - 24, 3.2],
        [c, c, c + 30, c - 30, 2.8],
        [c, c, c + 38, c + 6, 2.4],
        [c, c, c - 18, c + 36, 2.6],
        [c, c, c + 16, c + 34, 2.2],
        [c, c, c - 38, c + 2, 2]
      ];
      rays.forEach((r) => {
        ctx.lineWidth = r[4];
        ctx.beginPath();
        ctx.moveTo(r[0], r[1]);
        ctx.quadraticCurveTo((r[0] + r[2]) / 2, (r[1] + r[3]) / 2 - 4, r[2], r[3]);
        ctx.stroke();
      });

      // Капли: часть вытянута, будто стекает вниз
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = 18 + Math.random() * 38;
        const px = c + Math.cos(a) * d;
        const py = c + Math.sin(a) * d * 0.9;
        const rr = 1.2 + Math.random() * 2.6;
        ctx.fillStyle = 'rgba(155,255,77,' + (0.55 + Math.random() * 0.4).toFixed(2) + ')';
        ctx.beginPath();
        ctx.ellipse(px, py, rr, rr * (Math.random() > 0.6 ? 1.9 : 0.9), 0, 0, Math.PI * 2);
        ctx.fill();
      }

      tex.refresh();
    }

    // ===== Конечности: три сегмента, гнутся в двух суставах =====
    // Плечо/бедро
    const limbSegment = (key, W, H, w0, w1, clawed) => {
      const { tex, ctx } = this._canvasTexture(scene, key, W * S, H * S);
      ctx.scale(S, S);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Основное тело сегмента: от толстого основания к тонкому концу
      ctx.fillStyle = 'rgb(28,35,27)';
      ctx.beginPath();
      ctx.moveTo(1, H / 2 - w0 / 2);
      ctx.quadraticCurveTo(W * 0.5, H / 2 - w0 / 2 - 0.6, W - 1, H / 2 - w1 / 2);
      ctx.lineTo(W - 1, H / 2 + w1 / 2);
      ctx.quadraticCurveTo(W * 0.5, H / 2 + w0 / 2 + 0.6, 1, H / 2 + w0 / 2);
      ctx.closePath();
      ctx.fill();
      // Светлая кромка сверху
      ctx.strokeStyle = 'rgba(172,198,156,0.34)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(1.5, H / 2 - w0 / 2 + 1);
      ctx.quadraticCurveTo(W * 0.5, H / 2 - w0 / 2 - 0.2, W - 1.5, H / 2 - w1 / 2 + 0.6);
      ctx.stroke();
      // Тёмная кромка снизу
      ctx.strokeStyle = 'rgba(6,9,6,0.7)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(1.5, H / 2 + w0 / 2 - 0.6);
      ctx.quadraticCurveTo(W * 0.5, H / 2 + w0 / 2 + 0.4, W - 1.5, H / 2 + w1 / 2 - 0.3);
      ctx.stroke();
      // Хитиновое кольцо у сустава
      ctx.strokeStyle = 'rgba(8,11,8,0.6)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(2.5, H / 2 - w0 / 2 + 0.6);
      ctx.lineTo(2.5, H / 2 + w0 / 2 - 0.6);
      ctx.stroke();
      if (clawed) {
        // Когти на конце сегмента
        ctx.fillStyle = 'rgb(62,76,56)';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(W - 2.5, H / 2 + i * 1.8);
          ctx.lineTo(W - 0.4, H / 2 + i * 2.8 - 2.2);
          ctx.lineTo(W - 3.4, H / 2 + i * 1.2 + 1.2);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(155,255,77,0.85)';
        ctx.beginPath();
        ctx.arc(W - 1.4, H / 2 - 1.9, 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      tex.refresh();
    };

    // Бегун: один тип сегмента для всей цепочки + кисть с когтями
    limbSegment('drone-limb-seg', 14, 11, 6.2, 4.8, false);
    limbSegment('drone-limb-claw', 16, 14, 4.6, 3.2, true);

    // Воин: толстый сегмент и массивная когтистая кисть
  }
});
