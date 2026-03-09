import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import gsap from 'gsap';

const STORAGE_KEY = 'stellar_energy';
const BAR_WIDTH = 20;
const BAR_HEIGHT = 200;

export class EnergyBar {
  public container: Container;
  onLevelUp: (() => void) | null = null;

  private energy: number = 0;
  private level: number = 1;
  private barBg: Graphics;
  private barFill: Graphics;
  private levelText: Text;
  private fillHeight: number = 0;

  constructor() {
    this.container = new Container();

    this.barBg = new Graphics();
    this.barFill = new Graphics();
    this.container.addChild(this.barBg);
    this.container.addChild(this.barFill);

    this.barBg.beginFill(0x0a0a1a, 0.9);
    this.barBg.drawRoundedRect(0, 0, BAR_WIDTH, BAR_HEIGHT, 4);
    this.barBg.endFill();
    this.barBg.lineStyle(2, 0xFFD700, 0.6);
    this.barBg.drawRoundedRect(0, 0, BAR_WIDTH, BAR_HEIGHT, 4);

    const label = new Text('ENERGY', new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 12,
      fontWeight: '700',
      fill: '#FFD700',
      letterSpacing: 1,
    }));
    label.anchor.set(0.5, 0.5);
    label.position.set(-18, BAR_HEIGHT / 2);
    label.rotation = -Math.PI / 2;
    this.container.addChild(label);

    this.levelText = new Text('Lv.1', new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 14,
      fontWeight: '700',
      fill: '#FFD700',
    }));
    this.levelText.anchor.set(0.5, 0);
    this.levelText.position.set(BAR_WIDTH / 2, -24);
    this.container.addChild(this.levelText);

    this.loadFromStorage();
    this.update();
  }

  addEnergy(amount: number): void {
    this.energy = Math.min(100, this.energy + amount);
    if (this.energy >= 100) {
      this.level++;
      this.energy = 0;
      this.saveToStorage();
      this.onLevelUp?.();
    } else {
      this.saveToStorage();
    }
    this.update();
  }

  update(): void {
    this.levelText.text = `Lv.${this.level}`;
    const targetHeight = (this.energy / 100) * (BAR_HEIGHT - 4);
    const y = BAR_HEIGHT - 2 - targetHeight;

    gsap.killTweensOf(this, 'fillHeight');
    gsap.to(this, {
      fillHeight: targetHeight,
      duration: 0.35,
      ease: 'power2.out',
      onUpdate: () => this.drawFill(),
    });
  }

  private drawFill(): void {
    this.barFill.clear();
    if (this.fillHeight <= 0) return;

    const segments = 8;
    const segH = this.fillHeight / segments;
    const baseY = BAR_HEIGHT - 2 - this.fillHeight;

    for (let i = 0; i < segments; i++) {
      const t = i / segments;
      const r = Math.round(0x1a * (1 - t) + 0xFF * t);
      const g = Math.round(0x4a * (1 - t) + 0xD7 * t);
      const b = Math.round(0x9a * (1 - t) + 0x00 * t);
      const color = (r << 16) | (g << 8) | b;
      this.barFill.beginFill(color, 0.95);
      this.barFill.drawRoundedRect(2, baseY + i * segH, BAR_WIDTH - 4, segH + 1, 2);
      this.barFill.endFill();
    }
  }

  reset(): void {
    this.energy = 0;
    this.level = 1;
    this.saveToStorage();
    this.update();
  }

  getLevel(): number {
    return this.level;
  }

  getEnergy(): number {
    return this.energy;
  }

  private loadFromStorage(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw) as { energy?: number; level?: number };
        if (typeof data.energy === 'number') this.energy = Math.max(0, Math.min(100, data.energy));
        if (typeof data.level === 'number' && data.level >= 1) this.level = data.level;
      }
    } catch {
      /* ignore */
    }
  }

  private saveToStorage(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ energy: this.energy, level: this.level }));
    } catch {
      /* ignore */
    }
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
