// Звук в стиле «Чужих»: синтез на WebAudio, без аудиофайлов.
// Работает в браузере и в iOS Safari (контекст создаём после первого касания).
//
// Что внутри:
// - импульсная винтовка: короткая очередь с металлическим щелчком;
// - motion tracker: «пинг» с эхом, чем ближе ксеноморф, тем чаще и громче;
// - сирена тревоги, шипение разгерметизации, скрежет ксеноморфа;
// - фоновый эмбиент: низкий гул «Ностромо» и редкие металлические скрипы.

const Sfx = {
  ctx: null,
  master: null,
  enabled: true,
  ambientEnabled: true,
  _lastShoot: 0,
  _lastScreech: 0,
  _ambient: null,
  _thrust: null,
  _laser: null,

  init() {
    const settings = Storage.getSettings();
    this.enabled = settings.sound;
    this.ambientEnabled = settings.ambient;
    // AudioContext создаём внутри пользовательского жеста (иначе iOS его блокирует)
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.4;
      this.master.connect(this.ctx.destination);
    } catch (e) {
      this.ctx = null;
    }
  },

  // Разблокировка звука по первому тапу/клику
  unlock() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  },

  setEnabled(value) {
    this.enabled = !!value;
    Storage.setSound(this.enabled);
    if (this.enabled) {
      this.unlock();
    } else {
      this.ambientStop();
      this.laserStop();
    }
  },

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  },

  // --- Эмбиент ------------------------------------------------------

  // Только сохраняет настройку и глушит гул при выключении.
  // Запуск эмбиента — задача игровой сцены (в меню он не нужен).
  setAmbient(value) {
    this.ambientEnabled = !!value;
    Storage.setAmbient(this.ambientEnabled);
    if (!this.ambientEnabled) this.ambientStop();
  },

  toggleAmbient() {
    this.setAmbient(!this.ambientEnabled);
    return this.ambientEnabled;
  },

  // Низкий гул корабля: два расстроенных генератора + шум вентиляции
  ambientStart() {
    if (!this.enabled || !this.ambientEnabled) return;
    this.unlock();
    if (!this.ctx || this._ambient) return;

    const now = this.ctx.currentTime;
    const bus = this.ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.exponentialRampToValueAtTime(0.09, now + 1.5);
    bus.connect(this.master);

    // Гул: синус 42 Гц + пила 63 Гц через низкий фильтр
    const hum1 = this.ctx.createOscillator();
    hum1.type = 'sine';
    hum1.frequency.value = 42;
    const hum1Gain = this.ctx.createGain();
    hum1Gain.gain.value = 0.5;
    hum1.connect(hum1Gain);
    hum1Gain.connect(bus);

    const hum2 = this.ctx.createOscillator();
    hum2.type = 'sawtooth';
    hum2.frequency.value = 63;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 170;
    const hum2Gain = this.ctx.createGain();
    hum2Gain.gain.value = 0.22;
    hum2.connect(lp);
    lp.connect(hum2Gain);
    hum2Gain.connect(bus);

    // Шум вентиляции: длинный буфер в цикле
    const frames = Math.floor(this.ctx.sampleRate * 2);
    const buffer = this.ctx.createBuffer(1, frames, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < frames; i++) {
      // Мягкий коричневый шум вместо резкого белого
      last = (last + (Math.random() * 2 - 1) * 0.02) * 0.995;
      data[i] = last;
    }
    const air = this.ctx.createBufferSource();
    air.buffer = buffer;
    air.loop = true;
    const airFilter = this.ctx.createBiquadFilter();
    airFilter.type = 'lowpass';
    airFilter.frequency.value = 320;
    const airGain = this.ctx.createGain();
    airGain.gain.value = 0.5;
    air.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(bus);

    hum1.start(now);
    hum2.start(now);
    air.start(now);

    // Редкие металлические скрипы корпуса
    const creak = () => {
      if (!this._ambient) return;
      this._creak();
      this._ambient.timer = setTimeout(creak, 6000 + Math.random() * 9000);
    };
    const timer = setTimeout(creak, 4000 + Math.random() * 5000);

    this._ambient = {
      bus: bus,
      nodes: [hum1, hum2, air],
      timer: timer,
      stopTimer: null
    };
  },

  ambientStop() {
    if (!this._ambient || !this.ctx) return;
    const a = this._ambient;
    this._ambient = null;
    clearTimeout(a.timer);
    const now = this.ctx.currentTime;
    try {
      a.bus.gain.cancelScheduledValues(now);
      a.bus.gain.setValueAtTime(Math.max(0.0001, a.bus.gain.value), now);
      a.bus.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    } catch (e) {
      // узел уже мог быть отключён
    }
    setTimeout(() => {
      a.nodes.forEach((n) => {
        try {
          n.stop();
        } catch (e) {
          // уже остановлен
        }
      });
    }, 500);
  },

  // --- Двигатель игрока ---------------------------------------------

  // Запускает петлю гула сопел (тихо, на холостых)
  thrustStart() {
    if (!this.enabled || !this.ctx || this._thrust) return;
    const now = this.ctx.currentTime;

    const bus = this.ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.exponentialRampToValueAtTime(0.07, now + 0.6);

    // Панорама: корабль выше центра звучит левее, ниже — правее
    let panner = null;
    if (this.ctx.createStereoPanner) {
      panner = this.ctx.createStereoPanner();
      panner.pan.value = 0;
      bus.connect(panner);
      panner.connect(this.master);
    } else {
      bus.connect(this.master);
    }

    // Шум сопел через полосовой фильтр
    const frames = Math.floor(this.ctx.sampleRate * 1);
    const buffer = this.ctx.createBuffer(1, frames, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < frames; i++) {
      last = (last + (Math.random() * 2 - 1) * 0.25) * 0.9;
      data[i] = last;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420;
    bp.Q.value = 0.8;

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.value = 0.7;

    noise.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(bus);

    // Низкий рокот
    const rumble = this.ctx.createOscillator();
    rumble.type = 'sawtooth';
    rumble.frequency.value = 76;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    const rumbleGain = this.ctx.createGain();
    rumbleGain.gain.value = 0.5;
    rumble.connect(lp);
    lp.connect(rumbleGain);
    rumbleGain.connect(bus);

    // Тон турбины: слышен при разгоне
    const whine = this.ctx.createOscillator();
    whine.type = 'sine';
    whine.frequency.value = 180;
    const whineGain = this.ctx.createGain();
    whineGain.gain.value = 0.004;
    whine.connect(whineGain);
    whineGain.connect(bus);

    // --- Слои манёвров ------------------------------------------------
    // Общий шум для всех трёх слоёв (разные источники = разные фазы)
    const makeNoise = () => {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.start(now);
      return src;
    };

    // 1. Форсаж вперёд: низкий гул и плотный низкочастотный шум
    const fwdSrc = makeNoise();
    const fwdLp = this.ctx.createBiquadFilter();
    fwdLp.type = 'lowpass';
    fwdLp.frequency.value = 620;
    const fwdGain = this.ctx.createGain();
    fwdGain.gain.value = 0;
    fwdSrc.connect(fwdLp);
    fwdLp.connect(fwdGain);
    fwdGain.connect(bus);

    const fwdOsc = this.ctx.createOscillator();
    fwdOsc.type = 'square';
    fwdOsc.frequency.value = 58;
    const fwdOscGain = this.ctx.createGain();
    fwdOscGain.gain.value = 0;
    fwdOsc.connect(fwdOscGain);
    fwdOscGain.connect(bus);
    fwdOsc.start(now);

    // 2. Тормозной выхлоп назад: высокое шипение с «пульсацией»
    const backSrc = makeNoise();
    const backHp = this.ctx.createBiquadFilter();
    backHp.type = 'highpass';
    backHp.frequency.value = 1700;
    const backGain = this.ctx.createGain();
    backGain.gain.value = 0;
    const trem = this.ctx.createGain();
    trem.gain.value = 0.6;
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 17;
    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = 0.4;
    lfo.connect(lfoDepth);
    lfoDepth.connect(trem.gain);
    backSrc.connect(backHp);
    backHp.connect(backGain);
    backGain.connect(trem);
    trem.connect(bus);
    lfo.start(now);

    // 3. Боковые сопла (вверх/вниз): средний свист, одинаковый в обе стороны
    const sideSrc = makeNoise();
    const sideBp = this.ctx.createBiquadFilter();
    sideBp.type = 'bandpass';
    sideBp.frequency.value = 1100;
    sideBp.Q.value = 1.4;
    const sideGain = this.ctx.createGain();
    sideGain.gain.value = 0;
    sideSrc.connect(sideBp);
    sideBp.connect(sideGain);
    sideGain.connect(bus);

    noise.start(now);
    rumble.start(now);
    whine.start(now);

    this._thrust = {
      bus: bus,
      panner: panner,
      nodes: [noise, rumble, whine, fwdSrc, fwdOsc, backSrc, sideSrc, lfo],
      bp: bp,
      whine: whine,
      whineGain: whineGain,
      fwdGain: fwdGain,
      fwdOscGain: fwdOscGain,
      fwdOsc: fwdOsc,
      backGain: backGain,
      sideGain: sideGain,
      sideBp: sideBp
    };
  },

  // level 0..1 — тяга; pan -1..1 — панорама; vx/vy — направление манёвра
  thrustSet(level, pan, vx, vy) {
    if (!this._thrust || !this.ctx) return;
    const t = this.ctx.currentTime;
    const lv = Math.max(0, Math.min(1, level || 0));
    const th = this._thrust;

    th.bus.gain.setTargetAtTime(0.07 + lv * 0.17, t, 0.08);
    th.bp.frequency.setTargetAtTime(340 + lv * 780, t, 0.12);
    th.whine.frequency.setTargetAtTime(170 + lv * 300, t, 0.12);
    th.whineGain.gain.setTargetAtTime(0.008 + lv * 0.035, t, 0.12);
    if (th.panner) {
      th.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan || 0)), t, 0.15);
    }

    // Направление манёвра: вперёд, назад и в стороны звучат по-разному
    const dx = Math.max(-1, Math.min(1, vx || 0));
    const dy = Math.max(-1, Math.min(1, vy || 0));
    const fwd = Math.max(0, dx);
    const back = Math.max(0, -dx);
    const side = Math.min(1, Math.abs(dy) * 1.2);

    th.fwdGain.gain.setTargetAtTime(fwd * 0.16, t, 0.07);
    th.fwdOscGain.gain.setTargetAtTime(fwd * 0.05, t, 0.07);
    th.fwdOsc.frequency.setTargetAtTime(52 + fwd * 22, t, 0.1);
    th.backGain.gain.setTargetAtTime(back * 0.13, t, 0.06);
    th.sideGain.gain.setTargetAtTime(side * 0.1, t, 0.09);
    th.sideBp.frequency.setTargetAtTime(900 + side * 700, t, 0.12);
  },

  thrustStop() {
    if (!this._thrust || !this.ctx) return;
    const th = this._thrust;
    this._thrust = null;
    const now = this.ctx.currentTime;
    try {
      th.bus.gain.cancelScheduledValues(now);
      th.bus.gain.setValueAtTime(Math.max(0.0001, th.bus.gain.value), now);
      th.bus.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    } catch (e) {
      // узел уже отключён
    }
    setTimeout(() => {
      th.nodes.forEach((n) => {
        try {
          n.stop();
        } catch (e) {
          // уже остановлен
        }
      });
      try {
        th.bus.disconnect();
      } catch (e) {
        // уже отключён
      }
    }, 420);
  },

  // --- Базовые кирпичи синтеза --------------------------------------

  // Тон с огибающей; slideTo — плавное понижение/повышение частоты
  _tone(freq, duration, type, volume, slideTo, when) {
    if (!this.enabled || !this.ctx) return;
    const now = when === undefined ? this.ctx.currentTime : when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume || 0.2, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  },

  // Короткий шум через фильтр: щелчки, шипение, взрывы
  _noise(duration, volume, opts) {
    if (!this.enabled || !this.ctx) return;
    const o = opts || {};
    const now = this.ctx.currentTime;
    const frames = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, frames, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      const fade = 1 - i / frames;
      data[i] = (Math.random() * 2 - 1) * fade;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = o.type || 'lowpass';
    filter.frequency.setValueAtTime(o.freq || 1200, now);
    if (o.sweepTo) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, o.sweepTo), now + duration);
    }
    filter.Q.value = o.q || 1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume || 0.2, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(now);
  },

  // «Пинг» с эхом: короткий тон проходит через линию задержки с обратной связью
  _echoTone(freq, duration, volume, feedback) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const delay = this.ctx.createDelay(0.6);
    delay.delayTime.value = 0.19;
    const fb = this.ctx.createGain();
    fb.gain.value = feedback;
    const damp = this.ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2400;

    osc.connect(gain);
    gain.connect(this.master);
    gain.connect(delay);
    delay.connect(damp);
    damp.connect(fb);
    fb.connect(delay);
    delay.connect(this.master);

    osc.start(now);
    osc.stop(now + duration + 0.05);

    // Через пару секунд эхо стихает: гасим обратную связь и отключаем узлы
    setTimeout(() => {
      try {
        fb.gain.value = 0;
        gain.disconnect();
        delay.disconnect();
        damp.disconnect();
        fb.disconnect();
      } catch (e) {
        // узлы уже отключены
      }
    }, 2200);
  },

  // Металлический скрип обшивки в эмбиенте
  _creak() {
    if (!this.enabled || !this.ctx) return;
    this._noise(0.5, 0.035, { type: 'bandpass', freq: 1400, q: 9, sweepTo: 700 });
    this._tone(220 + Math.random() * 90, 0.45, 'sawtooth', 0.025, 120);
  },

  // --- Игровые звуки -------------------------------------------------

  // Выстрел: резкий разрыв воздуха + удар отдачи + лязг затвора.
  // kind меняет тембр: веер, самонаведение, плазма.
  shoot(kind) {
    // Ограничитель частоты, чтобы серия выстрелов не превращалась в треск
    const t = Date.now();
    if (t - this._lastShoot < 55) return;
    this._lastShoot = t;
    if (!this.enabled || !this.ctx) return;

    const now = this.ctx.currentTime;

    if (kind === 'orb') {
      // Тяжёлый плазменный выстрел: низкий гул и удар
      this._noiseAt(0.12, 0.24, now, { type: 'lowpass', freq: 900 });
      this._tone(78, 0.22, 'sine', 0.2, 34, now);
      this._tone(150, 0.1, 'triangle', 0.1, 60, now);
      return;
    }
    if (kind === 'homing') {
      // Самонаведение: восходящий свист
      this._noiseAt(0.05, 0.12, now, { type: 'bandpass', freq: 1800 });
      this._tone(760, 0.12, 'sine', 0.08, 1500, now);
      return;
    }
    if (kind === 'spread') {
      // Веер: чуть тише и с «веерным» шлейфом
      this._noiseAt(0.04, 0.18, now, { type: 'bandpass', freq: 2600 });
      this._tone(110, 0.08, 'triangle', 0.1, 52, now);
      return;
    }
    // Короткий мощный хлопок (широкий спектр)
    this._noiseAt(0.05, 0.3, now, { type: 'bandpass', freq: 2300 });
    // Совсем короткий щелчок по верхам — «искра» выстрела
    this._noiseAt(0.016, 0.16, now, { type: 'highpass', freq: 4200 });
    // Удар отдачи в корпус
    this._tone(120, 0.1, 'triangle', 0.18, 48, now);
    // Лязг затвора, уходящий вниз
    this._tone(1900, 0.035, 'square', 0.045, 620, now);
  },

  // Смена типа боеприпаса при подборе бонуса — короткая «перезарядка»:
  // металлический щелчок, пневматическое шипение и толчок механизма.
  weaponSwitch() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Щелчок затвора
    this._tone(1500, 0.05, 'square', 0.05, 700, now);
    // Шипение сброса давления
    this._noise(0.14, 0.1, { type: 'bandpass', freq: 2400, sweepTo: 900, q: 1.5 });
    // Низкий толчок постановки нового магазина
    this._tone(180, 0.09, 'triangle', 0.12, 78, now + 0.05);
    // Короткий двойной «дзинь» готовности
    this._tone(1250, 0.04, 'sine', 0.035, 1100, now + 0.11);
  },

  // Замедление времени: нисходящий «варп» и шипящий сброс
  slowMoStart() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._noise(0.4, 0.09, { type: 'lowpass', freq: 2000, sweepTo: 240 });
    this._tone(620, 0.42, 'sine', 0.08, 110, now);
    this._tone(210, 0.46, 'triangle', 0.06, 58, now);
    this._tone(980, 0.22, 'sine', 0.03, 320, now + 0.04);
  },

  // Окончание замедления: короткий восходящий сигнал
  slowMoEnd() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(150, 0.2, 'sine', 0.05, 520, now);
    this._noise(0.1, 0.035, { type: 'highpass', freq: 2400 });
  },

  // Непрерывный гул лазерного луча: пила + квадрат + шипящий шум.
  // Запускается при удержании огня, глушится в laserStop().
  laserStart() {
    if (!this.enabled || !this.ctx) return;
    if (this._laser) return;
    const now = this.ctx.currentTime;
    const bus = this.ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.exponentialRampToValueAtTime(0.1, now + 0.04);
    bus.connect(this.master);

    // Основной тон: пила 190 Гц и квадрат 380 Гц
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 190;
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = 381;
    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.28;
    // Лёгкое дрожание частоты — «живой» луч
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 23;
    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = 16;
    lfo.connect(lfoDepth);
    lfoDepth.connect(osc1.frequency);

    // Шипящий слой: шум через полосовой фильтр
    const frames = Math.floor(this.ctx.sampleRate * 1.2);
    const buffer = this.ctx.createBuffer(1, frames, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2500;
    bp.Q.value = 1.1;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.value = 0.35;

    const toneFilter = this.ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.value = 2700;
    const toneGain = this.ctx.createGain();
    toneGain.gain.value = 0.55;

    osc1.connect(toneFilter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(toneFilter);
    toneFilter.connect(toneGain);
    toneGain.connect(bus);
    noise.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(bus);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);
    noise.start(now);
    this._laser = { bus: bus, nodes: [osc1, osc2, lfo, noise] };
  },

  // Глушит гул лазера (при отпускании огня, паузе, смене оружия)
  laserStop() {
    if (!this._laser || !this.ctx) return;
    const l = this._laser;
    this._laser = null;
    const now = this.ctx.currentTime;
    try {
      l.bus.gain.cancelScheduledValues(now);
      l.bus.gain.setValueAtTime(Math.max(0.0001, l.bus.gain.value), now);
      l.bus.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    } catch (e) {
      // узел уже отключён
    }
    setTimeout(() => {
      l.nodes.forEach((n) => {
        try { n.stop(); } catch (e) { /* уже остановлен */ }
      });
      try { l.bus.disconnect(); } catch (e) { /* уже отключён */ }
    }, 180);
  },

  // Тик лазерного луча: короткий высокий ззз-звук
  laser() {
    if (!this.enabled || !this.ctx) return;
    const t = Date.now();
    if (t - (this._lastLaser || 0) < 90) return;
    this._lastLaser = t;
    const now = this.ctx.currentTime;
    this._noise(0.11, 0.045, { type: 'bandpass', freq: 3200, sweepTo: 1800, q: 2 });
    this._tone(1450, 0.11, 'sawtooth', 0.03, 900, now);
    this._tone(2900, 0.09, 'sine', 0.018, 2200, now);
  },

  // Шум в конкретный момент времени (нужно для очереди)
  _noiseAt(duration, volume, when, opts) {
    if (!this.enabled || !this.ctx) return;
    const o = opts || {};
    const frames = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, frames, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = o.type || 'lowpass';
    filter.frequency.value = o.freq || 1200;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(when);
  },

  // Плевок кислотой: громкий влажный «пффт» с хлюпом и каплями
  enemyShoot() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Основной выдох-плевок: шум с падающим фильтром (громко и читаемо)
    this._noise(0.22, 0.42, { type: 'lowpass', freq: 1500, sweepTo: 260 });
    // Хлюпающий низ
    this._tone(320, 0.14, 'sine', 0.24, 110, now);
    this._tone(190, 0.22, 'triangle', 0.2, 70, now + 0.02);
    // Шипящий верх — «злое» начало плевка
    this._noiseAt(0.07, 0.16, now, { type: 'bandpass', freq: 1900, q: 2 });
    // Разлетающиеся капли
    this._noiseAt(0.05, 0.12, now + 0.055, { type: 'highpass', freq: 2100 });
    this._noiseAt(0.035, 0.09, now + 0.11, { type: 'highpass', freq: 2700 });
  },

  // Предупреждение об атаке врага (телеграф): громкий нарастающий сигнал
  // в два тона + низкий толчок — слышно поверх стрельбы
  telegraph() {
    if (!this.enabled || !this.ctx) return;
    const t = Date.now();
    if (t - (this._lastTelegraph || 0) < 160) return;
    this._lastTelegraph = t;
    const now = this.ctx.currentTime;
    this._tone(560, 0.12, 'triangle', 0.22, 1080, now);
    this._tone(1120, 0.08, 'sine', 0.14, 1500, now + 0.11);
    this._tone(150, 0.1, 'sine', 0.16, 210, now);
    this._noiseAt(0.06, 0.1, now, { type: 'bandpass', freq: 2400, q: 3 });
  },

  // Взрыв плазменного шара: глухой удар, шипящий разряд и низкий гул
  plasmaBurst() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._noise(0.26, 0.32, { type: 'lowpass', freq: 1200, sweepTo: 170 });
    this._tone(125, 0.28, 'sine', 0.26, 42, now);
    this._tone(230, 0.13, 'triangle', 0.15, 68, now);
    this._noiseAt(0.15, 0.13, now + 0.03, { type: 'highpass', freq: 1900 });
  },

  // Попадание по хитину: глухой удар
  hit() {
    this._tone(190, 0.07, 'triangle', 0.11, 110);
    this._noise(0.05, 0.06, { type: 'bandpass', freq: 900, q: 4 });
  },

  // Попадание в энергощит: короткий металлический «пинг»
  shieldHit() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(620, 0.07, 'sine', 0.07, 980, now);
    this._tone(1480, 0.04, 'triangle', 0.035, 1300, now);
    this._noise(0.04, 0.04, { type: 'highpass', freq: 2600 });
  },

  // Слом щита: разряд и падающий тон
  shieldBreak() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    this._noise(0.2, 0.12, { type: 'bandpass', freq: 1900, sweepTo: 420 });
    this._tone(760, 0.22, 'sawtooth', 0.07, 130, now);
    this._tone(190, 0.16, 'triangle', 0.08, 70, now + 0.03);
  },

  // Взрыв ксеноморфа: кислотный всплеск и низкий грохот
  explode() {
    this._noise(0.34, 0.2, { type: 'lowpass', freq: 900, sweepTo: 180 });
    this._tone(130, 0.3, 'sawtooth', 0.09, 40);
  },

  // Скрежет ксеноморфа: визгливый, но короткий и тихий
  screech() {
    const t = Date.now();
    if (t - this._lastScreech < 900) return;
    this._lastScreech = t;
    this._noise(0.28, 0.07, { type: 'bandpass', freq: 1800, q: 6, sweepTo: 600 });
    this._tone(760, 0.26, 'sawtooth', 0.035, 260);
  },

  // Повреждение корпуса: сминаемый металл, скрежет и звон
  hurt() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;

    // Серия коротких скрежещущих всплесков — будто рвётся обшивка
    for (let i = 0; i < 4; i++) {
      this._noiseAt(0.09, 0.22 - i * 0.035, now + i * 0.045, {
        type: 'bandpass',
        freq: 1900 - i * 240
      });
    }

    // Длинный скрип сдавленного металла
    this._noise(0.5, 0.16, { type: 'highpass', freq: 2600, sweepTo: 650 });
    this._noise(0.4, 0.18, { type: 'lowpass', freq: 900, sweepTo: 180 });

    // Удар корпуса
    this._tone(82, 0.42, 'sawtooth', 0.2, 32, now);

    // Негармоничный звон искажённого металла
    this._tone(543, 0.5, 'sine', 0.05, 522, now);
    this._tone(812, 0.42, 'sine', 0.04, 790, now);
    this._tone(1234, 0.3, 'sine', 0.03, 1180, now);
  },

  // Подбор бонуса: бипы бортового компьютера
  pickup() {
    this._tone(880, 0.06, 'sine', 0.13);
    setTimeout(() => this._tone(1320, 0.07, 'sine', 0.11), 65);
    setTimeout(() => this._tone(1760, 0.09, 'sine', 0.09), 140);
  },

  // Кнопки интерфейса: короткий щелчок терминала
  ui() {
    this._noise(0.02, 0.05, { type: 'highpass', freq: 2000 });
    this._tone(1150, 0.035, 'square', 0.05, 900);
  },

  // Motion tracker: чем ближе враг, тем громче пинг.
  // proximity 0..1 (1 — враг рядом)
  tracker(proximity) {
    if (!this.enabled || !this.ctx) return;
    const p = Math.max(0, Math.min(1, proximity || 0));
    this._echoTone(980 + p * 220, 0.07, 0.025 + p * 0.09, 0.42);
  },

  // Проигрыш: тревога уходит вниз и затихает
  gameOver() {
    this._noise(0.9, 0.18, { type: 'lowpass', freq: 600, sweepTo: 90 });
    this._tone(440, 0.3, 'square', 0.1, 300);
    setTimeout(() => this._tone(330, 0.35, 'square', 0.09, 220), 280);
    setTimeout(() => this._tone(220, 0.6, 'sawtooth', 0.08, 70), 600);
  }
};
