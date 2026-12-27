// Управление: виртуальный джойстик (левая половина экрана) + стрельба тапом (правая),
// а также клавиатура и мышь для компьютера.

class Controls {
  constructor(scene) {
    this.scene = scene;

    // Результат опроса для игровой сцены
    this.vx = 0; // -1..1
    this.vy = 0; // -1..1
    this.firing = false;
    this.aimX = GAME_WIDTH;
    this.aimY = GAME_HEIGHT / 2;

    // Служебное состояние
    this.stickPointerId = null;
    this.firePointerId = null;
    this.stickOrigin = { x: 0, y: 0 };
    // Мобильное устройство: телефон/планшет. На ПК джойстик не нужен.
    const dev = scene.sys.game.device;
    this.isMobileDevice = !!(dev.os.android || dev.os.iOS || dev.os.iPad);

    // Несколько указателей нужны, чтобы можно было одновременно вести джойстик и стрелять
    scene.input.addPointer(2);

    // Клавиатура (только на устройствах с клавиатурой)
    this.keys = null;
    if (scene.input.keyboard) {
      this.keys = scene.input.keyboard.addKeys({
        up: Phaser.Input.Keyboard.KeyCodes.W,
        down: Phaser.Input.Keyboard.KeyCodes.S,
        left: Phaser.Input.Keyboard.KeyCodes.A,
        right: Phaser.Input.Keyboard.KeyCodes.D,
        upArrow: Phaser.Input.Keyboard.KeyCodes.UP,
        downArrow: Phaser.Input.Keyboard.KeyCodes.DOWN,
        leftArrow: Phaser.Input.Keyboard.KeyCodes.LEFT,
        rightArrow: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        space: Phaser.Input.Keyboard.KeyCodes.SPACE
      });
    }

    // Визуал джойстика (скрыт, пока не тронули экран)
    this.stickBase = scene.add
      .circle(0, 0, CFG.stick.radius, 0x2a3234, 0.12)
      .setStrokeStyle(2, CFG.colors.metalLight, 0.5)
      .setScrollFactor(0)
      .setDepth(60)
      .setVisible(false);

    this.stickKnob = scene.add
      .circle(0, 0, CFG.stick.knobRadius, CFG.colors.accent, 0.22)
      .setStrokeStyle(2, CFG.colors.accentWarm, 0.85)
      .setScrollFactor(0)
      .setDepth(61)
      .setVisible(false);

    // Обработчики указателей
    this._onDown = this._handleDown.bind(this);
    this._onMove = this._handleMove.bind(this);
    this._onUp = this._handleUp.bind(this);

    scene.input.on('pointerdown', this._onDown);
    scene.input.on('pointermove', this._onMove);
    scene.input.on('pointerup', this._onUp);
    scene.input.on('pointerupoutside', this._onUp);

    // Гироскоп: подхватываем настройку и калибруемся на старте забега
    Gyro.init();
    Gyro.calibrate();
    // На iOS разрешение спрашивается только по жесту: если в меню его
    // не спросили (например, старт сразу в игре), спросим при первом касании
    this._gyroAsk = null;
    if (
      Gyro.supported && Gyro.enabled && window.isSecureContext &&
      !Gyro._permissionGranted && !Gyro.hasData
    ) {
      this._gyroAsk = () => {
        window.removeEventListener('touchend', this._gyroAsk, true);
        window.removeEventListener('click', this._gyroAsk, true);
        this._gyroAsk = null;
        Gyro.requestAndEnable();
      };
      window.addEventListener('touchend', this._gyroAsk, true);
      window.addEventListener('click', this._gyroAsk, true);
    }

    // Убираем обработчики при уничтожении сцены
    scene.events.once('shutdown', () => this.destroy());
    scene.events.once('destroy', () => this.destroy());
  }

  // Левая зона — джойстик, правая — стрельба
  _isStickZone(pointer) {
    return pointer.x < CFG.stick.zoneWidth;
  }

  _handleDown(pointer) {
    Sfx.unlock();

    // Игра на паузе, закончена или ещё не начата — ввод игнорируем
    if (this.scene.isPaused || this.scene.isOver) return;

    // Правый верхний угол занят кнопкой паузы — туда не стреляем
    if (pointer.y < 62 && pointer.x > GAME_WIDTH - 74) return;

    // Джойстик включаем только для настоящих касаний.
    // На компьютере мышь всегда стреляет (даже если ноутбук умеет touch).
    const useStick = pointer.wasTouch || this.isMobileDevice;

    if (useStick && this._isStickZone(pointer) && this.stickPointerId === null) {
      this.stickPointerId = pointer.id;
      this.stickOrigin.x = pointer.x;
      this.stickOrigin.y = pointer.y;
      this.stickBase.setPosition(pointer.x, pointer.y).setVisible(true);
      this.stickKnob.setPosition(pointer.x, pointer.y).setVisible(true);
      this._updateStick(pointer);
      return;
    }

    // Стрельба: тап/клик по любой другой точке экрана
    if (this.firePointerId === null) {
      this.firePointerId = pointer.id;
      this.firing = true;
      this.aimX = pointer.x;
      this.aimY = pointer.y;
    }
  }

  _handleMove(pointer) {
    if (pointer.id === this.stickPointerId) {
      this._updateStick(pointer);
    }
    if (pointer.id === this.firePointerId) {
      // Ведём палец/мышь — прицел следует за ним
      this.aimX = pointer.x;
      this.aimY = pointer.y;
    }
  }

  _handleUp(pointer) {
    if (pointer.id === this.stickPointerId) {
      this.stickPointerId = null;
      this.vx = 0;
      this.vy = 0;
      this.stickBase.setVisible(false);
      this.stickKnob.setVisible(false);
    }
    if (pointer.id === this.firePointerId) {
      this.firePointerId = null;
      // Огонь мог остаться включён пробелом — пересчитаем на следующем кадре
      this.firing = this.keys && this.keys.space.isDown;
    }
  }

  // Пересчитывает вектор движения по позиции указателя
  _updateStick(pointer) {
    const dx = pointer.x - this.stickOrigin.x;
    const dy = pointer.y - this.stickOrigin.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const maxDist = CFG.stick.radius;

    // Ограничиваем кноб кругом
    const clampedDist = Math.min(dist, maxDist);
    const angle = Math.atan2(dy, dx);
    this.stickKnob.setPosition(
      this.stickOrigin.x + Math.cos(angle) * clampedDist,
      this.stickOrigin.y + Math.sin(angle) * clampedDist
    );

    // Нормируем в -1..1 с мёртвой зоной
    if (dist < maxDist * CFG.stick.deadZone) {
      this.vx = 0;
      this.vy = 0;
      return;
    }
    const norm = Math.min(dist / maxDist, 1);
    this.vx = Math.cos(angle) * norm;
    this.vy = Math.sin(angle) * norm;
  }

  // Итоговый вектор направления стрельбы (единичный)
  getAimVector(fromX, fromY) {
    let dx = this.aimX - fromX;
    let dy = this.aimY - fromY;
    const len = Math.sqrt(dx * dx + dy * dy);
    // Если прицел слишком близко к кораблю — стреляем вправо
    if (len < 24) return { x: 1, y: 0 };
    return { x: dx / len, y: dy / len };
  }

  // Вызывается каждый кадр из игровой сцены
  update() {
    if (!this.keys) return;

    // Клавиатурное движение суммируем с джойстиком
    let kx = 0;
    let ky = 0;
    if (this.keys.left.isDown || this.keys.leftArrow.isDown) kx -= 1;
    if (this.keys.right.isDown || this.keys.rightArrow.isDown) kx += 1;
    if (this.keys.up.isDown || this.keys.upArrow.isDown) ky -= 1;
    if (this.keys.down.isDown || this.keys.downArrow.isDown) ky += 1;

    if (kx !== 0 || ky !== 0) {
      // Клавиатура важнее всего остального
      const len = Math.sqrt(kx * kx + ky * ky);
      this.vx = kx / len;
      this.vy = ky / len;
    } else if (this.stickPointerId !== null) {
      // Палец на джойстике — джойстик важнее гироскопа (значения уже записаны в _updateStick)
    } else if (Gyro.enabled) {
      // Гироскоп: наклон телефона двигает корабль
      const g = Gyro.update(this.scene.game.loop.delta);
      this.vx = g.x;
      this.vy = g.y;
    } else {
      this.vx = 0;
      this.vy = 0;
    }

    // Пробел — огонь вперёд
    const spaceDown = this.keys.space.isDown;
    if (spaceDown && this.scene.player) {
      this.aimX = this.scene.player.x + 300;
      this.aimY = this.scene.player.y;
    }

    // Огонь активен, пока держим палец на правой зоне или пробел
    this.firing = this.firePointerId !== null || spaceDown;
  }

  destroy() {
    if (this._gyroAsk) {
      window.removeEventListener('touchend', this._gyroAsk, true);
      window.removeEventListener('click', this._gyroAsk, true);
      this._gyroAsk = null;
    }
    const input = this.scene.input;
    if (input) {
      input.off('pointerdown', this._onDown);
      input.off('pointermove', this._onMove);
      input.off('pointerup', this._onUp);
      input.off('pointerupoutside', this._onUp);
    }
    if (this.stickBase) this.stickBase.destroy();
    if (this.stickKnob) this.stickKnob.destroy();
  }
}
