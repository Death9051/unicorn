import Phaser from 'phaser';
import { makeTextures } from '../art';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload(): void {
    this.load.image('room', 'assets/placeholder/room.png');
  }
  create(): void {
    makeTextures(this);
    document.title = 'Единорог';
    this.scene.start('Menu');
  }
}
