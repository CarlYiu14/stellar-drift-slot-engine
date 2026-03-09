/**
 * ThemeSwitcher — Provides palette-based theming to demonstrate
 * decoupled visual architecture. Three palettes: Space (default),
 * Cyberpunk, and Classic Gold.
 */

import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import gsap from 'gsap';

export interface ThemePalette {
  name: string;
  bgColor: number;
  accentPrimary: number;
  accentSecondary: number;
  textColor: string;
}

const THEMES: ThemePalette[] = [
  { name: 'SPACE', bgColor: 0x0a0a2e, accentPrimary: 0xFFD700, accentSecondary: 0x4488FF, textColor: '#FFFFFF' },
  { name: 'CYBERPUNK', bgColor: 0x1a0028, accentPrimary: 0xFF00FF, accentSecondary: 0x00FFFF, textColor: '#FF88FF' },
  { name: 'CLASSIC', bgColor: 0x1a0800, accentPrimary: 0xFFAA00, accentSecondary: 0xFF4444, textColor: '#FFEECC' },
];

export class ThemeSwitcher {
  public container: Container;
  private currentIndex = 0;
  private backdrop: Graphics;
  private panel: Graphics;
  private resolve: ((palette: ThemePalette) => void) | null = null;

  private dw: number;
  private dh: number;

  constructor(dw: number, dh: number) {
    this.dw = dw;
    this.dh = dh;
    this.container = new Container();
    this.container.visible = false;
    this.container.zIndex = 5000;

    this.backdrop = new Graphics();
    this.backdrop.beginFill(0x000000, 0.6);
    this.backdrop.drawRect(0, 0, dw, dh);
    this.backdrop.endFill();
    this.backdrop.eventMode = 'static';
    this.container.addChild(this.backdrop);

    this.panel = new Graphics();
    this.container.addChild(this.panel);

    this.drawPanel();
  }

  private drawPanel(): void {
    while (this.panel.children.length > 0) this.panel.removeChildAt(0);
    this.panel.clear();

    const pw = 340;
    const ph = 260;
    const px = (this.dw - pw) / 2;
    const py = (this.dh - ph) / 2;

    this.panel.beginFill(0x111133, 0.95);
    this.panel.drawRoundedRect(px, py, pw, ph, 14);
    this.panel.endFill();
    this.panel.lineStyle(2, 0xFFD700, 0.5);
    this.panel.drawRoundedRect(px, py, pw, ph, 14);

    const title = new Text('THEME', new TextStyle({
      fontFamily: 'Orbitron, sans-serif', fontSize: 18, fontWeight: '700',
      fill: '#FFD700', letterSpacing: 4,
    }));
    title.anchor.set(0.5);
    title.position.set(this.dw / 2, py + 30);
    this.panel.addChild(title);

    THEMES.forEach((theme, i) => {
      const btnY = py + 70 + i * 58;
      const btn = new Graphics();
      const isActive = i === this.currentIndex;
      btn.beginFill(isActive ? 0x334466 : 0x1a1a3a, 0.9);
      btn.drawRoundedRect(px + 20, btnY, pw - 40, 44, 8);
      btn.endFill();
      btn.lineStyle(1, theme.accentPrimary, isActive ? 0.8 : 0.3);
      btn.drawRoundedRect(px + 20, btnY, pw - 40, 44, 8);

      const swatch = new Graphics();
      swatch.beginFill(theme.bgColor);
      swatch.drawCircle(px + 48, btnY + 22, 10);
      swatch.endFill();
      swatch.beginFill(theme.accentPrimary);
      swatch.drawCircle(px + 72, btnY + 22, 7);
      swatch.endFill();
      this.panel.addChild(swatch);

      const label = new Text(theme.name, new TextStyle({
        fontFamily: 'Outfit, sans-serif', fontSize: 16, fontWeight: '600',
        fill: isActive ? theme.textColor : '#888888',
      }));
      label.position.set(px + 94, btnY + 11);
      this.panel.addChild(label);

      btn.eventMode = 'static';
      btn.cursor = 'pointer';
      btn.on('pointertap', () => {
        this.currentIndex = i;
        this.container.visible = false;
        this.resolve?.(THEMES[i]!);
        this.resolve = null;
      });
      this.panel.addChild(btn);
    });
  }

  show(): Promise<ThemePalette> {
    return new Promise(resolve => {
      this.resolve = resolve;
      this.drawPanel();
      this.container.visible = true;
      this.container.alpha = 0;
      gsap.to(this.container, { alpha: 1, duration: 0.2, ease: 'power2.out' });
    });
  }

  getCurrent(): ThemePalette {
    return THEMES[this.currentIndex]!;
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
