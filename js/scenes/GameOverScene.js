// Экран проигрыша: итог, место в таблице, кнопки.

class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  init(data) {
    this.result = data || { score: 0, distance: 0, kills: 0, place: 0 };
  }

  create() {
    this.background = new Background(this);
    addScreenFx(this, { vignetteAlpha: 0.85 });

    const cx = GAME_WIDTH / 2;

    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x020405, 0.5).setOrigin(0, 0).setDepth(-5);

    // Панель результата: терминал с скошенными углами и янтарными засечками
    const panel = makePanel(this, cx - 260, 52, 520, 320, { cut: 16 });
    panel.setDepth(5);

    makeText(this, cx, 82, 'СИГНАЛ ПОТЕРЯН', 32, '#ff5a4a', 'center')
      .setOrigin(0.5)
      .setDepth(10)
      .setShadow(0, 0, '#ff2e1f', 16, true, true);

    // Большое значение очков
    const scoreLabel = makeText(this, cx, 170, String(this.result.score), 68, '#ffd27a', 'center')
      .setOrigin(0.5)
      .setDepth(10)
      .setShadow(0, 0, '#ff8a00', 18, true, true);
    this.tweens.add({
      targets: scoreLabel,
      scale: { from: 0.85, to: 1 },
      duration: 320,
      ease: 'Back.easeOut'
    });

    makeText(this, cx, 216, 'ОЧКОВ', 12, '#8a9a84', 'center').setOrigin(0.5).setDepth(10);

    // Статистика
    const stats = [
      'Дистанция: ' + this.result.distance + ' м',
      'Уничтожено: ' + this.result.kills
    ];
    stats.forEach((line, i) => {
      makeText(this, cx, 252 + i * 26, line, 18, '#c4d3b8', 'center').setOrigin(0.5).setDepth(10);
    });

    // Место в таблице рекордов
    if (this.result.place > 0) {
      const placeText = makeText(this, cx, 322, 'НОВЫЙ РЕКОРД - ' + this.result.place + ' МЕСТО', 17, '#9bff4d', 'center')
        .setOrigin(0.5)
        .setDepth(10);
      this.tweens.add({
        targets: placeText,
        alpha: { from: 0.35, to: 1 },
        duration: 620,
        yoyo: true,
        repeat: -1
      });
    } else {
      makeText(this, cx, 322, 'Лучший результат: ' + Storage.getBest(), 17, '#8a9a84', 'center')
        .setOrigin(0.5)
        .setDepth(10);
    }

    // Кнопки
    makeButton(this, cx, 408, 'ЕЩЁ РАЗ', () => this.restart(), 260, 54);
    makeButton(this, cx, 468, 'В МЕНЮ', () => this.scene.start('Menu'), 200, 42);

    makeText(this, cx, 516, 'Пробел - начать заново', 12, '#6b7766', 'center').setOrigin(0.5);

    this.input.keyboard.on('keydown-SPACE', () => this.restart());
    this.input.keyboard.on('keydown-ENTER', () => this.restart());

    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  restart() {
    Sfx.ui();
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Game'));
  }

  update(time, delta) {
    this.background.update(delta, CFG.world.speedStart);
  }
}
