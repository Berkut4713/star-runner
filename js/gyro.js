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
// - Оси: телефон в ландшафте повёрнут на 90 градусов, поэтому вектор «вверх»
//   переводится в экранные оси через угол поворота экрана, а углы наклона считаются
//   как поворот вектора относительно нейтрали в двух плоскостях экрана. Это
//   устойчивее старой формулы через atan2: не скачет, когда телефон держат плашмя.
// - Автонастройка: нейтральное положение (ноль) запоминается автоматически
//   при включении, старте игры и выходе из паузы; пока наклон в пределах
//   мёртвой зоны, ноль медленно подтягивается к текущему (компенсация дрейфа).
// - Пользовательские настройки (перестановка осей и инверсия) хранятся в Storage
//   и меняются в меню кнопкой НАСТРОЙКА.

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
  _cur: null, // текущий вектор «вверх» в экранных осях { r, u, o }
  _neutralVec: null, // нейтральный вектор «вверх» в экранных осях
  _calibrated: false, // запомнена ли нейтраль
  _out: { x: 0, y: 0 }, // сглаженный вектор движения -1..1
  _signalTimer: null, // таймер проверки, пришли ли данные после включения
  _lastEvent: null, // последние сырые значения для диагностики
  _lastError: null, // последняя ошибка запроса разрешения (для диагностики)
  _permissionGranted: false, // разрешение уже получено в этой сессии

  // Пользовательские настройки осей (читаются из Storage)
  swap: false, // поменять оси местами: наклон в стороны -> вперёд/назад
  invX: false, // инвертировать движение вперёд/назад
  invY: false, // инвертировать движение вверх/вниз

  // Перечитывает пользовательские настройки осей из хранилища
  loadSettings() {
    const s = Storage.getSettings();
    this.swap = !!s.gyroSwap;
    this.invX = !!s.gyroInvX;
    this.invY = !!s.gyroInvY;
  },

  // Синхронизация с настройкой из хранилища (вызывается при старте сцены)
  init() {
    this.loadSettings();
    const want = !!Storage.getSettings().gyro && this.supported;
    this.enabled = want;
    if (this.enabled) {
      this.reason = window.isSecureContext ? (this.hasData ? 'ok' : 'pending') : 'insecure';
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
      this._permissionGranted = true;
      this._calibrated = false;
      this._neutralVec = null;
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
    this._cur = null;
    this._neutralVec = null;
    this._calibrated = false;
    this.hasData = false;
    this.source = '';
    this._lastEvent = null;
  },

  // Запоминает текущее положение телефона как нейтральное (автокалибровка).
  // Вызывается при старте игры и при выходе из паузы.
  calibrate() {
    this._calibrated = false;
    this._neutralVec = null;
    this._out.x = 0;
    this._out.y = 0;
  },

  // Нужно ли спрашивать разрешение у пользователя (iOS 13+)
  _needsPermission() {
    const DOE = window.DeviceOrientationEvent;
    return !!(DOE && typeof DOE.requestPermission === 'function');
  },

  // Подпись для кнопки в меню
  menuLabel() {
    if (Storage.getSettings().gyro) {
      if (this.reason === 'nosignal') return 'ГИРОСКОП: НЕТ СИГНАЛА';
      if (this.reason === 'denied') return 'ГИРОСКОП: ЗАПРЕЩЕНО';
      if (this.reason === 'insecure') return 'ГИРОСКОП: НУЖЕН HTTPS';
      if (!this.hasData && this.reason === 'pending' && this._needsPermission() && !this._permissionGranted) {
        return 'ГИРОСКОП: РАЗРЕШИТЬ';
      }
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
      ' out=' + Number(this._out.x.toFixed(2)) + ',' + Number(this._out.y.toFixed(2)) +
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

  // Перевод вектора «вверх» из осей устройства в экранные оси
  _applyUpVector(u, source) {
    const t = (this._screenAngleDeg() * Math.PI) / 180;
    const cs = Math.cos(t);
    const sn = Math.sin(t);
    // Экранные оси: r — вправо, u — вверх, o — из экрана на зрителя
    const r = u.x * cs - u.y * sn;
    const up = u.x * sn + u.y * cs;
    const out = u.z;

    this._cur = { r: r, u: up, o: out };
    this.source = source;
    if (!this.hasData) {
      this.hasData = true;
      this._stopSignalTimer();
      if (this.reason === 'pending' || this.reason === 'nosignal') this.reason = 'ok';
    }

    // Автокалибровка: первое событие после включения/старта задаёт ноль
    if (!this._calibrated || !this._neutralVec) {
      this._neutralVec = { r: r, u: up, o: out };
      this._calibrated = true;
    }
  },

  // Пересчёт в игровой вектор движения (-1..1). Вызывается каждый кадр.
  update(dtMs) {
    const out = this._out;
    if (!this.enabled || !this._cur || !this._neutralVec || !this._calibrated) {
      out.x = 0;
      out.y = 0;
      return out;
    }

    const cfg = CFG.gyro;
    const dt = Math.max(0, Math.min(0.1, (dtMs || 16) / 1000));
    const n = this._neutralVec;
    const c = this._cur;

    // Угол наклона вокруг нормали экрана (в плоскости «право-верх»):
    // roll > 0 — правый край телефона опущен вниз
    const roll = Math.atan2(n.r * c.u - n.u * c.r, n.r * c.r + n.u * c.u);
    // Угол наклона в плоскости «верх-наружу»:
    // pitch > 0 — верх телефона от себя (экран наклоняется к земле)
    const pitch = Math.atan2(n.u * c.o - n.o * c.u, n.u * c.u + n.o * c.o);

    // Автоподстройка нуля: пока наклон в пределах мёртвой зоны, нейтраль
    // медленно подтягивается к текущему положению — дрейф датчика не копится.
    const dead = (cfg.deadZoneDeg * Math.PI) / 180;
    const autoRange = (cfg.autoZeroRangeDeg * Math.PI) / 180;
    const zeroStep = Math.min(1, cfg.autoZeroRate * dt);
    if (Math.abs(roll) < autoRange && Math.abs(pitch) < autoRange) {
      n.r += (c.r - n.r) * zeroStep;
      n.u += (c.u - n.u) * zeroStep;
      n.o += (c.o - n.o) * zeroStep;
      // Держим нейтральный вектор единичным
      const len = Math.sqrt(n.r * n.r + n.u * n.u + n.o * n.o) || 1;
      n.r /= len;
      n.u /= len;
      n.o /= len;
    }

    // Нормализация с мёртвой зоной, максимальным углом и нелинейностью (expo):
    // около нуля отклик мягче — легче целиться, к краю выходит на полную скорость.
    // Предельный угол для вертикали меньше: наклон «от себя/к себе» физически
    // удерживается в меньшем диапазоне, чем «в стороны».
    const expo = cfg.expo > 0 ? cfg.expo : 1;
    const norm = (v, maxAngleDeg) => {
      const maxAngle = (maxAngleDeg * Math.PI) / 180;
      const span = Math.max(0.0001, maxAngle - dead);
      const a = Math.abs(v);
      if (a <= dead) return 0;
      const k = Math.min(1, (a - dead) / span);
      const val = Math.pow(k, expo);
      return v < 0 ? -val : val;
    };

    // Базовое сопоставление (как у большинства мобильных игр):
    // наклон в стороны (roll) — влево/вправо по экрану,
    // наклон от себя/к себе (pitch) — вверх/вниз по экрану.
    // Верх телефона от себя — корабль вверх, к себе — вниз.
    let gx = norm(roll, cfg.maxAngleX || 28);
    let gy = -norm(pitch, cfg.maxAngleY || 18);
    if (this.swap) {
      const t = gx;
      gx = gy;
      gy = t;
    }
    if (this.invX) gx = -gx;
    if (this.invY) gy = -gy;
    if (cfg.invertX) gx = -gx;
    if (cfg.invertY) gy = -gy;

    // Сглаживание, чтобы дрожь рук не дёргала корабль
    const sm = Math.max(0.05, Math.min(1, cfg.smooth));
    out.x += (gx - out.x) * sm;
    out.y += (gy - out.y) * sm;
    return out;
  }
};
