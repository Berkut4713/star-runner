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

    // Гироскоп включён по умолчанию: подхватываем настройку уже в меню,
    // чтобы правильно показать подпись кнопки (на iOS — «РАЗРЕШИТЬ»)
    if (Gyro.supported) Gyro.init();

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
    this.screenButton = null;
    this.settingsButton = null;
    this.gyroSettingsObjects = null;
    this.gyroSettingsRefs = null;
    this._gyroBusy = false;
    this._autoAsking = false;
    this._domHandlers = [];
    this.installObjects = null;
    if (this.isTouch()) {
      // Кнопка экрана: во весь экран; если браузер не умеет (iPhone Safari) —
      // подсказка, как поставить игру на экран «Домой»
      if (!this._isStandalone()) {
        this.screenButton = makeButton(this, GAME_WIDTH - 358, 30, this.screenLabel(), () => this.toggleScreen(), 176, 36).setDepth(11);
        this._bindDomButton(this.screenButton, () => this.toggleScreen());
      }
      this.gyroButton = makeButton(this, GAME_WIDTH - 136, 30, this.gyroLabel(), () => this.toggleGyro(), 260, 36).setDepth(11);
      this._bindDomButton(this.gyroButton, () => this.toggleGyro());
      // Кнопка настройки осей гироскопа (только если браузер умеет датчик)
      if (Gyro.supported) {
        this.settingsButton = makeButton(this, GAME_WIDTH - 540, 30, 'НАСТРОЙКА', () => this.openGyroSettings(), 176, 36).setDepth(11);
        this._bindDomButton(this.settingsButton, () => this.openGyroSettings());
      }
      // На iOS разрешение спрашивается только по жесту: запрашиваем при первом
      // касании в меню (кроме верхних кнопок), чтобы гироскоп заработал сразу
      this._bindGyroAutoAsk();
    }
    // Снимаем DOM-обработчики кнопок при перезапуске/закрытии меню
    this.events.once('shutdown', () => {
      (this._domHandlers || []).forEach((h) => window.removeEventListener(h[0], h[1], true));
      this._domHandlers = [];
    });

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

    // Enter/пробел стартуют игру (если не открыто окно поверх меню)
    this.input.keyboard.on('keydown-ENTER', () => {
      if (this.profileObjects || this.installObjects || this.gyroSettingsObjects || ProfileDialog.isOpen()) return;
      this.startGame();
    });
    // Esc закрывает окна поверх меню
    this.input.keyboard.on('keydown-ESC', () => {
      if (this.profileObjects) this.closeProfiles();
      if (this.installObjects) this.closeInstallHint();
      if (this.gyroSettingsObjects) this.closeGyroSettings();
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

  // Автозапрос разрешения на гироскоп при первом касании меню (для iOS).
  // Жест обязателен, поэтому спросить сразу при загрузке страницы нельзя.
  _bindGyroAutoAsk() {
    if (!Gyro.supported || !window.isSecureContext) return;
    const onFirst = (ev) => {
      if (ev.isPrimary === false) return;
      // Касания верхних кнопок обрабатываются отдельно
      if (this._hitButton(this.gyroButton, ev) || this._hitButton(this.settingsButton, ev) ||
          this._hitButton(this.screenButton, ev)) return;
      if (!Storage.getSettings().gyro) return; // гироскоп выключен пользователем
      // _listening здесь не проверяем: Gyro.init() подписывается на события сразу,
      // но на iOS без requestPermission события не придут — разрешение всё равно нужно спросить
      if (this._autoAsking || Gyro._permissionGranted || Gyro.hasData || Gyro.reason === 'denied') return;
      this._autoAsking = true;
      Gyro.requestAndEnable().then(() => {
        this._autoAsking = false;
      }).catch(() => {
        this._autoAsking = false;
      });
    };
    window.addEventListener('touchend', onFirst, true);
    this._domHandlers.push(['touchend', onFirst]);
  }

  // Проверка, попало ли событие в экранный прямоугольник кнопки
  _hitButton(button, ev) {
    if (!button || !button.active) return false;
    const canvas = this.sys.game.canvas;
    if (!canvas) return false;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    let cx = ev.clientX;
    let cy = ev.clientY;
    if ((cx === undefined || cy === undefined) && ev.changedTouches && ev.changedTouches.length) {
      cx = ev.changedTouches[0].clientX;
      cy = ev.changedTouches[0].clientY;
    }
    if (cx === undefined || cy === undefined) return false;
    const gx = ((cx - rect.left) / rect.width) * GAME_WIDTH;
    const gy = ((cy - rect.top) / rect.height) * GAME_HEIGHT;
    return Math.abs(gx - button.x) <= button.width / 2 + 8 && Math.abs(gy - button.y) <= button.height / 2 + 8;
  }

  // Нажатие на верхние кнопки ловим в DOM-обработчиках (capture), а не в Phaser:
  // Phaser обрабатывает касание уже в следующем кадре, когда жест браузера
  // потерян, и iOS отвечает отказом на requestPermission / requestFullscreen.
  // pointerdown гасим, чтобы Phaser не обработал касание сам, а действие
  // выполняем на touchend/click — именно они считаются пользовательским жестом в WebKit.
  _bindDomButton(button, handler) {
    const last = { t: 0 };
    const fire = () => {
      const now = Date.now();
      if (now - last.t < 500) return; // touchend и click подряд — не дублируем
      last.t = now;
      Sfx.unlock();
      Sfx.ui();
      handler();
    };
    const onDown = (ev) => {
      if (!this._hitButton(button, ev)) return;
      ev.stopPropagation(); // Phaser не должен видеть это касание
      Sfx.unlock();
    };
    const onEnd = (ev) => {
      if (!this._hitButton(button, ev)) return;
      ev.stopPropagation();
      if (ev.cancelable) ev.preventDefault();
      fire();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('touchstart', onDown, true);
    window.addEventListener('touchend', onEnd, true);
    window.addEventListener('click', onEnd, true);
    this._domHandlers.push(
      ['pointerdown', onDown],
      ['touchstart', onDown],
      ['touchend', onEnd],
      ['click', onEnd]
    );
  }

  // --- Полноэкранный режим и установка как приложение ---

  _fullscreenAvailable() {
    const el = document.documentElement;
    return !!(el && (el.requestFullscreen || el.webkitRequestFullscreen));
  }

  _isFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  _isStandalone() {
    try {
      if (navigator.standalone) return true;
      if (!window.matchMedia) return false;
      return (
        window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches
      );
    } catch (e) {
      return false;
    }
  }

  screenLabel() {
    if (!this._fullscreenAvailable()) return 'УСТАНОВИТЬ';
    return this._isFullscreen() ? 'ЭКРАН: ВКЛ' : 'ЭКРАН: ВЫКЛ';
  }

  // Включает/выключает полноэкранный режим либо показывает подсказку установки
  toggleScreen() {
    if (!this._fullscreenAvailable()) {
      this.showInstallHint();
      return;
    }
    try {
      if (this._isFullscreen()) {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      } else {
        const el = document.documentElement;
        if (el.requestFullscreen) {
          const p = el.requestFullscreen();
          if (p && p.catch) p.catch(() => {});
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        }
        // В полноэкранном режиме пробуем закрепить ландшафт (Android Chrome)
        try {
          if (screen.orientation && screen.orientation.lock) {
            const lp = screen.orientation.lock('landscape');
            if (lp && lp.catch) lp.catch(() => {});
          }
        } catch (e) {
          // блокировка ориентации не критична
        }
      }
    } catch (e) {
      // браузер не дал переключить режим
    }
  }

  // Подсказка, как поставить игру на экран «Домой» (iPhone Safari)
  showInstallHint() {
    if (this.installObjects) return;
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    this.installObjects = [];
    const add = (obj, depth) => {
      obj.setDepth(depth);
      this.installObjects.push(obj);
      return obj;
    };
    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x020405, 0.8).setOrigin(0, 0);
    shade.setInteractive();
    add(shade, 110);
    const w = 600;
    const h = 230;
    add(makePanel(this, cx - w / 2, cy - h / 2, w, h, { cut: 14 }), 112);
    add(makeText(this, cx, cy - 78, 'ИГРА КАК ПРИЛОЖЕНИЕ', 22, '#ffd27a', 'center').setOrigin(0.5), 114);
    add(makeText(this, cx, cy - 30, '1. Нажмите "Поделиться" внизу Safari', 16, '#c4d3b8', 'center').setOrigin(0.5), 114);
    add(makeText(this, cx, cy - 2, '2. Выберите "На экран Домой"', 16, '#c4d3b8', 'center').setOrigin(0.5), 114);
    add(makeText(this, cx, cy + 26, '3. Запускайте игру с иконки - она откроется на весь экран', 16, '#c4d3b8', 'center').setOrigin(0.5), 114);
    add(makeButton(this, cx, cy + 78, 'ЗАКРЫТЬ', () => this.closeInstallHint(), 200, 34), 114);
  }

  closeInstallHint() {
    if (!this.installObjects) return;
    this.installObjects.forEach((o) => {
      if (o && o.destroy) o.destroy();
    });
    this.installObjects = null;
  }

  // --- Настройка гироскопа: живой индикатор наклона и переключатели осей ---

  openGyroSettings() {
    if (this.gyroSettingsObjects) return;
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    this.gyroSettingsObjects = [];
    const add = (obj, depth) => {
      obj.setDepth(depth);
      this.gyroSettingsObjects.push(obj);
      return obj;
    };

    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x020405, 0.8).setOrigin(0, 0);
    shade.setInteractive();
    add(shade, 110);

    const w = 680;
    const h = 350;
    add(makePanel(this, cx - w / 2, cy - h / 2, w, h, { cut: 14 }), 112);
    add(makeText(this, cx, cy - 148, 'НАСТРОЙКА ГИРОСКОПА', 22, '#ffd27a', 'center').setOrigin(0.5), 114);
    add(
      makeText(this, cx, cy - 118, 'Наклоняйте телефон: точка должна идти туда, куда должен лететь корабль', 13, '#7d8a76', 'center').setOrigin(0.5),
      114
    );

    // Круг-индикатор наклона слева
    const ix = cx - 200;
    const iy = cy + 14;
    const ir = 82;
    add(this.add.circle(ix, iy, ir, 0x121718, 0.85).setStrokeStyle(1.5, CFG.colors.metalLight, 0.6), 114);
    const grid = this.add.graphics();
    grid.lineStyle(1, CFG.colors.metalLight, 0.35);
    grid.lineBetween(ix - ir, iy, ix + ir, iy);
    grid.lineBetween(ix, iy - ir, ix, iy + ir);
    add(grid, 114);
    // Подписи сторон света индикатора: справа — вперёд (вправо по экрану), слева — назад,
    // сверху — вверх, снизу — вниз
    add(makeText(this, ix, iy - ir - 14, 'ВВЕРХ', 12, '#7d8a76', 'center').setOrigin(0.5), 114);
    add(makeText(this, ix, iy + ir + 16, 'ВНИЗ', 12, '#7d8a76', 'center').setOrigin(0.5), 114);
    add(makeText(this, ix + ir + 34, iy, 'ВПЕРЁД', 12, '#7d8a76', 'center').setOrigin(0.5), 114);
    add(makeText(this, ix - ir - 34, iy, 'НАЗАД', 12, '#7d8a76', 'center').setOrigin(0.5), 114);
    const dot = add(
      this.add.circle(ix, iy, 9, CFG.colors.accent, 0.9).setStrokeStyle(2, CFG.colors.accentWarm, 0.9),
      116
    );
    const offText = add(
      makeText(this, ix, iy - ir - 34, Storage.getSettings().gyro ? '' : 'Гироскоп выключен', 12, '#ffb000', 'center').setOrigin(0.5),
      114
    );
    add(makeText(this, ix, cy + 138, 'Держите телефон горизонтально экраном к себе, не плашмя', 12, '#7d8a76', 'center').setOrigin(0.5), 114);

    // Кнопки-переключатели справа
    const bx = cx + 140;
    const swapBtn = add(makeButton(this, bx, cy - 66, '', () => this.toggleGyroSwap(), 300, 34), 114);
    const invXBtn = add(makeButton(this, bx, cy - 24, '', () => this.toggleGyroInvX(), 300, 34), 114);
    const invYBtn = add(makeButton(this, bx, cy + 18, '', () => this.toggleGyroInvY(), 300, 34), 114);
    add(makeButton(this, bx, cy + 60, 'ЗАПОМНИТЬ НОЛЬ', () => Gyro.calibrate(), 300, 34), 114);
    add(makeButton(this, bx, cy + 118, 'ЗАКРЫТЬ', () => this.closeGyroSettings(), 200, 34), 114);

    this.gyroSettingsRefs = {
      dot: dot,
      ix: ix,
      iy: iy,
      ir: ir,
      swapBtn: swapBtn,
      invXBtn: invXBtn,
      invYBtn: invYBtn,
      offText: offText
    };
    this.refreshGyroSettingsLabels();
  }

  refreshGyroSettingsLabels() {
    const r = this.gyroSettingsRefs;
    if (!r) return;
    const s = Storage.getSettings();
    const set = (btn, label) => {
      const cap = btn.list.find((c) => c.type === 'Text');
      if (cap) cap.setText(label);
    };
    set(r.swapBtn, 'ОСИ: ' + (s.gyroSwap ? 'ПЕРЕКЛЮЧЕНЫ' : 'ОБЫЧНЫЕ'));
    set(r.invXBtn, 'ВПЕРЁД/НАЗАД: ' + (s.gyroInvX ? 'ИНВЕРСИЯ' : 'ОБЫЧНО'));
    set(r.invYBtn, 'ВВЕРХ/ВНИЗ: ' + (s.gyroInvY ? 'ИНВЕРСИЯ' : 'ОБЫЧНО'));
    if (r.offText) r.offText.setText(s.gyro ? '' : 'Гироскоп выключен');
  }

  toggleGyroSwap() {
    Storage.setGyroSwap(!Storage.getSettings().gyroSwap);
    Gyro.loadSettings();
    this.refreshGyroSettingsLabels();
  }

  toggleGyroInvX() {
    Storage.setGyroInvX(!Storage.getSettings().gyroInvX);
    Gyro.loadSettings();
    this.refreshGyroSettingsLabels();
  }

  toggleGyroInvY() {
    Storage.setGyroInvY(!Storage.getSettings().gyroInvY);
    Gyro.loadSettings();
    this.refreshGyroSettingsLabels();
  }

  closeGyroSettings() {
    if (!this.gyroSettingsObjects) return;
    this.gyroSettingsObjects.forEach((o) => {
      if (o && o.destroy) o.destroy();
    });
    this.gyroSettingsObjects = null;
    this.gyroSettingsRefs = null;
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
    if (this.profileObjects || this.installObjects || this.gyroSettingsObjects || ProfileDialog.isOpen()) return;
    Sfx.unlock();
    this.cameras.main.fadeOut(220, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Game'));
  }

  update(time, delta) {
    // Обновляем подписи верхних кнопок (гироскоп мог не получить данные, экран — переключиться)
    if (this.gyroButton && this.gyroButton.active) {
      const caption = this.gyroButton.list.find((c) => c.type === 'Text');
      const label = this.gyroLabel();
      if (caption && caption.text !== label) caption.setText(label);
    }
    if (this.screenButton && this.screenButton.active) {
      const caption = this.screenButton.list.find((c) => c.type === 'Text');
      const label = this.screenLabel();
      if (caption && caption.text !== label) caption.setText(label);
    }
    // Живой индикатор в окне настройки гироскопа
    if (this.gyroSettingsObjects && this.gyroSettingsRefs) {
      const g = Gyro.update(delta);
      const r = this.gyroSettingsRefs;
      if (r.dot && r.dot.active) {
        r.dot.setPosition(r.ix + g.x * (r.ir - 14), r.iy + g.y * (r.ir - 14));
      }
      const s = Storage.getSettings();
      if (r.offText) r.offText.setText(s.gyro ? '' : 'Гироскоп выключен');
    }
    // Фон живёт своей жизнью
    this.background.update(delta, CFG.world.speedStart);
    const shipY = 250 + Math.sin(time / 600) * 8;
    this.menuShip.y = shipY;
    this.menuGlow.y = shipY;
    this.flame.y = shipY;
  }
}
