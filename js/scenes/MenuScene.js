// Главное меню.

class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    this.background = new Background(this);
    addScreenFx(this, { vignetteAlpha: 0.8 });

    const cx = GAME_WIDTH / 2;

    // Лёгкая виньетка для читаемости текста
    this.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x02040a, 0.45)
      .setOrigin(0, 0)
      .setDepth(-5);

    // Заголовок
    const title = makeText(this, cx, 120, 'STAR RUNNER', 64, '#ffd27a', 'center')
      .setOrigin(0.5)
      .setDepth(10)
      .setShadow(0, 0, '#ff8a00', 20, true, true);

    makeText(this, cx, 172, 'БОЕВОЙ ПРОТОКОЛ // КОЛОНИАЛЬНАЯ ПЕХОТА', 13, '#8a9a84', 'center')
      .setOrigin(0.5)
      .setDepth(10);

    // Небольшое парение заголовка
    this.tweens.add({
      targets: title,
      y: 108,
      duration: 2400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    // Мягкое свечение вокруг корабля — как в игре
    this.menuGlow = this.add
      .image(cx, 250, 'glow')
      .setDepth(7)
      .setScale(1.1)
      .setTint(CFG.colors.ship)
      .setAlpha(0.5)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Текстуры в 2x: визуальный масштаб 1.15 делится на texScale
    const shipVis = 1.15 / CFG.art.texScale;
    this.menuShip = this.add.image(cx, 250, 'ship').setDepth(9).setScale(shipVis);
    this.flame = this.add
      .image(cx + CFG.art.flameOffsetX * 1.15, 250, 'flame')
      .setOrigin(1, 0.5)
      .setDepth(8)
      .setScale(1.1 / CFG.art.texScale);
    this.tweens.add({
      targets: this.flame,
      scaleX: { from: 0.85 / CFG.art.texScale, to: 1.35 / CFG.art.texScale },
      alpha: { from: 0.7, to: 1 },
      duration: 110,
      yoyo: true,
      repeat: -1
    });

    // Кнопки
    makeButton(this, cx, 340, 'ИГРАТЬ', () => this.startGame(), 260, 60);
    makeButton(this, cx - 106, 402, 'РЕКОРДЫ', () => this.scene.start('Records'), 196, 44);
    this.fxButton = makeButton(this, cx + 106, 402, this.fxLabel(), () => this.toggleFx(), 196, 44);
    this.soundButton = makeButton(this, cx - 106, 452, this.soundLabel(), () => this.toggleSound(), 196, 38);
    this.ambientButton = makeButton(this, cx + 106, 452, this.ambientLabel(), () => this.toggleAmbient(), 196, 38);

    // Профиль пилота в левом верхнем углу: у каждого пилота свои рекорды и скрытая сложность
    makeButton(this, 130, 30, this.profileLabel(), () => this.openProfiles(), 240, 36).setDepth(11);

    // Кнопка гироскопа — на всех тач-устройствах (если датчик недоступен,
    // при нажатии покажем подсказку про HTTPS)
    this.gyroButton = null;
    this._gyroBusy = false;
    if (this.isTouch()) {
      this.gyroButton = makeButton(this, GAME_WIDTH - 136, 30, this.gyroLabel(), () => this.toggleGyro(), 260, 36).setDepth(11);
      this._bindGyroDomClick();
    }

    // Рекорд текущего пилота
    const best = Storage.getBest();
    makeText(this, cx, 498, best > 0 ? 'Лучший результат: ' + best : 'Рекордов пока нет', 16, '#9bff4d', 'center').setOrigin(0.5);

    // Подсказка по управлению (ниже кнопки профиля, чтобы не перекрывались)
    const hint = this.isTouch()
      ? (Storage.getSettings().gyro
          ? 'Наклон телефона - движение, левая зона - джойстик, тап справа - стрельба'
          : 'Левая часть экрана - джойстик, тап справа - стрельба')
      : 'WASD / стрелки - движение, мышь или пробел - стрельба';
    makeText(this, cx, 58, hint, 13, '#7d8a76', 'center').setOrigin(0.5);

    // Enter/пробел стартуют игру (если не открыт выбор пилота или ввод имени)
    this.input.keyboard.on('keydown-ENTER', () => {
      if (this.profileObjects || ProfileDialog.isOpen()) return;
      this.startGame();
    });
    // Esc закрывает окно выбора пилота
    this.input.keyboard.on('keydown-ESC', () => {
      if (this.profileObjects) this.closeProfiles();
    });
    this.input.on('pointerdown', () => Sfx.unlock());

    this.cameras.main.fadeIn(350, 0, 0, 0);
  }

  isTouch() {
    return this.sys.game.device.input.touch;
  }

  soundLabel() {
    return Sfx.enabled ? 'ЗВУК: ВКЛ' : 'ЗВУК: ВЫКЛ';
  }

  // Подпись кнопки профиля
  profileLabel() {
    return 'ПИЛОТ: ' + Storage.getCurrentName();
  }

  // Окно выбора пилота и создания нового (локальные профили, без регистрации)
  openProfiles() {
    if (this.profileObjects || ProfileDialog.isOpen()) return;
    const cx = GAME_WIDTH / 2;
    this.profileObjects = [];
    const add = (obj, depth) => {
      obj.setDepth(depth);
      this.profileObjects.push(obj);
      return obj;
    };

    // Затемнение и перехват кликов: под ним кнопки меню не нажимаются
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x020405, 0.8).setOrigin(0, 0);
    shade.setInteractive();
    add(shade, 110);

    const profiles = Storage.getProfiles();
    const panelW = 420;
    const panelH = 152 + profiles.length * 46;
    const top = Math.round((GAME_HEIGHT - panelH) / 2);
    add(makePanel(this, cx - panelW / 2, top, panelW, panelH, { cut: 14 }), 112);
    add(makeText(this, cx, top + 22, 'ВЫБОР ПИЛОТА', 20, '#ffd27a', 'center').setOrigin(0.5), 114);

    let y = top + 70;
    profiles.forEach((p) => {
      const label = (p.current ? '> ' : '') + p.name;
      add(makeButton(this, cx, y, label, () => {
        Storage.setCurrentProfile(p.id);
        this.closeProfiles();
        this.scene.restart();
      }, 340, 38), 114);
      y += 46;
    });

    if (Storage.isProfilesFull()) {
      add(makeText(this, cx, y, 'ПРЕДЕЛ: ' + Storage.MAX_PROFILES + ' ПИЛОТОВ', 14, '#7d8a76', 'center').setOrigin(0.5), 114);
    } else {
      add(makeButton(this, cx, y, 'НОВЫЙ ПИЛОТ', () => {
        // Имя вводится в HTML-диалоге (системная клавиатура на телефоне)
        ProfileDialog.open({
          onSave: (name) => {
            const res = Storage.createProfile(name);
            if (!res.ok) {
              return res.error === 'limit'
                ? 'ПРЕДЕЛ: ' + Storage.MAX_PROFILES + ' ПИЛОТОВ'
                : 'ВВЕДИТЕ ИМЯ';
            }
            this.closeProfiles();
            this.scene.restart();
            return '';
          }
        });
      }, 340, 38), 114);
    }

    add(makeButton(this, cx, top + panelH - 34, 'ЗАКРЫТЬ', () => this.closeProfiles(), 200, 34), 114);
  }

  // Закрывает окно выбора пилота
  closeProfiles() {
    if (!this.profileObjects) return;
    this.profileObjects.forEach((o) => {
      if (o && o.destroy) o.destroy();
    });
    this.profileObjects = null;
  }

  ambientLabel() {
    return Sfx.ambientEnabled ? 'ЭМБИЕНТ: ВКЛ' : 'ЭМБИЕНТ: ВЫКЛ';
  }

  fxLabel() {
    return Storage.getSettings().fx ? 'ГРАФИКА: ВЫСОКАЯ' : 'ГРАФИКА: ОБЫЧНАЯ';
  }

  gyroLabel() {
    return Gyro.menuLabel();
  }

  // Нажатие на кнопку гироскопа ловим в DOM-обработчике (capture), а не в Phaser:
  // Phaser обрабатывает касание уже в следующем кадре, когда жест браузера
  // потерян, и iPhone отвечает отказом на requestPermission.
  _bindGyroDomClick() {
    this._gyroDomDown = (ev) => {
      if (!this.gyroButton || ev.isPrimary === false) return;
      const canvas = this.sys.game.canvas;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const gx = ((ev.clientX - rect.left) / rect.width) * GAME_WIDTH;
      const gy = ((ev.clientY - rect.top) / rect.height) * GAME_HEIGHT;
      const b = this.gyroButton;
      if (Math.abs(gx - b.x) > b.width / 2 + 8 || Math.abs(gy - b.y) > b.height / 2 + 8) return;
      // Касание именно кнопки: гасим событие, чтобы Phaser не обработал его второй раз
      ev.stopPropagation();
      ev.preventDefault();
      Sfx.unlock();
      Sfx.ui();
      this.toggleGyro();
    };
    window.addEventListener('pointerdown', this._gyroDomDown, true);
    this.events.once('shutdown', () => {
      window.removeEventListener('pointerdown', this._gyroDomDown, true);
    });
  }

  // Переключает гироскоп. На iPhone первый раз спросит разрешение (только из нажатия).
  toggleGyro() {
    if (!this.gyroButton) return;
    if (this._gyroBusy) return; // уже ждём ответа браузера
    const caption = this.gyroButton.list.find((c) => c.type === 'Text');
    if (Storage.getSettings().gyro) {
      Gyro.disable();
      if (caption) caption.setText(this.gyroLabel());
      return;
    }
    this._gyroBusy = true;
    Gyro.requestAndEnable()
      .then((ok) => {
        this._gyroBusy = false;
        // Сцена могла закрыться, пока ждали ответа, — не трогаем уничтоженный текст
        if (!caption || !caption.active) return;
        caption.setText(this.gyroLabel());
      })
      .catch(() => {
        this._gyroBusy = false;
      });
  }

  toggleFx() {
    const on = !Storage.getSettings().fx;
    Storage.setFx(on);
    // Шейдерные планеты создаются при старте сцены — перезапускаем меню
    window.__fxOff = !on;
    this.scene.restart();
  }

  toggleSound() {
    Sfx.toggle();
    // Перерисовываем подпись кнопки
    const caption = this.soundButton.list.find((c) => c.type === 'Text');
    if (caption) caption.setText(this.soundLabel());
  }

  toggleAmbient() {
    Sfx.toggleAmbient();
    const caption = this.ambientButton.list.find((c) => c.type === 'Text');
    if (caption) caption.setText(this.ambientLabel());
  }

  startGame() {
    if (this.profileObjects || ProfileDialog.isOpen()) return;
    Sfx.unlock();
    this.cameras.main.fadeOut(220, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Game'));
  }

  update(time, delta) {
    // Обновляем подпись кнопки гироскопа (например, если данные так и не пошли)
    if (this.gyroButton && this.gyroButton.active) {
      const caption = this.gyroButton.list.find((c) => c.type === 'Text');
      const label = this.gyroLabel();
      if (caption && caption.text !== label) caption.setText(label);
    }
    // Фон живёт своей жизнью
    this.background.update(delta, CFG.world.speedStart);
    const shipY = 250 + Math.sin(time / 600) * 8;
    this.menuShip.y = shipY;
    this.menuGlow.y = shipY;
    this.flame.y = shipY;
  }
}
