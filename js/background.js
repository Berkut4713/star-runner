// Параллаксный фон: три слоя звёзд, туманности закатной палитры и редкие планеты.
// Скорость слоёв зависит от текущей скорости мира.

class Background {
  constructor(scene) {
    this.scene = scene;
    this.sectorPaletteIndex = 0;

    // Туманности кладём в самый низ: они задают цвет и глубину космоса
    this.nebulaA = scene.add
      .image(GAME_WIDTH * 0.65, GAME_HEIGHT * 0.35, 'nebula-cold')
      .setDepth(-34)
      .setAlpha(0.55)
      .setScale(1.25);

    this.nebulaB = scene.add
      .image(GAME_WIDTH * 0.2, GAME_HEIGHT * 0.72, 'nebula-dust')
      .setDepth(-33)
      .setAlpha(0.42)
      .setScale(1.1);

    // Цветные световые пятна сектора (аддитивное свечение поверх туманностей)
    this.glowA = scene.add
      .image(GAME_WIDTH * 0.55, GAME_HEIGHT * 0.42, 'space-glow')
      .setDepth(-32)
      .setDisplaySize(GAME_WIDTH * 1.45, GAME_HEIGHT * 1.55)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.18);

    this.glowB = scene.add
      .image(GAME_WIDTH * 0.18, GAME_HEIGHT * 0.82, 'space-glow')
      .setDepth(-32)
      .setDisplaySize(GAME_WIDTH * 1.1, GAME_HEIGHT * 1.2)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.12);

    // Три слоя звёзд (TileSprite растянут на весь экран и бесконечно прокручивается)
    this.layerFar = scene.add
      .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'stars-far')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-30);

    // Слой обломков и астероидов — ближе к игроку, чем звёзды
    this.layerDebris = scene.add
      .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'debris')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-27)
      .setAlpha(0.6);

    this.layerMid = scene.add
      .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'stars-mid')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-25);

    this.layerNear = scene.add
      .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'stars-near')
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-20);

    // Шейдерные планеты: только WebGL и только при включённых эффектах
    this.useShaders = typeof shaderPlanetsAvailable === 'function' && shaderPlanetsAvailable(scene);

    // Цветовая дымка сектора поверх всего фона (под игровыми объектами)
    this.wash = scene.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(-19);

    // Планеты на дальнем плане
    this.planets = [];
    for (let i = 0; i < 3; i++) {
      this.planets.push(this._makePlanet(i));
    }

    // Состояние плавного перехода палитры
    this.paletteCurrent = null;
    this.paletteFrom = null;
    this.paletteTo = null;
    this.paletteT = 1;
    this.paletteDuration = 0;

    // Начальная палитра (сектор 1) — сразу, без перехода
    this.setSectorPalette(0, true);
  }

  // Достаёт числовые значения палитры для интерполяции
  _paletteValues(p) {
    return {
      bg: p.bg !== undefined ? p.bg : 0x05080b,
      nebulaA: p.nebulaA !== undefined ? p.nebulaA : 0xffffff,
      nebulaB: p.nebulaB !== undefined ? p.nebulaB : 0xffffff,
      nebulaAlphaA: p.nebulaAlphaA !== undefined ? p.nebulaAlphaA : 0.55,
      nebulaAlphaB: p.nebulaAlphaB !== undefined ? p.nebulaAlphaB : 0.42,
      glowAlpha: p.glowAlpha !== undefined ? p.glowAlpha : 0.18,
      starTint: p.starTint !== undefined ? p.starTint : 0xffffff,
      debrisTint: p.debrisTint !== undefined ? p.debrisTint : 0xffffff,
      planetTint: p.planetTint !== undefined ? p.planetTint : 0xffffff,
      wash: p.wash !== undefined ? p.wash : 0x000000,
      washAlpha: p.washAlpha !== undefined ? p.washAlpha : 0
    };
  }

  // Линейная интерполяция цветов 0xRRGGBB по каналам
  _lerpColor(a, b, t) {
    const ar = (a >> 16) & 255;
    const ag = (a >> 8) & 255;
    const ab = a & 255;
    const br = (b >> 16) & 255;
    const bg = (b >> 8) & 255;
    const bb = b & 255;
    return (
      (Math.round(ar + (br - ar) * t) << 16) |
      (Math.round(ag + (bg - ag) * t) << 8) |
      Math.round(ab + (bb - ab) * t)
    );
  }

  // Интерполяция всех полей палитры
  _lerpPalette(a, b, t) {
    const out = {};
    const colors = ['bg', 'nebulaA', 'nebulaB', 'starTint', 'debrisTint', 'planetTint', 'wash'];
    Object.keys(a).forEach((k) => {
      if (colors.indexOf(k) >= 0) out[k] = this._lerpColor(a[k], b[k], t);
      else out[k] = a[k] + (b[k] - a[k]) * t;
    });
    return out;
  }

  // Применяет готовые значения палитры к фону, камере и планетам
  _applyPaletteValues(v) {
    this.paletteCurrent = v;
    this.nebulaA.setTint(v.nebulaA);
    this.nebulaB.setTint(v.nebulaB);
    this.nebulaA.setAlpha(v.nebulaAlphaA);
    this.nebulaB.setAlpha(v.nebulaAlphaB);
    this.glowA.setTint(v.nebulaA).setAlpha(v.glowAlpha);
    this.glowB.setTint(v.nebulaB).setAlpha(v.glowAlpha * 0.7);
    if (this.layerFar.setTint) this.layerFar.setTint(v.starTint);
    if (this.layerMid.setTint) this.layerMid.setTint(v.starTint);
    if (this.layerNear.setTint) this.layerNear.setTint(v.starTint);
    if (this.layerDebris.setTint) this.layerDebris.setTint(v.debrisTint);
    this.wash.setFillStyle(v.wash, v.washAlpha);
    if (this.scene.cameras && this.scene.cameras.main) {
      this.scene.cameras.main.setBackgroundColor(v.bg);
    }
    this.planets.forEach((planet) => this._applyPlanetTint(planet));
  }

  // Меняет палитру на сектор index. instant=true — сразу, без перехода.
  // Иначе цвета плавно перетекают за CFG.sectors.transitionMs миллисекунд.
  setSectorPalette(index, instant) {
    const list = (CFG.sectors && CFG.sectors.palettes) || [];
    if (!list.length) return;
    const n = list.length;
    this.sectorPaletteIndex = ((index % n) + n) % n;
    const target = this._paletteValues(list[this.sectorPaletteIndex]);
    const duration = (CFG.sectors && CFG.sectors.transitionMs) || 0;
    const current = this.paletteCurrent || target;

    if (instant || duration <= 0) {
      this.paletteFrom = target;
      this.paletteTo = target;
      this.paletteT = 1;
      this.paletteDuration = 0;
      this._applyPaletteValues(target);
      return;
    }

    // Стартуем плавный переход из текущих (возможно, промежуточных) цветов
    this.paletteFrom = current;
    this.paletteTo = target;
    this.paletteT = 0;
    this.paletteDuration = duration;
  }

  // Цвет оттенка планет: текущий (в том числе промежуточный при переходе)
  _planetTint() {
    if (this.paletteCurrent && this.paletteCurrent.planetTint !== undefined) {
      return this.paletteCurrent.planetTint;
    }
    const list = (CFG.sectors && CFG.sectors.palettes) || [];
    if (!list.length) return 0xffffff;
    const p = list[this.sectorPaletteIndex % list.length] || list[0];
    return p.planetTint !== undefined ? p.planetTint : 0xffffff;
  }

  // Применяет оттенок к планете: у шейдерной — uniform, у canvas — setTint
  _applyPlanetTint(planet) {
    if (!planet) return;
    const color = this._planetTint();
    if (this.useShaders) {
      if (typeof setShaderPlanetTint === 'function') setShaderPlanetTint(planet, color);
    } else if (planet.setTint) {
      planet.setTint(color);
    }
  }

  // Берёт готовую текстуру планеты и размещает спрайт за правым краем экрана
  // Размещает планету за правым краем, не залезая на HUD сверху и снизу.
  // Планета — плотное тело: полная непрозрачность, атмосфера уже в текстуре.
  // Радиусы планет: planet-0 (газовый гигант: 130), planet-1 (кольца: 75), planet-2 (луна: 100)
  // Используем это для правильного позиционирования за краем экрана
  _planetRadius(key) {
    const radii = { 'planet-0': 130, 'planet-1': 75, 'planet-2': 100 };
    return radii[key] || 80;
  }

  // Выбирает тип планеты так, чтобы одна и та же не выпадала два раза подряд
  _nextPlanetKey() {
    const keys = ['planet-0', 'planet-1', 'planet-2'];
    this._recentKeys = this._recentKeys || [];
    const free = keys.filter((k) => this._recentKeys.indexOf(k) < 0);
    const key = Phaser.Math.RND.pick(free.length ? free : keys);
    this._recentKeys.push(key);
    if (this._recentKeys.length > 1) this._recentKeys.shift();
    return key;
  }

  // Откат на обычные планеты (слабый fps или отключённое качество)
  downgrade() {
    if (!this.useShaders) return;
    this.useShaders = false;
    // Текстуры canvas-планет могли не создаваться при старте
    if (!this.scene.textures.exists('planet-0') && typeof Art !== 'undefined') {
      Art._createPlanets(this.scene);
    }
    for (let i = 0; i < this.planets.length; i++) {
      const band = this.planets[i].getData('band') || 0;
      if (this.planets[i].destroy) this.planets[i].destroy();
      this.planets[i] = this._makePlanet(band);
    }
  }

  // Радиус диска по типу: 0 — газовый гигант, 1 — кольцевая, 2 — луна
  _typeRadius(type) {
    return [130, 75, 100][type] || 80;
  }

  // Тип планеты без повторов подряд
  _nextPlanetType() {
    const types = [0, 1, 2];
    this._recentTypes = this._recentTypes || [];
    const free = types.filter((t) => this._recentTypes.indexOf(t) < 0);
    const type = Phaser.Math.RND.pick(free.length ? free : types);
    this._recentTypes.push(type);
    if (this._recentTypes.length > 1) this._recentTypes.shift();
    return type;
  }

  _makePlanet(band) {
    const bandIndex = band === undefined ? 0 : band;

    if (this.useShaders) {
      const type = this._nextPlanetType();
      const radius = this._typeRadius(type);
      // Витринный коэффициент: крупные планеты чуть уменьшаем
      const base = radius >= 110 ? Phaser.Math.FloatBetween(0.6, 0.75) : Phaser.Math.FloatBetween(0.8, 1.0);
      // Диаметр диска в пикселях мира (как у canvas-версии: 2r * base)
      const size = radius * base * 2;
      const sprite = createShaderPlanet(this.scene, type, size);
      sprite.setDepth(-28);
      sprite.setData('band', bandIndex);
      sprite.setData('planetType', type);
      sprite.setData('radius', radius);
      sprite.setData('discSize', size);
      sprite.setData('speedFactor', Phaser.Math.FloatBetween(0.05, 0.14));
      this._placePlanet(sprite);
      this._applyPlanetTint(sprite);
      return sprite;
    }

    const key = this._nextPlanetKey();
    const sprite = this.scene.add
      .image(0, 0, key)
      .setDepth(-28)
      .setAlpha(1);

    // Полоса по вертикали: три планеты не налезают друг на друга
    sprite.setData('band', bandIndex);
    sprite.setData('speedFactor', Phaser.Math.FloatBetween(0.05, 0.14));
    // Разворот и наклон: одна и та же текстура не выглядит копией
    sprite.setFlipX(Math.random() < 0.5);
    sprite.setRotation(Phaser.Math.FloatBetween(-0.4, 0.4));
    this._placePlanet(sprite);
    this._applyPlanetTint(sprite);
    return sprite;
  }

  // Ставит планету справа за экраном, чтобы её центр не вылезал за границы
  _placePlanet(sprite) {
    if (this.useShaders) {
      const size = sprite.getData('discSize') || 120;
      const r = size / 2;
      sprite.x = GAME_WIDTH + r * 0.25 + Phaser.Math.Between(0, 140);
      const band = sprite.getData('band') || 0;
      const center = GAME_HEIGHT * (0.22 + band * 0.28);
      sprite.y = Phaser.Math.Clamp(center + Phaser.Math.Between(-30, 30), 40, GAME_HEIGHT - 40);
      return;
    }

    const r = this._planetRadius(sprite.texture.key) || 80;
    sprite.x = GAME_WIDTH + r * 0.25 + Phaser.Math.Between(0, 140);
    // Каждая планета держится своей полосы по высоте
    const band = sprite.getData('band') || 0;
    const center = GAME_HEIGHT * (0.22 + band * 0.28);
    const y = center + Phaser.Math.Between(-30, 30);
    sprite.y = Phaser.Math.Clamp(y, 40, GAME_HEIGHT - 40);
    // Масштаб: текстуры планет рисуются в 2x, поэтому делим на texScale.
    // Самые крупные (газовый гигант) слегка уменьшаем, чтобы не давил.
    const base = r >= 110 ? Phaser.Math.FloatBetween(0.6, 0.75) : Phaser.Math.FloatBetween(0.8, 1.0);
    sprite.setScale(base / CFG.art.planetScale);
  }

  // delta в мс, worldSpeed в пикселях/с
  update(delta, worldSpeed) {
    const dt = delta / 1000;

    // Плавный переход палитры между секторами (плавное ускорение/замедление)
    if (this.paletteT < 1 && this.paletteDuration > 0) {
      this.paletteT = Math.min(1, this.paletteT + delta / this.paletteDuration);
      const t = this.paletteT;
      const k = t * t * (3 - 2 * t);
      this._applyPaletteValues(this._lerpPalette(this.paletteFrom, this.paletteTo, k));
    }

    this.layerFar.tilePositionX += worldSpeed * 0.12 * dt;
    this.layerMid.tilePositionX += worldSpeed * 0.32 * dt;
    this.layerDebris.tilePositionX += worldSpeed * 0.52 * dt;
    this.layerNear.tilePositionX += worldSpeed * 0.75 * dt;

    // Туманности еле-еле дрейфуют и «дышат», создавая глубину
    this.nebulaA.x -= worldSpeed * 0.02 * dt;
    this.nebulaB.x -= worldSpeed * 0.012 * dt;
    if (this.nebulaA.x < -260) this.nebulaA.x = GAME_WIDTH + 260;
    if (this.nebulaB.x < -220) this.nebulaB.x = GAME_WIDTH + 220;

    // Планеты медленно уплывают влево и возвращаются справа
    const now = this.scene.time.now / 1000;
    for (let i = 0; i < this.planets.length; i++) {
      const p = this.planets[i];
      const factor = p.getData('speedFactor') || 0.1;
      p.x -= worldSpeed * factor * dt;

      if (this.useShaders) {
        // Медленное вращение поверхности
        updateShaderPlanet(p, now);
      }

      if (p.x < -250) {
        const band = p.getData('band') || 0;
        if (this.useShaders) {
          p.destroy();
          this.planets[i] = this._makePlanet(band);
        } else {
          p.setTexture(this._nextPlanetKey());
          this._placePlanet(p);
          this._applyPlanetTint(p);
        }
      }
    }
  }
}
