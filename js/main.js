// Точка входа: конфигурация Phaser и запуск игры.

// Рендерер можно принудительно переключить через ?renderer=canvas
// (нужно для отладки и для очень старых устройств)
const searchParams = new URLSearchParams(window.location.search);
const forceCanvas = searchParams.get('renderer') === 'canvas';
// Отладочный режим: упрощённый шейдер планет (?simpleplanet=1)
if (searchParams.get('simpleplanet')) window.__planetShaderSimple = true;
if (searchParams.get('nofx')) window.__fxOff = true;

const gameConfig = {
  type: forceCanvas ? Phaser.CANVAS : Phaser.AUTO, // WebGL, при недоступности — Canvas
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#05080b',
  // Прозрачный фон не нужен: цвет задан выше
  scale: {
    mode: Phaser.Scale.FIT, // вписываем в экран с сохранением пропорций
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_WIDTH,
    height: GAME_HEIGHT
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { y: 0 },
      debug: false
    }
  },
  input: {
    // Количество одновременных касаний: джойстик + стрельба + запас
    activePointers: 3
  },
  render: {
    antialias: true,
    roundPixels: false,
    powerPreference: 'high-performance'
  },
  fps: {
    target: 60,
    min: 30
  },
  scene: [BootScene, MenuScene, GameScene, GameOverScene, RecordsScene]
};

// Перехват ошибок для отладки: пишем их в скрытый блок и в title.
// В обычной игре это не мешает и помогает быстро находить сбои.
const errors = [];
function reportError(message, source, lineno, colno) {
  // Маскированная ошибка «Script error.» без файла и строки — не от наших
  // скриптов (так браузер прячет ошибки чужих/внедрённых скриптов, например
  // расширений Safari). Игру она не ломает, title портить не надо.
  if (message === 'Script error.' && !source) {
    try {
      console.warn('[Star Runner] пропущено чужое Script error.');
    } catch (e) {
      // игнорируем
    }
    return;
  }
  const details = message + (source ? ' (' + source + ':' + lineno + ':' + colno + ')' : '');
  errors.push(details);
  const box = document.getElementById('js-errors');
  if (box) box.textContent = errors.join(' | ');
  document.title = 'ERR: ' + errors.length + ' ' + details;
}
window.addEventListener('error', (e) =>
  reportError(e.message || 'unknown error', e.filename, e.lineno, e.colno)
);
window.addEventListener('unhandledrejection', (e) => reportError(String(e.reason)));

const game = new Phaser.Game(gameConfig);

// Доступ к игре из консоли разработчика и отладочных скриптов
window.__game = game;

// Диагностика на экране телефона: откройте адрес с ?debug=1
// (пригодится, когда нет возможности подсоединить отладчик Safari).
if (searchParams.get('debug')) {
  const diag = document.getElementById('diag');
  if (diag) {
    diag.style.display = 'block';
    const updateDiag = () => {
      const errBox = document.getElementById('js-errors');
      diag.textContent =
        'экран ' + window.innerWidth + 'x' + window.innerHeight +
        ' | мир ' + GAME_WIDTH + 'x' + GAME_HEIGHT +
        ' | ' + (window.innerWidth > window.innerHeight ? 'ландшафт' : 'портрет') +
        ' | canvas ' + (document.querySelector('#game canvas') ? 'есть' : 'нет') +
        ' | ' + (typeof Gyro !== 'undefined' ? Gyro.debugInfo() : '-') +
        ' | ' + navigator.userAgent +
        (errBox && errBox.textContent ? ' | ошибки: ' + errBox.textContent : ' | ошибок нет');
    };
    updateDiag();
    setInterval(updateDiag, 500);
  }
}

// Отладочный опрос: index.html#...debug пишет состояние в title и в скрытый блок.
// Нужно для диагностики в headless-браузере (--dump-dom).
if ((window.location.hash || '').indexOf('debug') >= 0) {
  setInterval(() => {
    const scenes = game.scene.getScenes(true).map((s) => s.scene.key);
    const active = scenes.join(',');
    const gs = game.scene.getScene('Game');
    const info =
      'scenes=' + active +
      (gs && gs.scene.isActive()
        ? ' score=' + Math.floor(gs.score || 0) +
          ' dist=' + Math.floor(gs.distance || 0) +
          ' lives=' + gs.lives +
          ' over=' + gs.isOver +
          ' paused=' + gs.isPaused +
          ' enemies=' + (gs.enemies ? gs.enemies.countActive(true) : -1) +
          ' skill=' + (typeof gs.skill === 'number' ? gs.skill.toFixed(2) : '-') +
          ' rskill=' + (typeof gs.runSkill === 'number' ? gs.runSkill.toFixed(2) : '-') +
          ' sector=' + (gs.sector || 1)
        : '') +
      ' pilot="' + Storage.getCurrentName() + '"';
    document.title = 'DBG ' + info;
    const box = document.getElementById('js-errors');
    if (box) box.setAttribute('data-debug', info);
  }, 250);
}

// Разблокировка звука по первому взаимодействию (требование Safari/iOS)
const unlockOnce = () => {
  Sfx.unlock();
  window.removeEventListener('pointerdown', unlockOnce);
  window.removeEventListener('keydown', unlockOnce);
};
window.addEventListener('pointerdown', unlockOnce);
window.addEventListener('keydown', unlockOnce);

// Останавливаем контекстное меню по правой кнопке и долгому тапу
window.addEventListener('contextmenu', (e) => e.preventDefault());

// Ширина игрового мира посчитана при загрузке под текущее соотношение сторон
// (см. computeGameWidth в config.js). При повороте телефона пропорции другие,
// поэтому перезагружаем страницу — мир пересчитается и снова заполнит экран.
// Важно: перезагружаем только при реальной смене портрет <-> ландшафт и один раз.
// iOS Safari может шлёпать orientationchange/ resize лишний раз (панели Safari,
// первый рендер) — без этих проверок страница уходила в бесконечную перезагрузку.
const initialLandscape = window.innerWidth > window.innerHeight;
let rotationReloadStarted = false;
let rotationTimer = null;

function checkOrientationFlip() {
  if (rotationReloadStarted) return;
  const landscapeNow = window.innerWidth > window.innerHeight;
  if (landscapeNow === initialLandscape) return;

  // Если идёт забег или открыт экран результата — страницу НЕ перезагружаем,
  // иначе теряется уровень, счёт и прогресс. Вместо этого ставим игру на паузу:
  // после возврата в исходную ориентацию размеры мира те же, забег продолжится
  // с того же места (игрок нажимает «ПРОДОЛЖИТЬ»).
  const active = game.scene.getScenes(true).map((s) => s.scene.key);
  if (active.includes('Game') || active.includes('GameOver')) {
    if (active.includes('Game')) {
      const gameScene = game.scene.getScene('Game');
      if (gameScene && gameScene.setPaused && !gameScene.isOver) {
        gameScene.setPaused(true);
      }
    }
    return;
  }

  rotationReloadStarted = true;
  window.location.reload();
}

function onPossibleRotation() {
  clearTimeout(rotationTimer);
  rotationTimer = setTimeout(checkOrientationFlip, 300);
}

window.addEventListener('orientationchange', onPossibleRotation);
window.addEventListener('resize', onPossibleRotation);

// При уходе со вкладки ставим игру на паузу
document.addEventListener('visibilitychange', () => {
  const active = game.scene.getScenes(true).map((s) => s.scene.key);
  if (document.hidden && active.includes('Game')) {
    const gameScene = game.scene.getScene('Game');
    if (gameScene && gameScene.setPaused) gameScene.setPaused(true);
  }
});
