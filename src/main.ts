import Phaser from 'phaser';
import { loadAll } from './state';
import { BootScene } from './scenes/Boot';
import { MenuScene } from './scenes/Menu';
import { SettingsScene } from './scenes/Settings';
import { GameScene } from './scenes/Game';
import { EndingScene } from './scenes/Ending';
import { PolyankaScene } from './scenes/Polyanka';
import { AuthorScene } from './scenes/Author';

void loadAll().then(() => {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 1920,
    height: 1080,
    backgroundColor: '#0e131b',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true },
    scene: [BootScene, MenuScene, SettingsScene, GameScene, EndingScene, PolyankaScene, AuthorScene],
  });
  (window as unknown as { __game: Phaser.Game }).__game = game; // для автотестов
});
