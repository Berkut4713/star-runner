// Общие настройки игры: все "крутилки" собраны в одном месте.

// Базовое разрешение сцены. Высота фиксированная, а ширина подстраивается под
// реальное соотношение сторон окна: на телефоне в горизонтали экран заметно
// шире 16:9 (у iPhone 13 примерно 19.5:9), и при жёстких 960x540 по бокам
// оставались бы чёрные полосы. Для ПК и планшетов 16:9 ширина остаётся 960.
const GAME_HEIGHT = 540;
const GAME_WIDTH = computeGameWidth();

// Считает ширину игрового мира по пропорциям окна. Размер берём у блока #game:
// в CSS у него есть отступы под безопасную зону (вырез iPhone, скругления углов),
// поэтому игровое поле не залезает под них.
function computeGameWidth() {
  const baseWidth = 960;
  const el = document.getElementById('game');
  const w = (el && el.clientWidth) || window.innerWidth || baseWidth;
  const h = (el && el.clientHeight) || window.innerHeight || GAME_HEIGHT;
  const fit = Math.round(GAME_HEIGHT * (w / h));
  if (!isFinite(fit) || fit <= baseWidth) return baseWidth;
  // Запасной верхний предел, чтобы совсем широкие экраны не растягивали мир бесконечно
  return Math.min(1600, fit);
}

const CFG = {
  // Игрок
  player: {
    baseX: 240, // стартовая позиция по горизонтали
    minX: 80,
    // Правый край игрового поля считается от фактической ширины мира
    maxX: GAME_WIDTH - 90,
    minY: 80,
    maxY: GAME_HEIGHT - 70,
    speed: 470, // пикселей в секунду при полном отклонении джойстика
    radius: 12, // радиус круга-индикатора щита (визуальный)
    hitWidth: 86, // хитбокс-прямоугольник по границам корабля
    hitHeight: 48,
    lives: 3,
    invulnMs: 1500 // неуязвимость после попадания
  },

  // Пули игрока
  bullet: {
    speed: 920,
    cooldown: 160, // мс между выстрелами
    rapidCooldown: 75, // мс при бонусе скорострельности
    rapidDuration: 8000
  },

  // Оружие из бонусов (кроме обычного)
  weapon: {
    spreadDuration: 10000, // веер
    spreadAngle: 0.17, // радиан между лучами
    spreadCooldown: 210,
    homingDuration: 10000, // самонаведение
    homingCooldown: 300,
    homingSpeed: 600,
    homingTurn: 3.4, // рад/с — скорость доворота
    orbDuration: 8000, // плазменный шар
    orbCooldown: 620,
    orbSpeed: 430,
    orbRadius: 15,
    orbDamage: 4, // прямое попадание убивает полипа с одного раза
    orbSplashRadius: 90, // радиус взрыва по площади
    orbSplashDamage: 1, // урон всем в радиусе
    orbBurnMs: 2000, // длительность поджога
    orbBurnTickMs: 1000, // интервал тиков поджога
    orbBurnDamage: 1, // урон одного тика поджога
    orbSlowMs: 3000, // длительность замедления
    orbSlowFactor: 0.5, // множитель скорости замедленных врагов
    // Лазерный луч: непрерывный луч на время бонуса, пробивает врагов по линии
    laserDuration: 10000, // длительность бонуса, мс
    laserTickMs: 130, // период урона луча, мс игрового времени
    laserDamage: 1 // урон каждому врагу на линии за тик
  },

  // Мир
  world: {
    speedStart: 230, // скорость прокрутки в начале
    speedMax: 660,
    speedGrow: 3.2 // прирост скорости за секунду игры
  },

  // Появление врагов и бонусов
  spawn: {
    enemyStartMs: 1100, // первый враг
    enemyMinDelayMs: 380, // минимальный интервал на высокой сложности
    enemyMaxDelayMs: 1500,
    pickupMinMs: 9000,
    pickupMaxMs: 16000
  },

  // Сектора: каждые 60 с меняется сектор — название, надпись и палитра фона
  sectors: {
    durationSec: 60, // длительность сектора в секундах игрового времени
    transitionMs: 5000, // плавный переход палитры между секторами (5 с)
    bannerMs: 2800, // сколько держится большая надпись смены сектора
    respiteMs: 1200, // короткая передышка без новых врагов после смены
    // Палитры секторов чередуются по кругу. Цвета — для фона, туманностей,
    // звёзд, обломков, планет, светового пятна и лёгкой цветовой дымки.
    palettes: [
      {
        name: 'РУИНЫ КОЛОНИИ',
        bg: 0x05080b,
        nebulaA: 0x6fa8b8,
        nebulaB: 0xa08a62,
        nebulaAlphaA: 0.45,
        nebulaAlphaB: 0.35,
        glowAlpha: 0.1,
        starTint: 0xffffff,
        debrisTint: 0xffffff,
        planetTint: 0xffffff,
        wash: 0x000000,
        washAlpha: 0
      },
      {
        name: 'ЛЕДЯНОЙ ПОЯС',
        bg: 0x04101f,
        nebulaA: 0x3f9cff,
        nebulaB: 0x9fd8ff,
        nebulaAlphaA: 0.6,
        nebulaAlphaB: 0.5,
        glowAlpha: 0.22,
        starTint: 0xcfe8ff,
        debrisTint: 0xa8c8e8,
        planetTint: 0x7fb4ff,
        wash: 0x1a6fb0,
        washAlpha: 0.12
      },
      {
        name: 'ИЗУМРУДНЫЙ ТУМАН',
        bg: 0x04140c,
        nebulaA: 0x2fd67a,
        nebulaB: 0xa8e85a,
        nebulaAlphaA: 0.6,
        nebulaAlphaB: 0.5,
        glowAlpha: 0.22,
        starTint: 0xd6ffdf,
        debrisTint: 0xa8d8b0,
        planetTint: 0x7fe0a0,
        wash: 0x1a8a4a,
        washAlpha: 0.12
      },
      {
        name: 'БАГРОВАЯ ЗОНА',
        bg: 0x1a0504,
        nebulaA: 0xff4a3a,
        nebulaB: 0xff8a4a,
        nebulaAlphaA: 0.6,
        nebulaAlphaB: 0.5,
        glowAlpha: 0.22,
        starTint: 0xffcfc0,
        debrisTint: 0xd8a090,
        planetTint: 0xff806a,
        wash: 0xa02a18,
        washAlpha: 0.12
      },
      {
        name: 'ФИОЛЕТОВЫЙ РАЗЛОМ',
        bg: 0x0f0620,
        nebulaA: 0x9a5cff,
        nebulaB: 0xe070d8,
        nebulaAlphaA: 0.6,
        nebulaAlphaB: 0.5,
        glowAlpha: 0.22,
        starTint: 0xe4d4ff,
        debrisTint: 0xc0a8e8,
        planetTint: 0xb090ff,
        wash: 0x6a2ac0,
        washAlpha: 0.12
      }
    ]
  },

  // Скрытая адаптивная сложность (один параметр skill 0..1 на профиль пилота).
  // Значения — тройки [при skill=0, при skill=0.5 (прежний баланс), при skill=1].
  // Правится здесь, чтобы все «крутилки» оставались в одном месте.
  difficulty: {
    start: 0.25, // стартовый skill нового пилота
    threshold: 0.5, // порог «уверенной игры» по итогам забега
    stepDownMax: 0.08, // максимальный шаг вниз за забег
    stepUp: 0.04, // шаг вверх за забег
    goodRunsToRaise: 2, // сколько хороших забегов подряд для шага вверх
    runDownAtHit: 0.08, // смягчение «на лету» при быстрой потере жизни
    earlyHitSec: 25, // потеря жизни в первые 25 с — смягчаем
    quickSecondHitSec: 15, // вторая потеря жизни в пределах 15 с — смягчаем ещё
    speedGrow: [0.8, 3.2, 4.8], // прирост скорости мира, px/с за секунду
    speedMax: [420, 660, 760], // потолок скорости мира
    enemyStartMs: [1800, 1100, 800], // первый враг
    enemyMinDelayMs: [850, 380, 280], // минимальный интервал врагов
    spawnRampSec: [150, 90, 45], // за сколько секунд интервал доходит до минимума
    polypStartSec: [40, 20, 10], // когда появляются сидячие твари
    polypMaxChance: [0.25, 0.45, 0.55], // предельная доля полипов
    polypShotMinMs: [1800, 1200, 900], // пауза между плевками полипа, мин
    polypShotMaxMs: [4000, 3000, 2200], // пауза между плевками полипа, макс
    acidSpeedMul: [0.85, 1.0, 1.15], // множитель скорости кислоты
    pickupMinMs: [7000, 9000, 11000], // интервал бонусов, мин
    pickupMaxMs: [13000, 16000, 18000] // интервал бонусов, макс
  },

  // Очки
  score: {
    drone: 10,
    polyp: 25,
    shielded: 25,
    distanceDivider: 40 // сколько пикселей мира = 1 метр дистанции
  },

  // Щитоносец: бегун с энергетическим щитом
  shielded: {
    startSec: 30, // с какой секунды игрового времени появляется
    chance: 0.15, // доля щитоносцев среди бегунов
    shieldHp: 2 // сколько урона держит щит
  },

  // Замедление времени (бонус): мир и враги идут медленнее, игрок — как обычно
  slowMo: {
    durationMs: 5000, // сколько длится замедление
    factor: 0.45 // множитель скорости врагов/кислоты/мира (1 — без замедления)
  },

  // Джойстик (тач)
  stick: {
    zoneWidth: 360, // ширина левой зоны активации джойстика
    radius: 78,
    knobRadius: 34,
    deadZone: 0.12
  },

  // Управление наклоном телефона (гироскоп). Работает как дополнение к джойстику.
  gyro: {
    maxAngleX: 28, // наклон в стороны (влево/вправо), дающий полную скорость
    maxAngleY: 18, // наклон от себя/к себе (вверх/вниз): физически его диапазон меньше
    deadZoneDeg: 2.5, // мёртвая зона вокруг нейтрали (мелкая дрожь рук)
    autoZeroRate: 0.8, // скорость подтягивания нуля (доля от отклонения в секунду)
    autoZeroRangeDeg: 2.5, // пока наклон в пределах этой зоны, ноль подстраивается сам
    smooth: 0.25, // сглаживание вектора за кадр (0..1, меньше — плавнее)
    expo: 1.3, // нелинейность отклика: около нуля мягче, к краю — полная скорость
    invertX: false, // техническая инверсия «вперёд/назад» (пользовательская — в меню)
    invertY: false // техническая инверсия «вверх/вниз» (пользовательская — в меню)
  },

  // Размеры текстур корабля и врагов (нужны для расчёта хитбоксов).
  // texScale: внутреннее разрешение текстур. 2 = рисуем в два раза крупнее
  // и показываем спрайт с масштабом 0.5 — больше пикселей, больше деталей.
  art: {
    texScale: 4,
    // Планеты рисуются отдельным разрешением: они и так крупные
    planetScale: 3,
    // Во сколько раз ксеноморф крупнее своего логического размера.
    // Реальный масштаб спрайта = alienScale / texScale.
    alienScale: 1.24,
    shipWidth: 92,
    shipHeight: 54,
    flameOffsetX: -30, // где крепится пламя относительно центра корабля
    droneWidth: 56,
    droneHeight: 38,
    // Размеры сидячих тварей (polyp): у каждого стиля свои, здесь базовые
    polypWidth: 52,
    polypHeight: 48
  },

  // Палитра в духе «Колониальной морской пехоты» (Aliens, 1986):
  // холодный gunmetal, оливковая броня, янтарный терминал, alert-красный
  // и кислотно-зелёная биология ксеноморфов. Никакого закатного неона.
  colors: {
    bg: 0x05080b, // почти чёрный космос
    bgDeep: 0x020405,

    // Индустриальный металл (корпуса, панели, рамки HUD)
    metalDark: 0x121718,
    metalMid: 0x2a3234,
    metalLight: 0x5d6b6d,
    panel: 0x080c0d, // подложка HUD

    // Свой корабль: оливковая броня с янтарными огнями
    ship: 0xffb43c,
    shipBody: 0x4d5849,
    shipBodyLight: 0x74806a,
    shipDark: 0x171c16,
    cockpit: 0xffd27a,
    flame: 0x6fd3ff, // холодное голубое пламя
    flameCore: 0xe8fbff,

    // Ксеноморфы: чёрный хитин и кислотная подсветка
    enemy: 0x9bff4d,
    enemyBody: 0x141a16,
    enemyTank: 0x8aff3a,
    enemyTankBody: 0x0f1410,

    // Снаряды и интерфейс
    bullet: 0xffd27a, // трассеры импульсной винтовки
    ebullet: 0x9bff4d, // кислота
    hud: 0xd8e6c8,
    accent: 0xffb000, // янтарный терминал
    accentSoft: 0xc79a3f,
    accentWarm: 0xffd27a,
    alert: 0xff3b30, // тревога

    // Бонусы
    shield: 0x7fe3c0,
    rapid: 0xffc23c,
    // Боеприпасы: веер стреляет тем же янтарным bullet, а у остальных свой цвет
    homing: 0x6fd3ff, // самонаведение — холодный голубой
    orbAmmo: 0xff7a3c, // плазма — красно-оранжевый
    laser: 0xc060ff // лазер — фиолетовый луч
  },

  // Интерфейс: моноширинный шрифт терминала и размеры плашек
  ui: {
    font: '"Consolas", "Menlo", "DejaVu Sans Mono", "Courier New", monospace'
  }
};
