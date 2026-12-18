// Сцена загрузки: создаёт процедурные текстуры и переходит в меню.

class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    // Все текстуры рисуются кодом, поэтому загрузка мгновенная
    Art.createTextures(this);

    // Отладочный запуск: index.html#game сразу открывает игру (минуя меню),
    // index.html#over - экран проигрыша, index.html#records - таблицу рекордов.
    // Отладочные быстрые входы: разбираем hash по частям через дефис,
    // чтобы работали варианты вида #game, #game-auto, #game-auto-debug
    const hash = (window.location.hash || '').replace('#', '');
    const flags = hash.split('-');

    if (flags.indexOf('game') >= 0) {
      this.scene.start('Game');
      return;
    }
    if (flags.indexOf('over') >= 0) {
      this.scene.start('GameOver', { score: 1234, distance: 640, kills: 42, place: 1 });
      return;
    }
    if (flags.indexOf('records') >= 0) {
      this.scene.start('Records');
      return;
    }

    this.scene.start('Menu');
  }
}
