// Хранилище рекордов и настроек в localStorage.
// Структура записи: { score, distance, kills, date }

const Storage = {
  KEY: 'starRunner.records.v1',
  SETTINGS_KEY: 'starRunner.settings.v1',
  MAX_RECORDS: 20,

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

  // Список рекордов, отсортированный по убыванию очков
  getRecords() {
    const list = this._readJSON(this.KEY, []);
    if (!Array.isArray(list)) return [];
    return list
      .filter((r) => r && typeof r.score === 'number')
      .sort((a, b) => b.score - a.score)
      .slice(0, this.MAX_RECORDS);
  },

  // Лучший результат (0, если рекордов нет)
  getBest() {
    const list = this.getRecords();
    return list.length ? list[0].score : 0;
  },

  // Добавляет результат. Возвращает место в таблице (1..N) или 0, если не попал в топ.
  addRecord(score, distance, kills) {
    const list = this.getRecords();
    const record = {
      score: Math.round(score),
      distance: Math.round(distance),
      kills: Math.round(kills),
      date: new Date().toISOString().slice(0, 10)
    };
    list.push(record);
    list.sort((a, b) => b.score - a.score);
    const trimmed = list.slice(0, this.MAX_RECORDS);
    this._writeJSON(this.KEY, trimmed);
    const place = trimmed.findIndex((r) => r === record);
    return place >= 0 ? place + 1 : 0;
  },

  // Полная очистка рекордов
  clearRecords() {
    this._writeJSON(this.KEY, []);
  },

  // Настройки: звук, эмбиент и пост-обработка
  getSettings() {
    const s = this._readJSON(this.SETTINGS_KEY, {});
    return {
      sound: s.sound !== false,
      ambient: s.ambient !== false,
      fx: s.fx !== false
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
  }
};
