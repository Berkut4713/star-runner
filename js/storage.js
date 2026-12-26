// Хранилище локальных профилей пилотов, рекордов и настроек в localStorage.
// Профиль: { id, name, skill, goodStreak, runs, records: [{ score, distance, kills, date }] }
// Настройки (звук, эмбиент, графика) — общие на устройство, лежат отдельно.
// Старые рекорды из starRunner.records.v1 при первом запуске переносятся
// в профиль «Пилот 1», чтобы ничего не потерялось.

const Storage = {
  KEY: 'starRunner.records.v1', // старый ключ (только для переноса)
  PROFILES_KEY: 'starRunner.profiles.v1',
  SETTINGS_KEY: 'starRunner.settings.v1',
  MAX_RECORDS: 20,
  MAX_PROFILES: 6,
  MAX_NAME_LEN: 12,
  DEFAULT_NAME: 'Пилот 1',

  _cache: null, // копия профилей в памяти (помогает, если localStorage недоступен)

  // Безопасное чтение JSON из localStorage (на iOS Safari может быть запрещено в приватном режиме)
  _readJSON(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  },

  // Безопасная запись JSON в localStorage
  _writeJSON(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  },

  // Приводит имя пилота к аккуратному виду: без лишних пробелов, до 12 символов
  normalizeName(name) {
    let s = String(name === null || name === undefined ? '' : name)
      .replace(/\s+/g, ' ')
      .trim();
    if (s.length > this.MAX_NAME_LEN) s = s.slice(0, this.MAX_NAME_LEN).trim();
    return s;
  },

  // Новый профиль с начальными значениями
  _newProfile(id, name, records) {
    return {
      id: id,
      name: name,
      skill: CFG.difficulty.start,
      goodStreak: 0,
      runs: 0,
      records: Array.isArray(records) ? records : []
    };
  },

  // Чинит поля профиля, если в хранилище что-то оказалось битым
  _normalize(data) {
    if (!data || !Array.isArray(data.profiles) || !data.profiles.length) return null;
    data.profiles = data.profiles.filter((p) => p && typeof p.id === 'string');
    if (!data.profiles.length) return null;
    data.profiles.forEach((p) => {
      if (typeof p.name !== 'string' || !p.name.trim()) p.name = this.DEFAULT_NAME;
      if (typeof p.skill !== 'number' || !isFinite(p.skill)) p.skill = CFG.difficulty.start;
      p.skill = Math.max(0, Math.min(1, p.skill));
      if (typeof p.goodStreak !== 'number' || !isFinite(p.goodStreak)) p.goodStreak = 0;
      if (typeof p.runs !== 'number' || !isFinite(p.runs)) p.runs = 0;
      p.records = Array.isArray(p.records) ? p.records : [];
    });
    if (!data.profiles.some((p) => p.id === data.currentId)) {
      data.currentId = data.profiles[0].id;
    }
    return data;
  },

  // Загрузка хранилища профилей. При первом запуске создаёт «Пилот 1»
  // и переносит туда рекорды из старого формата.
  _load() {
    if (this._cache) return this._cache;

    let data = this._normalize(this._readJSON(this.PROFILES_KEY, null));
    if (data) {
      this._cache = data;
      return data;
    }

    // Перенос старых рекордов (одноразово)
    const oldRecords = this._readJSON(this.KEY, []);
    const def = this._newProfile('p1', this.DEFAULT_NAME, Array.isArray(oldRecords) ? oldRecords : []);
    data = { version: 1, currentId: 'p1', profiles: [def] };
    this._cache = data;
    this._writeJSON(this.PROFILES_KEY, data);
    try {
      window.localStorage.removeItem(this.KEY);
    } catch (e) {
      // старый ключ не критичен, если не удалился
    }
    return data;
  },

  // Сохранение хранилища профилей
  _save(data) {
    this._cache = data;
    this._writeJSON(this.PROFILES_KEY, data);
  },

  // Текущий профиль
  _current(data) {
    const d = data || this._load();
    let idx = d.profiles.findIndex((p) => p.id === d.currentId);
    if (idx < 0) {
      idx = 0;
      d.currentId = d.profiles[0].id;
    }
    return d.profiles[idx];
  },

  // --- Профили ---

  // Список профилей для меню: [{ id, name, current }]
  getProfiles() {
    const d = this._load();
    return d.profiles.map((p) => ({
      id: p.id,
      name: p.name,
      current: p.id === d.currentId
    }));
  },

  getCurrentId() {
    return this._load().currentId;
  },

  getCurrentName() {
    return this._current().name;
  },

  // Переключение на другого пилота
  setCurrentProfile(id) {
    const d = this._load();
    if (!d.profiles.some((p) => p.id === id)) return false;
    d.currentId = id;
    this._save(d);
    return true;
  },

  // Достигнут ли предел числа профилей
  isProfilesFull() {
    return this._load().profiles.length >= this.MAX_PROFILES;
  },

  // Создание профиля. Возвращает { ok: true, profile } или { ok: false, error: 'empty'|'limit' }
  // Новый профиль сразу становится текущим.
  createProfile(name) {
    const d = this._load();
    const clean = this.normalizeName(name);
    if (!clean) return { ok: false, error: 'empty' };
    if (d.profiles.length >= this.MAX_PROFILES) return { ok: false, error: 'limit' };

    // Простой уникальный id: не зависит от времени и не совпадает с существующими
    let n = 1;
    const used = {};
    d.profiles.forEach((p) => { used[p.id] = true; });
    let id = 'p' + n;
    while (used[id]) {
      n += 1;
      id = 'p' + n;
    }

    const profile = this._newProfile(id, clean, []);
    d.profiles.push(profile);
    d.currentId = id;
    this._save(d);
    return { ok: true, profile: { id: id, name: clean } };
  },

  // --- Рекорды текущего пилота ---

  getRecords() {
    const list = this._current().records || [];
    if (!Array.isArray(list)) return [];
    return list
      .filter((r) => r && typeof r.score === 'number')
      .sort((a, b) => b.score - a.score)
      .slice(0, this.MAX_RECORDS);
  },

  // Лучший результат текущего пилота (0, если рекордов нет)
  getBest() {
    const list = this.getRecords();
    return list.length ? list[0].score : 0;
  },

  // Добавляет результат текущему пилоту. Возвращает место в таблице (1..N) или 0, если не попал в топ.
  addRecord(score, distance, kills) {
    const d = this._load();
    const profile = this._current(d);
    const record = {
      score: Math.round(score),
      distance: Math.round(distance),
      kills: Math.round(kills),
      date: new Date().toISOString().slice(0, 10)
    };
    const list = Array.isArray(profile.records) ? profile.records : [];
    list.push(record);
    list.sort((a, b) => b.score - a.score);
    profile.records = list.slice(0, this.MAX_RECORDS);
    this._save(d);
    const place = profile.records.findIndex((r) => r === record);
    return place >= 0 ? place + 1 : 0;
  },

  // Полная очистка рекордов текущего пилота.
  // По договорённости вместе с рекордами сбрасывается и скрытый skill.
  clearRecords() {
    const d = this._load();
    const profile = this._current(d);
    profile.records = [];
    profile.skill = CFG.difficulty.start;
    profile.goodStreak = 0;
    profile.runs = 0;
    this._save(d);
  },

  // --- Скрытая адаптивная сложность ---

  // Текущий постоянный skill пилота
  getSkill() {
    const p = this._current();
    return typeof p.skill === 'number' && isFinite(p.skill) ? p.skill : CFG.difficulty.start;
  },

  // Полное состояние адаптивной сложности текущего пилота
  getSkillState() {
    const p = this._current();
    return {
      skill: this.getSkill(),
      goodStreak: p.goodStreak || 0,
      runs: p.runs || 0
    };
  },

  // Обновляет постоянный skill по итогам забега. Возвращает результат оценки.
  applyRunResult(stats) {
    const d = this._load();
    const profile = this._current(d);
    const result = Difficulty.evaluateRun(stats, profile.skill, profile.goodStreak);
    profile.skill = result.skill;
    profile.goodStreak = result.goodStreak;
    profile.runs = (profile.runs || 0) + 1;
    this._save(d);
    return result;
  },

  // --- Настройки (общие на устройство) ---

  // Настройки: звук, эмбиент, пост-обработка и управление гироскопом
  getSettings() {
    const s = this._readJSON(this.SETTINGS_KEY, {});
    return {
      sound: s.sound !== false,
      ambient: s.ambient !== false,
      fx: s.fx !== false,
      gyro: s.gyro !== false, // по умолчанию включён (выключается кнопкой в меню)
      gyroSwap: s.gyroSwap === true, // поменять оси гироскопа местами
      gyroInvX: s.gyroInvX === true, // инверсия вперёд/назад
      gyroInvY: s.gyroInvY === true // инверсия вверх/вниз
    };
  },

  setSound(enabled) {
    const s = this.getSettings();
    s.sound = !!enabled;
    this._writeJSON(this.SETTINGS_KEY, s);
  },

  setFx(enabled) {
    const s = this.getSettings();
    s.fx = !!enabled;
    this._writeJSON(this.SETTINGS_KEY, s);
  },

  setAmbient(enabled) {
    const s = this.getSettings();
    s.ambient = !!enabled;
    this._writeJSON(this.SETTINGS_KEY, s);
  },

  setGyro(enabled) {
    const s = this.getSettings();
    s.gyro = !!enabled;
    this._writeJSON(this.SETTINGS_KEY, s);
  },

  setGyroSwap(enabled) {
    const s = this.getSettings();
    s.gyroSwap = !!enabled;
    this._writeJSON(this.SETTINGS_KEY, s);
  },

  setGyroInvX(enabled) {
    const s = this.getSettings();
    s.gyroInvX = !!enabled;
    this._writeJSON(this.SETTINGS_KEY, s);
  },

  setGyroInvY(enabled) {
    const s = this.getSettings();
    s.gyroInvY = !!enabled;
    this._writeJSON(this.SETTINGS_KEY, s);
  }
};
