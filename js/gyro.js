// Управление наклоном телефона (гироскоп / датчик ориентации).
// Работает как дополнение к джойстику: если палец на левой зоне — рулит джойстик,
// если левая зона свободна — корабль слушается наклона телефона.
//
// Что важно знать:
// - На iPhone и в Chrome на Android датчики доступны только в secure context
//   (https:// или http://localhost). По локальному http://192.168.x.x не заработает.
// - На iOS 13+ нужно разрешение пользователя: DeviceOrientationEvent.requestPermission()
//   и DeviceMotionEvent.requestPermission() можно вызвать только из жеста (нажатия кнопки).
// - Основной источник — события orientation (beta/gamma). Если их нет, берём
//   акселерометр из devicemotion (вектор силы тяжести): наклон считается от нейтрали,
//   поэтому инверсия знака на разных платформах не мешает.
// - Оси: телефон в ландшафте повёрнут на 90 градусов, поэтому beta/gamma
//   пересчитываются в экранные оси через угол поворота экрана.
// - Автонастройка: нейтральное положение (ноль) запоминается автоматически
//   при включении, старте игры и выходе из паузы; пока наклон небольшой,
//   ноль медленно подтягивается к текущему положению (компенсация дрейфа).
// - Мёртвая зона и максимальный угол наклона задаются в CFG.gyro.

const Gyro = {
  // Поддерживает ли браузер хоть какой-то датчик наклона
  supported:
    typeof window !== 'undefined' &&
    ('DeviceOrientationEvent' in window || 'DeviceMotionEvent' in window),

  enabled: false, // активен ли гироскоп сейчас
  hasData: false, // пришло ли уже хотя бы одно событие датчика
  reason: 'idle', // причина текущего состояния (для подписи и диагностики)
  source: '', // откуда пришли данные: 'orientation' или 'motion'

  _listening: false, // подписаны ли на события
  _bound: null, // обработчик deviceorientation
  _boundMotion: null, // обработчик devicemotion
  _raw: null, // последние углы в экранных осях { roll, pitch } в радианах
  _neutral: { roll: 0, pitch: 0 }, // запомненное нейтральное положение
  _calibrated: false, // запомнена ли нейтраль
  _out: { x: 0, y: 0 }, // сглаженный вектор движения -1..1
  _signalTimer: null, // таймер проверки, пришли ли данные после включения
  _lastEvent: null, // последние сырые значения для диагностики
  _lastError: null, // последняя ошибка запроса разрешения (для диагностики)

  // Синхронизация с настройкой из хранилища (вызывается при старте сцены)
  init() {
    const want = !!Storage.getSettings().gyro && this.supported;
    this.enabled = want;
    if (this.enabled) {
      this.reason = window.isSecureContext ? 'pending' : 'insecure';
      this._listen();
    } else {
      this._unlisten();
    }
  },

  // Включение по нажатию (нужно для запроса разрешения на iOS).
  // Возвращает Promise<boolean>: true — гироскоп включён.
  requestAndEnable() {
    if (!this.supported) {
      this.reason = 'unsupported';
      return Promise.resolve(false);
    }
    if (!window.isSecureContext) {
      this.reason = 'insecure';
      return Promise.resolve(false);
    }

    // requestPermission обязан вызываться сразу из обработчика касания (без await до него),
    // поэтому запускаем оба запроса синхронно в этом же стеке вызовов.
    this._lastError = null;
    const ask = (name, EventClass) => {
      if (!EventClass) return Promise.resolve('granted');
      if (typeof EventClass.requestPermission !== 'function') return Promise.resolve('granted');
      try {
        return Promise.resolve(EventClass.requestPermission()).then(
          (r) => r,
          (err) => {
            this._lastError = name + ':' + ((err && err.name) || 'reject') + ':' + ((err && err.message) || '');
            return 'denied';
          }
        );
      } catch (e) {
        this._lastError = name + ':sync:' + ((e && e.message) || '');
        return Promise.resolve('denied');
      }
    };
    const p1 = ask('orient', window.DeviceOrientationEvent);
    const p2 = ask('motion', window.DeviceMotionEvent);

    this.reason = 'pending';
    return Promise.all([p1, p2]).then((results) => {
      const granted = results.some((r) => r === 'granted');
      if (!granted) {
        this.reason = 'denied';
        try {
          console.warn(
            '[Star Runner] гироскоп: доступ запрещён (' + results.join(',') + ') ' + (this._lastError || '')
          );
        } catch (e) {}
        return false;
      }
      Storage.setGyro(true);
      this.enabled = true;
      this._calibrated = false;
      this._out.x = 0;
      this._out.y = 0;
      this.reason = 'pending';
      this._listen();
      // Если через 2 секунды события так и не пришли — покажем «НЕТ СИГНАЛА»
      this._startSignalTimer();
      return true;
    });
  },

  // Выключение гироскопа
  disable() {
    Storage.setGyro(false);
    this.enabled = false;
    this.reason = 'idle';
    this._unlisten();
    this._out.x = 0;
    this._out.y = 0;
    this._calibrated = false;
  },

  // Проверка, поступают ли данные после включения
  _startSignalTimer() {
    this._stopSignalTimer();
    this._signalTimer = setTimeout(() => {
      this._signalTimer = null;
      if (this.enabled && !this.hasData) {
        this.reason = 'nosignal';
        try {
          console.warn('[Star Runner] гироскоп: события датчика не приходят');
        } catch (e) {}
      }
    }, 2000);
  },

  _stopSignalTimer() {
    if (this._signalTimer) {
      clearTimeout(this._signalTimer);
      this._signalTimer = null;
    }
  },

  // Подписка на события датчиков
  _listen() {
    if (this._listening) return;
    if (!this._bound) this._bound = (e) => this._onOrientation(e);
    if (!this._boundMotion) this._boundMotion = (e) => this._onMotion(e);
    window.addEventListener('deviceorientation', this._bound, false);
    window.addEventListener('devicemotion', this._boundMotion, false);
    this._listening = true;
  },

  // Отписка от событий
  _unlisten() {
    this._stopSignalTimer();
    if (!this._listening) return;
    window.removeEventListener('deviceorientation', this._bound, false);
    window.removeEventListener('devicemotion', this._boundMotion, false);
    this._listening = false;
    this._raw = null;
    this.hasData = false;
    this.source = '';
    this._lastEvent = null;
  },

  // Запоминает текущее положение телефона как нейтральное (автокалибровка).
  // Вызывается при старте игры и при выходе из паузы.
  calibrate() {
    this._calibrated = false;
    this._out.x = 0;
    this._out.y = 0;
  },

  // Подпись для кнопки в меню
  menuLabel() {
    if (Storage.getSettings().gyro) {
      if (this.reason === 'nosignal') return 'ГИРОСКОП: НЕТ СИГНАЛА';
      return 'ГИРОСКОП: ВКЛ';
    }
    if (this.reason === 'denied') return 'ГИРОСКОП: ЗАПРЕЩЕНО';
    if (this.reason === 'insecure') return 'ГИРОСКОП: НУЖЕН HTTPS';
    if (this.reason === 'unsupported') return 'ГИРОСКОП: НЕТ ДАТЧИКА';
    return 'ГИРОСКОП: ВЫКЛ';
  },

  // Строка диагностики для ?debug=1
  debugInfo() {
    return (
      'gyro[' +
      'enabled=' + this.enabled +
      ' data=' + this.hasData +
      ' reason=' + this.reason +
      ' source=' + (this.source || '-') +
      ' secure=' + !!window.isSecureContext +
      ' raw=' + (this._lastEvent ? this._lastEvent : '-') +
      ' err=' + (this._lastError || '-') +
      ']'
    );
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

  // Событие датчика ориентации (основной источник)
  _onOrientation(e) {
    if (!this.enabled) return;
    if (e.beta === null || e.gamma === null || e.beta === undefined || e.gamma === undefined) return;
    this._lastEvent = 'o beta=' + Math.round(e.beta) + ' gamma=' + Math.round(e.gamma);
    this._applyUpVector(this._upVector(e.beta, e.gamma), 'orientation');
  },

  // Событие акселерометра (запасной источник, если orientation молчит).
  // Сила тяжести в системе устройства: в покое ускорение направлено «вверх» по
  // отношению к земле, знак на разных платформах бывает разный, но при расчёте
  // наклона от нейтрали это не важно.
  _onMotion(e) {
    if (!this.enabled) return;
    if (this.source === 'orientation') return; // ориентация точнее — её не перебиваем
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.y === null || a.z === null) return;
    if (a.x === undefined || a.y === undefined || a.z === undefined) return;
    const len = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
    if (len < 1) return; // телефон в свободном падении — данных о наклоне нет
    this._lastEvent = 'm ' + Math.round(a.x) + ',' + Math.round(a.y) + ',' + Math.round(a.z);
    this._applyUpVector({ x: a.x / len, y: a.y / len, z: a.z / len }, 'motion');
  },

  // Пересчёт вектора «вверх» из осей устройства в наклон по осям экрана
  _applyUpVector(u, source) {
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
    this.source = source;
    if (!this.hasData) {
      this.hasData = true;
      this._stopSignalTimer();
      if (this.reason === 'pending' || this.reason === 'nosignal') this.reason = 'ok';
    }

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
