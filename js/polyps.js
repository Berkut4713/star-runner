// Сидячие многощупальцевые твари — замена «воина».
// Три стиля: анемон, медуза и цветок-рот. Твари не маневрируют: медленно
// дрейфуют с миром, шевелят щупальцами и плюются кислотой из центрального рта.
// Все координаты ниже — в логических пикселях текстуры.

// Описание стилей. w/h — размер тела, tent — сколько щупалец,
// segs — сколько звеньев у каждого (1 = один спрайт-лепесток),
// ax/ay — полуоси крепления щупалец, rot/base — наклон,
// segScale — масштаб сегмента, muzzle — смещение точки вылета кислоты.
const POLYP_STYLES = [
  {
    key: 'a', // анемон: приземистый ребристый купол, толстые щупальца
    w: 52,
    h: 48,
    tent: 8,
    segs: 3,
    anchor: 'ring',
    ax: 16,
    ay: 12,
    rot: 0.35,
    base: 0.5,
    segScale: 1.0,
    muzzle: 9
  },
  {
    key: 'b', // медуза: полупрозрачный купол и тонкие нити
    w: 48,
    h: 46,
    tent: 10,
    segs: 3,
    anchor: 'rim',
    ax: 13,
    ay: 8,
    rot: 0,
    base: 1.35,
    spread: 0.7,
    segScale: 0.85,
    muzzle: 7
  },
  {
    key: 'c', // цветок-рот: чашечка с огромной пастью и лепестками
    w: 52,
    h: 52,
    tent: 6,
    segs: 1,
    anchor: 'ring',
    ax: 13,
    ay: 13,
    rot: 0,
    base: 0,
    segScale: 0.9,
    muzzle: 6
  }
];

Art.POLYP_STYLES = POLYP_STYLES;

// Кольцо пасти: тёмная полость, кислотное горло и радиальные клыки.
// Общая деталь всех трёх стилей — они должны читаться одинаково злобно.
function polypMaw(ctx, skin, x, y, r) {
  ctx.fillStyle = 'rgb(2,4,2)';
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();

  // Кислотное горло
  const th = ctx.createRadialGradient(x, y, 0, x, y, r * 0.95);
  th.addColorStop(0, 'rgba(170,255,96,0.95)');
  th.addColorStop(0.55, 'rgba(130,235,70,0.5)');
  th.addColorStop(1, 'rgba(96,190,40,0)');
  ctx.fillStyle = th;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.9, r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  // Клыки растут от края к центру
  ctx.fillStyle = 'rgba(224,244,206,0.9)';
  const count = Math.max(7, Math.round(r * 0.7));
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const dw = (Math.PI * 2) / count / 2.9;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a - dw) * r * 0.96, y + Math.sin(a - dw) * r * 0.8);
    ctx.lineTo(x + Math.cos(a + dw) * r * 0.96, y + Math.sin(a + dw) * r * 0.8);
    ctx.lineTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.5);
    ctx.closePath();
    ctx.fill();
  }

  // Внешняя кромка пасти
  ctx.strokeStyle = 'rgba(206,232,186,0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.82, 0, 0, Math.PI * 2);
  ctx.stroke();
}

Object.assign(Art, {
  // --- Все три стиля для всех окрасов ---------------------------------
  _createPolyp(scene) {
    ALIEN_SKINS.forEach((skin) => {
      POLYP_STYLES.forEach((style) => {
        if (style.key === 'a') this._drawPolypAnemone(scene, skin, style);
        else if (style.key === 'b') this._drawPolypJelly(scene, skin, style);
        else this._drawPolypFlower(scene, skin, style);
        this._drawPolypTentacle(scene, skin, style);
      });
    });
  },

  // --- Стиль A: анемон -------------------------------------------------
  _drawPolypAnemone(scene, skin, style) {
    const W = style.w;
    const H = style.h;
    const cx = W / 2;
    const cy = H / 2;
    const S = CFG.art.texScale;
    const { tex, ctx } = this._canvasTexture(scene, 'polyp-a' + skin.key, W * S, H * S);

    ctx.scale(S, S);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const path = (pts) => alienPath(ctx, pts);

    // Приземистый ребристый купол
    const body = [
      [cx, 5],
      [cx + 11, 8],
      [cx + 18, 14],
      [cx + 21, 23],
      [cx + 19, 32],
      [cx + 12, 39],
      [cx, 42],
      [cx - 12, 39],
      [cx - 19, 32],
      [cx - 21, 23],
      [cx - 18, 14],
      [cx - 11, 8]
    ];
    const g = ctx.createLinearGradient(0, 5, 0, 42);
    g.addColorStop(0, skin.top);
    g.addColorStop(0.45, skin.mid);
    g.addColorStop(1, skin.deep);
    ctx.fillStyle = g;
    path(body);
    ctx.fill();

    this._alienPattern(ctx, body, skin);
    this._alienScales(ctx, cx - 13, cx + 13, cy - 5, cy + 12, 2.8, 'rgba(6,9,7,0.3)');

    // Продольные рёбра купола
    ctx.strokeStyle = 'rgba(5,8,5,0.72)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.5) / 6;
      const xb = cx - 18 + t * 36;
      const xt = cx - 8 + t * 16;
      ctx.beginPath();
      ctx.moveTo(xt, 11 + Math.abs(t - 0.5) * 3);
      ctx.quadraticCurveTo(xb * 0.9 + cx * 0.1, 25, xb, 37);
      ctx.stroke();
    }

    // Кислотные прожилки по корпусу
    ctx.strokeStyle = skin.vein;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(cx - 15, 21);
    ctx.quadraticCurveTo(cx - 2, 15, cx + 13, 20);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 10, 34);
    ctx.quadraticCurveTo(cx, 30, cx + 10, 34);
    ctx.stroke();
    ctx.fillStyle = skin.veinDot;
    [[cx - 13, 21], [cx, 17], [cx + 11, 20], [cx - 4, 33], [cx + 6, 33]].forEach((p) => {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 1, 0, Math.PI * 2);
      ctx.fill();
    });

    // Контур и светлая кромка
    ctx.strokeStyle = 'rgba(5,8,5,0.95)';
    ctx.lineWidth = 1.4;
    path(body);
    ctx.stroke();
    ctx.strokeStyle = skin.rim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 12, 12);
    ctx.quadraticCurveTo(cx, 6, cx + 13, 12);
    ctx.stroke();

    // Пасть в центре
    polypMaw(ctx, skin, cx, cy + 2, 10);

    tex.refresh();
  },

  // --- Стиль B: медуза -------------------------------------------------
  _drawPolypJelly(scene, skin, style) {
    const W = style.w;
    const H = style.h;
    const cx = W / 2;
    const cy = H / 2;
    const S = CFG.art.texScale;
    const { tex, ctx } = this._canvasTexture(scene, 'polyp-b' + skin.key, W * S, H * S);

    ctx.scale(S, S);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const path = (pts) => alienPath(ctx, pts);

    // Купол с волнистым краем
    const bell = [
      [cx, 4],
      [cx + 10, 7],
      [cx + 17, 13],
      [cx + 20, 21],
      [cx + 21, 27],
      [cx + 16, 25],
      [cx + 13, 29],
      [cx + 8, 25],
      [cx + 4, 29],
      [cx, 25],
      [cx - 4, 29],
      [cx - 8, 25],
      [cx - 13, 29],
      [cx - 16, 25],
      [cx - 21, 27],
      [cx - 20, 21],
      [cx - 17, 13],
      [cx - 10, 7]
    ];

    // Полупрозрачный студень: сквозь купол видно космос
    ctx.globalAlpha = 0.82;
    const g = ctx.createLinearGradient(0, 4, 0, 28);
    g.addColorStop(0, skin.top);
    g.addColorStop(0.5, skin.mid);
    g.addColorStop(1, 'rgba(26,36,26,0.55)');
    ctx.fillStyle = g;
    path(bell);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Радиальные каналы
    ctx.strokeStyle = 'rgba(6,9,6,0.55)';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const xb = cx - 17 + t * 34;
      ctx.beginPath();
      ctx.moveTo(cx, 8 + Math.abs(t - 0.5) * 2);
      ctx.quadraticCurveTo(cx + (xb - cx) * 0.6, 17, xb, 26);
      ctx.stroke();
    }

    // Светлая кромка купола и кислотные точки
    ctx.strokeStyle = skin.rim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 18, 14);
    ctx.quadraticCurveTo(cx, 3, cx + 18, 14);
    ctx.stroke();
    ctx.fillStyle = skin.veinDot;
    [[cx - 12, 10], [cx, 7], [cx + 12, 10], [cx - 17, 22], [cx + 17, 22]].forEach((p) => {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 1, 0, Math.PI * 2);
      ctx.fill();
    });

    // Контур
    ctx.strokeStyle = 'rgba(5,8,5,0.85)';
    ctx.lineWidth = 1.2;
    path(bell);
    ctx.stroke();

    // Пасть под куполом
    polypMaw(ctx, skin, cx, cy + 7, 8);

    tex.refresh();
  },

  // --- Стиль C: цветок-рот ----------------------------------------------
  _drawPolypFlower(scene, skin, style) {
    const W = style.w;
    const H = style.h;
    const cx = W / 2;
    const cy = H / 2;
    const S = CFG.art.texScale;
    const { tex, ctx } = this._canvasTexture(scene, 'polyp-c' + skin.key, W * S, H * S);

    ctx.scale(S, S);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const path = (pts) => alienPath(ctx, pts);

    // Чашечка
    const body = [
      [cx, 5],
      [cx + 11, 8],
      [cx + 19, 15],
      [cx + 23, 26],
      [cx + 20, 37],
      [cx + 11, 45],
      [cx, 48],
      [cx - 11, 45],
      [cx - 20, 37],
      [cx - 23, 26],
      [cx - 19, 15],
      [cx - 11, 8]
    ];
    const g = ctx.createLinearGradient(0, 5, 0, 48);
    g.addColorStop(0, skin.top);
    g.addColorStop(0.45, skin.mid);
    g.addColorStop(1, skin.deep);
    ctx.fillStyle = g;
    path(body);
    ctx.fill();

    this._alienPattern(ctx, body, skin);
    this._alienScales(ctx, cx - 15, cx + 15, cy - 4, cy + 15, 3, 'rgba(6,9,7,0.3)');

    // Рёбра чашечки
    ctx.strokeStyle = 'rgba(5,8,5,0.7)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 16);
      ctx.lineTo(cx + Math.cos(a) * 21, cy + Math.sin(a) * 20);
      ctx.stroke();
    }

    // Гнёзда лепестков вокруг пасти
    ctx.fillStyle = 'rgba(8,11,8,0.7)';
    for (let i = 0; i < style.tent; i++) {
      const a = (i / style.tent) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * 16.5, cy + 1 + Math.sin(a) * 16.5, 3.4, 2.6, a, 0, Math.PI * 2);
      ctx.fill();
    }

    // Контур и светлая кромка
    ctx.strokeStyle = 'rgba(5,8,5,0.95)';
    ctx.lineWidth = 1.4;
    path(body);
    ctx.stroke();
    ctx.strokeStyle = skin.rim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 12, 12);
    ctx.quadraticCurveTo(cx, 6, cx + 13, 12);
    ctx.stroke();

    // Огромная пасть в центре — главный элемент стиля
    polypMaw(ctx, skin, cx, cy + 1, 13);

    // Кислотные капли по краю пасти
    ctx.fillStyle = skin.veinDot;
    [[cx - 18, cy + 9], [cx + 18, cy + 9], [cx, cy + 17]].forEach((p) => {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 1.1, 0, Math.PI * 2);
      ctx.fill();
    });

    tex.refresh();
  },

  // --- Щупальце / лепесток ---------------------------------------------
  // Один сегмент-спрайт: у анемона и медузы они складываются в цепочку,
  // у цветка лепесток один.
  _drawPolypTentacle(scene, skin, style) {
    const S = CFG.art.texScale;
    const key = 'polyp-' + style.key + '-tent' + skin.key;

    if (style.key === 'b') {
      // Тонкая нить медузы
      const W = 16;
      const H = 7;
      const { tex, ctx } = this._canvasTexture(scene, key, W * S, H * S);
      ctx.scale(S, S);
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = 'rgb(38,50,40)';
      ctx.beginPath();
      ctx.moveTo(1, H / 2 - 1.7);
      ctx.quadraticCurveTo(W * 0.5, H / 2 - 1.1, W - 1, H / 2 - 0.5);
      ctx.lineTo(W - 1, H / 2 + 0.5);
      ctx.quadraticCurveTo(W * 0.5, H / 2 + 1.1, 1, H / 2 + 1.7);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(178,204,160,0.35)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(1.5, H / 2 - 1);
      ctx.quadraticCurveTo(W * 0.5, H / 2 - 0.6, W - 1.5, H / 2 - 0.2);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(W - 2, H / 2, 0.7, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
      return;
    }

    if (style.key === 'c') {
      // Широкий лепесток цветка
      const W = 22;
      const H = 15;
      const { tex, ctx } = this._canvasTexture(scene, key, W * S, H * S);
      ctx.scale(S, S);
      const g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, skin.mid);
      g.addColorStop(0.6, skin.mid);
      g.addColorStop(1, skin.deep);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0.5, H / 2);
      ctx.quadraticCurveTo(W * 0.34, 0.6, W - 1, H / 2);
      ctx.quadraticCurveTo(W * 0.34, H - 0.6, 0.5, H / 2);
      ctx.closePath();
      ctx.fill();
      // Центральная жилка и светлая кромка
      ctx.strokeStyle = 'rgba(6,9,6,0.6)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(2, H / 2);
      ctx.quadraticCurveTo(W * 0.5, H / 2 - 1.6, W - 2, H / 2);
      ctx.stroke();
      ctx.strokeStyle = skin.rim;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(1.5, H / 2 - 0.6);
      ctx.quadraticCurveTo(W * 0.35, 1.6, W - 2, H / 2 - 0.4);
      ctx.stroke();
      ctx.fillStyle = skin.veinDot;
      ctx.beginPath();
      ctx.arc(W - 3, H / 2, 0.8, 0, Math.PI * 2);
      ctx.fill();
      tex.refresh();
      return;
    }

    // Толстое щупальце анемона
    const W = 14;
    const H = 10;
    const { tex, ctx } = this._canvasTexture(scene, key, W * S, H * S);
    ctx.scale(S, S);
    ctx.lineCap = 'round';
    ctx.fillStyle = 'rgb(26,33,26)';
    ctx.beginPath();
    ctx.moveTo(1, 2.4);
    ctx.quadraticCurveTo(W * 0.55, 1.4, W - 1, H / 2 - 1.4);
    ctx.lineTo(W - 1, H / 2 + 1.4);
    ctx.quadraticCurveTo(W * 0.55, H - 1.4, 1, H - 2.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(182,208,166,0.4)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(1.5, 3.2);
    ctx.quadraticCurveTo(W * 0.55, 2, W - 1.5, H / 2 - 1.2);
    ctx.stroke();
    // Хитиновые кольца
    ctx.strokeStyle = 'rgba(8,11,8,0.65)';
    ctx.lineWidth = 0.7;
    [4, 8, 11].forEach((x) => {
      ctx.beginPath();
      ctx.moveTo(x, H / 2 - 2.2);
      ctx.lineTo(x, H / 2 + 2.2);
      ctx.stroke();
    });
    tex.refresh();
  }
});
