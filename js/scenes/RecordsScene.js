// Экран таблицы рекордов.

class RecordsScene extends Phaser.Scene {
  constructor() {
    super('Records');
  }

  create() {
    this.background = new Background(this);
    addScreenFx(this, { vignetteAlpha: 0.85 });
    const cx = GAME_WIDTH / 2;

    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x020405, 0.62).setOrigin(0, 0).setDepth(-5);

    makeText(this, cx, 48, 'РЕКОРДЫ', 32, '#ffd27a', 'center')
      .setOrigin(0.5)
      .setDepth(10)
      .setShadow(0, 0, '#ff8a00', 16, true, true);

    // Рекорды хранятся отдельно для каждого пилота (локальные профили)
    makeText(this, cx, 84, 'ПИЛОТ: ' + Storage.getCurrentName(), 12, '#c79a3f', 'center')
      .setOrigin(0.5)
      .setDepth(10);

    // Панель под таблицей — общий стиль терминала
    const panel = makePanel(this, cx - 300, 76, 600, 366, { cut: 16 });
    panel.setDepth(5);

    const records = Storage.getRecords();

    if (!records.length) {
      makeText(this, cx, GAME_HEIGHT / 2 - 10, 'Пока нет результатов', 20, '#c4d3b8', 'center')
        .setOrigin(0.5)
        .setDepth(10);
      makeText(this, cx, GAME_HEIGHT / 2 + 22, 'Сыграйте первую игру!', 14, '#7d8a76', 'center')
        .setOrigin(0.5)
        .setDepth(10);
    } else {
      this.buildTable(records);
    }

    makeButton(this, cx, GAME_HEIGHT - 36, 'НАЗАД', () => this.scene.start('Menu'), 200, 42);

    this.input.keyboard.on('keydown-ESC', () => this.scene.start('Menu'));
    this.input.keyboard.on('keydown-ENTER', () => this.scene.start('Menu'));

    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  // Таблица: место, очки, дистанция, убийства, дата
  buildTable(records) {
    const left = 300;
    const top = 100;
    const rowH = 27;
    const cols = [
      { x: left - 150, label: '#', align: 'left' },
      { x: left - 90, label: 'ОЧКИ', align: 'left' },
      { x: left + 30, label: 'ДИСТ.', align: 'left' },
      { x: left + 130, label: 'УБИТО', align: 'left' },
      { x: left + 220, label: 'ДАТА', align: 'left' }
    ];

    // Шапка таблицы
    cols.forEach((c) => {
      makeText(this, c.x, top, c.label, 11, '#7d8a76', c.align).setDepth(10);
    });

    // Разделительная линия под шапкой
    this.add
      .rectangle(left - 170, top + 20, 500, 1, 0x5d6b6d, 0.8)
      .setOrigin(0, 0)
      .setDepth(10);

    const maxRows = 12;
    records.slice(0, maxRows).forEach((r, i) => {
      const y = top + 30 + i * rowH;
      const isTop = i === 0;

      // Лучший результат выделяем подложкой с янтарным акцентом
      if (isTop) {
        const rowBg = this.add.graphics().setDepth(9);
        rowBg.fillStyle(CFG.colors.accent, 0.12);
        rowBg.fillPoints(chamferPoints(left - 176, y - 4, 512, rowH - 2, 6), true);
        rowBg.lineStyle(1, CFG.colors.accent, 0.4);
        rowBg.strokePoints(chamferPoints(left - 176, y - 4, 512, rowH - 2, 6), true);
      } else if (i % 2 === 0) {
        // Чётные строки — лёгкая полоса для удобства чтения
        this.add
          .rectangle(left - 176, y - 4, 512, rowH - 2, 0x1b221d, 0.35)
          .setOrigin(0, 0)
          .setDepth(9);
      }

      const color = isTop ? '#ffd27a' : '#c4d3b8';
      const dateColor = isTop ? '#9bff4d' : '#7d8a76';
      const size = isTop ? 18 : 17;

      makeText(this, cols[0].x, y, String(i + 1), size, color, 'left').setDepth(10);
      makeText(this, cols[1].x, y, String(r.score), size, color, 'left').setDepth(10);
      makeText(this, cols[2].x, y, r.distance + ' м', size, color, 'left').setDepth(10);
      makeText(this, cols[3].x, y, String(r.kills), size, color, 'left').setDepth(10);
      makeText(this, cols[4].x, y, r.date || '-', size, dateColor, 'left').setDepth(10);
    });

    // Кнопка очистки (с подтверждением в два шага)
    if (records.length) {
      let armed = false;
      const clearBtn = makeButton(this, GAME_WIDTH / 2, GAME_HEIGHT - 92, 'ОЧИСТИТЬ', () => {
        if (!armed) {
          armed = true;
          const caption = clearBtn.list.find((c) => c.type === 'Text');
          if (caption) caption.setText('ТОЧНО? НАЖМИТЕ ЕЩЕ');
          this.time.delayedCall(2600, () => {
            armed = false;
            if (caption && caption.active) caption.setText('ОЧИСТИТЬ');
          });
        } else {
          Storage.clearRecords();
          this.scene.restart();
        }
      }, 230, 32);
      clearBtn.setDepth(10);
    }
  }

  update(time, delta) {
    this.background.update(delta, CFG.world.speedStart);
  }
}
