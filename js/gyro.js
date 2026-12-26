// Управление наклоном телефона (гироскоп / датчик ориентации).
// Работает как дополнение к джойстику: если палец на левой зоне — рулит джойстик,
// если левая зона свободна — корабль слушается наклона телефона.
//
// Что важно знать:
// - На iPhone и в Chrome на Android события orientation доступны только в secure context
//   (https:// или http://localhost). По локальному http://192.168.x.x датчик не заработает.
// - На iOS 13+ нужно разрешение пользователя: DeviceOrientationEvent.requestPermission()
//   можно вызвать только из жеста (нажатия кнопки в меню).
// - Оси: телефон в ландшафте повёрнут на 90 градусов, поэтому beta/gamma
//   пересчитываются в экранные оси через угол поворота экрана.
// - Автонастройка: нейтральное положение (ноль) запоминается автоматически
//   при включении, старте игры и выходе из паузы; пока наклон небольшой,
//   ноль медленно подтягивается к текущему положению (компенсация дрейфа).
// - Мёртвая зона и максимальный угол наклона задаются в CFG.gyro.

const Gyro = {
  // Поддерживает ли браузер датчик ориентации
  supported: typeof window !== 'undefined' && 'DeviceOrientationEvent' in window,

  enabled: false, // активен ли гироскоп сейчас
  hasData: false, // пришло ли уже хотя бы одно событие датчика

  _listening: false, // подписаны ли на событие
  _bound: null, // ссылка на обработчик (для снятия)
  _raw: null, // последние углы в экранных осях { roll, pitch } в радианах
  _neutral: { roll: 0, pitch: 0 }, // запомненное нейтральное положение
  _calibrated: false, // запомнена ли нейтраль
  _out: { x: 0, y: 0 }, // сглаженный вектор движения -1..1

  // Синхронизация с настройкой из хранилища (вызывается при старте сцены)
  init() {
    const want = this.supported && Storage.getSettings().gyro;
    this.enabled = !!want;
    if (this.enabled) this._listen();
    else this._unlisten();
  },

  // Включение по нажатию (нужно для запроса разрешения на iOS).
  // Возвращает Promise<boolean>: true — гироскоп включён.
  requestAndEnable() {
    if (!this.supported) return Promise.resolve(false);
    const DOE = window.DeviceOrientationEvent;
    // requestPermission обязан вызваться сразу из обработчика касания (без await до него)
    let request;
    if (DOE && typeof DOE.requestPermission === 'function') {
      try {
        request = DOE.requestPermission();
      } catch (e) {
        return Promise.resolve(false);
      }
    } else {
      request = Promise.resolve('granted');
    }
    return Promise.resolve(request)
      .then((res) => {
        if (res !== 'granted') {
          try {
            console.warn('[Star Runner] гироскоп: браузер отказал в доступе (' + res + ')');
          } catch (e) {}
          return false;
        }
        Storage.setGyro(true);
        this.enabled = true;
        this._calibrated = false;
        this._out.x = 0;
        this._out.y = 0;
        this._listen();
        return true;
      })
      .catch((e) => {
        try {
          console.warn('[Star Runner] гироскоп: ошибка запроса разрешения: ' + (e && e.message));
        } catch (e2) {}
        return false;
      });
  },

  // Выключение гироскопа
  disable() {
    Storage.setGyro(false);
    this.enabled = false;
    this._unlisten();
    this._out.x = 0;
    this._out.y = 0;
    this._calibrated = false;
  },

  // Подписка на события датчика
  _listen() {
    if (this._listening) return;
    if (!this._bound) this._bound = (e) => this._onOrientation(e);
    window.addEventListener('deviceorientation', this._bound, false);
    this._listening = true;
  },

  // Отписка от событий
  _unlisten() {
    if (!this._listening) return;
    window.removeEventListener('deviceorientation', this._bound, false);
    this._listening = false;
    this._raw = null;
    this.hasData = false;
  },

  // Запоминает текущее положение телефона как нейтральное (автокалибровка).
  // Вызывается при старте игры и при выходе из паузы.
  calibrate() {
    this._calibrated = false;
    this._out.x = 0;
    this._out.y = 0;
  },

  // Угол поворота экрана в градусах (0 — портрет, 90/270 — ландшафт)
  _screenAngleDeg() {
    let a = 0;
    try {
      if (window.screen && window.screen.orientation &&
          typeof window.screen.orientation.angle === 'number') {
        a = window.screen.orientation.angle;
      } else if (typeof window.orientation === 'number') {
        a = window.orientation;
      }
    } catch (e) {
      a = 0;
    }
    return ((a % 360) + 360) % 360;
  },

  // Перевод beta/gamma в вектор «вверх» в системе координат устройства.
  // Формула не зависит от alpha и устойчива к повороту телефона в ландшафт.
  _upVector(betaDeg, gammaDeg) {
    const b = (betaDeg * Math.PI) / 180;
    const g = (gammaDeg * Math.PI) / 180;
    return {
      x: -Math.cos(b) * Math.sin(g),
      y: Math.sin(b),
      z: Math.cos(b) * Math.cos(g)
    };
  },

  // Событие датчика ориентации
  _onOrientation(e) {
    if (!this.enabled) return;
    if (e.beta === null || e.gamma === null || e.beta === undefined || e.gamma === undefined) return;

    const u = this._upVector(e.beta, e.gamma);
    // Экранные оси в системе устройства: правая и верхняя
    const t = (this._screenAngleDeg() * Math.PI) / 180;
    const cs = Math.cos(t);
    const sn = Math.sin(t);
    const sRight = u.x * cs - u.y * sn; // проекция «вверх» на правую ось экрана
    const sUp = u.x * sn + u.y * cs; // проекция на верхнюю ось экрана
    const sOut = u.z; // проекция на нормаль экрана (наружу)

    // roll — «как руль»: наклон влево-вправо в плоскости экрана
    // pitch — «от себя/к себе»: наклон верхнего края телефона
    const roll = Math.atan2(-sRight, sUp);
    const pitch = Math.atan2(sOut, sUp);

    this._raw = { roll: roll, pitch: pitch };
    this.hasData = true;

    // Автокалибровка: первое событие после включения/старта задаёт ноль
    if (!this._calibrated) {
      this._neutral.roll = roll;
      this._neutral.pitch = pitch;
      this._calibrated = true;
    }
  },

  // Пересчёт в игровой вектор движения (-1..1). Вызывается каждый кадр.
  update(dtMs) {
    const out = this._out;
    if (!this.enabled || !this._raw || !this._calibrated) {
      out.x = 0;
      out.y = 0;
      return out;
    }

    const cfg = CFG.gyro;
    const dt = Math.max(0, Math.min(0.1, (dtMs || 16) / 1000));

    // Отклонение от нейтрали с приведением угла в [-pi, pi]
    let dRoll = this._raw.roll - this._neutral.roll;
    let dPitch = this._raw.pitch - this._neutral.pitch;
    dRoll = Math.atan2(Math.sin(dRoll), Math.cos(dRoll));
    dPitch = Math.atan2(Math.sin(dPitch), Math.cos(dPitch));

    // Автоподстройка нуля: пока наклон небольшой, нейтраль медленно следует
    // за текущим положением — дрейф датчика и смена хвата не копятся.
    const autoRange = (cfg.autoZeroRangeDeg * Math.PI) / 180;
    const zeroStep = Math.min(1, cfg.autoZeroRate * dt);
    if (Math.abs(dRoll) < autoRange) this._neutral.roll += dRoll * zeroStep;
    if (Math.abs(dPitch) < autoRange) this._neutral.pitch += dPitch * zeroStep;

    // Нормализация с мёртвой зоной и максимальным углом
    const dead = (cfg.deadZoneDeg * Math.PI) / 180;
    const maxAngle = (cfg.maxAngleDeg * Math.PI) / 180;
    const span = Math.max(0.0001, maxAngle - dead);
    const norm = (v) => {
      const a = Math.abs(v);
      if (a <= dead) return 0;
      const k = Math.min(1, (a - dead) / span);
      return v < 0 ? -k : k;
    };

    // Наклон от себя (верх телефона дальше) — вперёд;
    // правый край вниз — корабль вниз (как будто телефон — это горизонт).
    let gx = norm(dPitch);
    let gy = norm(dRoll);
    if (cfg.invertX) gx = -gx;
    if (cfg.invertY) gy = -gy;

    // Сглаживание, чтобы дрожь рук не дёргала корабль
    const sm = Math.max(0.05, Math.min(1, cfg.smooth));
    out.x += (gx - out.x) * sm;
    out.y += (gy - out.y) * sm;
    return out;
  }
};
