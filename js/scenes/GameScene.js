// Основная игровая сцена: раннер с авто-прокруткой мира вправо.

// Экранные координаты полосок в HUD (низ слева): корпус и заряд ремонта
const HUD_HP_Y = GAME_HEIGHT - 60;
const HUD_REPAIR_Y = GAME_HEIGHT - 28;

class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create() {
    // --- Состояние игры ---
    this.score = 0;
    this.distance = 0; // в метрах (условных)
    this.kills = 0;
    this.hp = CFG.player.maxHp; // прочность корпуса (0 — корабль уничтожен)
    this.repairCharge = 0; // заряд ремонта: копится убийствами, полный лечит корпус
    this.comboKills = 0; // серия убийств без урона (множитель очков)
    this.bossSpawned = false; // босс текущего сектора уже появился?
    this.bossRef = null; // живой босс сектора (для верхней полосы HP)
    this.bossHistory = []; // последние два типа боссов — без повторов подряд и через один
    this.gladiusLastPlan = null; // прошлая программа фаз Гладилуса
    this.nextOrbSide = 1; // сторона обхода кислотного шарика (чередуется)
    // Слежение за игроком для умных врагов: скорость и карта привычек (8x6)
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerPrevX = 0;
    this.playerPrevY = 0;
    this.playerHabits = new Array(48).fill(0);
    this.playerHabitAt = 0;
    this.lastPlayerShotAt = 0; // время (time.now) последнего выстрела игрока
    // Анимация полоски корпуса: розовый хвост урона и рост лечения (мс времени старта, 0 — не идёт)
    this.hpGhostStart = 0;
    this.hpGhostFrom = 0;
    this.hpGhostTo = 0;
    this.hpHealStart = 0;
    this.hpHealFrom = 0;
    this.hpHealTo = 0;
    this.shield = 0; // миллисекунды действия щита
    this.rapid = 0; // миллисекунды действия скорострельности
    this.slowMo = 0; // миллисекунды действия замедления времени
    this.enemyTime = 0; // время для анимаций врагов (идёт медленнее при замедлении)
    this.gameTime = 0; // игровое время: при замедлении идёт медленнее
    this.laserBeamOn = false; // нарисован ли луч лазера сейчас
    this.laserTickAt = 0; // время (gameTime) следующего тика урона лучом
    this.weapon = 'default'; // текущее оружие из бонуса
    this.weaponUntil = 0; // до какого времени оно действует
    this.worldSpeed = CFG.world.speedStart;
    this.elapsed = 0;

    // Сектора: номер и индекс палитры (каждые durationSec — новый сектор)
    this.sectorIndex = 0;
    this.sector = 1;
    this.sectorName = CFG.sectors.palettes[0] ? CFG.sectors.palettes[0].name : '';

    // Скрытая адаптивная сложность: постоянный skill профиля и временная
    // поправка текущего забега (может смягчаться «на лету» при потере жизней).
    this.skill = Storage.getSkill();
    this.runSkill = this.skill;
    this.diff = Difficulty.params(this.runSkill);
    this.lastHitElapsed = null;

    this.nextEnemyAt = this.diff.enemyStartMs;
    this.nextPickupAt = Phaser.Math.Between(
      Math.round(this.diff.pickupMinMs),
      Math.round(this.diff.pickupMaxMs)
    );
    this.lastShot = 0;
    this.isOver = false;
    this.isPaused = false;

    // Отладочный режим: index.html#game-auto включает автопилот
    // (нужен для проверки геймплея в headless-браузере)
    this.autoPlay = (window.location.hash || '').indexOf('auto') >= 0;

    // --- Фон ---
    this.background = new Background(this);

    // Скан-линии и виньетка: вид бортового терминала
    this.screenFx = addScreenFx(this);

    // Визуал замедления времени: холодная дымка по полю и голубая виньетка
    this.slowTint = this.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x2a7fbf, 0)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(70)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.slowFx = this.add
      .image(0, 0, 'vignette')
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setScrollFactor(0)
      .setDepth(94)
      .setTint(0x7fd0ff)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0);

    // Фоновый гул корабля (если звук включён в настройках)
    this.trackerAt = 0;
    Sfx.ambientStart();
    Sfx.thrustStart();

    // Шлейф рывка бегунов: вытянутые искры-полосы, остающиеся позади
    this.lungeEmitter = this.add.particles(0, 0, 'streak', {
      lifespan: { min: 180, max: 280 },
      speedX: { min: 70, max: 170 },
      speedY: { min: -16, max: 16 },
      scaleX: { start: 1.05, end: 0.25 },
      scaleY: { start: 0.9, end: 0.2 },
      alpha: { start: 0.85, end: 0 },
      tint: [0xffb000, 0xff8a3c, 0xffe0a0],
      blendMode: 'ADD',
      emitting: false
    }).setDepth(17.5);

    // --- Физика: своя аркада без столкновений с миром ---
    this.physics.world.setBounds(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // --- Группы объектов ---
    this.bullets = this.physics.add.group({ classType: Phaser.Physics.Arcade.Image, maxSize: 64 });
    this.enemyBullets = this.physics.add.group({ classType: Phaser.Physics.Arcade.Image, maxSize: 48 });
    this.enemies = this.physics.add.group();
    this.pickups = this.physics.add.group();

    // --- Шлейфы снарядов: общие эмиттеры частиц по типу боеприпаса ---
    // Один эмиттер на тип вместо отдельного на каждую пулю — дешевле для FPS.
    this.trailEmitters = {
      // Обычный выстрел и веер — янтарные искры (тот же боеприпас)
      default: this.add.particles(0, 0, 'spark', {
        lifespan: { min: 150, max: 240 },
        speed: { min: 10, max: 50 },
        angle: { min: 0, max: 360 },
        scale: { start: 0.55, end: 0 },
        alpha: { start: 0.6, end: 0 },
        tint: [CFG.colors.bullet, CFG.colors.accentWarm],
        blendMode: 'ADD',
        emitting: false
      }).setDepth(14),
      // Самонаведение — голубые холодные искры
      homing: this.add.particles(0, 0, 'spark', {
        lifespan: { min: 220, max: 340 },
        speed: { min: 15, max: 80 },
        angle: { min: 0, max: 360 },
        scale: { start: 0.75, end: 0 },
        alpha: { start: 0.75, end: 0 },
        tint: [CFG.colors.homing, 0x8fe8ff, 0xe8fbff],
        blendMode: 'ADD',
        emitting: false
      }).setDepth(14),
      // Плазма — красно-оранжевые сгустки
      orb: this.add.particles(0, 0, 'spark', {
        lifespan: { min: 260, max: 420 },
        speed: { min: 8, max: 42 },
        angle: { min: 0, max: 360 },
        scale: { start: 1.0, end: 0.1 },
        alpha: { start: 0.6, end: 0 },
        tint: [CFG.colors.orbAmmo, 0xff4d2e, 0xffb066],
        blendMode: 'ADD',
        emitting: false
      }).setDepth(14)
    };

    // Огонь поджога от плазмы: общие искры поверх врагов
    this.burnEmitter = this.add.particles(0, 0, 'spark', {
      lifespan: { min: 220, max: 360 },
      speed: { min: 18, max: 70 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.8, end: 0 },
      alpha: { start: 0.85, end: 0 },
      tint: [0xffd27a, CFG.colors.orbAmmo, 0xff4d2e],
      blendMode: 'ADD',
      emitting: false
    }).setDepth(19);

    // Шлейф кислотного шарика, который выпускают боссы
    this.acidOrbEmitter = this.add.particles(0, 0, 'acid', {
      lifespan: { min: 260, max: 480 },
      speed: { min: 4, max: 24 },
      angle: { min: 0, max: 360 },
      gravityY: 30,
      scale: { start: 0.65, end: 0.15 },
      alpha: { start: 0.75, end: 0 },
      emitting: false
    }).setDepth(18.5);

    // Лазерный луч: графика рисуется каждый кадр при стрельбе, искры — в точках попадания
    this.laserBeam = this.add.graphics().setDepth(19);
    this.laserSparks = this.add.particles(0, 0, 'spark', {
      lifespan: { min: 140, max: 260 },
      speed: { min: 30, max: 150 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.7, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: [0xffffff, 0xe6b8ff, CFG.colors.laser],
      blendMode: 'ADD',
      emitting: false
    }).setDepth(21);

    // Эффект горения от лазера: огненные искры вверх и в стороны
    this.laserBurnFx = this.add.particles(0, 0, 'spark', {
      lifespan: { min: 320, max: 640 },
      speed: { min: 25, max: 130 },
      angle: { min: 215, max: 325 },
      gravityY: -80,
      scale: { start: 1.5, end: 0.15 },
      alpha: { start: 1, end: 0 },
      tint: [0xffffff, 0xe6b8ff, 0xffd27a, 0xff8a3c, 0xff5a2e, CFG.colors.laser],
      blendMode: 'ADD',
      emitting: false
    }).setDepth(22);

    // --- Игрок ---
    // Текстуры рисуются в CFG.art.texScale раз крупнее (2x), спрайт показываем
    // с обратным масштабом: детализация выше, размеры в мире те же.
    this.texScale = CFG.art.texScale;
    this.player = this.physics.add
      .image(CFG.player.baseX, GAME_HEIGHT / 2, 'ship')
      .setScale(1 / this.texScale)
      .setDepth(20);
    // Хитбокс — прямоугольник по границам видимого корпуса корабля.
    // Раньше был маленький круг в центре (радиус 12), из-за чего касание
    // с врагами и кислотой срабатывало с заметным опозданием.
    // Размеры задаются в пикселях текстуры, поэтому умножаем на texScale
    const hitW = CFG.player.hitWidth * this.texScale;
    const hitH = CFG.player.hitHeight * this.texScale;
    this.player.body.setSize(hitW, hitH);
    this.player.body.setOffset(
      (CFG.art.shipWidth * this.texScale - hitW) / 2,
      (CFG.art.shipHeight * this.texScale - hitH) / 2
    );
    this.player.body.setCollideWorldBounds(true);

    // Мягкое свечение вокруг корабля — отдельный круглый спрайт,
    // а не пятно внутри текстуры (иначе получался квадрат)
    this.playerGlow = this.add
      .image(this.player.x, this.player.y, 'glow')
      .setDepth(18)
      .setScale(0.95)
      .setTint(CFG.colors.ship)
      .setAlpha(0.55)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Пламя двигателей (движется вместе с кораблём, крепится к соплам)
    this.flame = this.add
      .image(this.player.x + CFG.art.flameOffsetX, this.player.y, 'flame')
      .setOrigin(1, 0.5)
      .setScale(1 / this.texScale)
      .setDepth(19);
    this.tweens.add({
      targets: this.flame,
      scaleX: { from: 0.7 / this.texScale, to: 1.4 / this.texScale },
      alpha: { from: 0.65, to: 1 },
      duration: 90,
      yoyo: true,
      repeat: -1
    });

    // Круг-индикатор щита
    this.shieldRing = this.add
      .circle(this.player.x, this.player.y, CFG.player.radius + 12, 0x6effc0, 0.12)
      .setStrokeStyle(2, CFG.colors.shield, 0.85)
      .setDepth(21)
      .setVisible(false);

    // --- Управление ---
    this.controls = new Controls(this);
    // Игровая сцена доступна управлению для подсказки прицела по пробелу
    this.input.keyboard && this.input.keyboard.on('keydown-ESC', () => this.togglePause());
    this.input.keyboard && this.input.keyboard.on('keydown-P', () => this.togglePause());

    // --- Столкновения ---
    this.physics.add.overlap(this.bullets, this.enemies, this.onBulletHitEnemy, null, this);
    this.physics.add.overlap(this.player, this.enemies, this.onPlayerHitEnemy, null, this);
    this.physics.add.overlap(this.player, this.enemyBullets, this.onPlayerHitBullet, null, this);
    this.physics.add.overlap(this.player, this.pickups, this.onPickup, null, this);

    // --- HUD ---
    this.buildHud();

    // Стартовый сектор: палитра фона и вступительная надпись
    if (this.sectorName) {
      this.background.setSectorPalette(0, true);
      this.showSectorBanner(1, this.sectorName);
    }

    // --- Кнопка паузы (нужна на телефоне): крупная зона нажатия ---
    const pauseW = 58;
    const pauseH = 42;
    const pauseX = GAME_WIDTH - pauseW - 8;
    const pauseY = 8;
    makePanel(this, pauseX, pauseY, pauseW, pauseH, { cut: 8 })
      .setScrollFactor(0)
      .setDepth(79);
    this.add
      .text(pauseX + pauseW / 2, pauseY + pauseH / 2, 'II', {
        fontFamily: CFG.ui.font,
        fontSize: '22px',
        color: '#ffb000'
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(80);
    // Зона нажатия шире самой плашки — пальцем легче попасть
    this.pauseButton = this.add
      .zone(pauseX + pauseW / 2, pauseY + pauseH / 2, pauseW + 10, pauseH + 10)
      .setScrollFactor(0)
      .setDepth(82)
      .setInteractive({ useHandCursor: true });
    this.pauseButton.on('pointerdown', (p, x, y, event) => {
      // Останавливаем распространение, чтобы не сработала стрельба
      if (event && event.stopPropagation) event.stopPropagation();
      this.togglePause();
    });

    // --- Пауза при уходе со вкладки/сворачивании ---
    this._onVisibility = () => {
      if (document.hidden && !this.isOver) this.setPaused(true);
    };
    document.addEventListener('visibilitychange', this._onVisibility);
    this.events.once('shutdown', () => {
      document.removeEventListener('visibilitychange', this._onVisibility);
      Sfx.ambientStop();
      Sfx.thrustStop();
      Sfx.laserStop();
    });

    // Стартовая анимация камеры
    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  // --- HUD: бортовой терминал колониальной пехоты ---
  buildHud() {
    const labelStyle = {
      fontFamily: CFG.ui.font,
      fontSize: '10px',
      color: '#7d8a76',
      letterSpacing: 2
    };

    // Плашка слева сверху: скошенные углы и янтарные засечки
    makePanel(this, 12, 8, 252, 56, { cut: 10 })
      .setDepth(79)
      .setScrollFactor(0);

    this.scoreText = this.add
      .text(28, 17, '0', {
        fontFamily: CFG.ui.font,
        fontSize: '24px',
        color: '#ffd27a'
      })
      .setDepth(80)
      .setScrollFactor(0);

    this.add.text(28, 45, 'ОЧКИ', labelStyle).setDepth(80).setScrollFactor(0);

    this.distText = this.add
      .text(148, 17, '0 м', {
        fontFamily: CFG.ui.font,
        fontSize: '24px',
        color: '#9bff4d'
      })
      .setDepth(80)
      .setScrollFactor(0);

    this.add.text(148, 45, 'ДИСТАНЦИЯ', labelStyle).setDepth(80).setScrollFactor(0);

    // Рекорд в правом углу: короткая служебная строка
    // Строка текущего оружия из бонуса
    this.weaponText = this.add
      .text(212, GAME_HEIGHT - 42, '', {
        fontFamily: CFG.ui.font,
        fontSize: '13px',
        color: '#ffd27a'
      })
      .setDepth(80)
      .setScrollFactor(0);

    // Таймер замедления времени (показывается, пока бонус активен)
    this.slowText = this.add
      .text(212, GAME_HEIGHT - 58, '', {
        fontFamily: CFG.ui.font,
        fontSize: '13px',
        color: '#7fd0ff'
      })
      .setDepth(80)
      .setScrollFactor(0)
      .setVisible(false);

    this.bestText = this.add
      .text(GAME_WIDTH - 70, 20, 'РЕКОРД ' + Storage.getBest(), {
        fontFamily: CFG.ui.font,
        fontSize: '12px',
        color: '#8a9a84'
      })
      .setOrigin(1, 0)
      .setDepth(80)
      .setScrollFactor(0);

    // Корпус и заряд ремонта в плашке слева снизу (полоска ремонта заметная)
    makePanel(this, 12, GAME_HEIGHT - 80, 200, 70, { cut: 8 })
      .setDepth(79)
      .setScrollFactor(0);
    makeText(this, 22, GAME_HEIGHT - 76, 'КОРПУС', 10, '#8a9a84', 'left')
      .setOrigin(0, 0)
      .setDepth(80)
      .setScrollFactor(0);
    this.hpText = makeText(this, 198, GAME_HEIGHT - 76, CFG.player.maxHp + ' / ' + CFG.player.maxHp, 10, '#c4d3b8', 'right')
      .setOrigin(1, 0)
      .setDepth(81)
      .setScrollFactor(0);
    makeText(this, 22, HUD_REPAIR_Y - 14, 'РЕМОНТ', 10, '#a9b8a0', 'left')
      .setOrigin(0, 0)
      .setDepth(80)
      .setScrollFactor(0);
    this.repairText = makeText(this, 198, HUD_REPAIR_Y - 14, '0 / ' + CFG.repair.killsToCharge, 10, '#ffd27a', 'right')
      .setOrigin(1, 0)
      .setDepth(81)
      .setScrollFactor(0);
    this.hpGfx = this.add.graphics().setDepth(80).setScrollFactor(0);

    // Панель стража сектора (показывается, только пока он жив): имя и большая полоса HP
    this.bossGfx = this.add.graphics().setDepth(84).setScrollFactor(0).setVisible(false);
    this.bossNameText = this.add
      .text(GAME_WIDTH / 2, 8, '', {
        fontFamily: CFG.ui.font,
        fontSize: '14px',
        color: '#ff9a6a'
      })
      .setOrigin(0.5, 0)
      .setDepth(85)
      .setScrollFactor(0)
      .setVisible(false)
      .setShadow(0, 0, '#ff3b30', 8, true, true);

    // Множитель серии убийств без урона (под плашкой очков)
    this.comboText = this.add
      .text(18, 72, '', {
        fontFamily: CFG.ui.font,
        fontSize: '14px',
        color: '#ffd27a'
      })
      .setDepth(80)
      .setScrollFactor(0)
      .setShadow(0, 0, '#ff8a00', 8, true, true);

    // Большая надпись смены сектора (по центру экрана)
    this.sectorBanner = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT * 0.28, '', {
        fontFamily: CFG.ui.font,
        fontSize: '26px',
        color: '#ffd27a',
        align: 'center'
      })
      .setOrigin(0.5)
      .setDepth(86)
      .setScrollFactor(0)
      .setShadow(0, 0, '#ff8a00', 14, true, true)
      .setVisible(false);

    this.updateHud();
  }

  updateHud() {
    this.scoreText.setText(String(Math.floor(this.score)));
    this.distText.setText(Math.floor(this.distance) + ' м');

    // Название оружия и остаток времени (цвет — под тип боеприпаса)
    if (this.weapon === 'default') {
      this.weaponText.setText('');
    } else {
      const names = { spread: 'ВЕЕР', homing: 'САМОНАВЕДЕНИЕ', orb: 'ПЛАЗМА', laser: 'ЛАЗЕР' };
      const colors = { spread: '#ffd27a', homing: '#6fd3ff', orb: '#ff7a3c', laser: '#dcb8ff' };
      const left = Math.max(0, this.weaponUntil - this.gameTime);
      this.weaponText.setColor(colors[this.weapon] || '#ffd27a');
      this.weaponText.setText((names[this.weapon] || '') + '  ' + Math.ceil(left) + 'с');
    }

    // Замедление времени: таймер в HUD и холодный визуальный оттенок
    const slowActive = this.slowMo > 0;
    if (this.slowText) {
      if (slowActive) {
        const left = Math.max(0, this.slowMo / 1000);
        this.slowText.setVisible(true);
        this.slowText.setText('ЗАМЕДЛЕНИЕ ' + left.toFixed(1) + 'с');
        this.slowText.setAlpha(left < 1 ? 0.55 + 0.45 * Math.sin(this.time.now / 90) : 1);
      } else {
        this.slowText.setVisible(false);
      }
    }
    if (this.slowTint) {
      this.slowTint.setAlpha(slowActive ? 0.12 + 0.03 * Math.sin(this.time.now / 140) : 0);
    }
    if (this.slowFx) {
      this.slowFx.setAlpha(slowActive ? 0.34 + 0.08 * Math.sin(this.time.now / 180) : 0);
    }
    // Полоска корпуса: цвет зависит от остатка (зелёный -> янтарный -> красный),
    // с плавной анимацией: урон оставляет розовый хвост, который тает за 0.5 с,
    // лечение дорисовывает ярко-зелёный сегмент.
    if (this.hpGfx) {
      const maxHp = CFG.player.maxHp;
      const now = this.time.now;
      const dur = CFG.player.hpAnimMs || 500;
      const ratio = Math.max(0, Math.min(1, this.hp / maxHp));
      const x = 22;
      const y = HUD_HP_Y;
      const w = 176;
      const h = 16;
      const g = this.hpGfx;
      g.clear();
      g.fillStyle(0x121718, 0.9);
      g.fillRect(x, y, w, h);
      g.lineStyle(1.5, CFG.colors.metalLight, 0.6);
      g.strokeRect(x, y, w, h);

      const innerX = x + 2;
      const innerY = y + 2;
      const innerW = w - 4;
      const innerH = h - 4;

      // Розовый хвост урона: от прежнего уровня плавно уходит к текущему
      if (this.hpGhostStart) {
        const k = Math.min(1, (now - this.hpGhostStart) / dur);
        const ghostHp = this.hpGhostFrom + (this.hpGhostTo - this.hpGhostFrom) * k;
        const ghostRatio = Math.max(0, Math.min(1, ghostHp / maxHp));
        if (ghostRatio > ratio + 0.001) {
          g.fillStyle(0xff5a86, 0.95);
          g.fillRect(innerX + innerW * ratio, innerY, innerW * (ghostRatio - ratio), innerH);
        }
        if (k >= 1) this.hpGhostStart = 0;
      }

      // Зелёная часть: при лечении плавно растёт, прибавка подсвечена ярче
      let shownRatio = ratio;
      let healRatio = 0;
      let healFade = 0; // 0..1 — насколько ещё видна подсветка прибавки
      if (this.hpHealStart) {
        const k = Math.min(1, (now - this.hpHealStart) / dur);
        const ease = 1 - (1 - k) * (1 - k); // плавное торможение к концу
        const shownHp = this.hpHealFrom + (this.hpHealTo - this.hpHealFrom) * ease;
        shownRatio = Math.max(0, Math.min(1, shownHp / maxHp));
        const fromRatio = Math.max(0, Math.min(1, this.hpHealFrom / maxHp));
        healRatio = Math.max(0, shownRatio - fromRatio);
        healFade = 1 - k;
        if (k >= 1) this.hpHealStart = 0;
      }
      if (shownRatio > 0) {
        const col = ratio > 0.5 ? 0x9bff4d : ratio > 0.25 ? 0xffb000 : 0xff3b30;
        g.fillStyle(col, 1);
        g.fillRect(innerX, innerY, innerW * shownRatio, innerH);
        if (healRatio > 0.0005 && healFade > 0.02) {
          // Ярко-зелёный (светлее обычного) подсвет прибавки, гаснет к концу анимации
          g.fillStyle(0xd4ff8a, 0.95 * healFade);
          g.fillRect(innerX + innerW * (shownRatio - healRatio), innerY, innerW * healRatio, innerH);
        }
      }

      if (this.hpText) {
        this.hpText.setText(Math.ceil(this.hp) + ' / ' + maxHp);
      }

        // Верхняя полоса здоровья стража сектора
      this.drawBossHud();

      // Полоска заряда ремонта: высокая, яркая, с делениями и пульсацией при готовности
      const need = CFG.repair.killsToCharge;
      const rRatio = Math.max(0, Math.min(1, this.repairCharge / need));
      const full = this.repairCharge >= need;
      const ry = HUD_REPAIR_Y;
      const rh = 12;
      g.fillStyle(0x0b1211, 0.95);
      g.fillRect(x, ry, w, rh);
      g.lineStyle(1.5, full ? 0x9bff4d : CFG.colors.accent, full ? 0.95 : 0.65);
      g.strokeRect(x, ry, w, rh);
      const rw = (w - 4) * rRatio;
      if (rw > 0.5) {
        if (full) {
          // Готовый заряд мягко пульсирует
          const pulse = 0.75 + 0.25 * Math.sin(now / 140);
          g.fillStyle(0x9bff4d, pulse);
        } else {
          g.fillStyle(0x8fe8d0, 1);
        }
        g.fillRect(x + 2, ry + 2, rw, rh - 4);
      }
      // Деления на 5 сегментов — видно, сколько накоплено
      g.lineStyle(1, 0x0b1211, 0.85);
      for (let i = 1; i < 5; i++) {
        const sx = x + (w * i) / 5;
        g.lineBetween(sx, ry + 1, sx, ry + rh - 1);
      }
      if (this.repairText) {
        this.repairText.setText(full ? 'ГОТОВ' : this.repairCharge + ' / ' + need);
        this.repairText.setColor(full ? '#9bff4d' : '#ffd27a');
      }
    }

    // Серия убийств без урона: множитель очков
    if (this.comboText) {
      if (this.comboKills > 0) {
        const mul = this.comboMul(this.comboKills);
        const suffix = mul > 1 ? ' x' + mul.toFixed(1) : '';
        this.comboText.setText('СЕРИЯ ' + this.comboKills + suffix);
      } else {
        this.comboText.setText('');
      }
    }
  }

  // Верхняя полоса здоровья босса сектора (или скрыта, если босса нет)
  drawBossHud() {
    if (!this.bossGfx) return;
    const boss = this.bossRef;
    const alive = !!(boss && boss.active && (boss.getData('hp') || 0) > 0);
    this.bossGfx.setVisible(alive);
    this.bossNameText.setVisible(alive);
    if (!alive) return;

    const bossType = boss.getData('bossType') || 'polyp';
    const bossName = boss.getData('bossName') || this.bossDisplayName(bossType);
    const maxHp = boss.getData('maxHp') || CFG.miniBoss.hp;
    const hp = Math.max(0, boss.getData('hp') || 0);
    const ratio = Math.max(0, Math.min(1, hp / maxHp));
    const rage = !!boss.getData('rage');
    // Цвет полосы и имени у каждого босса свой (в ярости — красный у всех)
    const typeColor = bossType === 'ray'
      ? 0xffb04a
      : bossType === 'hive'
        ? 0xc9ff7a
        : bossType === 'gladius'
          ? 0xffd27a
          : 0xff8a3c;
    const typeText = bossType === 'ray'
      ? '#ffd27a'
      : bossType === 'hive'
        ? '#c9ff7a'
        : bossType === 'gladius'
          ? '#ffd27a'
          : '#ff9a6a';
    const w = 300;
    const h = 14;
    const x = Math.round(GAME_WIDTH / 2 - w / 2);
    const y = 28;
    const g = this.bossGfx;
    g.clear();
    g.fillStyle(0x121718, 0.92);
    g.fillRect(x, y, w, h);
    g.lineStyle(1.5, rage ? 0xff3b30 : typeColor, 0.9);
    g.strokeRect(x, y, w, h);
    if (ratio > 0) {
      g.fillStyle(rage ? 0xff3b30 : typeColor, 1);
      g.fillRect(x + 2, y + 2, (w - 4) * ratio, h - 4);
    }
    // Риска половины HP (переход в ярость)
    g.lineStyle(1, 0xffffff, 0.4);
    g.lineBetween(x + w / 2, y, x + w / 2, y + h);
    let title = bossName;
    if (bossType === 'gladius') {
      const phaseIdx = boss.getData('phaseIndex') || 0;
      const plan = boss.getData('phasePlan') || [];
      const mod = plan.length ? plan[phaseIdx % plan.length] : null;
      const pname = mod && CFG.superboss.phaseNames ? CFG.superboss.phaseNames[mod] : '';
      title = bossName + ' - ФАЗА ' + (phaseIdx + 1) + (pname ? ' ' + pname : '');
    }
    this.bossNameText.setText(
      (rage ? title + ' — ЯРОСТЬ  ' : title + '  ') + Math.ceil(hp) + ' / ' + maxHp
    );
    this.bossNameText.setColor(rage ? '#ff3b30' : typeText);
  }

  // Параметры босса по типу (полип — CFG.miniBoss, остальные — CFG.bosses)
  bossConfig(type) {
    if (type === 'ray') return CFG.bosses.ray;
    if (type === 'hive') return CFG.bosses.hive;
    if (type === 'gladius') return CFG.superboss;
    return CFG.miniBoss;
  }

  bossDisplayName(type) {
    if (type === 'ray') return CFG.bosses.ray.name;
    if (type === 'hive') return CFG.bosses.hive.name;
    if (type === 'gladius') return CFG.superboss.name;
    return 'СТРАЖ СЕКТОРА';
  }

  // Тип босса для текущего сектора: каждый N-й сектор — супербосс Гладилус,
  // в остальных — обычная случайная ротация (без повторов два раза подряд).
  pickBossTypeForSector() {
    const sb = CFG.superboss;
    if (
      sb &&
      this.sector >= sb.firstSector &&
      (this.sector - sb.firstSector) % sb.everySectors === 0
    ) {
      return 'gladius';
    }
    return this.chooseBossType();
  }

  // Случайный выбор типа босса на сектор: первый босс — полип (знакомство),
  // дальше случайно из остальных типов, но один и тот же не повторяется
  // два раза подряд.
  chooseBossType() {
    const order = CFG.bosses.order;
    if (!this.bossHistory.length) {
      this.bossHistory.push(CFG.bosses.firstType || 'polyp');
      return this.bossHistory[0];
    }
    const last = this.bossHistory[this.bossHistory.length - 1];
    const pool = order.filter((t) => t !== last);
    const pick = Phaser.Math.RND.pick(pool.length ? pool : order);
    this.bossHistory.push(pick);
    if (this.bossHistory.length > 2) this.bossHistory.shift();
    return pick;
  }

  // Если шейдерные планеты слишком дорогие для устройства — тихо
  // возвращаем обычные canvas-планеты и больше не включаем шейдеры
  checkFxBudget() {
    if (window.__fxOff) return;
    if (!this.background || !this.background.useShaders) return;
    if (this.elapsed < 5) return;
    if (this.game.loop.actualFps < 45) {
      window.__fxOff = true;
      this.background.downgrade();
    }
  }

  // Пересчитывает параметры сложности после смягчения «на лету»
  refreshDifficulty() {
    this.diff = Difficulty.params(this.runSkill);
  }

  // Проверяет, не пора ли перейти в следующий сектор
  updateSector() {
    const dur = CFG.sectors.durationSec;
    if (!dur || dur <= 0) return;
    const index = Math.floor(this.elapsed / dur);
    if (index > this.sectorIndex) {
      this.sectorIndex = index;
      this.applySector(index);
    }
  }

  // Переход в сектор: номер, название, палитра, надпись и короткая передышка
  applySector(index) {
    const list = CFG.sectors.palettes || [];
    if (!list.length) return;
    const pal = list[index % list.length];
    this.sector = index + 1;
    this.sectorName = pal.name;
    // Плавный переход палитры (цвета перетекают за transitionMs)
    if (this.background) this.background.setSectorPalette(index);
    // Короткая передышка: новые враги не появляются respiteMs
    this.nextEnemyAt = Math.max(this.nextEnemyAt, CFG.sectors.respiteMs);
    // В новом секторе снова появится свой страж
    this.bossSpawned = false;
    // Надпись показываем, когда уже перешли в новый сектор (после перехода цвета)
    if (this.sectorBannerDelay) {
      this.sectorBannerDelay.remove(false);
      this.sectorBannerDelay = null;
    }
    const delay = CFG.sectors.transitionMs || 0;
    this.sectorBannerDelay = this.time.delayedCall(delay, () => {
      this.sectorBannerDelay = null;
      if (this.isOver || !this.sys || !this.sys.isActive()) return;
      this.showSectorBanner(this.sector, pal.name);
    });
  }

  // Большая надпись «СЕКТОР N — НАЗВАНИЕ» на несколько секунд
  showSectorBanner(num, name) {
    const banner = this.sectorBanner;
    if (!banner) return;
    if (this.sectorBannerTween) {
      this.sectorBannerTween.stop();
      this.sectorBannerTween = null;
    }
    if (this.sectorBannerHold) {
      this.sectorBannerHold.remove(false);
      this.sectorBannerHold = null;
    }
    banner.setText('СЕКТОР ' + num + ' — ' + name);
    banner.setVisible(true).setAlpha(0).setScale(0.9);
    banner.y = GAME_HEIGHT * 0.28;
    this.sectorBannerTween = this.tweens.add({
      targets: banner,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: 320,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.sectorBannerHold = this.time.delayedCall(CFG.sectors.bannerMs, () => {
          if (!banner.active) return;
          this.tweens.add({
            targets: banner,
            alpha: 0,
            duration: 520,
            onComplete: () => {
              if (banner.active) banner.setVisible(false);
            }
          });
        });
      }
    });
  }

  // Мягкая подстройка «на лету»: быстрая потеря жизни снижает runSkill
  applyQuickEase() {
    const res = Difficulty.quickEase(this.runSkill, this.elapsed, this.lastHitElapsed);
    this.lastHitElapsed = res.lastHitElapsed;
    if (res.dropped) {
      this.runSkill = res.runSkill;
      this.refreshDifficulty();
    }
  }

  // Множитель скорости мира: 1 в обычное время, factor при замедлении
  slowMul() {
    return this.slowMo > 0 ? CFG.slowMo.factor : 1;
  }

  // --- Основной цикл ---
  update(time, delta) {
    if (this.isPaused || this.isOver) return;

    // Ограничиваем delta, чтобы после сворачивания окна мир не "прыгал"
    const dt = Math.min(delta, 50) / 1000;
    this.elapsed += dt;
    const slow = this.slowMul();
    // Игровое время и анимации врагов при замедлении идут медленнее
    this.gameTime += dt * slow;
    this.enemyTime = this.gameTime;
    const gameDt = dt * slow;

    // Смена сектора каждые durationSec секунд игрового времени
    this.updateSector();

    // Разгон мира; потолок и темп прироста зависят от скрытой сложности.
    // Если после смягчения на лету скорость уже выше нового потолка — не растём
    // и не сбрасываем её резко (чтобы не было рывка).
    if (this.worldSpeed < this.diff.speedMax) {
      this.worldSpeed = Math.min(
        this.diff.speedMax,
        this.worldSpeed + this.diff.speedGrow * gameDt
      );
    }

    // Дистанция и очки за выживание (при замедлении мир идёт медленнее)
    const travelled = this.worldSpeed * slow * dt;
    this.distance += travelled / CFG.score.distanceDivider;
    // За каждый пройденный «метр» даём 1 очко
    this.score += travelled / CFG.score.distanceDivider;

    this.background.update(delta, this.worldSpeed * slow);

    this.updatePlayer(gameDt);
    this.trackPlayerMotion(gameDt);
    this.updateSpawns(gameDt);
    this.updateEntities(gameDt);
    this.updateTimers(delta);
    this.updateTracker();
    this.checkFxBudget();
    this.updateHud();
  }

  // Motion tracker: пинг тем чаще и громче, чем ближе ксеноморф.
  // Пока врагов нет — редкий спокойный фон.
  updateTracker() {
    if (this.time.now < this.trackerAt) return;

    let nearest = Infinity;
    this.enemies.getChildren().forEach((e) => {
      if (!e.active) return;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, e.x, e.y);
      if (d < nearest) nearest = d;
    });

    // Эмбиент мог не запуститься до разблокировки звука — пробуем снова
    if (!Sfx._ambient) Sfx.ambientStart();

    // 1 у самого борта, 0 — далеко за экраном
    const proximity = nearest === Infinity ? 0 : Phaser.Math.Clamp(1 - nearest / 560, 0, 1);
    Sfx.tracker(proximity);
    this.trackerAt = this.time.now + 1500 - proximity * 1000;
  }

  // Движение игрока и стрельба
  updatePlayer(dt) {
    this.controls.update();

    // Автопилот для отладки: постоянно стреляет и слегка рыскает по вертикали
    if (this.autoPlay) {
      this.controls.firing = true;
      this.controls.aimX = GAME_WIDTH;
      this.controls.aimY = this.player.y;
      this.controls.vy = Math.sin(this.elapsed * 1.7) * 0.8;
      this.controls.vx = Math.sin(this.elapsed * 0.6) * 0.25;
    }

    const speed = CFG.player.speed;
    this.player.x = Phaser.Math.Clamp(this.player.x + this.controls.vx * speed * dt, CFG.player.minX, CFG.player.maxX);
    this.player.y = Phaser.Math.Clamp(this.player.y + this.controls.vy * speed * dt, CFG.player.minY, CFG.player.maxY);

    // Лёгкий крен корабля при движении по вертикали
    this.player.rotation = Phaser.Math.Linear(this.player.rotation, this.controls.vy * 0.22, 0.2);

    // Пламя крепится к соплам и учитывает крен корабля
    const flameX = this.player.x + CFG.art.flameOffsetX * Math.cos(this.player.rotation);
    const flameY = this.player.y + CFG.art.flameOffsetX * Math.sin(this.player.rotation);
    this.flame.setPosition(flameX, flameY).setRotation(this.player.rotation);

    // Свечение следует за кораблём и пульсирует
    if (this.playerGlow) {
      this.playerGlow.setPosition(this.player.x, this.player.y);
      this.playerGlow.setVisible(this.player.visible);
    }

    this.shieldRing.setPosition(this.player.x, this.player.y);
    this.shieldRing.setVisible(this.shield > 0);

    // Гул двигателя: чем быстрее мир и резче манёвр, тем выше и громче сопла.
    // Панорама ведёт звук за кораблём по вертикали.
    const speedNorm = Phaser.Math.Clamp(
      (this.worldSpeed - CFG.world.speedStart) /
        Math.max(1, this.diff.speedMax - CFG.world.speedStart),
      0,
      1
    );
    const moveNorm = Math.min(1, Math.abs(this.controls.vy) + Math.abs(this.controls.vx) * 0.4);
    const pan = ((this.player.y - GAME_HEIGHT / 2) / (GAME_HEIGHT / 2)) * 0.6;
    // Если AudioContext появился позже первого кадра — запускаем гул сейчас
    if (!Sfx._thrust) Sfx.thrustStart();
    Sfx.thrustSet(0.2 + speedNorm * 0.45 + moveNorm * 0.4, pan, this.controls.vx, this.controls.vy);

    // Дымный след двигателя: спокойный, редкий, чтобы не зашумлять экран
    this.trailTimer = (this.trailTimer || 0) + dt * 1000;
    if (this.trailTimer > 55) {
      this.trailTimer = 0;
      this.spawnThrusterPuff(flameX, flameY);
    }

    // Стрельба
    if (this.controls.firing) {
      this.tryShoot();
    } else {
      this.hideLaserBeam();
    }
  }

  // Прячет лазерный луч (если он был нарисован)
  hideLaserBeam() {
    Sfx.laserStop();
    if (!this.laserBeamOn) return;
    this.laserBeamOn = false;
    this.laserTickAt = 0;
    if (this.laserBeam) this.laserBeam.clear();
  }

  // Расстояние от точки до края экрана вдоль направления (dx, dy)
  rayToScreenEdge(ox, oy, dx, dy) {
    const tx = dx > 0 ? (GAME_WIDTH - ox) / dx : dx < 0 ? -ox / dx : Infinity;
    const ty = dy > 0 ? (GAME_HEIGHT - oy) / dy : dy < 0 ? -oy / dy : Infinity;
    const t = Math.min(tx > 0 ? tx : Infinity, ty > 0 ? ty : Infinity);
    return isFinite(t) && t > 0 ? t : 1200;
  }

  // Лазерный луч: рисуем луч, поджигаем и наносим урон врагам на линии (тиками)
  updateLaser() {
    const aim = this.controls.getAimVector(this.player.x, this.player.y);
    const nose = CFG.art.shipWidth / 2 - 4;
    const ox = this.player.x + aim.x * nose;
    const oy = this.player.y + aim.y * nose;
    const len = this.rayToScreenEdge(ox, oy, aim.x, aim.y);
    const ex = ox + aim.x * len;
    const ey = oy + aim.y * len;

    const tickSec = CFG.weapon.laserTickMs / 1000;
    const doTick = this.gameTime >= (this.laserTickAt || 0);
    if (doTick) this.laserTickAt = this.gameTime + tickSec;

    // Непрерывный гул лазера
    Sfx.laserStart();

    // Все враги на линии: перпендикулярное расстояние до луча не больше их радиуса
    const halfWidth = 8;
    const hitPoints = [];
    let hitAny = false;
    this.enemies.getChildren().slice().forEach((e) => {
      if (!e.active) return;
      const rx = e.x - ox;
      const ry = e.y - oy;
      const proj = rx * aim.x + ry * aim.y;
      if (proj < -10 || proj > len + 20) return;
      const perp = Math.abs(rx * -aim.y + ry * aim.x);
      const size = e.getData('sizeFactor') || 1;
      const r = (e.getData('type') === 'polyp' ? 20 : 13) * size + halfWidth;
      if (perp > r) return;
      const hx = ox + aim.x * proj;
      const hy = oy + aim.y * proj;
      hitPoints.push({ x: hx, y: hy });
      hitAny = true;
      // «Зеркало луча» Гладилуса: лазер не наносит урон и не поджигает
      if ((e.getData('bossType') || '') === 'gladius' &&
          this.gameTime < (e.getData('laserShieldUntil') || 0)) {
        if (doTick) {
          if (this.laserSparks) this.laserSparks.emitParticleAt(hx, hy, 5);
          this.showGladiusBlock(e, 0xc060ff);
        }
        return;
      }
      // Поджигаем врага: горит ещё полсекунды после попадания луча
      e.setData('laserBurnUntil', this.time.now + 500);
      if (!doTick) return;

      // Вспышка и огненный выброс в точке попадания
      if (this.laserSparks) this.laserSparks.emitParticleAt(hx, hy, 6);
      if (this.laserBurnFx) this.laserBurnFx.emitParticleAt(hx, hy, 9);
      this.spawnLaserImpact(hx, hy);
      this.damageEnemy(e, CFG.weapon.laserDamage);
    });

    if (doTick) {
      if (this.laserSparks) this.laserSparks.emitParticleAt(ex, ey, 2);
      if (hitAny) Sfx.laser();
    }

    // Красивая отрисовка: внешнее свечение, средний слой, белое ядро, вспышки
    const g = this.laserBeam;
    if (!g) return;
    g.clear();
    this.laserBeamOn = true;
    const pulse = 0.85 + 0.15 * Math.sin(this.gameTime * 28);
    g.lineStyle(20 * pulse, CFG.colors.laser, 0.12);
    g.lineBetween(ox, oy, ex, ey);
    g.lineStyle(11 * pulse, CFG.colors.laser, 0.3);
    g.lineBetween(ox, oy, ex, ey);
    g.lineStyle(5, 0xe6b8ff, 0.68);
    g.lineBetween(ox, oy, ex, ey);
    g.lineStyle(2.2, 0xffffff, 0.95);
    g.lineBetween(ox, oy, ex, ey);
    // Вспышка у дула
    g.fillStyle(CFG.colors.laser, 0.45);
    g.fillCircle(ox, oy, 10 * pulse);
    g.fillStyle(0xffffff, 0.85);
    g.fillCircle(ox, oy, 5 * pulse);
    // Пятно на конце луча
    g.fillStyle(0xe6b8ff, 0.5);
    g.fillCircle(ex, ey, 6);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(ex, ey, 2.2);
    // Яркие точки горения на врагах, в которых бьёт луч
    hitPoints.forEach((pt) => {
      const r1 = (16 + 4 * Math.sin(this.time.now / 35 + pt.x)) * pulse;
      g.fillStyle(CFG.colors.laser, 0.34);
      g.fillCircle(pt.x, pt.y, r1 * 1.25);
      g.fillStyle(0xffb04a, 0.55);
      g.fillCircle(pt.x, pt.y, r1 * 0.85);
      g.fillStyle(0xffe6b0, 0.8);
      g.fillCircle(pt.x, pt.y, r1 * 0.45);
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(pt.x, pt.y, Math.max(2.4, r1 * 0.24));
    });
  }

  // Яркая вспышка в точке попадания лазера (короткая, аддитивная)
  spawnLaserImpact(x, y) {
    const flare = this.add
      .image(x, y, 'glow')
      .setDepth(22)
      .setTint(0xffd08a)
      .setScale(0.55)
      .setAlpha(0.95)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: flare,
      scale: 2.1,
      alpha: 0,
      duration: 230,
      ease: 'Quad.easeOut',
      onComplete: () => flare.destroy()
    });
  }

  // Одиночный выхлоп двигателя: маленькое затухающее облачко
  spawnThrusterPuff(x, y) {
    const puff = this.add
      .image(x, y, 'spark')
      .setDepth(17)
      .setScale(Phaser.Math.FloatBetween(0.5, 0.9))
      .setTint(Phaser.Math.RND.pick([CFG.colors.flame, CFG.colors.accentWarm, CFG.colors.flameCore]))
      .setAlpha(0.55)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.tweens.add({
      targets: puff,
      x: x - Phaser.Math.Between(18, 34),
      y: y + Phaser.Math.Between(-5, 5),
      alpha: 0,
      scale: 0.2,
      duration: Phaser.Math.Between(220, 340),
      onComplete: () => puff.destroy()
    });
  }

  tryShoot() {
    // Лазер — непрерывный луч: кулдаун не нужен, рисуем и бьём каждый кадр
    if (this.weapon === 'laser') {
      this.updateLaser();
      return;
    }
    this.hideLaserBeam();
    // Время игры в секундах, поэтому кулдауны переводим из мс в секунды
    const now = this.gameTime;
    let cooldown = (this.rapid > 0 ? CFG.bullet.rapidCooldown : CFG.bullet.cooldown) / 1000;
    if (this.weapon === 'spread') cooldown = CFG.weapon.spreadCooldown / 1000;
    else if (this.weapon === 'homing') cooldown = CFG.weapon.homingCooldown / 1000;
    else if (this.weapon === 'orb') cooldown = CFG.weapon.orbCooldown / 1000;
    if (now - this.lastShot < cooldown) return;
    this.lastShot = now;
    this.lastPlayerShotAt = this.time.now;

    const aim = this.controls.getAimVector(this.player.x, this.player.y);
    const baseAngle = Math.atan2(aim.y, aim.x);
    // Точка вылета — нос корабля
    const nose = CFG.art.shipWidth / 2 - 4;
    const startX = this.player.x + aim.x * nose;
    const startY = this.player.y + aim.y * nose;

    if (this.weapon === 'spread') {
      // Веер: три снаряда расходятся
      const spread = CFG.weapon.spreadAngle;
      [-spread, 0, spread].forEach((off) => {
        this.fireBullet(startX, startY, baseAngle + off, 'bullet', {});
      });
      Sfx.shoot('spread');
    } else if (this.weapon === 'homing') {
      this.fireBullet(startX, startY, baseAngle, 'bullet-homing', {
        kind: 'homing',
        speed: CFG.weapon.homingSpeed
      });
      Sfx.shoot('homing');
    } else if (this.weapon === 'orb') {
      this.fireBullet(startX, startY, baseAngle, 'bullet-orb', {
        kind: 'orb',
        speed: CFG.weapon.orbSpeed,
        damage: CFG.weapon.orbDamage
      });
      Sfx.shoot('orb');
    } else {
      this.fireBullet(startX, startY, baseAngle, 'bullet', {});
      Sfx.shoot('default');
    }

    // Цвет вспышки — под тип боеприпаса: янтарь / голубой / красно-оранжевый
    const flashColor = this.weapon === 'homing'
      ? CFG.colors.homing
      : this.weapon === 'orb'
        ? CFG.colors.orbAmmo
        : CFG.colors.bullet;

    // Вспышка на дуле: короткая и неяркая, чтобы не слепить в серии выстрелов
    const flash = this.add
      .image(startX, startY, 'spark')
      .setDepth(16)
      .setScale(this.weapon === 'orb' ? 1.6 : 1.1)
      .setAlpha(0.75)
      .setTint(flashColor)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      scale: this.weapon === 'orb' ? 3 : 2.2,
      duration: 130,
      onComplete: () => flash.destroy()
    });
  }

  // Один снаряд: тип, скорость, урон и разброс задаются снаружи
  fireBullet(x, y, angle, key, opts) {
    const o = opts || {};
    const bullet = this.bullets.get(x, y, key);
    if (!bullet) return null;

    const speed = o.speed || CFG.bullet.speed;
    let fireAngle = angle;
    // Небольшой разброс при скорострельности (кроме плазмы)
    if (this.rapid > 0 && o.kind !== 'orb') {
      fireAngle += Phaser.Math.FloatBetween(-0.07, 0.07);
    }

    bullet.setActive(true).setVisible(true).setDepth(15);
    bullet.body.reset(x, y);
    // Группа переиспользует старые объекты, поэтому явно меняем текстуру:
    // иначе после смены оружия новый снаряд оставался бы с видом прежнего
    bullet.setTexture(key);
    bullet.setRotation(fireAngle);
    // Скорость пули тоже замедляется вместе с миром
    const slow = this.slowMul();
    bullet.setVelocity(Math.cos(fireAngle) * speed * slow, Math.sin(fireAngle) * speed * slow);
    bullet.setData('kind', o.kind || 'default');
    bullet.setData('damage', o.damage || 1);
    bullet.setData('trailAt', 0);
    bullet.setData('baseSpeed', speed);
    // Группа переиспользует объекты: обязательно сбрасываем флаг взрывателя,
    // иначе после первого взрыва шар перестаёт реагировать на врагов рядом
    bullet.setData('detonating', false);

    if (o.kind === 'orb') {
      bullet.setSize(26, 26);
      bullet.setScale(1.15);
      // Аура вокруг шара: видно, что плазма — не простая пуля
      const aura = this.add
        .image(x, y, 'glow')
        .setDepth(14)
        .setTint(0xff9a4c)
        .setAlpha(0.5)
        .setScale(1.6)
        .setBlendMode(Phaser.BlendModes.ADD);
      bullet.setData('glow', aura);
    } else if (o.kind === 'homing') {
      bullet.setSize(16, 16);
      bullet.setScale(1);
    } else {
      bullet.setSize(18, 10);
      bullet.setScale(1);
    }
    return bullet;
  }

  // --- Появление врагов и бонусов ---
  updateSpawns(dt) {
    // Пока страж сектора жив, обычные враги не появляются — бой один на один.
    // После его гибели таймер спавна продолжается с того же места.
    const bossAlive = !!(this.bossRef && this.bossRef.active && (this.bossRef.getData('hp') || 0) > 0);
    if (!bossAlive) {
      this.nextEnemyAt -= dt * 1000;
      if (this.nextEnemyAt <= 0) {
        this.spawnEnemy();
        // Чем дольше играем, тем чаще враги; темп и минимум зависят от сложности
        const ramp = Math.max(1, this.diff.spawnRampSec);
        const progress = Math.min(1, this.elapsed / ramp);
        const min = Phaser.Math.Linear(this.diff.enemyMaxDelayMs, this.diff.enemyMinDelayMs, progress);
        const max = min + 320;
        this.nextEnemyAt = Phaser.Math.Between(Math.round(min), Math.round(max));
      }
    }

    this.nextPickupAt -= dt * 1000;
    if (this.nextPickupAt <= 0) {
      this.spawnPickup();
      this.nextPickupAt = Phaser.Math.Between(
        Math.round(this.diff.pickupMinMs),
        Math.round(this.diff.pickupMaxMs)
      );
    }

    // Страж сектора (мини-босс): появляется раз в сектор, кроме первого
    if (!this.bossSpawned && this.sector >= CFG.miniBoss.firstSector) {
      const sectorStart = (this.sector - 1) * CFG.sectors.durationSec;
      if (this.elapsed - sectorStart >= CFG.miniBoss.delayInSectorSec) {
        this.bossSpawned = true;
        this.spawnMiniBoss();
      }
    }
  }

  // Появление босса сектора: тип выбирается по истории секторов
  spawnMiniBoss() {
    const type = this.pickBossTypeForSector();
    const boss = this.spawnEnemy({ miniBoss: true, bossType: type });
    this.bossRef = boss || null;
    if (boss) {
      const firstKind = type === 'ray' ? 'burst' : type === 'hive' ? 'rain' : 'fan';
      boss.setData('nextShotKind', firstKind);
      boss.setData('bossShotIndex', 0);
      // Первый кислотный шарик — через несколько секунд после появления
      boss.setData('nextOrbAt', this.gameTime + CFG.bossAcidOrb.firstDelaySec);
      if (type === 'ray') {
        boss.setData('rayState', 'enter');
        boss.setData('burstLeft', 0);
      }
    }
    const name = this.bossDisplayName(type);
    const color = type === 'ray'
      ? '#ffd27a'
      : type === 'hive'
        ? '#c9ff7a'
        : type === 'gladius'
          ? '#ffe0a0'
          : '#ff7a3c';
    this.showFloatingText(GAME_WIDTH - 150, GAME_HEIGHT * 0.34, name, color);
    Sfx.telegraph();
  }

  spawnEnemy(preset) {
    const mini = !!(preset && preset.miniBoss);
    const bossType = mini ? (preset.bossType || 'polyp') : null;
    const bcfg = mini ? this.bossConfig(bossType) : null;
    const isBossRay = mini && bossType === 'ray';
    const isBossHive = mini && bossType === 'hive';
    const isBossGladius = mini && bossType === 'gladius';
    // Палитра Гладилуса случайная: каждая встреча выглядит по-своему
    const gladiusSkin = isBossGladius ? Phaser.Math.RND.pick(Art.GLADIUS_SKINS) : null;
    // Полипы появляются после polypStartSec, их доля растёт до polypMaxChance
    const polypStart = this.diff.polypStartSec;
    const polypChance = this.elapsed < polypStart
      ? 0
      : Math.min(this.diff.polypMaxChance, (this.elapsed - polypStart) / 120);
    // Босс-полип — всегда анемон (стиль a), у обычных полипов стиль случайный
    const isMinion = !!(preset && preset.minion);
    const isPolyp = mini
      ? !isBossRay && !isBossHive && !isBossGladius
      : isMinion
        ? false
        : Math.random() < polypChance;
    // Щитоносец — бегун с энергощитом; появляется после startSec
    const isShield = mini || isMinion
      ? false
      : !isPolyp && this.elapsed >= CFG.shielded.startSec &&
        Math.random() < CFG.shielded.chance;

    // Вариант окраса: тёмный, чуть светлее с полосами или холодный с крапиной
    const variant = Phaser.Math.Between(0, Art.ALIEN_SKIN_COUNT - 1);
    const skin = Art.ALIEN_SKINS[variant];
    const suffix = skin.key;

    // Сидячая тварь: три стиля — анемон, медуза, цветок-рот
    const pStyle = isPolyp
      ? (mini ? Art.POLYP_STYLES[0] : Phaser.Math.RND.pick(Art.POLYP_STYLES))
      : null;

    const y = preset && preset.y !== undefined
      ? preset.y
      : Phaser.Math.Between(60, GAME_HEIGHT - 60);
    const x = preset && preset.x !== undefined ? preset.x : GAME_WIDTH + 60;
    const key = isBossRay
      ? 'boss-ray'
      : isBossHive
        ? 'boss-hive'
        : isBossGladius
          ? 'gladius-body-' + gladiusSkin.key
          : isPolyp
            ? (mini ? 'boss-polyp-body' : 'polyp-' + pStyle.key + suffix)
            : 'drone' + suffix;
    const enemy = this.enemies.create(x, y, key);

    // Крупнее на экране — страшнее. Плюс у каждой твари свой размер.
    // Масштаб спрайта учитывает разрешение текстуры.
    const vis = CFG.art.alienScale / this.texScale;
    const sizeFactor = isBossGladius
      ? bcfg.sizeFactor * Phaser.Math.FloatBetween(0.92, 1.08)
      : mini
        ? bcfg.sizeFactor
        : isPolyp
          ? Phaser.Math.FloatBetween(0.95, 1.35)
          : Phaser.Math.FloatBetween(0.68, 1.38);
    // Нормированный размер: 0 — самый мелкий, 1 — самый крупный.
    // Мелкие юркие, крупные медленные.
    const sizeNorm = mini
      ? 1
      : isPolyp
        ? (sizeFactor - 0.95) / 0.4
        : (sizeFactor - 0.68) / 0.7;
    // Текстуры боссов рисуются крупнее (bossTexScale), поэтому спрайт
    // показываем пропорционально мельче — мир тот же, детализация выше.
    const bossTexScale = CFG.art.bossTexScale || this.texScale;
    const sc = mini
      ? (CFG.art.alienScale * sizeFactor) / bossTexScale
      : vis * sizeFactor;
    const behavior = isPolyp || mini
      ? 'sessile'
      : preset && preset.behavior
        ? preset.behavior
        : Phaser.Math.RND.pick(['weave', 'dive', 'zigzag', 'lunge']);

    enemy.setDepth(18).setScale(sc);
    enemy.body.setAllowGravity(false);
    const enemyHp = mini ? bcfg.hp : isPolyp ? 4 : 1;
    enemy.setData('hp', enemyHp);
    enemy.setData('maxHp', enemyHp);
    enemy.setData('miniBoss', mini);
    if (mini) {
      enemy.setData('bossType', bossType);
      enemy.setData('bossName', this.bossDisplayName(bossType));
    }
    if (isBossGladius) {
      enemy.setData('gladiusSkin', gladiusSkin.key);
      enemy.setData('gladiusGlow', gladiusSkin.glow);
    }
    if (isMinion) enemy.setData('minion', true);
    // Боссы всех типов идут по ветке крупных тварей ('polyp')
    enemy.setData('type', isPolyp || mini ? 'polyp' : 'drone');
    // Урон при таране: босс бьёт больнее всех, полип сильнее щитоносца
    enemy.setData(
      'ramDamage',
      mini
        ? bcfg.ramDamage
        : isPolyp
          ? CFG.player.hitDamage.polyp
          : isShield
            ? CFG.player.hitDamage.shielded
            : CFG.player.hitDamage.drone
    );
    enemy.setData('shieldHp', isShield ? CFG.shielded.shieldHp : 0);
    enemy.setData('points', mini ? bcfg.points : isShield ? CFG.score.shielded : 0);
    enemy.setData('style', pStyle ? pStyle.key : null);
    enemy.setData('skin', variant);
    enemy.setData('sizeFactor', sizeFactor);
    enemy.setData('behavior', behavior);
    enemy.setData('baseY', y);
    enemy.setData('phase', Math.random() * Math.PI * 2);
    enemy.setData('nextShot', mini
      ? this.gameTime + 2.2
      : this.gameTime + Phaser.Math.Between(
          Math.round(this.diff.polypShotMinMs),
          Math.round(this.diff.polypShotMaxMs)
        ) / 1000);

    // k — сколько пикселей мира приходится на логический пиксель текстуры
    const k = CFG.art.alienScale * sizeFactor;

    // Навесные спрайты (челюсть, щупальца): плавно появляются вместе с телом
    const extra = [];

    if (isPolyp) {
      // Хитбокс — только по телу: щупальца декоративные.
      // У стража-полипа своя крупная текстура и раскладка
      const bp = mini ? Art.BOSS_PARTS.polyp : null;
      const hitR = mini ? bp.hitR : 20;
      const r = (hitR * sizeFactor) / sc;
      const bodyW = mini ? bp.texW : pStyle.w;
      const bodyH = mini ? bp.texH : pStyle.h;
      const bodyScale = mini ? bossTexScale : this.texScale;
      enemy.setCircle(
        r,
        (bodyW * bodyScale) / 2 - r,
        (bodyH * bodyScale) / 2 - r
      );
      // Сидячая тварь: медленный дрейф с миром, без маневров.
      // Страж сектора остаётся на экране и ведёт бой (см. updateEntities).
      const polyBase = mini ? 0 : Phaser.Math.Linear(0.55, 0.34, sizeNorm);
      if (polyBase) enemy.setVelocityX(-this.worldSpeed * polyBase);
      enemy.setData('baseVx', polyBase);
      enemy.setData('canShoot', true);
      // Кислота вылетает из центрального рта
      enemy.setData('muzzle', mini
        ? bp.muzzle * sizeFactor
        : pStyle.muzzle * sizeFactor);

      // Тело медленно «дышит»: полип пульсирует, как живой
      this.tweens.add({
        targets: enemy,
        scaleX: { from: sc, to: sc * 1.03 },
        scaleY: { from: sc, to: sc * 0.96 },
        duration: Phaser.Math.Between(1600, 2400),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    } else if (isBossRay) {
      // Хитбокс ската — по бронированному корпусу (крылья и хвост декоративные)
      const P = Art.BOSS_PARTS.ray;
      const r = (P.hitR * sizeFactor) / sc;
      enemy.setCircle(
        r,
        (P.texW * bossTexScale) / 2 - r,
        (P.texH * bossTexScale) / 2 - r
      );
      enemy.setData('baseVx', 0);
      enemy.setData('canShoot', true);
      enemy.setData('muzzle', 58);
    } else if (isBossHive) {
      // Хитбокс матки — по раздутому брюху (лапы и яйцеклады декоративные)
      const P = Art.BOSS_PARTS.hive;
      const r = (P.hitR * sizeFactor) / sc;
      enemy.setCircle(
        r,
        (P.texW * bossTexScale) / 2 - r,
        (P.texH * bossTexScale) / 2 - r
      );
      enemy.setData('baseVx', 0);
      enemy.setData('canShoot', true);
      enemy.setData('muzzle', 40);
      // Брюхо матки тяжело дышит
      this.tweens.add({
        targets: enemy,
        scaleX: { from: sc, to: sc * 1.035 },
        scaleY: { from: sc, to: sc * 0.965 },
        duration: Phaser.Math.Between(1800, 2600),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    } else if (isBossGladius) {
      // Хитбокс Гладилуса — по бронированному торсу (руки-клинки декоративные)
      const P = Art.BOSS_PARTS.gladius;
      const r = (P.hitR * sizeFactor) / sc;
      enemy.setCircle(
        r,
        (P.texW * bossTexScale) / 2 - r,
        (P.texH * bossTexScale) / 2 - r
      );
      enemy.setData('baseVx', 0);
      enemy.setData('canShoot', true);
      enemy.setData('muzzle', 46);
      // Супербосс: программа фаз и состояние движения
      this.setupGladiusBoss(enemy);
    } else {
      const r = (13 * sizeFactor) / sc;
      enemy.setCircle(
        r,
        (CFG.art.droneWidth * this.texScale) / 2 - r,
        (CFG.art.droneHeight * this.texScale) / 2 - r
      );
      const droneBase = Phaser.Math.Linear(1.9, 1.0, sizeNorm);
      enemy.setVelocityX(-this.worldSpeed * droneBase);
      enemy.setData('baseVx', droneBase);

      // Нижняя челюсть — отдельный спрайт: пасть открывается поворотом
      // вокруг шарнира. В закрытом виде она полностью накрывает полость рта.
      const jawCfg = Art.JAW.drone;
      const jaw = this.add
        .image(enemy.x, enemy.y, 'drone-jaw' + suffix)
        .setOrigin(jawCfg.hx / jawCfg.w, jawCfg.hy / jawCfg.h)
        .setScale(sc)
        .setDepth(18.8);
      enemy.setData('jaw', jaw);
      enemy.setData('jawOpen', 0);
      enemy.setData('jawFreq', Phaser.Math.FloatBetween(1.4, 2.4));
      enemy.setData('jawPhase', Math.random() * Math.PI * 2);
      enemy.setData('jawSnarl', 0);
      extra.push(jaw);
    }

    // Кислотное свечение позади врага — читаемость тёмного хитина.
    // Цвет свечения свой у каждого окраса и типа босса, яркость пульсирует.
    const glowScale = isBossRay
      ? 1.35
      : isBossHive
        ? 1.75
        : isBossGladius
          ? 1.6
          : isPolyp && mini
            ? 1.55
            : (isPolyp ? 0.8 : 0.45) * sizeFactor;
    const glowTint = isBossRay
      ? 0xffb04a
      : isBossHive
        ? 0xc9ff7a
        : isBossGladius
          ? gladiusSkin.glow
          : isPolyp && mini
            ? 0x9bff4d
            : skin.glow;
    const glow = this.add
      .image(enemy.x, enemy.y, 'glow')
      .setDepth(17)
      .setTint(glowTint)
      .setAlpha(isPolyp ? 0.3 : 0.22)
      .setScale(glowScale)
      .setBlendMode(Phaser.BlendModes.ADD);
    enemy.setData('glow', glow);
    this.tweens.add({
      targets: glow,
      alpha: { from: isPolyp ? 0.18 : 0.12, to: isPolyp ? 0.45 : 0.32 },
      scale: { from: glowScale * 0.85, to: glowScale * 1.18 },
      duration: Phaser.Math.Between(820, 1150),
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    // Полоска здоровья стража сектора (обновляется в updateEntities)
    if (mini) {
      enemy.setData('bossBar', this.add.graphics().setDepth(30));
    }

    // Энергощит щитоносца: голубое кольцо вокруг бегуна.
    // Позиция, вращение и пульсация обновляются в updateEntities.
    if (isShield) {
      const shieldSprite = this.add
        .image(enemy.x, enemy.y, 'enemy-shield')
        .setDepth(18.9)
        .setScale(sizeFactor * 1.05)
        .setAlpha(0.85);
      enemy.setData('shieldSprite', shieldSprite);
    }

    // Шарнирные детали новых боссов (крылья/хвост/жвала или лапы/яйцеклады)
    if (isBossRay) this.setupRayBossParts(enemy, sc, k, extra);
    if (isBossHive) this.setupHiveBossParts(enemy, sc, k, extra);
    if (isBossGladius) this.setupGladiusBossParts(enemy, sc, k, extra, gladiusSkin.key);

    if (isPolyp) {
      // Щупальца: цепочки спрайтов вокруг тела. У цветка — одиночные лепестки.
      // У стража-полипа — своя крупная текстура и раскладка-корона
      const bp = mini ? Art.BOSS_PARTS.polyp : null;
      const tentKey = mini
        ? bp.tentKey
        : 'polyp-' + pStyle.key + '-tent' + suffix;
      const tentCount = mini ? bp.tentCount : pStyle.tent;
      const tentSegs = mini ? bp.tentSegs : pStyle.segs;
      const segScale = mini ? bp.tentSegScale : pStyle.segScale;
      const tents = [];
      for (let i = 0; i < tentCount; i++) {
        let ax;
        let ay;
        let base;
        if (mini) {
          // Корона: щупальца расходятся по кругу вокруг купола
          const a = (i / tentCount) * Math.PI * 2 + 0.22;
          ax = Math.cos(a) * bp.ax;
          ay = Math.sin(a) * bp.ay;
          base = a + 0.35;
        } else if (pStyle.anchor === 'rim') {
          // Медуза: нити свисают с нижней кромки купола
          const t = pStyle.tent === 1 ? 0.5 : i / (pStyle.tent - 1);
          ax = (t - 0.5) * 2 * pStyle.ax;
          ay = pStyle.ay;
          base = Math.PI / 2 - (t - 0.5) * (pStyle.spread || 0);
        } else {
          // Анемон и цветок: щупальца/лепестки по кругу
          const a = (i / pStyle.tent) * Math.PI * 2 + pStyle.rot;
          ax = Math.cos(a) * pStyle.ax;
          ay = Math.sin(a) * pStyle.ay;
          base = a + pStyle.base;
        }
        // Глубина: нижние щупальца перед телом, верхние — за ним
        const depth = !mini && pStyle.key === 'c' ? 18.4 : (ay >= 0 ? 18.35 : 17.6);
        const segs = [];
        for (let s = 0; s < tentSegs; s++) {
          const seg = this.add
            .image(enemy.x, enemy.y, tentKey)
            .setScale(sc * segScale * (1 - s * 0.12))
            .setDepth(depth - s * 0.01)
            .setOrigin(0.06, 0.5);
          segs.push(seg);
          extra.push(seg);
        }
        tents.push({
          segs: segs,
          ox: ax * k,
          oy: ay * k,
          base: base,
          freq: Phaser.Math.FloatBetween(0.55, 1.25),
          amp: Phaser.Math.FloatBetween(0.14, 0.3),
          phase: Math.random() * Math.PI * 2
        });
      }
      enemy.setData('tents', tents);
      enemy.setData('bodyFreq', Phaser.Math.FloatBetween(0.7, 1.3));
      enemy.setData('bodyAmp', Phaser.Math.FloatBetween(0.008, 0.02));
      enemy.setData('bobAmp', Phaser.Math.FloatBetween(4, 9));
    } else if (!mini) {
      // Хвост-хлыст бегуна: четыре сегмента с бегущей волной
      const tailOx = 16 * k;
      const tailOy = 2 * k;
      const segKeys = ['drone-tail-seg', 'drone-tail-seg', 'drone-tail-seg', 'drone-tail-tip'];
      const segScale = sc * 0.9;
      const tailSegs = segKeys.map((key, i) =>
        this.add
          .image(enemy.x + tailOx, enemy.y + tailOy, key)
          .setScale(segScale * (i === 0 ? 1.2 : 1 - i * 0.08))
          .setDepth(17)
          .setOrigin(0.08, 0.5)
      );
      enemy.setData('tailSegs', tailSegs);
      enemy.setData('tailOx', tailOx);
      enemy.setData('tailOy', tailOy);

      // Характер хвоста свой у каждой твари. Размах большой — хвост хлещет.
      enemy.setData('tailFreq', Phaser.Math.FloatBetween(3.6, 6.4));
      enemy.setData('tailAmp', Phaser.Math.FloatBetween(0.55, 1.05));
      enemy.setData('tailPhase2', Math.random() * Math.PI * 2);
      enemy.setData('tailBase', Phaser.Math.FloatBetween(0.25, 0.6));

      // Характер лап и корпуса
      enemy.setData('limbFreq', Phaser.Math.FloatBetween(3.6, 7.2));
      enemy.setData('limbAmp', Phaser.Math.FloatBetween(0.22, 0.6));
      enemy.setData('limbPhase', Math.random() * Math.PI * 2);
      enemy.setData('bodyFreq', Phaser.Math.FloatBetween(2.0, 3.8));
      enemy.setData('bodyAmp', Phaser.Math.FloatBetween(0.02, 0.05));
      enemy.setData('bobAmp', Phaser.Math.FloatBetween(0.6, 1.8));

      // Четыре конечности: две передние по семь элементов и две лапки по четыре
      const limbSpecs = [
        { ox: -2, oy: 3, base: 2.1, bendSign: -1, phase: 0, scale: 1.0, segs: 7 },
        { ox: 8, oy: 5, base: 0.75, bendSign: 1, phase: 2.2, scale: 0.92, segs: 7 },
        { ox: -4, oy: 7, base: 1.5, bendSign: 1, phase: 1.1, scale: 0.7, segs: 4 },
        { ox: 5, oy: 7, base: 1.9, bendSign: -1, phase: 3.2, scale: 0.7, segs: 4 }
      ];
      const limbsList = limbSpecs.map((spec) => {
        const keys = new Array(spec.segs - 1).fill('drone-limb-seg');
        keys.push('drone-limb-claw');
        const segs = keys.map((key, i) =>
          this.add
            .image(enemy.x, enemy.y, key)
            .setScale(sc * spec.scale * (0.42 - i * 0.012))
            .setDepth(18.5)
            .setOrigin(0.08, 0.5)
        );
        const isLeg = spec.segs < 7;
        return {
          segs: segs,
          ox: spec.ox * k,
          oy: spec.oy * k,
          base: spec.base,
          freq: isLeg ? Phaser.Math.FloatBetween(5.5, 9.0) : Phaser.Math.FloatBetween(3.4, 7.0),
          amp: isLeg ? Phaser.Math.FloatBetween(0.22, 0.5) : Phaser.Math.FloatBetween(0.18, 0.5),
          phase: spec.phase + Math.random() * 0.8,
          elbow: Phaser.Math.FloatBetween(0.14, 0.38),
          bendSign: spec.bendSign || 1,
          elbowPhase: Math.random() * Math.PI * 2
        };
      });
      enemy.setData('limbs', limbsList);
    }

    // Живые эффекты боссов: пульсирующие эмиссивные слои + частицы
    if (mini) this.setupBossFx(enemy, bossType, k, gladiusSkin);

    // Короткий скрежет при появлении (внутри есть ограничитель частоты)
    Sfx.screech();

    // Появление: короткий "выезд"
    enemy.setAlpha(0);
    extra.forEach((s) => s.setAlpha(0));
    this.tweens.add({
      targets: [enemy].concat(extra),
      alpha: 1,
      duration: 220
    });

    // Маркер у правого края: подсказка, на какой высоте появится враг
    if (!mini && !(preset && preset.x !== undefined)) {
      const mark = this.add.rectangle(GAME_WIDTH - 8, y, 8, 34, 0xffb000, 0.85).setDepth(25);
      this.tweens.add({
        targets: mark,
        alpha: 0,
        x: GAME_WIDTH - 22,
        duration: 420,
        onComplete: () => mark.destroy()
      });
    }
    return enemy;
  }

  // --- Шарнирные детали «Крейсера-ската» --------------------------------
  // Две цепочки крыльев (3 сегмента), хвост-хлыст (5 сегментов + жало)
  // и две жвалы-клешни. Всё анимируется в updateEntities.
  setupRayBossParts(enemy, sc, k, extra) {
    const P = Art.BOSS_PARTS.ray;
    const cx = P.texW / 2;
    const cy = P.texH / 2;

    // Крылья: у каждого свой взмах всей плоскостью и волна по сегментам
    const wings = P.wings.map((spec) => {
      const segs = [];
      for (let i = 0; i < P.wingSegs; i++) {
        const seg = this.add
          .image(enemy.x, enemy.y, P.wingSegKey)
          .setScale(sc * (1 - i * 0.1))
          .setDepth(17.7 - i * 0.005) // крылья за корпусом
          .setOrigin(P.wingOrigin[0], P.wingOrigin[1]);
        segs.push(seg);
        extra.push(seg);
      }
      return {
        segs: segs,
        ox: (spec.hx - cx) * k,
        oy: (spec.hy - cy) * k,
        base: spec.base,
        dir: spec.dir,
        phase: Math.random() * Math.PI * 2,
        flapFreq: Phaser.Math.FloatBetween(1.5, 2.1),
        flapAmp: Phaser.Math.FloatBetween(0.2, 0.32),
        waveFreq: Phaser.Math.FloatBetween(2.2, 3.0),
        waveAmp: Phaser.Math.FloatBetween(0.13, 0.22)
      };
    });
    enemy.setData('wings', wings);

    // Хвост-хлыст: анимируется общим аниматором хвостов (как у бегунов)
    const tailSegs = [];
    for (let i = 0; i < P.tailSegs; i++) {
      const key = i === P.tailSegs - 1 ? P.tailTipKey : P.tailSegKey;
      const seg = this.add
        .image(enemy.x, enemy.y, key)
        .setScale(sc * (1 - i * 0.07))
        .setDepth(17.6)
        .setOrigin(P.tailOrigin[0], P.tailOrigin[1]);
      tailSegs.push(seg);
      extra.push(seg);
    }
    enemy.setData('tailSegs', tailSegs);
    enemy.setData('tailOx', (P.tailRoot.hx - cx) * k);
    enemy.setData('tailOy', (P.tailRoot.hy - cy) * k);
    enemy.setData('tailFreq', Phaser.Math.FloatBetween(2.4, 3.2));
    enemy.setData('tailAmp', Phaser.Math.FloatBetween(0.34, 0.5));
    enemy.setData('tailPhase2', Math.random() * Math.PI * 2);
    enemy.setData('tailBase', 0.18);

    // Жвалы-клешни: раскрываются в покое и хищно распахиваются на атаке
    const jaws = P.jaws.map((spec) => {
      const segs = [];
      for (let i = 0; i < spec.segs; i++) {
        const seg = this.add
          .image(enemy.x, enemy.y, P.jawKey)
          .setScale(sc * (1 - i * 0.14))
          .setDepth(18.2)
          .setOrigin(P.jawOrigin[0], P.jawOrigin[1]);
        segs.push(seg);
        extra.push(seg);
      }
      return {
        segs: segs,
        ox: (spec.hx - cx) * k,
        oy: (spec.hy - cy) * k,
        base: spec.base,
        dir: spec.dir,
        phase: Math.random() * Math.PI * 2
      };
    });
    enemy.setData('bossJaws', jaws);
    enemy.setData('jawFreq', Phaser.Math.FloatBetween(1.6, 2.4));
    enemy.setData('jawSnarl', 0);

    // Корпус чуть покачивается в полёте
    enemy.setData('bodyFreq', Phaser.Math.FloatBetween(1.6, 2.2));
    enemy.setData('bodyAmp', Phaser.Math.FloatBetween(0.035, 0.05));
  }

  // --- Шарнирные детали «Матки улья» ------------------------------------
  // Четыре хватательные лапы (по 4 сегмента с изгибом в суставах),
  // два длинных яйцеклада (по 6 сегментов) и две жвалы (по 2 сегмента).
  setupHiveBossParts(enemy, sc, k, extra) {
    const P = Art.BOSS_PARTS.hive;
    const cx = P.texW / 2;
    const cy = P.texH / 2;

    // Лапы: используется общий аниматор конечностей (data 'limbs')
    const limbs = P.limbs.map((spec) => {
      const segs = [];
      for (let i = 0; i < spec.segs; i++) {
        const key = i === spec.segs - 1 ? P.limbTipKey : P.limbSegKey;
        const seg = this.add
          .image(enemy.x, enemy.y, key)
          .setScale(sc * spec.scale * (0.62 - i * 0.05))
          .setDepth(i === spec.segs - 1 ? 18.5 : 17.8)
          .setOrigin(P.limbOrigin[0], P.limbOrigin[1]);
        segs.push(seg);
        extra.push(seg);
      }
      return {
        segs: segs,
        ox: (spec.hx - cx) * k,
        oy: (spec.hy - cy) * k,
        base: spec.base,
        freq: Phaser.Math.FloatBetween(1.1, 1.9),
        amp: Phaser.Math.FloatBetween(0.2, 0.38),
        phase: Math.random() * Math.PI * 2,
        elbow: Phaser.Math.FloatBetween(0.22, 0.42),
        bendSign: spec.bendSign,
        elbowPhase: Math.random() * Math.PI * 2
      };
    });
    enemy.setData('limbs', limbs);

    // Яйцеклады-хлысты: цепочки с бегущей волной (общий аниматор 'tents')
    const tendrils = P.tendrils.map((spec) => {
      const segs = [];
      for (let i = 0; i < P.tendrilSegs; i++) {
        const key = i === P.tendrilSegs - 1 ? P.tendrilTipKey : P.tendrilSegKey;
        const seg = this.add
          .image(enemy.x, enemy.y, key)
          .setScale(sc * (0.8 - i * 0.07))
          .setDepth(18.35)
          .setOrigin(P.tendrilOrigin[0], P.tendrilOrigin[1]);
        segs.push(seg);
        extra.push(seg);
      }
      return {
        segs: segs,
        ox: (spec.hx - cx) * k,
        oy: (spec.hy - cy) * k,
        base: spec.base,
        freq: Phaser.Math.FloatBetween(1.0, 1.6),
        amp: Phaser.Math.FloatBetween(0.22, 0.34),
        phase: Math.random() * Math.PI * 2
      };
    });
    enemy.setData('tents', tendrils);

    // Жвалы вокруг пасти: по два сегмента
    const jaws = P.jaws.map((spec) => {
      const segs = [];
      for (let i = 0; i < spec.segs; i++) {
        const seg = this.add
          .image(enemy.x, enemy.y, P.jawKey)
          .setScale(sc * (0.9 - i * 0.14))
          .setDepth(18.3)
          .setOrigin(P.jawOrigin[0], P.jawOrigin[1]);
        segs.push(seg);
        extra.push(seg);
      }
      return {
        segs: segs,
        ox: (spec.hx - cx) * k,
        oy: (spec.hy - cy) * k,
        base: spec.base,
        dir: spec.dir,
        phase: Math.random() * Math.PI * 2
      };
    });
    enemy.setData('bossJaws', jaws);
    enemy.setData('jawFreq', Phaser.Math.FloatBetween(1.2, 1.8));
    enemy.setData('jawSnarl', 0);

    enemy.setData('bodyFreq', Phaser.Math.FloatBetween(0.7, 1.1));
    enemy.setData('bodyAmp', Phaser.Math.FloatBetween(0.02, 0.035));
  }

  // --- Супербосс «Гладилус»: программа фаз --------------------------------
  // При каждом появлении заново собирается последовательность из 4 разных
  // модулей атак (порядок случайный, первая фаза не повторяет прошлую встречу).
  setupGladiusBoss(enemy) {
    const sb = CFG.superboss;
    const pool = ['blades', 'rain', 'rush', 'spores', 'summon', 'double', 'ring'];
    let plan = null;
    for (let attempt = 0; attempt < 16; attempt++) {
      const shuffled = Phaser.Math.RND.shuffle(pool.slice());
      plan = shuffled.slice(0, sb.phases);
      if (!this.gladiusLastPlan || plan[0] !== this.gladiusLastPlan[0]) break;
    }
    this.gladiusLastPlan = plan.slice();
    enemy.setData('phasePlan', plan);
    enemy.setData('phaseIndex', 0);
    enemy.setData('gladiusState', 'enter');
    enemy.setData('nextAttackAt', this.gameTime + 2.4);
    enemy.setData('attackTel', false);
    enemy.setData('attackAnim', 0);
    enemy.setData('jawSnarl', 0.5);
    enemy.setData('invulnUntil', 0);
  }

  // --- Шарнирные детали «Гладилуса» ---------------------------------------
  // Две руки-клинка (2 сегмента руки + лезвие), 1-2 дополнительных клинка
  // на спине (мутация), 2-4 плавника-шипа (мутация), 2 жвалы по 2 сегмента.
  setupGladiusBossParts(enemy, sc, k, extra, skinKey) {
    const P = Art.BOSS_PARTS.gladius;
    const cx = P.texW / 2;
    const cy = P.texH / 2;
    const armKey = 'gladius-arm-' + skinKey;
    const bladeKey = 'gladius-blade-' + skinKey;
    const jawKey = 'gladius-jaw-' + skinKey;
    const finKey = 'gladius-fin-' + skinKey;
    const partKey = (kind) => (kind === 'blade' ? bladeKey : armKey);

    // Жвалы вокруг пасти (по 2 сегмента)
    const jaws = P.jaws.map((spec) => {
      const segs = [];
      for (let i = 0; i < spec.segs; i++) {
        const seg = this.add
          .image(enemy.x, enemy.y, jawKey)
          .setScale(sc * (0.95 - i * 0.15))
          .setDepth(18.35)
          .setOrigin(P.jawOrigin[0], P.jawOrigin[1]);
        segs.push(seg);
        extra.push(seg);
      }
      return {
        segs: segs,
        ox: (spec.hx - cx) * k,
        oy: (spec.hy - cy) * k,
        base: spec.base,
        dir: spec.dir,
        phase: Math.random() * Math.PI * 2
      };
    });
    enemy.setData('bossJaws', jaws);
    enemy.setData('jawFreq', Phaser.Math.FloatBetween(1.6, 2.4));
    enemy.setData('jawSnarl', 0);

    // Руки-клинки: две основные
    const arms = P.arms.map((spec) => {
      const segs = [];
      spec.segs.forEach((kind, i) => {
        const isBlade = kind === 'blade';
        const seg = this.add
          .image(enemy.x, enemy.y, partKey(kind))
          .setScale(sc * spec.scale * (isBlade ? 0.95 : 0.8 - i * 0.06))
          .setDepth(isBlade ? 18.55 : 18.45)
          .setOrigin(P.armOrigin[0], P.armOrigin[1]);
        segs.push(seg);
        extra.push(seg);
      });
      return {
        segs: segs,
        ox: (spec.hx - cx) * k,
        oy: (spec.hy - cy) * k,
        base: spec.base,
        swingDir: spec.swingDir,
        main: true,
        phase: Math.random() * Math.PI * 2,
        freq: Phaser.Math.FloatBetween(1.2, 1.8),
        amp: Phaser.Math.FloatBetween(0.12, 0.2),
        elbowFreq: Phaser.Math.FloatBetween(1.6, 2.4),
        elbowAmp: Phaser.Math.FloatBetween(0.1, 0.18)
      };
    });

    // Мутация внешности: 1-2 дополнительных клинка на спине (случайно)
    const extraBlades = Phaser.Math.Between(1, 2);
    for (let i = 0; i < extraBlades; i++) {
      const rootY = Phaser.Math.FloatBetween(cy - 16, cy + 16);
      const dirUp = rootY < cy;
      const segs = [];
      ['arm', 'blade'].forEach((kind, si) => {
        const seg = this.add
          .image(enemy.x, enemy.y, partKey(kind))
          .setScale(sc * 0.62 * (si === 0 ? 0.85 : 1.05))
          .setDepth(17.9)
          .setOrigin(P.armOrigin[0], P.armOrigin[1]);
        segs.push(seg);
        extra.push(seg);
      });
      arms.push({
        segs: segs,
        ox: (cx - 4 + i * 8) * k,
        oy: (rootY - cy) * k,
        base: dirUp
          ? Phaser.Math.FloatBetween(-1.1, -0.5)
          : Phaser.Math.FloatBetween(0.5, 1.1),
        swingDir: dirUp ? -0.4 : 0.4,
        main: false,
        phase: Math.random() * Math.PI * 2,
        freq: Phaser.Math.FloatBetween(0.9, 1.5),
        amp: Phaser.Math.FloatBetween(0.14, 0.24),
        elbowFreq: Phaser.Math.FloatBetween(1.2, 1.9),
        elbowAmp: Phaser.Math.FloatBetween(0.12, 0.2)
      });
    }
    enemy.setData('gladiusArms', arms);

    // Плавники-шипы на спине: 2-4 цепочки по 3 сегмента (случайно)
    const fins = [];
    const finCount = Phaser.Math.Between(2, 4);
    for (let i = 0; i < finCount; i++) {
      const t = finCount === 1 ? 0.5 : i / (finCount - 1);
      const fy = cy - 18 + t * 36 + Phaser.Math.FloatBetween(-3, 3);
      const segs = [];
      for (let si = 0; si < P.finSegs; si++) {
        const seg = this.add
          .image(enemy.x, enemy.y, finKey)
          .setScale(sc * (0.72 - si * 0.13))
          .setDepth(17.7)
          .setOrigin(P.finOrigin[0], P.finOrigin[1]);
        segs.push(seg);
        extra.push(seg);
      }
      fins.push({
        segs: segs,
        ox: Phaser.Math.FloatBetween(cx + 6, cx + 22) * k,
        oy: (fy - cy) * k,
        base: fy < cy - 6
          ? Phaser.Math.FloatBetween(-1.0, -0.55)
          : Phaser.Math.FloatBetween(0.55, 1.0),
        freq: Phaser.Math.FloatBetween(0.9, 1.5),
        amp: Phaser.Math.FloatBetween(0.18, 0.3),
        phase: Math.random() * Math.PI * 2
      });
    }
    enemy.setData('tents', fins);

    // Корпус чуть покачивается
    enemy.setData('bodyFreq', Phaser.Math.FloatBetween(0.9, 1.4));
    enemy.setData('bodyAmp', Phaser.Math.FloatBetween(0.02, 0.035));
  }

  // --- Пружинная динамика (вариант A) -------------------------------------
  // Пружина второго порядка: сегменты цепочек догоняют цель с инерцией
  // и лёгким перерегулированием, поэтому движения живые, а не жёсткий синус.
  springAngle(state, target, dt, stiffness, damping) {
    const step = Math.min(dt, 0.05);
    if (!state.init) {
      state.init = true;
      state.x = target;
      state.v = 0;
      return state.x;
    }
    const k = stiffness !== undefined ? stiffness : 150;
    const d = damping !== undefined ? damping : 15;
    state.v += ((target - state.x) * k - state.v * d) * step;
    state.v = Phaser.Math.Clamp(state.v, -70, 70);
    state.x += state.v * step;
    return state.x;
  }

  // Толчок пружины (вздрагивание цепочки от попадания)
  joltState(state, amp) {
    if (!state || !state.init) return;
    state.v += (Math.random() * 2 - 1) * amp;
  }

  // Импульс по всем пружинам врага от попадания
  joltEnemy(e) {
    this.joltState(e.getData('bodyRotSpring'), 4.5);
    const kickAll = (arr, baseAmp) => {
      if (!arr) return;
      for (let i = 0; i < arr.length; i++) this.joltState(arr[i], baseAmp + i * 1.6);
    };
    kickAll(e.getData('tailSpring'), 7);
    const limbs = e.getData('limbs');
    if (limbs) {
      for (let i = 0; i < limbs.length; i++) kickAll(limbs[i] && limbs[i].spring, 6);
    }
    const tents = e.getData('tents');
    if (tents) {
      for (let i = 0; i < tents.length; i++) kickAll(tents[i] && tents[i].spring, 5);
    }
    const wings = e.getData('wings');
    if (wings) {
      for (let i = 0; i < wings.length; i++) kickAll(wings[i] && wings[i].spring, 4);
    }
    const arms = e.getData('gladiusArms');
    if (arms) {
      for (let i = 0; i < arms.length; i++) kickAll(arms[i] && arms[i].spring, 4);
    }
    const jws = e.getData('bossJaws');
    if (jws) {
      for (let i = 0; i < jws.length; i++) kickAll(jws[i] && jws[i].spring, 5);
    }
  }

  // --- Умное слежение за игроком ------------------------------------------
  // Скорость игрока (сглаженная) и карта «привычек» 8x6 клеток: какие места
  // он чаще занимает. Использует Гладилус для предсказания и зон-ловушек.
  trackPlayerMotion(dt) {
    if (!this.player) return;
    const px = this.player.x;
    const py = this.player.y;
    if (!this.playerPrevX && !this.playerPrevY) {
      this.playerPrevX = px;
      this.playerPrevY = py;
      return;
    }
    const step = Math.max(dt, 0.001);
    const k = Math.min(1, step * 9);
    this.playerVx = Phaser.Math.Linear(this.playerVx, (px - this.playerPrevX) / step, k);
    this.playerVy = Phaser.Math.Linear(this.playerVy, (py - this.playerPrevY) / step, k);
    this.playerPrevX = px;
    this.playerPrevY = py;
    if (this.elapsed - this.playerHabitAt >= 0.25) {
      this.playerHabitAt = this.elapsed;
      for (let i = 0; i < this.playerHabits.length; i++) {
        this.playerHabits[i] *= 0.94;
      }
      const col = Phaser.Math.Clamp(Math.floor((px / GAME_WIDTH) * 8), 0, 7);
      const row = Phaser.Math.Clamp(Math.floor((py / GAME_HEIGHT) * 6), 0, 5);
      this.playerHabits[row * 8 + col] += 1;
    }
  }

  // Предсказанная позиция игрока через leadSec с учётом его скорости
  predictPlayerPos(leadSec) {
    const lead = leadSec !== undefined ? leadSec : CFG.superboss.leadSec;
    return {
      x: Phaser.Math.Clamp(this.player.x + this.playerVx * lead, 50, GAME_WIDTH - 50),
      y: Phaser.Math.Clamp(this.player.y + this.playerVy * lead, 60, GAME_HEIGHT - 60)
    };
  }

  // Самые «обжитые» игроком клетки карты привычек (центры в мировых px)
  favoriteSpots(count) {
    const n = count || 2;
    const cells = this.playerHabits
      .map((w, i) => ({ w: w, i: i }))
      .filter((c) => c.w > 0.08)
      .sort((a, b) => b.w - a.w)
      .slice(0, n);
    return cells.map((c) => {
      const col = c.i % 8;
      const row = Math.floor(c.i / 8);
      return {
        x: ((col + 0.5) / 8) * GAME_WIDTH,
        y: ((row + 0.5) / 6) * GAME_HEIGHT
      };
    });
  }

  // Уклонение Гладилуса от пуль игрока: если рядом летит очередь в его
  // сторону, он смещается по вертикали от линии огня
  evadeBulletsY(e) {
    let push = 0;
    this.bullets.getChildren().forEach((b) => {
      if (!b.active) return;
      const dx = e.x - b.x;
      if (dx < -20 || dx > 340) return;
      const dy = e.y - b.y;
      if (Math.abs(dy) > 90) return;
      const dir = dy >= 0 ? 1 : -1;
      push += dir * (1 - Math.abs(dy) / 90) * (1 - dx / 360);
    });
    return Phaser.Math.Clamp(push, -1.6, 1.6);
  }

  gladiusModuleColor(mod) {
    if (mod === 'rain') return 0x9bff4d;
    if (mod === 'rush') return 0xff3b30;
    if (mod === 'spores') return 0xc060ff;
    if (mod === 'summon') return 0xffd27a;
    return 0xffb04a;
  }

  // План веера клинков (по предсказанной позиции игрока) — общий для
  // телеграфных линий и самого залпа
  gladiusBladePlan(e) {
    const sb = CFG.superboss;
    const phase = e.getData('phaseIndex') || 0;
    const pp = this.predictPlayerPos(sb.leadSec + phase * 0.03);
    const bias = this.playerSideBias();
    const aimY = Phaser.Math.Clamp(pp.y + bias * sb.biasAimOffset, 40, GAME_HEIGHT - 40);
    const baseAng = Math.atan2(aimY - e.y, pp.x - e.x);
    const count = sb.bladesCount + phase * sb.bladesPerPhase;
    const spread = sb.bladesFan * (1 + phase * 0.08);
    const angles = [];
    for (let i = 0; i < count; i++) {
      const k = count > 1 ? i / (count - 1) - 0.5 : 0;
      angles.push(baseAng + k * spread);
    }
    return { baseAng: baseAng, angles: angles };
  }

  gladiusSporePlan(e) {
    const sb = CFG.superboss;
    const phase = e.getData('phaseIndex') || 0;
    const pp = this.predictPlayerPos(sb.leadSec);
    const baseAng = Math.atan2(pp.y - e.y, pp.x - e.x);
    const count = sb.sporesCount + (phase >= 2 ? 1 : 0);
    const angles = [];
    for (let i = 0; i < count; i++) {
      const k = count > 1 ? i / (count - 1) - 0.5 : 0;
      angles.push(baseAng + k * 0.34);
    }
    return { baseAng: baseAng, angles: angles };
  }

  // Переход Гладилуса в новую фазу
  onGladiusPhaseChange(e, phase) {
    const sb = CFG.superboss;
    const plan = e.getData('phasePlan') || [];
    const mod = plan[phase % plan.length];
    const pname = (sb.phaseNames && sb.phaseNames[mod]) || 'АТАКА';
    const col = this.gladiusModuleColor(mod);
    e.setData('phaseIndex', phase);
    e.setData('attackTel', false);
    e.setData('invulnUntil', this.time.now + sb.phaseInvulnSec * 1000);
    e.setData('jawSnarl', 0.8);
    e.setData('attackAnim', 1);
    e.setData('followupAt', 0);
    this.clearTelegraph(e);
    this.showFloatingText(e.x, e.y - 88, 'ФАЗА ' + (phase + 1) + ' - ' + pname, '#ffd27a');
    this.cameras.main.shake(260, 0.012);
    this.cameras.main.flash(160, 255, 180, 90);
    Sfx.telegraph();
    const g0 = e.getData('glow');
    if (g0 && g0.active) g0.setTint(col);
    e.setData('nextAttackAt', this.gameTime + 1.1);
    this.refreshStatusTint(e);
  }

  // Движение и планировщик атак Гладилуса
  updateGladiusBoss(e, dt, phase, cfg) {
    const slow = this.slowMul();
    const hp = e.getData('hp') || 0;
    const maxHp = e.getData('maxHp') || cfg.hp;
    const curPhase = e.getData('phaseIndex') || 0;
    // Переход фазы по HP: 100-75-50-25-0%
    let wantPhase = 0;
    for (let i = 1; i < cfg.phases; i++) {
      if (hp <= maxHp * (1 - i / cfg.phases)) wantPhase = i;
    }
    if (wantPhase > curPhase && hp > 0) {
      this.onGladiusPhaseChange(e, wantPhase);
    }
    this.updateGladiusCounter(e, dt);
    const phaseIdx = e.getData('phaseIndex') || 0;
    const holdX = GAME_WIDTH - cfg.holdXOffset;
    const state = e.getData('gladiusState') || 'enter';
    const attackAnim = Math.max(0, (e.getData('attackAnim') || 0) - dt * 1.9);
    e.setData('attackAnim', attackAnim);

    // Второй залп модуля «Двойной залп»: ловит тех, кто продолжает двигаться
    const followupAt = e.getData('followupAt') || 0;
    if (followupAt && this.gameTime >= followupAt && state !== 'rush') {
      e.setData('followupAt', 0);
      const fphase = e.getData('followupPhase') || 0;
      const fplan = this.gladiusDoublePlan(
        e,
        cfg.leadSec + cfg.doubleSecondLead,
        cfg.doubleCount + Math.floor(fphase / 2)
      );
      e.setData('attackAnim', 1);
      this.fireEnemyAngles(e, fplan.angles, fplan.baseAng);
    }

    // Рывок «Клинок-вихрь»: проход через экран к предсказанной высоте игрока
    if (state === 'rush') {
      const rushY = e.getData('rushY') !== undefined ? e.getData('rushY') : this.player.y;
      const sp = cfg.rushSpeed * (1 + phaseIdx * 0.06) * slow;
      e.setVelocityX(-sp);
      e.setVelocityY(
        Phaser.Math.Clamp(
          (rushY + Math.sin(this.enemyTime * 5 + phase) * 20 - e.y) * 5,
          -260,
          260
        ) * slow
      );
      if (this.lungeEmitter && this.time.now >= (e.getData('rushTrailAt') || 0)) {
        e.setData('rushTrailAt', this.time.now + 36);
        this.lungeEmitter.emitParticleAt(e.x + 24, e.y + Phaser.Math.Between(-12, 12), 1);
      }
      if (e.x < -140) {
        const pp = this.predictPlayerPos(cfg.leadSec);
        e.body.reset(GAME_WIDTH + 150, pp.y);
        e.setData('gladiusState', 'enter');
        e.setData('baseY', pp.y);
        e.setData('nextAttackAt', this.gameTime + 1.1);
        e.setData('rushTrailAt', 0);
      }
      return;
    }

    // Умное сопровождение: предсказывает позицию игрока и уклоняется от пуль
    const pp = this.predictPlayerPos(0.45 + phaseIdx * 0.04);
    const baseY = e.getData('baseY');
    const dodge = this.evadeBulletsY(e);
    const wantTargetY = Phaser.Math.Clamp(pp.y + dodge * 70, 90, GAME_HEIGHT - 90);
    const trackK = Math.min(1, (0.9 + phaseIdx * 0.25) * dt);
    const nextBase = Phaser.Math.Linear(baseY, wantTargetY, trackK);
    e.setData('baseY', nextBase);

    if (state === 'enter') {
      const wantY = nextBase + Math.sin(this.enemyTime * 1.3 + phase) * 22;
      e.setVelocityX(Phaser.Math.Clamp((holdX - e.x) * 1.7, -280, 40) * slow);
      e.setVelocityY(Phaser.Math.Clamp((wantY - e.y) * 3.0, -230, 230) * slow);
      if (e.x <= holdX + 10) e.setData('gladiusState', 'hover');
    } else {
      const patrol = holdX +
        Math.sin(this.enemyTime * (1.15 + phaseIdx * 0.22) + phase) * cfg.patrolAmp;
      const wantY = nextBase + Math.sin(this.enemyTime * 1.8 + phase) * 20;
      e.setVelocityX(Phaser.Math.Clamp((patrol - e.x) * 3.2, -350, 350) * slow);
      e.setVelocityY(Phaser.Math.Clamp((wantY - e.y) * 3.2, -250, 250) * slow);
    }

    if (e.x >= GAME_WIDTH - 40) return; // ещё влетает в кадр — не атакует

    // Планировщик атак: телеграф, затем выбранный модуль фазы
    const plan = e.getData('phasePlan') || ['blades'];
    const mod = plan[phaseIdx % plan.length];
    const nextAt = e.getData('nextAttackAt') || 0;
    const leadSec = CFG.enemyTelegraph.bossLeadSec;
    if (this.gameTime >= nextAt - leadSec && !e.getData('attackTel')) {
      e.setData('attackTel', true);
      e.setData('gladiusModule', mod);
      e.setData('jawSnarl', 0.55);
      this.startTelegraph(e, this.gladiusModuleColor(mod), leadSec);
    }
    if (this.gameTime >= nextAt) {
      e.setData('attackTel', false);
      e.setData('gladiusModule', mod);
      e.setData('attackAnim', 1);
      this.gladiusExecuteAttack(e, mod);
      // Пауза до следующей атаки сокращается с каждой фазой
      const mul = Math.pow(cfg.phaseSpeedMul, phaseIdx);
      const minMs = cfg.shotMinMs * mul;
      const maxMs = cfg.shotMaxMs * mul;
      e.setData('nextAttackAt', this.gameTime + Phaser.Math.Between(
        Math.round(minMs),
        Math.round(maxMs)
      ) / 1000);
    }
  }

  // Куда игрок чаще смещается по вертикали: -1 — вверх, +1 — вниз, 0 — центр.
  // Нужно для «срезки» прицела в любимую сторону и смещения прорехи кольца.
  playerSideBias() {
    if (!this.playerHabits || !this.playerHabits.length) return 0;
    let top = 0;
    let mid = 0;
    let bot = 0;
    for (let row = 0; row < 6; row++) {
      let rowSum = 0;
      for (let col = 0; col < 8; col++) rowSum += this.playerHabits[row * 8 + col];
      if (row <= 1) top += rowSum;
      else if (row >= 4) bot += rowSum;
      else mid += rowSum;
    }
    const total = top + mid + bot;
    if (total < 0.5) return 0;
    if (top > bot * 1.25 && top > mid * 0.8) return -1;
    if (bot > top * 1.25 && bot > mid * 0.8) return 1;
    return 0;
  }

  // Чем игрок угрожает прямо сейчас: лазер / плазма / обычные снаряды
  currentPlayerThreat() {
    if (this.weapon === 'laser') return 'laser';
    if (this.weapon === 'orb') return 'orb';
    if (this.time.now - (this.lastPlayerShotAt || 0) < 900) return 'bullets';
    return null;
  }

  // Вспышка «блок» на Гладилусе при срабатывании контр-стойки
  showGladiusBlock(e, color) {
    if (this.time.now < (e.getData('blockFxAt') || 0)) return;
    e.setData('blockFxAt', this.time.now + 90);
    const g = this.add
      .image(e.x, e.y, 'glow')
      .setDepth(23)
      .setTint(color)
      .setAlpha(0.75)
      .setScale(0.9)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: g,
      scale: 1.9,
      alpha: 0,
      duration: 220,
      onComplete: () => g.destroy()
    });
  }

  // Смена позиции рывком по вертикали (приём «Марево»)
  gladiusBlink(e) {
    const cfg = CFG.superboss;
    const dir = this.player.y <= e.y ? 1 : -1;
    let ny = e.y + dir * cfg.blinkOffset;
    if (ny < 90 || ny > GAME_HEIGHT - 90) ny = e.y - dir * cfg.blinkOffset;
    ny = Phaser.Math.Clamp(ny, 90, GAME_HEIGHT - 90);
    const oldX = e.x;
    const oldY = e.y;
    e.body.reset(oldX, ny);
    e.setData('baseY', ny);
    [oldY, ny].forEach((py, i) => {
      const fl = this.add
        .image(oldX, py, 'glow')
        .setDepth(22)
        .setTint(0x7fd0ff)
        .setAlpha(0.8)
        .setScale(i ? 1.3 : 1.8)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({
        targets: fl,
        alpha: 0,
        scale: i ? 2.2 : 2.6,
        duration: 240,
        onComplete: () => fl.destroy()
      });
    });
  }

  // Реакция Гладилуса на оружие игрока: подбирает контр-стойку с щитом-куполом
  updateGladiusCounter(e, dt) {
    const cfg = CFG.superboss;
    const nowG = this.gameTime;
    const shield = e.getData('gladiusShield');
    if (shield && shield.active) {
      const until = e.getData('counterUntil') || 0;
      if (nowG > until) {
        const baseGlow = e.getData('gladiusGlow');
        const g0 = e.getData('glow');
        if (g0 && g0.active && baseGlow) g0.setTint(baseGlow);
        e.setData('gladiusShield', null);
        shield.destroy();
      } else {
        shield.setPosition(e.x, e.y);
        shield.rotation += dt * 1.1;
        shield.setAlpha(0.45 + 0.22 * Math.sin(this.enemyTime * 6));
      }
    }
    if (nowG < (e.getData('counterReadyAt') || 0)) return;
    const threat = this.currentPlayerThreat();
    if (!threat) return;
    const col = threat === 'laser'
      ? 0xc060ff
      : threat === 'orb'
        ? 0xffb04a
        : 0x7fd0ff;
    const dur = threat === 'laser'
      ? cfg.counterLaserSec
      : threat === 'orb'
        ? cfg.counterOrbSec
        : cfg.counterBulletsSec;
    e.setData('counterUntil', nowG + dur);
    e.setData('counterReadyAt', nowG + cfg.counterCooldownSec);
    e.setData('counterKind', threat);
    if (threat === 'laser') {
      e.setData('laserShieldUntil', nowG + dur);
      this.showFloatingText(e.x, e.y - 86, 'ЗЕРКАЛО ЛУЧА', '#c060ff');
    } else if (threat === 'orb') {
      e.setData('orbShieldUntil', nowG + dur);
      this.showFloatingText(e.x, e.y - 86, 'ПАНЦИРЬ ОТ ПЛАЗМЫ', '#ffb04a');
    } else {
      e.setData('evadeUntil', nowG + dur);
      e.setData('evadeCount', 0);
      this.showFloatingText(e.x, e.y - 86, 'МАРЕВО', '#7fd0ff');
      this.gladiusBlink(e);
    }
    const oldShield = e.getData('gladiusShield');
    if (oldShield && oldShield.active) oldShield.destroy();
    const sh = this.add
      .image(e.x, e.y, 'enemy-shield')
      .setDepth(19.2)
      .setTint(col)
      .setAlpha(0.6)
      .setScale(cfg.counterShieldScale);
    e.setData('gladiusShield', sh);
    const g0 = e.getData('glow');
    if (g0 && g0.active) g0.setTint(col);
    Sfx.shieldHit();
  }

  // План «Двойного залпа»: веер по точке с заданным упреждением
  gladiusDoublePlan(e, lead, count) {
    const sb = CFG.superboss;
    const pp = this.predictPlayerPos(lead);
    const bias = this.playerSideBias();
    const aimY = Phaser.Math.Clamp(pp.y + bias * sb.biasAimOffset, 40, GAME_HEIGHT - 40);
    const baseAng = Math.atan2(aimY - e.y, pp.x - e.x);
    const spread = sb.bladesFan * 0.65;
    const angles = [];
    for (let i = 0; i < count; i++) {
      const k = count > 1 ? i / (count - 1) - 0.5 : 0;
      angles.push(baseAng + k * spread);
    }
    return { baseAng: baseAng, angles: angles };
  }

  // Модуль «Двойной залп»: первый веер сразу, второй — с задержкой и большим
  // упреждением (ловит тех, кто продолжает двигаться в ту же сторону)
  startGladiusDouble(e, phase) {
    const cfg = CFG.superboss;
    const count = cfg.doubleCount + Math.floor(phase / 2);
    const plan = this.gladiusDoublePlan(e, cfg.leadSec + phase * 0.04, count);
    this.fireEnemyAngles(e, plan.angles, plan.baseAng);
    e.setData('followupAt', this.gameTime + cfg.doubleSecondSec);
    e.setData('followupPhase', phase);
  }

  // План «Кольца клинков»: кольцо с прорехой, смещённой от привычки игрока
  // (жмётся вверх — прореха ниже линии прицела, и наоборот)
  gladiusRingPlan(e) {
    const cfg = CFG.superboss;
    const phase = e.getData('phaseIndex') || 0;
    const pp = this.predictPlayerPos(cfg.leadSec);
    const baseAng = Math.atan2(pp.y - e.y, pp.x - e.x);
    const bias = this.playerSideBias();
    const shift = cfg.ringGapShift * (bias > 0 ? -1 : 1);
    const gapAng = baseAng + shift;
    const count = cfg.ringCount + phase * cfg.ringPerPhase;
    const angles = [];
    for (let i = 0; i < count; i++) {
      const a = baseAng + (Math.PI * 2 * i) / count;
      const d = Phaser.Math.Angle.Wrap(a - gapAng);
      if (Math.abs(d) < cfg.ringGapHalf) continue;
      angles.push(a);
    }
    return { baseAng: baseAng, angles: angles };
  }

  // Выполнение модуля атаки текущей фазы
  gladiusExecuteAttack(e, mod) {
    const cfg = CFG.superboss;
    const phase = e.getData('phaseIndex') || 0;
    if (mod === 'blades') {
      const plan = this.gladiusBladePlan(e);
      this.fireEnemyAngles(e, plan.angles, plan.baseAng);
    } else if (mod === 'spores') {
      this.fireGladiusSpores(e, phase);
    } else if (mod === 'rain') {
      this.clearTelegraph(e);
      this.startGladiusRain(e, phase);
    } else if (mod === 'rush') {
      this.clearTelegraph(e);
      this.startGladiusRush(e, phase);
    } else if (mod === 'double') {
      this.clearTelegraph(e);
      this.startGladiusDouble(e, phase);
    } else if (mod === 'ring') {
      this.clearTelegraph(e);
      const plan = this.gladiusRingPlan(e);
      this.fireEnemyAngles(e, plan.angles, plan.baseAng);
    } else {
      this.clearTelegraph(e);
      this.spawnGladiusMinions(e, phase);
      const pp = this.predictPlayerPos(cfg.leadSec);
      const ang = Math.atan2(pp.y - e.y, pp.x - e.x);
      this.fireEnemyAngles(e, [ang], ang);
    }
  }

  // Модуль «Град»: капли по предсказанной позиции, текущей и «любимым» местам
  startGladiusRain(e, phase) {
    const cfg = CFG.superboss;
    const count = cfg.rainCount + phase * cfg.rainPerPhase;
    e.setData('jawSnarl', 0.7);
    Sfx.enemyShoot();
    const pred = this.predictPlayerPos(cfg.leadSec);
    const spots = [
      { x: pred.x, jitter: 26 },
      { x: this.player.x, jitter: 26 }
    ];
    this.favoriteSpots(3).forEach((s) => spots.push({ x: s.x, jitter: 44 }));
    for (let i = 0; i < count; i++) {
      let x;
      if (i < spots.length) {
        const s = spots[i];
        x = s.x + Phaser.Math.Between(-s.jitter, s.jitter);
      } else {
        x = pred.x + Phaser.Math.Between(-cfg.rainSpread, cfg.rainSpread);
      }
      x = Phaser.Math.Clamp(x, 36, GAME_WIDTH - 36);
      this.spawnAcidDropWarning(x, cfg.rainFallMs + i * 55, cfg.rainSpeed);
    }
  }

  // Модуль «Клинок-вихрь»: рывок через экран на предсказанной высоте игрока
  startGladiusRush(e, phase) {
    e.setData('gladiusState', 'rush');
    const cfg = CFG.superboss;
    const pp = this.predictPlayerPos(cfg.leadSec + 0.12);
    const bias = this.playerSideBias();
    e.setData('rushY', Phaser.Math.Clamp(
      pp.y + bias * cfg.biasAimOffset, 90, GAME_HEIGHT - 90
    ));
    e.setData('rushTrailAt', 0);
    this.cameras.main.shake(180, 0.009);
    this.showFloatingText(e.x, e.y - 70, 'КЛИНОК-ВИХРЬ', '#ff5a3c');
  }

  // Модуль «Споры»: медленные самонаводящиеся капли (фиолетовое свечение)
  fireGladiusSpores(e, phase) {
    const cfg = CFG.superboss;
    this.clearTelegraph(e);
    const plan = this.gladiusSporePlan(e);
    const speedBase = cfg.sporesSpeed + phase * 25;
    const turnBase = cfg.sporesTurn + phase * cfg.sporesTurnPerPhase;
    const muzzle = e.getData('muzzle') || 20;
    plan.angles.forEach((ang) => {
      const sx = e.x + Math.cos(ang) * muzzle;
      const sy = e.y + Math.sin(ang) * muzzle;
      const b = this.enemyBullets.get(sx, sy, 'ebullet');
      if (!b) return;
      b.setActive(true).setVisible(true).setDepth(15);
      b.body.reset(sx, sy);
      b.setSize(18, 10);
      const vx = Math.cos(ang) * speedBase;
      const vy = Math.sin(ang) * speedBase;
      b.setVelocity(vx, vy);
      b.setData('baseVx', vx);
      b.setData('baseVy', vy);
      b.setData('homing', true);
      b.setData('homingSpeed', speedBase);
      b.setData('homingTurn', turnBase);
      b.setData('expireAt', this.gameTime + 6);
      b.setRotation(ang);
      const glow = this.add
        .image(sx, sy, 'glow')
        .setDepth(14)
        .setTint(0xc060ff)
        .setAlpha(0.75)
        .setScale(0.46)
        .setBlendMode(Phaser.BlendModes.ADD);
      b.setData('glow', glow);
    });
    Sfx.enemyShoot();
  }

  // Модуль «Свита»: мелкие дроны из-за спины (до предела живых)
  spawnGladiusMinions(e, phase) {
    const cfg = CFG.superboss;
    let count = cfg.minions + Math.floor(phase / 2) * cfg.minionsPerTwoPhases;
    const alive = this.enemies.getChildren().filter(
      (x) => x.active && x.getData('minion')
    ).length;
    count = Math.min(count, Math.max(0, cfg.minionsMax - alive));
    Sfx.screech();
    for (let i = 0; i < count; i++) {
      const m = this.spawnEnemy({
        x: e.x - 30,
        y: Phaser.Math.Clamp(e.y + Phaser.Math.Between(-80, 80), 50, GAME_HEIGHT - 50),
        behavior: i % 2 ? 'dive' : Phaser.Math.RND.pick(['zigzag', 'weave']),
        minion: true
      });
      if (m) {
        m.setData('minion', true);
        m.setData('points', 0);
      }
    }
  }

  // --- Живые эффекты боссов: эмиссивные слои и частицы -------------------
  // У каждого босса пульсирующие аддитивные свечения (ядро/капсулы/пасть)
  // и редкий фоновый эмиттер: слизь у полипа, искры сопел ската, споры
  // матки, металлические искры клинков Гладилуса.
  setupBossFx(enemy, bossType, k, gladiusSkin) {
    const glows = [];
    let emitter = null;
    let emitEvery = 0.5;
    let spots = null;
    let spread = 10;
    let attackBoost = false;
    const addGlow = (cfg) => {
      const img = this.add
        .image(enemy.x, enemy.y, 'glow')
        .setDepth(18.9)
        .setTint(cfg.color)
        .setAlpha(cfg.alpha)
        .setScale(cfg.scale)
        .setBlendMode(Phaser.BlendModes.ADD);
      glows.push({
        img: img,
        ox: cfg.ox || 0,
        oy: cfg.oy || 0,
        scale: cfg.scale,
        alpha: cfg.alpha,
        amp: cfg.amp !== undefined ? cfg.amp : 0.25,
        freq: cfg.freq || 2.5,
        phase: Math.random() * Math.PI * 2
      });
    };
    if (bossType === 'polyp') {
      addGlow({ ox: 0, oy: 2, scale: 0.95, color: 0x9bff4d, alpha: 0.35, amp: 0.28, freq: 2.6 });
      emitter = this.add.particles(0, 0, 'acid', {
        lifespan: { min: 700, max: 1100 },
        speedY: { min: 18, max: 46 },
        speedX: { min: -8, max: 8 },
        gravityY: 110,
        scale: { start: 0.75, end: 0.2 },
        alpha: { start: 0.8, end: 0 },
        emitting: false
      }).setDepth(18.8);
      emitEvery = 0.55;
      spots = [[0, 3]];
      spread = 4;
    } else if (bossType === 'ray') {
      addGlow({ ox: -22, oy: 0, scale: 0.78, color: 0xffb04a, alpha: 0.5, amp: 0.3, freq: 3.4 });
      addGlow({ ox: 30, oy: 0, scale: 0.5, color: 0xff8a3c, alpha: 0.4, amp: 0.22, freq: 2.6 });
      emitter = this.add.particles(0, 0, 'spark', {
        lifespan: { min: 220, max: 380 },
        speed: { min: 12, max: 46 },
        angle: { min: 150, max: 210 },
        scale: { start: 0.5, end: 0 },
        alpha: { start: 0.75, end: 0 },
        tint: [0xffb04a, 0xff8a3c, 0xffe0a0],
        blendMode: 'ADD',
        emitting: false
      }).setDepth(18.7);
      emitEvery = 0.11;
      spots = [[32, 0]];
      spread = 3;
    } else if (bossType === 'hive') {
      addGlow({ ox: 10, oy: -9, scale: 0.66, color: 0xc9ff7a, alpha: 0.4, amp: 0.24, freq: 1.9 });
      addGlow({ ox: 15, oy: 10, scale: 0.58, color: 0xc9ff7a, alpha: 0.35, amp: 0.22, freq: 1.6 });
      addGlow({ ox: -25, oy: 0, scale: 0.6, color: 0x9bff4d, alpha: 0.38, amp: 0.26, freq: 2.8 });
      emitter = this.add.particles(0, 0, 'spark', {
        lifespan: { min: 1800, max: 2800 },
        speed: { min: 4, max: 18 },
        angle: { min: 0, max: 360 },
        gravityY: 16,
        scale: { start: 0.55, end: 0.12 },
        alpha: { start: 0.55, end: 0 },
        tint: [0x9bff4d, 0xd9ff9a],
        blendMode: 'ADD',
        emitting: false
      }).setDepth(18.6);
      emitEvery = 0.22;
      spots = [[10, -9], [15, 10], [-20, 4]];
      spread = 14;
    } else if (bossType === 'gladius') {
      const gCol = gladiusSkin ? gladiusSkin.glow : 0x9bff4d;
      addGlow({ ox: -15, oy: 0, scale: 0.62, color: gCol, alpha: 0.45, amp: 0.26, freq: 3.0 });
      addGlow({ ox: 0, oy: 0, scale: 1.15, color: gCol, alpha: 0.12, amp: 0.3, freq: 1.5 });
      emitter = this.add.particles(0, 0, 'spark', {
        lifespan: { min: 200, max: 360 },
        speed: { min: 10, max: 52 },
        angle: { min: 0, max: 360 },
        scale: { start: 0.45, end: 0 },
        alpha: { start: 0.8, end: 0 },
        tint: [0xffe0a0, gCol, 0xffffff],
        blendMode: 'ADD',
        emitting: false
      }).setDepth(18.8);
      emitEvery = 0.28;
      spots = [[-6, -10], [-6, 12], [18, 0], [26, 0]];
      spread = 8;
      attackBoost = true;
    }
    if (!glows.length && !emitter) return;
    enemy.setData('bossFx', {
      glows: glows,
      emitter: emitter,
      emitEvery: emitEvery,
      emitAcc: 0,
      spots: spots,
      spread: spread,
      k: k,
      attackBoost: attackBoost
    });
  }

  updateBossFx(e, dt) {
    const fx = e.getData('bossFx');
    if (!fx) return;
    const rot = e.rotation || 0;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const kk = fx.k || CFG.art.alienScale;
    for (let i = 0; i < fx.glows.length; i++) {
      const gl = fx.glows[i];
      const img = gl.img;
      if (!img || !img.active) continue;
      const ox = gl.ox * kk;
      const oy = gl.oy * kk;
      img.setPosition(e.x + ox * cosR - oy * sinR, e.y + ox * sinR + oy * cosR);
      const pulse = 0.5 + 0.5 * Math.sin(this.enemyTime * gl.freq + gl.phase);
      img.setAlpha(gl.alpha * (1 - gl.amp + gl.amp * 2 * pulse));
      img.setScale(gl.scale * (0.88 + 0.24 * pulse));
    }
    if (fx.emitter) {
      fx.emitAcc += dt;
      let every = fx.emitEvery;
      if (fx.attackBoost && (e.getData('attackAnim') || 0) > 0.4) every *= 0.45;
      if (fx.emitAcc >= every) {
        fx.emitAcc = 0;
        let ox = 0;
        let oy = 0;
        if (fx.spots && fx.spots.length) {
          const sp = Phaser.Math.RND.pick(fx.spots);
          ox = sp[0] + Phaser.Math.FloatBetween(-fx.spread, fx.spread);
          oy = sp[1] + Phaser.Math.FloatBetween(-fx.spread, fx.spread);
        } else {
          ox = Phaser.Math.FloatBetween(-fx.spread, fx.spread);
          oy = Phaser.Math.FloatBetween(-fx.spread, fx.spread);
        }
        fx.emitter.emitParticleAt(
          e.x + ox * cosR - oy * sinR,
          e.y + ox * sinR + oy * cosR,
          1
        );
      }
    }
  }

  // --- Кислотный шарик босса --------------------------------------------
  // Раз в ~10 секунд босс выпускает медленный самонаводящийся шарик.
  // Его можно сбить выстрелами (3 HP), тогда он лопается без вреда игроку.
  updateBossOrbTimer(e) {
    const cfg = CFG.bossAcidOrb;
    if (!cfg) return;
    let next = e.getData('nextOrbAt');
    if (next === undefined || next === null) {
      e.setData('nextOrbAt', this.gameTime + cfg.firstDelaySec);
      return;
    }
    if (this.gameTime < next) return;
    e.setData('nextOrbAt', this.gameTime + cfg.cooldownSec);
    this.spawnBossAcidOrb(e);
  }

  spawnBossAcidOrb(boss) {
    const cfg = CFG.bossAcidOrb;
    const toPlayerAng = Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
    // Сторона обхода: чередуем (1 — вверх по дуге, -1 — вниз),
    // но не уводим шарик за край экрана
    let side = this.nextOrbSide || 1;
    this.nextOrbSide = -side;
    if (boss.y < 130) side = -1;
    else if (boss.y > GAME_HEIGHT - 130) side = 1;
    if (this.player.y < 110 && side > 0) side = -1;
    else if (this.player.y > GAME_HEIGHT - 110 && side < 0) side = 1;
    // Старт вбок от линии огня: шарик уходит сбоку, а не летит прямо в игрока
    const launchAng = toPlayerAng + side * cfg.launchAngle;
    const muzzle = boss.getData('muzzle') || 22;
    const sx = boss.x + Math.cos(launchAng) * muzzle * 0.8;
    const sy = boss.y + Math.sin(launchAng) * muzzle * 0.8;
    const orb = this.enemies.create(sx, sy, 'acid-orb');
    if (!orb) return null;
    const sc = (CFG.art.alienScale * cfg.sizeFactor) / this.texScale;
    orb.setDepth(19).setScale(sc);
    orb.body.setAllowGravity(false);
    const r = (cfg.radius * cfg.sizeFactor) / sc;
    orb.setCircle(r, (24 * this.texScale) / 2 - r, (24 * this.texScale) / 2 - r);
    orb.setData('type', 'acid-orb');
    orb.setData('hp', cfg.hp);
    orb.setData('maxHp', cfg.hp);
    orb.setData('points', cfg.points);
    orb.setData('ramDamage', cfg.damage);
    orb.setData('miniBoss', false);
    orb.setData('sizeFactor', cfg.sizeFactor);
    orb.setData('phase', Math.random() * Math.PI * 2);
    orb.setData('orbAngle', Phaser.Math.Angle.Wrap(launchAng));
    orb.setData('orbStage', 'flank');
    orb.setData('orbSide', side);
    orb.setData('orbOriginX', sx);
    orb.setData('orbOriginY', sy);
    orb.setData('expireAt', this.gameTime + cfg.lifeSec);
    orb.setData('baseScale', sc);
    orb.setData('trailAt', 0);
    orb.setData('behavior', 'orb');
    orb.setVelocity(Math.cos(launchAng) * cfg.speed, Math.sin(launchAng) * cfg.speed);
    orb.setRotation(launchAng);
    // Свечение вокруг шарика
    const glow = this.add
      .image(sx, sy, 'glow')
      .setDepth(18)
      .setTint(0x9bff4d)
      .setAlpha(0.55)
      .setScale(0.9)
      .setBlendMode(Phaser.BlendModes.ADD);
    orb.setData('glow', glow);
    // Всплеск при появлении
    if (this.acidOrbEmitter) {
      this.acidOrbEmitter.emitParticleAt(sx, sy, cfg.spawnBurst || 8);
    }
    Sfx.enemyShoot();
    return orb;
  }

  updateAcidOrb(e, dt, phase) {
    const cfg = CFG.bossAcidOrb;
    const slow = this.slowMul();
    const px = this.player.x;
    const py = this.player.y;
    const cur = e.getData('orbAngle') || 0;
    let stage = e.getData('orbStage') || 'flank';
    let targetX = px;
    let targetY = py;
    let turnRate = cfg.turnRate;

    if (stage === 'flank') {
      // Этап обхода: летим к точке в стороне от линии огня, на дуге
      const sx = e.getData('orbOriginX') || e.x;
      const sy = e.getData('orbOriginY') || e.y;
      let ax = px - sx;
      let ay = py - sy;
      const ad = Math.hypot(ax, ay) || 1;
      ax /= ad;
      ay /= ad;
      const side = e.getData('orbSide') || 1;
      const nx = -ay * side;
      const ny = ax * side;
      const arc = Math.min(cfg.arcMax, ad * cfg.arcFraction);
      // Точка обхода: впереди середины пути, отведённая вбок по дуге
      targetX = sx + ax * ad * 0.58 + nx * arc;
      targetY = sy + ay * ad * 0.58 + ny * arc;
      turnRate = cfg.turnRate * cfg.flankTurnMul;
      // Прошли точку обхода или уже близко к игроку — переходим к наведению
      const wdx = e.x - targetX;
      const wdy = e.y - targetY;
      const pdx = px - targetX;
      const pdy = py - targetY;
      const passed = wdx * pdx + wdy * pdy > 0;
      const distPlayer = Phaser.Math.Distance.Between(e.x, e.y, px, py);
      if (passed || distPlayer < cfg.switchDist) {
        stage = 'homing';
        e.setData('orbStage', 'homing');
        targetX = px;
        targetY = py;
        turnRate = cfg.turnRate * cfg.homingTurnMul;
      }
    } else {
      // Этап наведения: идём на игрока по дуге, вблизи доворачиваем резче
      const dist = Phaser.Math.Distance.Between(e.x, e.y, px, py);
      turnRate = dist < cfg.closeDist
        ? cfg.closeTurnRate
        : cfg.turnRate * cfg.homingTurnMul;
    }

    const desired = Math.atan2(targetY - e.y, targetX - e.x);
    const step = Math.max(0.003, turnRate * dt);
    const next = Phaser.Math.Angle.Wrap(Phaser.Math.Angle.RotateTo(cur, desired, step));
    e.setData('orbAngle', next);
    const sp = cfg.speed * slow;
    e.body.velocity.set(Math.cos(next) * sp, Math.sin(next) * sp);
    e.setRotation(next);
    // Пульсация размера и свечения
    const baseSc = e.getData('baseScale') || e.scaleX;
    const pulse = 1 + 0.08 * Math.sin(this.enemyTime * 7 + phase);
    e.setScale(baseSc * pulse);
    const glow = e.getData('glow');
    if (glow && glow.active) {
      glow.setPosition(e.x, e.y);
      glow.setAlpha(0.45 + 0.2 * Math.sin(this.enemyTime * 9 + phase));
      glow.setScale(0.82 + 0.14 * pulse);
    }
    // Шлейф кислотных брызг
    if (this.acidOrbEmitter && this.enemyTime >= (e.getData('trailAt') || 0)) {
      e.setData('trailAt', this.enemyTime + 0.11);
      this.acidOrbEmitter.emitParticleAt(e.x, e.y, 1);
    }
    // Срок жизни вышел — шарик растворяется без вреда
    if (this.gameTime >= (e.getData('expireAt') || 0)) {
      this.spawnAcidSplash(e.x, e.y, 6);
      this.destroyEnemyVisuals(e);
      e.destroy();
    }
  }

  spawnPickup() {
    // Веса: щит, скорострельность и замедление чаще, новое оружие реже
    const weights = [
      'shield', 'shield', 'rapid', 'rapid',
      'spread', 'spread', 'homing', 'orb', 'laser',
      'slow', 'slow',
      'repair'
    ];
    // Ремонтный бокс выпадает чаще, когда корпус повреждён
    if (this.hp < CFG.player.maxHp * 0.7) {
      weights.push('repair', 'repair');
    }
    const type = Phaser.Math.RND.pick(weights);
    const y = Phaser.Math.Between(80, GAME_HEIGHT - 80);
    this.spawnPickupItem(type, GAME_WIDTH + 40, y);
  }

  // Создаёт конкретный бонус в заданной точке (используется и для дропа со стража)
  spawnPickupItem(type, x, y) {
    const item = this.pickups.create(x, y, 'pickup-' + type);
    if (!item) return null;

    item.setDepth(17);
    item.body.setAllowGravity(false);
    item.setVelocityX(-this.worldSpeed * 0.55);
    item.setData('type', type);
    item.setCircle(16, 0, 0);

    // Пульсация и вращение
    this.tweens.add({
      targets: item,
      scale: { from: 0.85, to: 1.15 },
      duration: 620,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
    this.tweens.add({ targets: item, rotation: Math.PI * 2, duration: 3200, repeat: -1 });
    return item;
  }

  // --- Обновление всех сущностей ---
  updateEntities(dt) {
    // Пули игрока: выходим за экран — отключаем, самонаводящиеся доворачиваем
    const now = this.time.now;
    this.bullets.getChildren().forEach((b) => {
      if (!b.active) return;
      if (b.x < -40 || b.x > GAME_WIDTH + 40 || b.y < -40 || b.y > GAME_HEIGHT + 40) {
        this.deactivate(b);
        return;
      }
      const kind = b.getData('kind') || 'default';
      const slowMul = this.slowMul();
      if (kind === 'homing') {
        this.steerHoming(b, dt);
      } else {
        // Скорость пули зависит от замедления времени
        const baseSpeed = b.getData('baseSpeed');
        if (baseSpeed) b.body.velocity.setToPolar(b.rotation, baseSpeed * slowMul);
      }
      if (kind === 'orb') {
        b.setScale(1.15 + Math.sin(this.gameTime * 12) * 0.08);
        const orbAura = b.getData('glow');
        if (orbAura && orbAura.active) {
          orbAura.setPosition(b.x, b.y);
          orbAura.setAlpha(0.42 + 0.18 * Math.sin(this.gameTime * 14));
          orbAura.setScale(1.55 + 0.15 * Math.sin(this.gameTime * 10));
        }

        // Плазма — шар с неконтактным взрывателем: рвётся при касании
        // (прямое попадание, урон 4) или пролетая рядом с врагом
        // (взрыв по площади: урон 1 всем в радиусе + поджог + замедление).
        if (!b.getData('detonating')) {
          const prox = CFG.weapon.orbProximityRadius || 36;
          const bulletR = b.body ? b.body.halfWidth : 13;
          let target = null;
          let targetDist = Infinity;
          let direct = false;
          this.enemies.getChildren().forEach((e) => {
            if (!e.active) return;
            const dist = Phaser.Math.Distance.Between(b.x, b.y, e.x, e.y);
            const eR = e.body ? e.body.halfWidth : 16;
            const contact = bulletR + eR + 2;
            const trigger = Math.max(prox + eR * 0.4, contact);
            if (dist <= trigger && dist < targetDist) {
              targetDist = dist;
              target = e;
              direct = dist <= contact;
            }
          });
          if (target) {
            const hx = b.x;
            const hy = b.y;
            b.setData('detonating', true);
            this.deactivate(b);
            if (direct) {
              // Прямое попадание: тяжёлый урон цели + взрыв по площади
              this.explodeOrb(hx, hy, target);
              this.damageEnemy(target, b.getData('damage') || CFG.weapon.orbDamage, 'orb');
            } else {
              // Пролёт рядом: только взрыв по площади (задевает цель осколками)
              this.explodeOrb(hx, hy, null);
            }
            return;
          }
        }
      }
      // Шлейф из частиц в цвет типа боеприпаса (с интервалом, не каждый кадр)
      if (now >= (b.getData('trailAt') || 0)) {
        const emitter = this.trailEmitters[kind === 'homing' ? 'homing' : kind === 'orb' ? 'orb' : 'default'];
        if (emitter) emitter.emitParticleAt(b.x, b.y, 1);
        const gap = kind === 'orb' ? 65 : kind === 'homing' ? 40 : 55;
        b.setData('trailAt', now + gap);
      }
    });

    this.enemyBullets.getChildren().forEach((b) => {
      if (!b.active) return;
      // Кислота в замедлении летит медленнее (базовая скорость хранится в data)
      const mul = this.slowMul();
      const bvx = b.getData('baseVx');
      const bvy = b.getData('baseVy');
      if (b.getData('homing')) {
        // Самонаводящаяся спора Гладилуса: доворачивает к игроку
        const desired = Math.atan2(this.player.y - b.y, this.player.x - b.x);
        const cur = Math.atan2(bvy, bvx);
        const turn = Math.max(0.02, (b.getData('homingTurn') || 1.5) * dt);
        const next = Phaser.Math.Angle.RotateTo(cur, desired, turn);
        const sp = b.getData('homingSpeed') || 250;
        const nx = Math.cos(next) * sp;
        const ny = Math.sin(next) * sp;
        b.setData('baseVx', nx);
        b.setData('baseVy', ny);
        b.setRotation(next);
        b.body.velocity.set(nx * mul, ny * mul);
      } else if (bvx !== undefined) {
        b.body.velocity.set(bvx * mul, bvy * mul);
      }
      const expireAt = b.getData('expireAt') || 0;
      if (expireAt && this.gameTime > expireAt) {
        this.deactivate(b);
        return;
      }
      // Свечение следует за кислотой — так снаряд заметнее на тёмном фоне
      const ebGlow = b.getData('glow');
      if (ebGlow && ebGlow.active) {
        ebGlow.setPosition(b.x, b.y);
        ebGlow.setAlpha(0.55 + 0.25 * Math.sin(this.gameTime * 20));
      }
      if (b.x < -40 || b.x > GAME_WIDTH + 40 || b.y < -40 || b.y > GAME_HEIGHT + 40) {
        this.deactivate(b);
      }
    });

    // Враги: синусоидальное покачивание, стрельба танков.
    // slice() защищает от пропуска элементов при удалении из группы в цикле.
    this.enemies.getChildren().slice().forEach((e) => {
      if (!e.active) return;

      const type = e.getData('type');
      const phase = e.getData('phase') || 0;
      const behavior = e.getData('behavior') || 'weave';
      const baseVx = e.getData('baseVx');

      // Кислотный шарик босса: живёт по своим правилам (медленное наведение)
      if (type === 'acid-orb') {
        this.updateAcidOrb(e, dt, phase);
        return;
      }

      // Босс сектора: переход в ярость при HP <= половины (для всех типов)
      if (e.getData('miniBoss')) {
        this.updateBossRage(e);
        this.updateBossOrbTimer(e);
      }

      // Каждая тварь двигается по-своему
      if (type === 'drone') {
        const baseY = e.getData('baseY');
        if (behavior === 'dive') {
          // Плавно тянется к игроку по вертикали — заставляет маневрировать
          const target = this.player.y + Math.sin(this.enemyTime * 2 + phase) * 34;
          e.y = Phaser.Math.Linear(
            e.y,
            Phaser.Math.Clamp(target, 40, GAME_HEIGHT - 40),
            Math.min(1, dt * 2.4)
          );
        } else if (behavior === 'zigzag') {
          // Резкий треугольный зигзаг
          const tri = (Math.asin(Math.sin(this.enemyTime * 3.6 + phase)) * 2) / Math.PI;
          e.y = baseY + tri * 36;
        } else if (behavior === 'lunge') {
          // Мелкое покачивание и периодические рывки вперёд
          e.y = baseY + Math.sin(this.enemyTime * 2.2 + phase) * 14;
        } else {
          e.y = baseY + Math.sin(this.enemyTime * 3 + phase) * 26;
        }
        // Мелкая дрожь крыльев/лап — поверх основной траектории
        e.y += Math.sin(this.enemyTime * 9 + phase * 2) * 1.6;

        // Телеграф рывка: за 0.35 с до пика скорости вспыхивает предупреждение
        if (behavior === 'lunge') {
          const lead = CFG.enemyTelegraph.lungeLeadSec;
          const ang = this.enemyTime * 1.7 + phase;
          const twoPi = Math.PI * 2;
          const toPeak = ((Math.PI / 2 - ang) % twoPi + twoPi) % twoPi;
          if (toPeak > 0 && toPeak <= lead * 1.7 && !e.getData('lungeTel')) {
            e.setData('lungeTel', true);
            this.startLungeTelegraph(e, lead);
          } else if (toPeak > lead * 1.7) {
            e.setData('lungeTel', false);
          }
        }
      } else if (type === 'polyp') {
        if (e.getData('miniBoss')) {
          const bossType = e.getData('bossType') || 'polyp';
          if (bossType === 'ray') {
            this.updateRayBoss(e, dt, phase, CFG.bosses.ray);
          } else if (bossType === 'hive') {
            this.updateHiveBoss(e, dt, phase, CFG.bosses.hive);
          } else if (bossType === 'gladius') {
            this.updateGladiusBoss(e, dt, phase, CFG.superboss);
          } else {
            // Страж-полип: входит в кадр, зависает справа и ведёт прицел по игроку.
            // В ярости (HP <= половины) маневрирует быстрее и меняет цвет.
            const rage = !!e.getData('rage');
            const holdX = GAME_WIDTH - CFG.miniBoss.holdXOffset;
            const baseY = e.getData('baseY');
            const targetY = Phaser.Math.Clamp(this.player.y, 100, GAME_HEIGHT - 100);
            const trackK = Math.min(1, (rage ? 1.5 : 0.7) * dt * this.slowMul());
            const nextBase = Phaser.Math.Linear(baseY, targetY, trackK);
            e.setData('baseY', nextBase);
            const wantY = nextBase + Math.sin(this.enemyTime * (rage ? 1.8 : 1.1) + phase) *
              (e.getData('bobAmp') || 6);
            // Двигаем через скорость тела (чтобы хитбокс не расходился с картинкой):
            // вход в кадр к точке зависания справа и плавное сопровождение по вертикали
            e.setVelocityX(Phaser.Math.Clamp((holdX - e.x) * 1.4, -220, 60));
            e.setVelocityY(Phaser.Math.Clamp((wantY - e.y) * 3.0, -170, 170));
          }
        } else {
          // Сидячая тварь: медленно покачивается на месте, не маневрирует
          e.y = e.getData('baseY') + Math.sin(this.enemyTime * 1.1 + phase) *
            (e.getData('bobAmp') || 5);
        }
      }

      // Очередь «Крейсера-ската»: капли летят по одной через паузу
      if (e.getData('miniBoss') && (e.getData('bossType') || 'polyp') === 'ray') {
        const burstLeft = e.getData('burstLeft') || 0;
        if (burstLeft > 0 && this.gameTime >= (e.getData('burstNextAt') || 0) &&
            e.getData('rayState') !== 'dive') {
          const spread = e.getData('burstSpread') || 0.05;
          const ang = this.aimAngle(e) + Phaser.Math.FloatBetween(-spread, spread);
          this.fireEnemyAngles(e, [ang], ang);
          e.setData('burstLeft', burstLeft - 1);
          e.setData('burstNextAt', this.gameTime + CFG.bosses.ray.burstGapMs / 1000);
        }
      }

      // Замедление от плазмы: скорость врага ниже
      // (базовое движение уже посчитано, уменьшаем его перед установкой)
      if (baseVx && !e.getData('miniBoss')) {
        let mult = baseVx;
        if (behavior === 'lunge') {
          // Рывок: скорость пульсирует, тварь «бросается» на игрока
          const burst = Math.max(0, Math.sin(this.enemyTime * 1.7 + phase));
          mult = baseVx * (0.7 + 0.75 * burst);
        }
        if ((e.getData('slowUntil') || 0) > now) {
          mult *= CFG.weapon.orbSlowFactor;
        }
        // При замедлении времени враги движутся медленнее
        mult *= this.slowMul();
        e.setVelocityX(-this.worldSpeed * mult);
      }

      // Поджог от плазмы: тикающий урон и огненные искры
      const burnTicks = e.getData('burnTicks') || 0;
      if (burnTicks > 0 && now >= (e.getData('burnNextAt') || 0)) {
        e.setData('burnTicks', burnTicks - 1);
        e.setData('burnNextAt', now + CFG.weapon.orbBurnTickMs);
        if (this.burnEmitter) this.burnEmitter.emitParticleAt(e.x, e.y, 3);
        this.damageEnemy(e, CFG.weapon.orbBurnDamage, 'orb');
        if (!e.active) return; // сгорел — дальше по нему не идём
      }
      // Поджог от лазера: пока враг горит, летят искры и огонь
      const laserBurn = (e.getData('laserBurnUntil') || 0) > now;
      if (laserBurn && this.laserBurnFx && now >= (e.getData('laserFxAt') || 0)) {
        e.setData('laserFxAt', now + 40);
        this.laserBurnFx.emitParticleAt(
          e.x + Phaser.Math.Between(-14, 14),
          e.y + Phaser.Math.Between(-14, 14),
          2
        );
      }
      // Оттенок врага по активным статусам (поджог/замедление/лазер)
      this.refreshStatusTint(e);

      // Свечение и хвост следуют за врагом
      const glow = e.getData('glow');
      if (glow && glow.active) glow.setPosition(e.x, e.y);
      if (e.getData('miniBoss')) this.updateBossFx(e, dt);

      // Вспышка-телеграф атаки тоже следует за врагом
      const telGlow = e.getData('telGlow');
      if (telGlow && telGlow.active) telGlow.setPosition(e.x, e.y);
      const telRing = e.getData('telRing');
      if (telRing && telRing.active) telRing.setPosition(e.x, e.y);
      const telStreaks = e.getData('telStreaks');
      if (telStreaks && telStreaks.length) {
        for (let si = 0; si < telStreaks.length; si++) {
          const st = telStreaks[si];
          if (st && st.active) st.setPosition(e.x + 20 + si * 12, e.y + (si - 1) * 9);
        }
      }
      // Линии прицела телеграфа: показывают, куда именно полетит кислота
      const telLine = e.getData('telLine');
      if (telLine && telLine.active) {
        this.drawTelegraphLines(e, telLine);
      }

      // Полоска здоровья стража сектора над его телом
      const bossBar = e.getData('bossBar');
      if (bossBar && bossBar.active) {
        const maxHp = e.getData('maxHp') || 1;
        const ratio = Math.max(0, Math.min(1, (e.getData('hp') || 0) / maxHp));
        bossBar.setPosition(e.x - 36, e.y - 62);
        bossBar.clear();
        bossBar.fillStyle(0x121718, 0.9);
        bossBar.fillRect(0, 0, 72, 8);
        bossBar.lineStyle(1, CFG.colors.metalLight, 0.7);
        bossBar.strokeRect(0, 0, 72, 8);
        bossBar.fillStyle(0xff3b30, 1);
        bossBar.fillRect(2, 2, 68 * ratio, 4);
      }

      // Энергощит щитоносца: кольцо следует за врагом, вращается и пульсирует
      const shieldSprite = e.getData('shieldSprite');
      if (shieldSprite && shieldSprite.active) {
        shieldSprite.setPosition(e.x, e.y);
        shieldSprite.rotation += dt * 0.8;
        shieldSprite.setAlpha(0.72 + Math.sin(this.enemyTime * 4.2 + phase) * 0.16);
      }

      // «Поток»: при рывке тварь вытягивается, хвост стягивается,
      // лапы прижимаются к телу.
      const flow = behavior === 'lunge'
        ? Math.max(0, Math.sin(this.enemyTime * 1.7 + phase))
        : 0;

      // Шлейф при рывке: за ускоряющимся бегуном тянутся полосы-искры
      if (behavior === 'lunge' && flow > 0.35 && this.lungeEmitter) {
        const nextTrailAt = e.getData('lungeTrailAt') || 0;
        if (now >= nextTrailAt) {
          e.setData('lungeTrailAt', now + 45);
          this.lungeEmitter.emitParticleAt(e.x + 18, e.y + Phaser.Math.Between(-8, 8), 1);
        }
      }

      // Хвост-хлыст: по сегментам бежит волна с отставанием
      const segs = e.getData('tailSegs');
      if (segs && segs.length && segs[0].active) {
        const f = (e.getData('tailFreq') || 5) * (behavior === 'lunge' ? 1.5 : 1);
        const amp = (e.getData('tailAmp') || 0.3) * (1 - 0.6 * flow);
        const ph2 = e.getData('tailPhase2') || 0;
        // Пружины сегментов хвоста: кончик мягче и отстаёт сильнее
        let sp = e.getData('tailSpring');
        if (!sp || sp.length !== segs.length) {
          sp = segs.map(() => ({ x: 0, v: 0, init: false }));
          e.setData('tailSpring', sp);
        }
        // Крепление хвоста поворачивается вместе с корпусом
        const tox = e.getData('tailOx') || 20;
        const toy = e.getData('tailOy') || 3;
        const trot = e.rotation || 0;
        let px = e.x + tox * Math.cos(trot) - toy * Math.sin(trot);
        let py = e.y + tox * Math.sin(trot) + toy * Math.cos(trot);
        // При ускорении хвост вытягивается назад почти в струну
        let targetAng = (e.getData('tailBase') || 0.3) - 0.28 * flow +
          Math.sin(this.enemyTime * f * 0.45 + ph2) * 0.15;
        for (let i = 0; i < segs.length; i++) {
          const seg = segs[i];
          if (!seg.active) continue;
          const ang = this.springAngle(
            sp[i],
            targetAng,
            dt,
            Math.max(45, 160 - i * 26),
            Math.max(7, 16 - i * 1.7)
          );
          seg.setPosition(px, py);
          seg.setRotation(ang);
          const len = seg.displayWidth * (i === segs.length - 1 ? 0.68 : 0.82);
          px += Math.cos(ang) * len;
          py += Math.sin(ang) * len;
          // Волна добегает до кончика с задержкой — на конце хлестче
          targetAng += Math.sin(this.enemyTime * f + ph2 - (i + 1) * 0.85) *
            amp * (1.05 - i * 0.04);
        }
      }

      // Конечности: плечо + предплечье + кисть, изгиб в двух суставах
      const limbs = e.getData('limbs');
      if (limbs && limbs.length) {
        for (let li = 0; li < limbs.length; li++) {
          const limb = limbs[li];
          const chain = limb && limb.segs;
          if (!chain || !chain.length || !chain[0].active) continue;
          const lrot = e.rotation || 0;

          if (!limb.spring || limb.spring.length !== chain.length) {
            limb.spring = chain.map(() => ({ x: 0, v: 0, init: false }));
          }
          // Взмах всей конечности
          const swipe = 0.75 + 0.35 * Math.sin(this.enemyTime * 1.15 + limb.phase);
          let targetAng = limb.base + lrot + 0.55 * flow +
            Math.sin(this.enemyTime * limb.freq + limb.phase) *
            limb.amp * (1 - 0.6 * flow) * swipe;

          // Плечо поворачивается вместе с корпусом
          const lox = limb.ox;
          const loy = limb.oy;
          let px = e.x + lox * Math.cos(lrot) - loy * Math.sin(lrot);
          let py = e.y + lox * Math.sin(lrot) + loy * Math.cos(lrot);

          for (let si = 0; si < chain.length; si++) {
            const seg = chain[si];
            if (!seg.active) continue;
            const isClaw = si === chain.length - 1;

            // Кисть с когтями живёт на своём суставе и шевелится отдельно
            const wrist = isClaw
              ? Math.sin(this.enemyTime * limb.freq * 1.9 + limb.elbowPhase) *
                0.35 * (1 - 0.5 * flow)
              : 0;

            const ang = this.springAngle(
              limb.spring[si],
              targetAng + wrist,
              dt,
              Math.max(60, (limb.main ? 190 : 170) - si * 22),
              16
            );
            seg.setPosition(px, py);
            seg.setRotation(ang);
            const len = seg.displayWidth * (isClaw ? 0.55 : 0.8);
            px += Math.cos(ang) * len;
            py += Math.sin(ang) * len;

            // Изгиб в суставе: свой ритм, при ускорении конечность поджимается
            const bend = limb.elbow *
              (0.5 + 0.5 * Math.sin(this.enemyTime * limb.freq * 1.3 +
                limb.elbowPhase - si * 0.55)) +
              0.08 * flow;
            targetAng += bend * (1 - 0.08 * si) * 0.55 * (limb.bendSign || 1);
          }
        }
      }

      // Корпус: живое покачивание, крен по вертикальной скорости и
      // пружинный доворот — силуэт наклоняется в сторону движения
      const bf = e.getData('bodyFreq') || 2.6;
      const ba = e.getData('bodyAmp') || 0.05;
      const dtSafe = Math.max(dt, 0.001);
      const prevY = e.getData('prevY');
      const vyNow = prevY !== undefined ? (e.y - prevY) / dtSafe : 0;
      e.setData('prevY', e.y);
      const bank = Phaser.Math.Clamp(-vyNow * 0.0011, -0.34, 0.34);
      const rotTarget = Math.sin(this.enemyTime * bf + phase) * ba +
        Math.sin(this.enemyTime * bf * 0.41 + phase * 1.6) * ba * 0.5 +
        0.07 * flow + bank;
      let rotSpring = e.getData('bodyRotSpring');
      if (!rotSpring) {
        rotSpring = { x: 0, v: 0, init: false };
        e.setData('bodyRotSpring', rotSpring);
      }
      e.rotation = this.springAngle(rotSpring, rotTarget, dt, 120, 13);

      // Щупальца сидячих тварей: цепочки качаются, как водоросли
      const tents = e.getData('tents');
      if (tents && tents.length) {
        const trot = e.rotation || 0;
        const cosB = Math.cos(trot);
        const sinB = Math.sin(trot);
        for (let ti = 0; ti < tents.length; ti++) {
          const tn = tents[ti];
          const chain = tn.segs;
          if (!chain || !chain.length || !chain[0].active) continue;
          if (!tn.spring || tn.spring.length !== chain.length) {
            tn.spring = chain.map(() => ({ x: 0, v: 0, init: false }));
          }
          let targetAng = tn.base + trot +
            Math.sin(this.enemyTime * tn.freq + tn.phase) * tn.amp;
          let px = e.x + tn.ox * cosB - tn.oy * sinB;
          let py = e.y + tn.ox * sinB + tn.oy * cosB;
          for (let i = 0; i < chain.length; i++) {
            const seg = chain[i];
            if (!seg.active) continue;
            const ang = this.springAngle(
              tn.spring[i],
              targetAng,
              dt,
              Math.max(50, 150 - i * 22),
              Math.max(8, 16 - i * 1.6)
            );
            seg.setPosition(px, py);
            seg.setRotation(ang);
            const len = seg.displayWidth * (i === chain.length - 1 ? 0.74 : 0.86);
            px += Math.cos(ang) * len;
            py += Math.sin(ang) * len;
            targetAng += Math.sin(this.enemyTime * tn.freq + tn.phase - (i + 1) * 0.85) *
              tn.amp * (1 - i * 0.1);
          }
        }
      }

      // Пасть бегуна: нижняя челюсть качается на шарнире относительно головы.
      // Дыхание, рывок и периодический оскал распахивают пасть.
      const jaw = e.getData('jaw');
      if (jaw && jaw.active) {
        const jawCfg = Art.JAW.drone;
        const jfreq = e.getData('jawFreq') || 1.8;
        const jphase = e.getData('jawPhase') || 0;

        let target = 0.06 + 0.05 * Math.sin(this.enemyTime * jfreq + jphase);
        target += flow * 0.5;
        target += Math.pow(Math.max(0, Math.sin(this.enemyTime * 0.9 + jphase)), 8) * 0.35;

        // Оскал от попадания
        const snarl = e.getData('jawSnarl') || 0;
        if (snarl > 0) {
          target = Math.max(target, 0.6);
          e.setData('jawSnarl', Math.max(0, snarl - dt));
        }

        // Открывается резче, закрывается мягче — как живая челюсть
        const openNow = e.getData('jawOpen') || 0;
        const k = Math.min(1, dt * (target > openNow ? 16 : 9));
        const open = Phaser.Math.Linear(openNow, target, k);
        e.setData('jawOpen', open);

        // Мировая точка шарнира: смещение от центра текстуры,
        // повёрнутое вместе с корпусом
        const kk = CFG.art.alienScale * (e.getData('sizeFactor') || 1);
        const ox = (jawCfg.hx - jawCfg.w / 2) * kk;
        const oy = (jawCfg.hy - jawCfg.h / 2) * kk;
        const rot = e.rotation || 0;
        const cosR = Math.cos(rot);
        const sinR = Math.sin(rot);
        jaw.setPosition(e.x + ox * cosR - oy * sinR, e.y + ox * sinR + oy * cosR);
        jaw.setRotation(rot + jawCfg.sign * open);
      }

      // Крылья «Крейсера-ската»: взмах всей плоскостью + бегущая волна
      // по сегментам; при нырке крылья прижимаются назад.
      const wings = e.getData('wings');
      if (wings && wings.length) {
        const wrot = e.rotation || 0;
        const wcos = Math.cos(wrot);
        const wsin = Math.sin(wrot);
        const rayState = e.getData('rayState') || 'hover';
        const sweep = rayState === 'dive' ? 0.5 : 0;
        for (let wi = 0; wi < wings.length; wi++) {
          const wing = wings[wi];
          const chain = wing.segs;
          if (!chain || !chain.length || !chain[0].active) continue;
          if (!wing.spring || wing.spring.length !== chain.length) {
            wing.spring = chain.map(() => ({ x: 0, v: 0, init: false }));
          }
          let targetAng = wing.base + wrot - sweep * wing.dir +
            wing.dir * Math.sin(this.enemyTime * wing.flapFreq + wing.phase) * wing.flapAmp;
          let px = e.x + wing.ox * wcos - wing.oy * wsin;
          let py = e.y + wing.ox * wsin + wing.oy * wcos;
          for (let si = 0; si < chain.length; si++) {
            const seg = chain[si];
            if (!seg.active) continue;
            const ang = this.springAngle(
              wing.spring[si],
              targetAng,
              dt,
              Math.max(70, 190 - si * 24),
              15
            );
            seg.setPosition(px, py);
            seg.setRotation(ang);
            const len = seg.displayWidth * 0.78;
            px += Math.cos(ang) * len;
            py += Math.sin(ang) * len;
            // Локтевой сустав каждого сегмента гнётся со сдвигом фазы
            targetAng += wing.dir * Math.sin(
              this.enemyTime * wing.waveFreq + wing.phase - (si + 1) * 0.9
            ) * wing.waveAmp;
          }
        }
      }

      // Жвалы боссов (цепочки): ритмично приоткрыты и распахиваются на атаке
      const bossJaws = e.getData('bossJaws');
      if (bossJaws && bossJaws.length) {
        const jrot = e.rotation || 0;
        const jcos = Math.cos(jrot);
        const jsin = Math.sin(jrot);
        const jfreq = e.getData('jawFreq') || 1.6;
        const attackOpen = e.getData('jawSnarl') || 0;
        const snarlNow = Math.max(0, attackOpen - dt * 1.2);
        e.setData('jawSnarl', snarlNow);
        const open = 0.16 + 0.16 * Math.abs(Math.sin(this.enemyTime * jfreq)) +
          attackOpen * 0.85;
        for (let ji = 0; ji < bossJaws.length; ji++) {
          const jaw = bossJaws[ji];
          const chain = jaw.segs;
          if (!chain || !chain.length || !chain[0].active) continue;
          if (!jaw.spring || jaw.spring.length !== chain.length) {
            jaw.spring = chain.map(() => ({ x: 0, v: 0, init: false }));
          }
          let targetAng = jaw.base + jrot + jaw.dir * open;
          let px = e.x + jaw.ox * jcos - jaw.oy * jsin;
          let py = e.y + jaw.ox * jsin + jaw.oy * jcos;
          for (let si = 0; si < chain.length; si++) {
            const seg = chain[si];
            if (!seg.active) continue;
            const ang = this.springAngle(
              jaw.spring[si],
              targetAng,
              dt,
              Math.max(90, 250 - si * 30),
              18
            );
            seg.setPosition(px, py);
            seg.setRotation(ang);
            const len = seg.displayWidth * 0.8;
            px += Math.cos(ang) * len;
            py += Math.sin(ang) * len;
            // Второй сегмент жвалы поджимается сильнее при раскрытии
            targetAng += jaw.dir * open * 0.55;
          }
        }
      }

      // Руки-клинки Гладилуса: живут на плечах, при атаке делают взмах
      const gArms = e.getData('gladiusArms');
      if (gArms && gArms.length) {
        const arot = e.rotation || 0;
        const acos = Math.cos(arot);
        const asin = Math.sin(arot);
        const swing = e.getData('attackAnim') || 0;
        for (let ai = 0; ai < gArms.length; ai++) {
          const arm = gArms[ai];
          const chain = arm.segs;
          if (!chain || !chain.length || !chain[0].active) continue;
          if (!arm.spring || arm.spring.length !== chain.length) {
            arm.spring = chain.map(() => ({ x: 0, v: 0, init: false }));
          }
          let targetAng = arm.base + arot +
            Math.sin(this.enemyTime * arm.freq + arm.phase) * arm.amp * (1 - 0.35 * swing) +
            arm.swingDir * swing * (arm.main ? 0.85 : 0.4);
          let px = e.x + arm.ox * acos - arm.oy * asin;
          let py = e.y + arm.ox * asin + arm.oy * acos;
          for (let si = 0; si < chain.length; si++) {
            const seg = chain[si];
            if (!seg.active) continue;
            const ang = this.springAngle(
              arm.spring[si],
              targetAng,
              dt,
              Math.max(60, (arm.main ? 150 : 130) - si * 14),
              14
            );
            seg.setPosition(px, py);
            seg.setRotation(ang);
            const len = seg.displayWidth * 0.82;
            px += Math.cos(ang) * len;
            py += Math.sin(ang) * len;
            // Сустав гнётся по своей волне; на взмахе рука выпрямляется
            targetAng += arm.swingDir * swing * 0.3 +
              Math.sin(this.enemyTime * arm.elbowFreq + arm.phase - si * 0.7) *
              arm.elbowAmp * (1 - 0.4 * swing);
          }
        }
      }

      // Враги ушли за левый край — убираем (кроме ската в нырке:
      // он уходит за край и возвращается справа)
      const bossCrossing = e.getData('miniBoss') && (
        ((e.getData('bossType') || 'polyp') === 'ray' && e.getData('rayState') === 'dive') ||
        ((e.getData('bossType') || 'polyp') === 'gladius' && e.getData('gladiusState') === 'rush')
      );
      if (e.x < -80 && !bossCrossing) {
        this.destroyEnemyVisuals(e);
        e.destroy();
        return;
      }

      // Стреляющие враги и боссы: телеграф, затем атака
      const isBossNow = !!e.getData('miniBoss');
      const bossTypeNow = isBossNow ? (e.getData('bossType') || 'polyp') : null;
      const rayDiving = bossTypeNow === 'ray' && e.getData('rayState') === 'dive';
      if (e.getData('canShoot') && e.x < GAME_WIDTH - 40 && !rayDiving &&
          bossTypeNow !== 'gladius') {
        const nextShot = e.getData('nextShot');
        const lead = isBossNow
          ? CFG.enemyTelegraph.bossLeadSec
          : CFG.enemyTelegraph.spitLeadSec;
        if (this.gameTime >= nextShot - lead && !e.getData('shotTel')) {
          e.setData('shotTel', true);
          const telColor = bossTypeNow === 'hive'
            ? 0xc9ff7a
            : bossTypeNow === 'ray'
              ? 0xffb000
              : 0x9bff4d;
          this.startTelegraph(e, telColor, lead);
        }
        if (this.gameTime >= nextShot) {
          this.enemyShoot(e);
          e.setData('shotTel', false);
          const rage = !!e.getData('rage');
          const cfg = isBossNow ? this.bossConfig(bossTypeNow) : null;
          const minMs = isBossNow
            ? (rage ? cfg.rageShotMinMs : cfg.shotMinMs)
            : this.diff.polypShotMinMs;
          const maxMs = isBossNow
            ? (rage ? cfg.rageShotMaxMs : cfg.shotMaxMs)
            : this.diff.polypShotMaxMs;
          e.setData('nextShot', this.gameTime + Phaser.Math.Between(
            Math.round(minMs),
            Math.round(maxMs)
          ) / 1000);
          if (isBossNow) {
            const idx = (e.getData('bossShotIndex') || 0) + 1;
            e.setData('bossShotIndex', idx);
            if (bossTypeNow === 'ray') {
              // В ярости каждая вторая атака — нырок через экран
              e.setData('nextShotKind',
                rage && idx % cfg.diveRageEvery === 0 ? 'dive' : 'burst');
            } else if (bossTypeNow === 'hive') {
              // Матка чередует кислотный дождь и выводок дронов
              e.setData('nextShotKind', idx % 2 === 1 ? 'spawn' : 'rain');
            } else {
              // Полип: в ярости каждая вторая атака — кольцо кислоты
              e.setData('nextShotKind', rage && idx % 2 === 1 ? 'ring' : 'fan');
            }
          }
        }
      }
    });

    // Бонусы: при замедлении плывут медленнее, за экраном убираем
    this.pickups.getChildren().slice().forEach((p) => {
      if (!p.active) return;
      p.setVelocityX(-this.worldSpeed * 0.55 * this.slowMul());
      if (p.x < -50) p.destroy();
    });
  }

  // Доворот самонаводящегося снаряда к ближайшему врагу
  steerHoming(bullet, dt) {
    let target = null;
    let best = Infinity;
    this.enemies.getChildren().forEach((e) => {
      if (!e.active) return;
      const d = Phaser.Math.Distance.Between(bullet.x, bullet.y, e.x, e.y);
      if (d < best) {
        best = d;
        target = e;
      }
    });
    if (!target) return;

    const desired = Math.atan2(target.y - bullet.y, target.x - bullet.x);
    const turn = CFG.weapon.homingTurn * dt;
    const next = Phaser.Math.Angle.RotateTo(bullet.rotation, desired, turn);
    const speed = bullet.getData('baseSpeed') || CFG.weapon.homingSpeed;
    bullet.setRotation(next);
    bullet.body.velocity.setToPolar(next, speed * this.slowMul());
  }

  // План выстрела врага: обычный полип — одна капля в игрока,
  // страж-полип — веер (3, в ярости 5) или кольцо из 8 капель,
  // скат — одна линия прицела (дальше очередь), матка — без линий (дождь).
  enemyShotAngles(enemy) {
    const dx = this.player.x - enemy.x;
    const dy = this.player.y - enemy.y;
    const baseAng = Math.atan2(dy, dx);
    if (!enemy.getData('miniBoss')) return { baseAng: baseAng, angles: [baseAng] };
    const bossType = enemy.getData('bossType') || 'polyp';
    if (bossType === 'ray') {
      return { baseAng: baseAng, angles: [baseAng] };
    }
    if (bossType === 'gladius') {
      const ph = enemy.getData('phaseIndex') || 0;
      const plan = enemy.getData('phasePlan') || ['blades'];
      const mod = enemy.getData('gladiusModule') || plan[ph % plan.length];
      if (mod === 'blades') return this.gladiusBladePlan(enemy);
      if (mod === 'spores') return this.gladiusSporePlan(enemy);
      if (mod === 'double') {
        return this.gladiusDoublePlan(
          enemy,
          CFG.superboss.leadSec + ph * 0.04,
          CFG.superboss.doubleCount + Math.floor(ph / 2)
        );
      }
      if (mod === 'ring') return this.gladiusRingPlan(enemy);
      return { baseAng: baseAng, angles: [] };
    }
    if (bossType === 'hive') {
      return { baseAng: baseAng, angles: [] };
    }
    const rage = !!enemy.getData('rage');
    if (enemy.getData('nextShotKind') === 'ring') {
      const n = CFG.miniBoss.acidRingCount || 8;
      const angles = [];
      for (let i = 0; i < n; i++) angles.push(baseAng + (Math.PI * 2 * i) / n);
      return { baseAng: baseAng, angles: angles };
    }
    const fan = rage ? CFG.miniBoss.acidFanRage : CFG.miniBoss.acidFan;
    return { baseAng: baseAng, angles: fan.map((o) => baseAng + o) };
  }

  // Угол прицела босса в игрока
  aimAngle(enemy) {
    return Math.atan2(this.player.y - enemy.y, this.player.x - enemy.x);
  }

  // Атака врага: обычные твари и полип-босс стреляют кислотой,
  // скат — очередью, матка — кислотным дождём или выводком дронов
  enemyShoot(enemy) {
    const bossType = enemy.getData('miniBoss')
      ? (enemy.getData('bossType') || 'polyp')
      : null;
    if (bossType === 'ray') {
      const kind = enemy.getData('nextShotKind');
      if (kind === 'dive' && (enemy.getData('rayState') || 'hover') === 'hover') {
        this.startRayDive(enemy);
      } else {
        this.startRayBurst(enemy);
      }
      return;
    }
    if (bossType === 'hive') {
      if (enemy.getData('nextShotKind') === 'spawn') this.spawnHiveMinions(enemy);
      else this.startAcidRain(enemy);
      return;
    }
    const plan = this.enemyShotAngles(enemy);
    this.fireEnemyAngles(enemy, plan.angles, plan.baseAng);
  }

  // Залп: выпускает капли кислоты по заданным углам из пасти/носа врага
  fireEnemyAngles(enemy, angles, baseAng) {
    // Скорость пули растёт с миром — иначе при стрельбе вправо
    // (по ходу мира) пуля может зависать на месте.
    // Множитель кислоты зависит от скрытой сложности.
    const speed = (350 + this.worldSpeed * 0.5) * this.diff.acidSpeedMul;
    const muzzle = enemy.getData('muzzle') || 20;
    const aim = baseAng !== undefined ? baseAng : (angles.length ? angles[0] : 0);

    // Телеграф отработал — убираем предупреждающие элементы
    this.clearTelegraph(enemy);

    angles.forEach((ang) => {
      const ux = Math.cos(ang);
      const uy = Math.sin(ang);
      const spawnX = enemy.x + ux * muzzle;
      const spawnY = enemy.y + uy * muzzle;
      const bullet = this.enemyBullets.get(spawnX, spawnY, 'ebullet');
      if (!bullet) return;
      bullet.setActive(true).setVisible(true).setDepth(15);
      bullet.body.reset(spawnX, spawnY);
      bullet.setSize(18, 10);
      // Наследуем скорость врага, чтобы пуля не зависала в воздухе
      // при стрельбе по ходу движения
      const vx = ux * speed + enemy.body.velocity.x;
      const vy = uy * speed + enemy.body.velocity.y;
      bullet.setVelocity(vx, vy);
      // Базовая скорость нужна для замедления времени
      bullet.setData('baseVx', vx);
      bullet.setData('baseVy', vy);
      // Поворот ракетки в направлении полёта
      bullet.setRotation(Math.atan2(bullet.body.velocity.y, bullet.body.velocity.x));
      // Яркое зелёное свечение вокруг кислоты — снаряд хорошо видно
      const glow = this.add
        .image(spawnX, spawnY, 'glow')
        .setDepth(14)
        .setTint(0x9bff4d)
        .setAlpha(0.7)
        .setScale(0.42)
        .setBlendMode(Phaser.BlendModes.ADD);
      bullet.setData('glow', glow);
    });

    Sfx.enemyShoot();

    // Короткая вспышка на дуле, чтобы выстрел был читаемым
    const flashX = enemy.x + Math.cos(aim) * muzzle;
    const flashY = enemy.y + Math.sin(aim) * muzzle;
    const flash = this.add
      .image(flashX, flashY, 'glow')
      .setDepth(16)
      .setScale(0.25)
      .setTint(CFG.colors.enemy)
      .setAlpha(0.7)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      scale: 0.55,
      duration: 150,
      onComplete: () => flash.destroy()
    });
  }

  // Очередь «Крейсера-ската»: первая капля сразу, остальные — по таймеру
  startRayBurst(enemy) {
    const cfg = CFG.bosses.ray;
    const rage = !!enemy.getData('rage');
    const count = rage ? cfg.rageBurst : cfg.burst;
    enemy.setData('burstLeft', Math.max(0, count - 1));
    enemy.setData('burstNextAt', this.gameTime + cfg.burstGapMs / 1000);
    enemy.setData('burstSpread', cfg.burstSpread);
    enemy.setData('jawSnarl', 0.5);
    const ang = this.aimAngle(enemy);
    this.fireEnemyAngles(enemy, [ang], ang);
  }

  // Нырок «Крейсера-ската» (ярость): разгон через экран на высоте игрока,
  // уходит за левый край и возвращается справа
  startRayDive(enemy) {
    this.clearTelegraph(enemy);
    enemy.setData('rayState', 'dive');
    enemy.setData('diveY', Phaser.Math.Clamp(this.player.y, 90, GAME_HEIGHT - 90));
    enemy.setData('burstLeft', 0);
    enemy.setData('jawSnarl', 0.6);
    enemy.setData('diveTrailAt', 0);
    this.cameras.main.shake(180, 0.008);
    this.showFloatingText(enemy.x, enemy.y - 64, 'НЫРОК', '#ffb04a');
    Sfx.telegraph();
  }

  // Общий переход босса в ярость при HP <= половины
  updateBossRage(e) {
    if (e.getData('rage')) return;
    if ((e.getData('bossType') || 'polyp') === 'gladius') return;
    const maxHp = e.getData('maxHp') || 1;
    const hp = e.getData('hp') || 0;
    if (hp <= 0 || hp > maxHp / 2) return;
    e.setData('rage', true);
    this.showFloatingText(e.x, e.y - 70, 'ЯРОСТЬ', '#ff3b30');
    this.cameras.main.shake(220, 0.01);
    Sfx.telegraph();
    const g0 = e.getData('glow');
    if (g0 && g0.active) g0.setTint(0xff5a3c);
    e.setData('jawSnarl', 0.6);
    this.refreshStatusTint(e);
  }

  // Движение «Крейсера-ската»: влёт справа, патрулирование с прицелом,
  // в ярости — нырок через экран с возвратом
  updateRayBoss(e, dt, phase, cfg) {
    const slow = this.slowMul();
    const state = e.getData('rayState') || 'enter';
    const holdX = GAME_WIDTH - cfg.holdXOffset;
    const rage = !!e.getData('rage');

    if (state === 'dive') {
      const diveY = e.getData('diveY') !== undefined ? e.getData('diveY') : this.player.y;
      const diveSpeed = cfg.diveSpeed * (rage ? 1.15 : 1) * slow;
      e.setVelocityX(-diveSpeed);
      e.setVelocityY(
        Phaser.Math.Clamp(
          (diveY + Math.sin(this.enemyTime * 4.5 + phase) * 18 - e.y) * 5.0,
          -240,
          240
        ) * slow
      );
      // Шлейф нырка
      if (this.lungeEmitter && this.time.now >= (e.getData('diveTrailAt') || 0)) {
        e.setData('diveTrailAt', this.time.now + 38);
        this.lungeEmitter.emitParticleAt(
          e.x + 26,
          e.y + Phaser.Math.Between(-12, 12),
          1
        );
      }
      // Ушёл за левый край — появляется снова справа
      if (e.x < -140) {
        e.body.reset(GAME_WIDTH + 150, Phaser.Math.Clamp(this.player.y, 100, GAME_HEIGHT - 100));
        e.setData('rayState', 'enter');
        e.setData('baseY', e.y);
        e.setData('diveTrailAt', 0);
        e.setData('nextShot', Math.max(e.getData('nextShot') || 0, this.gameTime + 1.0));
      }
      return;
    }

    const baseY = e.getData('baseY');
    const targetY = Phaser.Math.Clamp(this.player.y, 100, GAME_HEIGHT - 100);
    const trackK = Math.min(1, (rage ? 1.3 : 0.9) * dt);
    const nextBase = Phaser.Math.Linear(baseY, targetY, trackK);
    e.setData('baseY', nextBase);

    if (state === 'enter') {
      const wantY = nextBase + Math.sin(this.enemyTime * 1.3 + phase) * 24;
      e.setVelocityX(Phaser.Math.Clamp((holdX - e.x) * 1.7, -280, 40) * slow);
      e.setVelocityY(Phaser.Math.Clamp((wantY - e.y) * 3.0, -220, 220) * slow);
      if (e.x <= holdX + 10) e.setData('rayState', 'hover');
      return;
    }

    // Патрулирование: плавные восьмёрки и прицел по игроку
    const patrol = holdX +
      Math.sin(this.enemyTime * (rage ? 1.6 : 1.05) + phase) * cfg.patrolAmp;
    const wantY = nextBase + Math.sin(this.enemyTime * 1.8 + phase) * 22;
    e.setVelocityX(Phaser.Math.Clamp((patrol - e.x) * 3.2, -330, 330) * slow);
    e.setVelocityY(Phaser.Math.Clamp((wantY - e.y) * 3.0, -230, 230) * slow);
  }

  // Движение «Матки улья»: медленно ведёт игрока и делает выпад на атаке
  updateHiveBoss(e, dt, phase, cfg) {
    const slow = this.slowMul();
    const rage = !!e.getData('rage');
    const holdX = GAME_WIDTH - cfg.holdXOffset;
    // Затухающий выпад вперёд после атаки
    const surge = Math.max(0, (e.getData('hiveSurge') || 0) - dt * 1.3);
    e.setData('hiveSurge', surge);
    const baseY = e.getData('baseY');
    const targetY = Phaser.Math.Clamp(this.player.y, 130, GAME_HEIGHT - 130);
    const trackK = Math.min(1, (rage ? 0.8 : 0.55) * dt);
    const nextBase = Phaser.Math.Linear(baseY, targetY, trackK);
    e.setData('baseY', nextBase);
    const wantX = holdX - surge * 80;
    const wantY = nextBase + Math.sin(this.enemyTime * 0.9 + phase) * 12;
    e.setVelocityX(Phaser.Math.Clamp((wantX - e.x) * 2.2, -170, 170) * slow);
    e.setVelocityY(Phaser.Math.Clamp((wantY - e.y) * 2.4, -150, 150) * slow);
  }

  // Кислотный дождь матки: метки на земле, затем капли падают сверху
  startAcidRain(enemy) {
    const cfg = CFG.bosses.hive;
    const rage = !!enemy.getData('rage');
    const count = rage ? cfg.rageRainCount : cfg.rainCount;
    enemy.setData('hiveSurge', 1);
    enemy.setData('jawSnarl', 0.7);
    this.clearTelegraph(enemy);
    Sfx.enemyShoot();
    for (let i = 0; i < count; i++) {
      let x;
      if (i === 0) {
        // Первая капля прицельно рядом с игроком
        x = this.player.x + Phaser.Math.Between(-26, 26);
      } else {
        x = this.player.x + Phaser.Math.Between(-cfg.rainSpread, cfg.rainSpread);
      }
      x = Phaser.Math.Clamp(x, 36, GAME_WIDTH - 36);
      const delayMs = cfg.rainFallMs + i * 65;
      this.spawnAcidDropWarning(x, delayMs, cfg.rainSpeed);
    }
  }

  // Метка падения капли (вертикальный луч + пульсирующий круг),
  // через delayMs на этом месте падает капля кислоты
  spawnAcidDropWarning(x, delayMs, fallSpeed) {
    const beam = this.add
      .rectangle(x, GAME_HEIGHT / 2, 10, GAME_HEIGHT, 0xc9ff7a, 0.07)
      .setDepth(16);
    const line = this.add
      .rectangle(x, GAME_HEIGHT / 2, 2, GAME_HEIGHT, 0x9bff4d, 0.3)
      .setDepth(16);
    const mark = this.add
      .circle(x, GAME_HEIGHT - 18, 12, 0x9bff4d, 0.16)
      .setStrokeStyle(2, 0x9bff4d, 0.85)
      .setDepth(16);
    this.tweens.add({
      targets: mark,
      scale: { from: 0.7, to: 1.25 },
      alpha: { from: 0.9, to: 0.35 },
      duration: 260,
      yoyo: true,
      repeat: -1
    });
    this.time.delayedCall(delayMs, () => {
      if (beam.active) beam.destroy();
      if (line.active) line.destroy();
      if (mark.active) {
        this.tweens.killTweensOf(mark);
        mark.destroy();
      }
      if (this.isOver) return;
      this.spawnAcidDrop(x, fallSpeed);
    });
  }

  // Падающая сверху капля кислоты (использует ту же группу, что и плевки)
  spawnAcidDrop(x, speed) {
    const bullet = this.enemyBullets.get(x, -20, 'ebullet');
    if (!bullet) return;
    bullet.setActive(true).setVisible(true).setDepth(15);
    bullet.body.reset(x, -20);
    bullet.setSize(18, 10);
    bullet.setRotation(Math.PI / 2);
    bullet.setVelocity(0, speed);
    bullet.setData('baseVx', 0);
    bullet.setData('baseVy', speed);
    const glow = this.add
      .image(x, -20, 'glow')
      .setDepth(14)
      .setTint(0x9bff4d)
      .setAlpha(0.7)
      .setScale(0.42)
      .setBlendMode(Phaser.BlendModes.ADD);
    bullet.setData('glow', glow);
  }

  // Выводок матки: мелкие дроны вылетают из-под брюха (до предела живых)
  spawnHiveMinions(enemy) {
    const cfg = CFG.bosses.hive;
    const rage = !!enemy.getData('rage');
    let count = rage ? cfg.rageSpawnDrones : cfg.spawnDrones;
    const alive = this.enemies.getChildren().filter(
      (e) => e.active && e.getData('minion')
    ).length;
    count = Math.min(count, Math.max(0, cfg.maxMinions - alive));
    enemy.setData('hiveSurge', 1);
    enemy.setData('jawSnarl', 0.7);
    this.clearTelegraph(enemy);
    Sfx.screech();
    for (let i = 0; i < count; i++) {
      const m = this.spawnEnemy({
        x: enemy.x - 34,
        y: Phaser.Math.Clamp(
          enemy.y + Phaser.Math.Between(-70, 70),
          50,
          GAME_HEIGHT - 50
        ),
        behavior: 'dive',
        minion: true
      });
      if (m) {
        m.setData('minion', true);
        m.setData('points', 0);
      }
    }
  }

  // Телеграф атаки: яркая вспышка + пульсирующее кольцо + линии прицела.
  // Линии показывают, куда именно полетит кислота (веер/кольцо у стража).
  startTelegraph(enemy, color, durationSec) {
    if (!enemy || !enemy.active) return;
    this.clearTelegraph(enemy);

    const durMs = Math.max(80, (durationSec || 0.4) * 1000);
    const isMini = !!enemy.getData('miniBoss');
    const sizeNorm = enemy.getData('sizeFactor') || 1;
    const ringR = Math.max(34, 40 * sizeNorm);
    const col = color || 0xffb000;

    const glow = this.add
      .image(enemy.x, enemy.y, 'glow')
      .setDepth(19)
      .setTint(col)
      .setAlpha(0)
      .setScale(0.4)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: glow,
      alpha: 0.95,
      scale: 1.15,
      duration: durMs,
      ease: 'Quad.easeIn'
    });

    // Пульсирующее кольцо-обводка: видно даже краем глаза
    const ring = this.add
      .circle(enemy.x, enemy.y, ringR, col, 0.08)
      .setStrokeStyle(3, col, 0.9)
      .setDepth(19)
      .setAlpha(0)
      .setScale(0.55);
    this.tweens.add({
      targets: ring,
      alpha: 0.95,
      scale: 1.25,
      duration: durMs,
      ease: 'Sine.easeIn'
    });

    // Линии прицела (для стреляющих врагов)
    let lines = null;
    if (enemy.getData('canShoot')) {
      lines = this.add.graphics().setDepth(18);
      enemy.setData('telLine', lines);
      enemy.setData('telLineColor', col);
    }

    const onDone = () => {
      if (glow.active) glow.destroy();
      if (ring.active) ring.destroy();
      if (enemy && enemy.active && enemy.getData('telGlow') === glow) {
        this.clearTelegraph(enemy);
      }
    };
    this.time.delayedCall(durMs, onDone);
    // Таймер на случай, если врага убьют раньше (destroyEnemyVisuals всё уберёт)
    enemy.setData('telGlow', glow);
    enemy.setData('telRing', ring);
    if (lines) enemy.setData('telLine', lines);
    Sfx.telegraph();
    if (isMini) Sfx.screech();
  }

  // Телеграф рывка бегуна: без круга — вспышка и полосы-шлейф позади,
  // показывающие, что тварь сейчас рванёт вперёд
  startLungeTelegraph(enemy, durationSec) {
    if (!enemy || !enemy.active) return;
    this.clearTelegraph(enemy);
    const durMs = Math.max(80, (durationSec || 0.35) * 1000);
    const col = 0xffb000;

    const glow = this.add
      .image(enemy.x, enemy.y, 'glow')
      .setDepth(19)
      .setTint(col)
      .setAlpha(0)
      .setScale(0.35)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: glow,
      alpha: 0.9,
      scale: 1.0,
      duration: durMs,
      ease: 'Quad.easeIn'
    });

    const streaks = [];
    for (let i = 0; i < 3; i++) {
      const st = this.add
        .image(enemy.x + 20 + i * 12, enemy.y + (i - 1) * 9, 'streak')
        .setDepth(18.5)
        .setTint(i === 1 ? 0xffe0a0 : col)
        .setAlpha(0)
        .setScale(0.55 + i * 0.12, 0.85)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({
        targets: st,
        alpha: 0.85 - i * 0.16,
        scaleX: 1.15 + i * 0.15,
        duration: durMs,
        ease: 'Quad.easeIn'
      });
      streaks.push(st);
    }
    enemy.setData('telGlow', glow);
    enemy.setData('telStreaks', streaks);
    this.time.delayedCall(durMs, () => {
      if (enemy && enemy.active && enemy.getData('telGlow') === glow) {
        this.clearTelegraph(enemy);
      }
    });
    Sfx.telegraph();
  }

  // Рисует линии прицела телеграфа по актуальному плану выстрела
  drawTelegraphLines(enemy, g) {
    const plan = this.enemyShotAngles(enemy);
    const muzzle = enemy.getData('muzzle') || 20;
    const length = enemy.getData('miniBoss') ? 520 : 340;
    const col = enemy.getData('telLineColor') || 0x9bff4d;
    const pulse = 0.45 + 0.35 * Math.sin(this.gameTime * 22);
    g.clear();
    g.lineStyle(2, col, pulse);
    plan.angles.forEach((ang) => {
      const ux = Math.cos(ang);
      const uy = Math.sin(ang);
      const sx = enemy.x + ux * muzzle;
      const sy = enemy.y + uy * muzzle;
      g.lineBetween(sx, sy, sx + ux * length, sy + uy * length);
    });
  }

  // Убирает все элементы телеграфа с врага
  clearTelegraph(enemy) {
    if (!enemy) return;
    const glow = enemy.getData('telGlow');
    if (glow) {
      this.tweens.killTweensOf(glow);
      if (glow.active) glow.destroy();
      enemy.setData('telGlow', null);
    }
    const ring = enemy.getData('telRing');
    if (ring) {
      this.tweens.killTweensOf(ring);
      if (ring.active) ring.destroy();
      enemy.setData('telRing', null);
    }
    const lines = enemy.getData('telLine');
    if (lines) {
      if (lines.active) lines.destroy();
      enemy.setData('telLine', null);
    }
    const streaks = enemy.getData('telStreaks');
    if (streaks) {
      streaks.forEach((st) => {
        if (st) {
          this.tweens.killTweensOf(st);
          if (st.active) st.destroy();
        }
      });
      enemy.setData('telStreaks', null);
    }
  }

  // Убирает «навесные» элементы врага: щупальца, челюсть, хвост, лапы, свечение
  destroyEnemyVisuals(enemy) {
    if (!enemy) return;
    const shieldSprite = enemy.getData('shieldSprite');
    if (shieldSprite) {
      this.tweens.killTweensOf(shieldSprite);
      if (shieldSprite.active) shieldSprite.destroy();
      enemy.setData('shieldSprite', null);
    }
    const glow = enemy.getData('glow');
    if (glow) {
      if (glow.active) glow.destroy();
      enemy.setData('glow', null);
    }
    this.clearTelegraph(enemy);
    const bossBar = enemy.getData('bossBar');
    if (bossBar) {
      if (bossBar.active) bossBar.destroy();
      enemy.setData('bossBar', null);
    }
    const segs = enemy.getData('tailSegs');
    if (segs) {
      segs.forEach((seg) => {
        if (seg && seg.active) seg.destroy();
      });
      enemy.setData('tailSegs', null);
    }
    const limbs = enemy.getData('limbs');
    if (limbs) {
      limbs.forEach((limb) => {
        const chain = limb && limb.segs ? limb.segs : [limb];
        chain.forEach((seg) => {
          if (seg && seg.active) seg.destroy();
        });
      });
      enemy.setData('limbs', null);
    }
    const jaws = enemy.getData('jaw');
    if (jaws) {
      if (jaws.active) jaws.destroy();
      enemy.setData('jaw', null);
    }
    // Щупальца сидячих тварей и яйцеклады матки
    const tents = enemy.getData('tents');
    if (tents) {
      tents.forEach((tn) => {
        (tn.segs || []).forEach((seg) => {
          if (seg && seg.active) seg.destroy();
        });
      });
      enemy.setData('tents', null);
    }
    // Крылья ската
    const wings = enemy.getData('wings');
    if (wings) {
      wings.forEach((wing) => {
        (wing.segs || []).forEach((seg) => {
          if (seg && seg.active) seg.destroy();
        });
      });
      enemy.setData('wings', null);
    }
    // Жвалы боссов (цепочки)
    const bossJaws = enemy.getData('bossJaws');
    if (bossJaws) {
      bossJaws.forEach((jaw) => {
        (jaw.segs || []).forEach((seg) => {
          if (seg && seg.active) seg.destroy();
        });
      });
      enemy.setData('bossJaws', null);
    }
    // Руки-клинки Гладилуса
    const gArms = enemy.getData('gladiusArms');
    if (gArms) {
      gArms.forEach((arm) => {
        (arm.segs || []).forEach((seg) => {
          if (seg && seg.active) seg.destroy();
        });
      });
      enemy.setData('gladiusArms', null);
    }
    // Купол-контрстойка Гладилуса
    const gShield = enemy.getData('gladiusShield');
    if (gShield) {
      if (gShield.active) gShield.destroy();
      enemy.setData('gladiusShield', null);
    }
    // Эмиссивные слои и частицы босса
    const fx = enemy.getData('bossFx');
    if (fx) {
      (fx.glows || []).forEach((g) => {
        if (g.img && g.img.active) g.img.destroy();
      });
      if (fx.emitter) fx.emitter.destroy();
      enemy.setData('bossFx', null);
    }
  }

  // Таймеры бонусов
  updateTimers(delta) {
    // Бонусы (кроме самого замедления) идут по игровому времени
    const slow = this.slowMul();
    if (this.shield > 0) this.shield -= delta * slow;
    if (this.rapid > 0) this.rapid -= delta * slow;
    if (this.slowMo > 0) {
      this.slowMo = Math.max(0, this.slowMo - delta);
      if (this.slowMo === 0) Sfx.slowMoEnd();
    }
    if (this.weapon !== 'default' && this.gameTime > this.weaponUntil) {
      this.weapon = 'default';
      this.hideLaserBeam();
    }

    // Мигание, когда бонус заканчивается
    if (this.rapid > 0) {
      const blink = this.rapid < 1500 ? Math.sin(this.time.now / 70) > 0 : true;
      this.player.setTint(blink ? 0xffe066 : 0xffffff);
    } else {
      this.player.clearTint();
    }

    if (this.shield > 0) {
      this.shieldRing.setAlpha(0.5 + Math.sin(this.time.now / 160) * 0.3);
    }
  }

  // --- Обработчики столкновений ---
  onBulletHitEnemy(bullet, enemy) {
    if (!bullet.active || !enemy.active) return;

    const kind = bullet.getData('kind') || 'default';
    const damage = bullet.getData('damage') || 1;
    const hitX = bullet.x;
    const hitY = bullet.y;

    this.deactivate(bullet);
    // Если у врага есть щит, звук попадания сыграет damageEnemy (щит/слом)
    if ((enemy.getData('shieldHp') || 0) <= 0) Sfx.hit();

    if (kind === 'orb') this.explodeOrb(hitX, hitY, enemy);
    this.damageEnemy(enemy, damage, kind === 'orb' ? 'orb' : 'bullet');
  }

  // Вспышка щита при попадании без слома
  flashShield(enemy) {
    if (!enemy || !enemy.active) return;
    const shield = enemy.getData('shieldSprite');
    if (shield && shield.active) {
      shield.setTintFill(0xd9f6ff);
      this.time.delayedCall(90, () => {
        if (shield.active) shield.clearTint();
      });
    }
    if (this.trailEmitters && this.trailEmitters.homing) {
      this.trailEmitters.homing.emitParticleAt(enemy.x, enemy.y, 3);
    }
    Sfx.shieldHit();
  }

  // Слом щита: вспышка, разряд, осколки; враг остаётся без защиты
  breakShield(enemy) {
    if (!enemy || !enemy.active) return;
    const shield = enemy.getData('shieldSprite');
    enemy.setData('shieldSprite', null);
    enemy.setData('shieldHp', 0);
    if (shield && shield.active) {
      this.tweens.killTweensOf(shield);
      shield.clearTint();
      this.tweens.add({
        targets: shield,
        scaleX: shield.scaleX * 1.45,
        scaleY: shield.scaleY * 1.45,
        alpha: 0,
        duration: 220,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (shield.active) shield.destroy();
        }
      });
    }
    if (this.trailEmitters && this.trailEmitters.homing) {
      this.trailEmitters.homing.emitParticleAt(enemy.x, enemy.y, 10);
    }
    Sfx.shieldBreak();
  }

  // Вспышка от попадания + оттенок по статусам (поджог/замедление)
  damageEnemy(enemy, damage, kind) {
    if (!enemy || !enemy.active) return;
    let dmg = Math.max(0, Number(damage) || 0);
    if (dmg <= 0) return;

    // Неуязвимость на смене фазы супербосса
    const invulnUntil = enemy.getData('invulnUntil') || 0;
    if (invulnUntil && this.time.now < invulnUntil) return;

    // Контр-стойки Гладилуса против оружия игрока (этап 2)
    if ((enemy.getData('bossType') || '') === 'gladius') {
      const dKind = kind || 'bullet';
      if (dKind === 'orb' && this.gameTime < (enemy.getData('orbShieldUntil') || 0)) {
        // «Панцирь от плазмы»: урон плазмы уменьшается на 2
        dmg = Math.max(0, dmg - 2);
        if (dmg <= 0) {
          this.showGladiusBlock(enemy, 0xffb04a);
          return;
        }
      } else if (dKind === 'bullet' && this.gameTime < (enemy.getData('evadeUntil') || 0)) {
        // «Марево»: каждый второй снаряд проходит мимо
        const n = (enemy.getData('evadeCount') || 0) + 1;
        enemy.setData('evadeCount', n);
        if (n % 2 === 1) {
          this.showGladiusBlock(enemy, 0x7fd0ff);
          return;
        }
      }
    }

    // Энергощит щитоносца: сначала поглощает урон, излишек идёт в корпус
    const shieldHp = enemy.getData('shieldHp') || 0;
    if (shieldHp > 0) {
      const absorbed = Math.min(shieldHp, dmg);
      const left = shieldHp - absorbed;
      enemy.setData('shieldHp', left);
      dmg -= absorbed;
      if (left <= 0) this.breakShield(enemy);
      else this.flashShield(enemy);
      if (dmg <= 0) return;
    }

    const hp = (enemy.getData('hp') || 1) - dmg;
    enemy.setData('hp', hp);

    enemy.setData('flashUntil', this.time.now + 60);
    enemy.setTintFill(0xd9ffc0);
    this.time.delayedCall(60, () => {
      if (!enemy.active) return;
      enemy.setData('flashUntil', 0);
      enemy.clearTint();
      enemy.setData('statusTint', null);
      this.refreshStatusTint(enemy);
    });

    // Живой воин распахивает пасть и вздрагивает от попадания
    if (hp > 0) {
      enemy.setData('jawSnarl', 0.4);
      this.joltEnemy(enemy);
    }

    if (hp <= 0) this.killEnemy(enemy);
  }

  // Оттенок врага по эффектам плазмы: поджог — оранжевый, замедление — голубой.
  // Красит только при изменении цвета, чтобы не трогать текстуру каждый кадр.
  refreshStatusTint(enemy) {
    if (!enemy || !enemy.active) return;
    const now = this.time.now;
    // Пока идёт белая вспышка попадания — статусный оттенок не ставим
    if (now < (enemy.getData('flashUntil') || 0)) return;

    const laserBurn = (enemy.getData('laserBurnUntil') || 0) > now;
    const burning = (enemy.getData('burnTicks') || 0) > 0;
    const slowed = (enemy.getData('slowUntil') || 0) > now;
    let color = null;
    if (laserBurn) color = 0xffb04a;
    else if (burning && slowed) color = 0xffb36b;
    else if (burning) color = 0xff9a4d;
    else if (slowed) color = 0x7fd0ff;
    else if (enemy.getData('miniBoss') && enemy.getData('rage')) color = 0xff8a6a;

    const prev = enemy.getData('statusTint');
    const prevColor = prev === undefined ? null : prev;
    if (color === prevColor) return;
    if (color === null) {
      enemy.clearTint();
    } else {
      enemy.clearTint();
      enemy.setTint(color);
    }
    enemy.setData('statusTint', color);
  }

  // Эффекты плазмы по врагу в радиусе взрыва: поджог и замедление
  applyOrbStatus(enemy) {
    if (!enemy || !enemy.active) return;
    const cfg = CFG.weapon;
    const now = this.time.now;
    const ticks = Math.max(1, Math.round(cfg.orbBurnMs / cfg.orbBurnTickMs));
    const nextAt = enemy.getData('burnNextAt') || 0;
    enemy.setData('burnTicks', ticks);
    enemy.setData('burnNextAt', nextAt > now ? Math.min(nextAt, now + cfg.orbBurnTickMs) : now + cfg.orbBurnTickMs);
    enemy.setData('slowUntil', Math.max(enemy.getData('slowUntil') || 0, now + cfg.orbSlowMs));
    this.refreshStatusTint(enemy);
  }

  // Взрыв плазменного шара: урон и эффекты (поджог, замедление) всем рядом
  // и яркий эффект — вспышка, шар, две ударные волны, веер искр и угли
  explodeOrb(x, y, except) {
    const radius = CFG.weapon.orbSplashRadius;
    this.enemies.getChildren().slice().forEach((e) => {
      if (!e.active) return;
      if (Phaser.Math.Distance.Between(x, y, e.x, e.y) > radius) return;
      // Поджог и замедление получают все в радиусе, включая цель прямого попадания
      this.applyOrbStatus(e);
      if (e !== except) this.damageEnemy(e, CFG.weapon.orbSplashDamage, 'orb');
    });

    Sfx.plasmaBurst();

    // 1. Яркое ядро вспышки
    const core = this.add
      .image(x, y, 'glow')
      .setDepth(24)
      .setTint(0xfff1c8)
      .setAlpha(0.95)
      .setScale(0.7)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: core,
      scale: 2.6,
      alpha: 0,
      duration: 270,
      ease: 'Quad.easeOut',
      onComplete: () => core.destroy()
    });

    // 2. Белый раскалённый шар в центре
    const ball = this.add.circle(x, y, 18, 0xfff3d0, 0.95).setDepth(23).setScale(0.4);
    this.tweens.add({
      targets: ball,
      scale: 2.3,
      alpha: 0,
      duration: 220,
      ease: 'Quad.easeOut',
      onComplete: () => ball.destroy()
    });

    // 3. Внешняя оранжевая ударная волна и внутренняя белая
    const ring1 = this.add
      .circle(x, y, radius * 0.5, 0x000000, 0)
      .setStrokeStyle(4, CFG.colors.orbAmmo, 0.9)
      .setDepth(22)
      .setScale(0.3);
    this.tweens.add({
      targets: ring1,
      scale: 2.0,
      alpha: 0,
      duration: 340,
      ease: 'Cubic.easeOut',
      onComplete: () => ring1.destroy()
    });
    const ring2 = this.add
      .circle(x, y, radius * 0.5, 0x000000, 0)
      .setStrokeStyle(2.5, 0xfff1c8, 0.95)
      .setDepth(22)
      .setScale(0.2);
    this.tweens.add({
      targets: ring2,
      scale: 1.55,
      alpha: 0,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => ring2.destroy()
    });

    // 4. Быстрый веер искр
    const burst = this.add
      .particles(x, y, 'spark', {
        speed: { min: 80, max: 330 },
        angle: { min: 0, max: 360 },
        scale: { start: 1.25, end: 0 },
        lifespan: { min: 260, max: 540 },
        alpha: { start: 0.95, end: 0 },
        tint: [0xfff1c8, 0xffb066, CFG.colors.orbAmmo, 0xff4d2e],
        blendMode: 'ADD',
        emitting: false
      })
      .setDepth(24);
    burst.explode(28);
    this.time.delayedCall(800, () => burst.destroy());

    // 5. Медленные плазменные угли (догорают, оставляя шлейф)
    const embers = this.add
      .particles(x, y, 'spark', {
        speed: { min: 10, max: 70 },
        angle: { min: 0, max: 360 },
        scale: { start: 1.45, end: 0.2 },
        lifespan: { min: 420, max: 780 },
        alpha: { start: 0.55, end: 0 },
        tint: [0xff4d2e, CFG.colors.orbAmmo, 0x8a3218],
        blendMode: 'ADD',
        emitting: false
      })
      .setDepth(21);
    embers.explode(14);
    this.time.delayedCall(950, () => embers.destroy());

    // 6. Короткая тёплая вспышка экрана и тряска
    this.cameras.main.flash(90, 255, 160, 90);
    this.cameras.main.shake(90, 0.006);
  }

  // Множитель очков за серию убийств без потери корпуса
  comboMul(streak) {
    const c = CFG.combo;
    if (!streak || streak <= 0) return 1;
    const steps = Math.floor((streak - 1) / c.killsPerStep);
    return 1 + Math.min(c.maxMul - 1, steps * c.step);
  }

  // Заряд ремонта: копится убийствами («шёлковый ремонт» — агрессия лечит)
  addRepairCharge(amount) {
    const need = CFG.repair.killsToCharge;
    if (this.repairCharge >= need) return; // заряд уже готов и ждёт урона
    this.repairCharge = Math.min(need, this.repairCharge + (amount || 1));
    this.tryAutoRepair();
  }

  // Тратит полный заряд ремонта, если корпус повреждён
  tryAutoRepair() {
    const need = CFG.repair.killsToCharge;
    if (this.repairCharge < need || this.hp <= 0 || this.hp >= CFG.player.maxHp) return;
    const before = this.hp;
    this.hp = Math.min(CFG.player.maxHp, this.hp + CFG.repair.amount);
    const healed = this.hp - before;
    this.repairCharge = 0;
    if (healed > 0) {
      this.hpHealFrom = before;
      this.hpHealTo = this.hp;
      this.hpHealStart = this.time.now;
      this.hpGhostStart = 0; // ремонт перекрывает хвост урона
      this.showFloatingText(this.player.x, this.player.y - 30, 'РЕМОНТ +' + healed, '#9bff4d');
    }
    this.updateHud();
  }

  killEnemy(enemy, byPlayer) {
    const type = enemy.getData('type');
    const isMini = !!enemy.getData('miniBoss');
    const bossType = enemy.getData('bossType') || 'polyp';
    const customPoints = enemy.getData('points') || 0;
    const basePoints = customPoints > 0 ? customPoints : (type === 'polyp' ? CFG.score.polyp : CFG.score.drone);
    // Серия убийств без урона повышает множитель; таран серию не копит
    const clean = byPlayer !== false;
    if (clean) this.comboKills += 1;
    const mul = this.comboMul(this.comboKills);
    const points = Math.round(basePoints * mul);
    this.score += points;
    this.kills += 1;
    if (mul > 1 && clean) {
      this.showFloatingText(enemy.x, enemy.y - 16, '+' + points, '#ffd27a');
    }
    if (clean) {
      this.addRepairCharge(type === 'polyp' ? CFG.repair.polypCharge : 1);
    }
    // С босса — ремонт и случайное оружие; с Гладилуса — два бонуса
    if (isMini) {
      const isSuper = bossType === 'gladius';
      this.spawnPickupItem('repair', enemy.x, enemy.y);
      const dropCount = isSuper ? 2 : 1;
      for (let i = 0; i < dropCount; i++) {
        const bonus = Phaser.Math.RND.pick(['spread', 'homing', 'orb', 'laser', 'slow']);
        this.spawnPickupItem(bonus, enemy.x - 20 - i * 34, enemy.y + 26 + i * 24);
      }
      // Эффектная гибель: несколько взрывов, тряска и вспышка
      this.cameras.main.shake(isSuper ? 460 : 340, isSuper ? 0.022 : 0.016);
      this.cameras.main.flash(220, 255, 170, 90);
      this.flashAlert();
      const bx = enemy.x;
      const by = enemy.y;
      const booms = isSuper ? 9 : 5;
      for (let i = 0; i < booms; i++) {
        const ox = Phaser.Math.Between(-90, 90);
        const oy = Phaser.Math.Between(-80, 80);
        this.time.delayedCall(i * 95, () => {
          this.spawnExplosion(
            bx + ox,
            by + oy,
            i % 2 ? 0xffb000 : isSuper ? 0xffd27a : 0x9bff4d,
            isSuper ? 18 : 16
          );
        });
      }
      if (this.bossRef === enemy) this.bossRef = null;
      // Кислотные шарики босса при его гибели тоже лопаются
      this.enemies.getChildren().slice().forEach((o) => {
        if (o.active && o.getData('type') === 'acid-orb') {
          this.spawnAcidSplash(o.x, o.y, 8);
          this.destroyEnemyVisuals(o);
          o.destroy();
        }
      });
    }

    const deathCol = type === 'polyp'
      ? (bossType === 'ray'
        ? 0xffb04a
        : bossType === 'hive'
          ? 0xc9ff7a
          : bossType === 'gladius'
            ? 0xffd27a
            : 0x8aff3a)
      : 0x9bff4d;
    if (type === 'acid-orb') {
      // Шарик лопается компактно, без брызг на весь визор
      this.spawnExplosion(enemy.x, enemy.y, 0x9bff4d, 8);
      this.spawnAcidSplash(enemy.x, enemy.y, 10);
      Sfx.hit();
      this.destroyEnemyVisuals(enemy);
      enemy.destroy();
      return;
    }
    this.spawnExplosion(enemy.x, enemy.y, deathCol, type === 'polyp' ? 18 : 10);
    this.spawnAcidSplash(enemy.x, enemy.y, type === 'polyp' ? 22 : 12);
    this.spawnScreenSplatter(enemy.x, enemy.y, type === 'polyp' ? 3 : 1);
    if (type === 'polyp') {
      // Крупная тварь забрызгивает весь визор и встряхивает камеру
      this.cameras.main.shake(140, 0.007);
      this.flashAcid();
    }
    Sfx.explode();

    // Сначала убираем навесные спрайты (щупальца, челюсть, свечение)
    this.destroyEnemyVisuals(enemy);
    enemy.destroy();
  }

  spawnExplosion(x, y, color, count) {
    // Частицы-искры
    const emitter = this.add.particles(x, y, 'spark', {
      speed: { min: 60, max: 280 },
      angle: { min: 0, max: 360 },
      scale: { start: 1.1, end: 0 },
      lifespan: { min: 260, max: 520 },
      quantity: count || 12,
      tint: [color, 0xffffff, 0xc9ff8a],
      blendMode: 'ADD',
      emitting: false
    });
    emitter.setDepth(22);
    emitter.explode(count || 12);
    this.time.delayedCall(700, () => emitter.destroy());

    // Расширяющийся круг (масштаб, а не radius: геометрия Arc так обновляется корректно)
    const ring = this.add.circle(x, y, 22, color, 0.5).setDepth(22).setScale(0.3);
    this.tweens.add({
      targets: ring,
      scale: 2.1,
      alpha: 0,
      duration: 300,
      onComplete: () => ring.destroy()
    });
  }

  // Кислотные брызги: капли с гравитацией и пятно на месте смерти
  spawnAcidSplash(x, y, count) {
    const emitter = this.add.particles(x, y, 'acid', {
      speed: { min: 50, max: 220 },
      angle: { min: 20, max: 160 }, // летят вниз и в стороны
      gravityY: 320,
      scale: { start: 1.2, end: 0.2 },
      lifespan: { min: 380, max: 820 },
      quantity: count || 10,
      emitting: false
    });
    emitter.setDepth(21);
    emitter.explode(count || 10);
    this.time.delayedCall(1000, () => emitter.destroy());

    // Кислотное пятно, которое медленно растворяется
    const puddle = this.add.image(x, y + 6, 'acid').setDepth(5).setScale(2.4).setAlpha(0.45);
    this.tweens.add({
      targets: puddle,
      alpha: 0,
      scale: 3.6,
      duration: 1400,
      onComplete: () => puddle.destroy()
    });
  }

  // Брызги кислоты на визоре в точке смерти врага
  spawnScreenSplatter(x, y, count) {
    for (let i = 0; i < count; i++) {
      const img = this.add
        .image(x + Phaser.Math.Between(-16, 16), y + Phaser.Math.Between(-16, 16), 'acid-splat')
        .setScrollFactor(0)
        .setDepth(70)
        .setScale(Phaser.Math.FloatBetween(0.22, 0.55) / this.texScale)
        .setAlpha(Phaser.Math.FloatBetween(0.35, 0.65))
        .setRotation(Phaser.Math.FloatBetween(-0.7, 0.7))
        .setTint(Phaser.Math.RND.pick([0xffffff, 0xd9ffc0, 0xb4ff7a]));

      // Брызги медленно стекают вниз и растворяются
      this.tweens.add({
        targets: img,
        alpha: 0,
        y: img.y + Phaser.Math.Between(8, 26),
        duration: Phaser.Math.Between(480, 850),
        delay: Phaser.Math.Between(0, 90),
        ease: 'Quad.easeIn',
        onComplete: () => img.destroy()
      });
    }
  }

  // Кислотная вспышка по краям визора
  flashAcid() {
    if (!this.screenFx || !this.screenFx.acid) return;
    const a = this.screenFx.acid;
    a.setAlpha(0.5);
    this.tweens.add({ targets: a, alpha: 0, duration: 420, ease: 'Quad.easeOut' });
  }

  onPlayerHitEnemy(player, enemy) {
    if (this.isOver || !enemy.active || this.isInvulnerable()) return;
    // Таран: враг погибает, игрок теряет часть корпуса (урон зависит от врага)
    const ramDamage = enemy.getData('ramDamage') || CFG.player.hitDamage.drone;
    this.killEnemy(enemy, false);
    this.damagePlayer(ramDamage);
  }

  onPlayerHitBullet(player, bullet) {
    if (this.isOver || !bullet.active || this.isInvulnerable()) return;
    this.deactivate(bullet);
    this.damagePlayer(CFG.player.hitDamage.acid);
  }

  onPickup(player, item) {
    if (!item.active) return;
    const type = item.getData('type');
    Sfx.pickup();
    // Любой новый бонус оружия прерывает текущий лазерный луч
    this.hideLaserBeam();

    if (type === 'repair') {
      // Ремонтный бокс: латает корпус, но не выше максимума
      const before = this.hp;
      this.hp = Math.min(CFG.player.maxHp, this.hp + CFG.player.repairAmount);
      const healed = this.hp - before;
      if (healed > 0) {
        // Плавное добавление: сегмент растёт и подсвечен ярко-зелёным
        this.hpHealFrom = before;
        this.hpHealTo = this.hp;
        this.hpHealStart = this.time.now;
        this.hpGhostStart = 0; // ремонт перекрывает хвост урона
      }
      this.updateHud();
      this.showFloatingText(item.x, item.y, healed > 0 ? 'РЕМОНТ +' + healed : 'КОРПУС ЦЕЛ', '#9bff4d');
    } else if (type === 'shield') {
      this.shield = 6000;
      this.showFloatingText(item.x, item.y, 'ЩИТ', '#7fe3c0');
    } else if (type === 'rapid') {
      this.rapid = CFG.bullet.rapidDuration;
      this.showFloatingText(item.x, item.y, 'СКОРОСТРЕЛ', '#ffc23c');
    } else if (type === 'spread') {
      this.weapon = 'spread';
      this.weaponUntil = this.gameTime + CFG.weapon.spreadDuration / 1000;
      this.showFloatingText(item.x, item.y, 'ВЕЕР', '#ffd27a');
      Sfx.weaponSwitch();
    } else if (type === 'homing') {
      this.weapon = 'homing';
      this.weaponUntil = this.gameTime + CFG.weapon.homingDuration / 1000;
      this.showFloatingText(item.x, item.y, 'САМОНАВЕДЕНИЕ', '#6fd3ff');
      Sfx.weaponSwitch();
    } else if (type === 'slow') {
      // Замедление времени: враги, кислота и мир идут медленнее
      this.slowMo = CFG.slowMo.durationMs;
      this.showFloatingText(item.x, item.y, 'ЗАМЕДЛЕНИЕ', '#7fd0ff');
      this.cameras.main.flash(140, 111, 211, 255);
      Sfx.slowMoStart();
    } else if (type === 'laser') {
      this.weapon = 'laser';
      this.weaponUntil = this.gameTime + CFG.weapon.laserDuration / 1000;
      this.laserTickAt = 0;
      this.showFloatingText(item.x, item.y, 'ЛАЗЕР', '#dcb8ff');
      Sfx.weaponSwitch();
    } else {
      this.weapon = 'orb';
      this.weaponUntil = this.gameTime + CFG.weapon.orbDuration / 1000;
      this.showFloatingText(item.x, item.y, 'ПЛАЗМА', '#ff7a3c');
      Sfx.weaponSwitch();
    }

    // Вспышка при подборе
    const ring = this.add.circle(item.x, item.y, 24, 0xffffff, 0.7).setDepth(22).setScale(0.4);
    this.tweens.add({
      targets: ring,
      scale: 2,
      alpha: 0,
      duration: 260,
      onComplete: () => ring.destroy()
    });

    item.destroy();
  }

  showFloatingText(x, y, text, color) {
    const label = this.add
      .text(x, y, text, {
        fontFamily: CFG.ui.font,
        fontSize: '18px',
        color: color,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(40);
    this.tweens.add({
      targets: label,
      y: y - 44,
      alpha: 0,
      duration: 800,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy()
    });
  }

  // Игрок получает урон (amount — сколько единиц корпуса снимает попадание)
  damagePlayer(amount) {
    if (this.isOver) return;
    // Щит поглощает попадание
    if (this.shield > 0) {
      this.shield = 0;
      this.shieldRing.setVisible(false);
      Sfx.hit();
      this.cameras.main.flash(120, 127, 227, 192);
      this.showFloatingText(this.player.x, this.player.y - 30, 'ЩИТ СНЯТ', '#7fe3c0');
      return;
    }

    const prevHp = this.hp;
    const dmg = Math.max(1, Math.round(Number(amount) || CFG.player.hitDamage.drone));
    this.hp = Math.max(0, this.hp - dmg);
    if (this.hp <= 0) {
      // Корабль уничтожен — полоска сразу в ноль, без розового хвоста
      this.hpGhostStart = 0;
      this.hpHealStart = 0;
    } else {
      // Розовый хвост урона: показываем снятую часть и плавно уменьшаем за 0.5 с
      this.hpGhostFrom = prevHp;
      this.hpGhostTo = this.hp;
      this.hpGhostStart = this.time.now;
      this.hpHealStart = 0; // урон прерывает анимацию лечения
    }
    // Получен урон — серия убийств без урона сбрасывается
    this.comboKills = 0;
    Sfx.hurt();
    this.showFloatingText(this.player.x, this.player.y - 34, '-' + dmg, '#ff6b5a');
    this.updateHud();

    // Эффекты попадания: тряска, красная вспышка и тревожная рамка
    this.cameras.main.shake(220, 0.012);
    this.cameras.main.flash(160, 255, 59, 48);
    this.flashAlert();
    this.spawnExplosion(this.player.x, this.player.y, 0x6fd3ff, 10);

    if (this.hp <= 0) {
      this.gameOver();
      return;
    }

    // Потеряли часть корпуса — мягко смягчаем дальнейшие спавны «на лету»
    this.applyQuickEase();

    // Если заряд ремонта был полон (копался при целостном корпусе) — лечимся
    this.tryAutoRepair();

    // Неуязвимость на время: игрока нельзя задеть повторно
    this.player.setAlpha(0.35);
    this.time.delayedCall(CFG.player.invulnMs, () => this.player.setAlpha(1));
    this.invulnerableUntil = this.time.now + CFG.player.invulnMs;
  }

  // Красная тревожная рамка по краям экрана
  flashAlert() {
    if (!this.screenFx) return;
    const a = this.screenFx.alert;
    a.setAlpha(0.95);
    this.tweens.add({ targets: a, alpha: 0, duration: 540, ease: 'Quad.easeOut' });
  }

  // Проверка неуязвимости в столкновениях
  isInvulnerable() {
    return this.time.now < (this.invulnerableUntil || 0);
  }

  gameOver() {
    if (this.isOver) return;
    this.isOver = true;
    this.hideLaserBeam();

    Sfx.gameOver();
    Sfx.ambientStop();
    Sfx.thrustStop();
    this.cameras.main.shake(400, 0.02);

    // Большой взрыв
    this.spawnExplosion(this.player.x, this.player.y, 0x6fd3ff, 28);
    this.player.setVisible(false);
    this.flame.setVisible(false);
    this.shieldRing.setVisible(false);
    // Полоска корпуса — пустая (update() уже не вызывается, рисуем здесь)
    this.updateHud();

    // Останавливаем врагов и пули
    this.physics.pause();

    // Итог забега обновляет скрытый уровень пилота (постоянный skill)
    Storage.applyRunResult({ elapsed: this.elapsed, kills: this.kills });

    const place = Storage.addRecord(this.score, this.distance, this.kills);

    this.time.delayedCall(700, () => {
      this.cameras.main.fadeOut(400, 0, 0, 0);
      this.cameras.main.once('camerafadeoutcomplete', () => {
        // Снимаем паузу физики, иначе мир останется замороженным при возврате
        this.physics.resume();
        this.scene.start('GameOver', {
          score: Math.round(this.score),
          distance: Math.round(this.distance),
          kills: this.kills,
          place: place
        });
      });
    });
  }

  // --- Пауза ---
  togglePause() {
    if (this.isOver) return;
    this.setPaused(!this.isPaused);
  }

  setPaused(value) {
    // Защита: событие видимости может прийти до create() или после shutdown()
    if (this.isOver || !this.controls || !this.physics || !this.physics.world) return;
    if (this.isPaused === !!value) return;
    this.isPaused = value;

    if (value) {
      this.physics.pause();
      this.hideLaserBeam();
      if (this.controls.firing) this.controls.firing = false;
      this.tweens.pauseAll();
      Sfx.ambientStop();
      Sfx.thrustStop();
      this.showPauseOverlay();
    } else {
      this.physics.resume();
      this.tweens.resumeAll();
      // После паузы телефон могли повернуть иначе — берём новое положение за ноль
      if (typeof Gyro !== 'undefined') Gyro.calibrate();
      Sfx.ambientStart();
      Sfx.thrustStart();
      if (this.pauseOverlay) {
        this.pauseOverlay.destroy();
        this.pauseOverlay = null;
      }
    }
  }

  showPauseOverlay() {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;

    const overlay = this.add.container(0, 0).setDepth(200).setScrollFactor(0);
    overlay.add(
      this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x02040a, 0.72).setOrigin(0, 0)
    );
    overlay.add(makeText(this, cx, cy - 96, 'ПАУЗА', 44, '#ffd27a', 'center').setOrigin(0.5));

    const resume = makeButton(this, cx, cy - 10, 'ПРОДОЛЖИТЬ', () => this.setPaused(false), 260, 54);
    const restart = makeButton(this, cx, cy + 60, 'ЗАНОВО', () => {
      this.tweens.resumeAll();
      this.physics.resume();
      this.scene.restart();
    }, 260, 48);
    const menu = makeButton(this, cx, cy + 122, 'В МЕНЮ', () => {
      this.tweens.resumeAll();
      this.physics.resume();
      this.scene.start('Menu');
    }, 260, 48);

    overlay.add([resume, restart, menu]);
    this.pauseOverlay = overlay;
  }

  // Освобождение пули из группы
  deactivate(bullet) {
    if (!bullet) return;
    const glow = bullet.getData && bullet.getData('glow');
    if (glow && glow.active) glow.destroy();
    if (bullet.setData) bullet.setData('glow', null);
    bullet.setActive(false).setVisible(false);
    if (bullet.body) bullet.body.stop();
    bullet.setPosition(-100, -100);
  }
}
