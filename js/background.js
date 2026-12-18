// Параллаксный фон: три слоя звёзд, туманности закатной палитры и редкие планеты.
// Скорость слоёв зависит от текущей скорости мира.

class Background {
  constructor(scene) {
    this.scene = scene;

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

    // Планеты на дальнем плане
    this.planets = [];
    for (let i = 0; i < 3; i++) {
      this.planets.push(this._makePlanet(i));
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
        }
      }
    }
  }
}
