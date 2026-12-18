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
    radius: 12, // радиус хитбокса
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
    orbDamage: 3,
    orbSplashRadius: 58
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

  // Очки
  score: {
    drone: 10,
    polyp: 25,
    distanceDivider: 40 // сколько пикселей мира = 1 метр дистанции
  },

  // Джойстик (тач)
  stick: {
    zoneWidth: 360, // ширина левой зоны активации джойстика
    radius: 78,
    knobRadius: 34,
    deadZone: 0.12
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
    rapid: 0xffc23c
  },

  // Интерфейс: моноширинный шрифт терминала и размеры плашек
  ui: {
    font: '"Consolas", "Menlo", "DejaVu Sans Mono", "Courier New", monospace'
  }
};
