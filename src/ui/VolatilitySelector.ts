import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import gsap from 'gsap';

export type Volatility = 'low' | 'medium' | 'high';

interface VolatilityOption {
  id: Volatility;
  label: string;
  subtitle: string;
  color: number;
}

const OPTIONS: VolatilityOption[] = [
  { id: 'low', label: 'LOW', subtitle: 'Frequent small wins', color: 0x4488FF },
  { id: 'medium', label: 'MEDIUM', subtitle: 'Balanced', color: 0x44FF88 },
  { id: 'high', label: 'HIGH', subtitle: 'Rare big wins', color: 0xFF4444 },
];

export class VolatilitySelector {
  public container: Container;
  private backdrop: Graphics;
  private panel: Container;
  private buttons: Container[] = [];
  private width: number;
  private height: number;
  private resolveSelect: ((value: Volatility) => void) | null = null;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.container = new Container();
    this.container.visible = false;
    this.container.zIndex = 200;

    this.backdrop = new Graphics();
    this.backdrop.beginFill(0x000000, 0.7);
    this.backdrop.drawRect(0, 0, width, height);
    this.backdrop.endFill();
    this.backdrop.eventMode = 'static';
    this.container.addChild(this.backdrop);

    const panelW = 400;
    const panelH = 300;
    this.panel = new Container();
    this.panel.position.set(width / 2, height / 2);
    this.container.addChild(this.panel);

    const panelBg = new Graphics();
    panelBg.beginFill(0x12122a, 0.95);
    panelBg.drawRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);
    panelBg.endFill();
    panelBg.lineStyle(2, 0xFFD700, 0.5);
    panelBg.drawRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);
    this.panel.addChild(panelBg);

    const title = new Text('VOLATILITY', new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 24,
      fontWeight: '700',
      fill: '#FFD700',
      letterSpacing: 6,
    }));
    title.anchor.set(0.5);
    title.position.set(0, -panelH / 2 + 28);
    this.panel.addChild(title);

    const btnW = 320;
    const btnH = 55;
    const gap = 12;
    const startY = -panelH / 2 + 75;

    OPTIONS.forEach((opt, i) => {
      const btn = this.createOptionButton(opt, btnW, btnH, 0, startY + i * (btnH + gap));
      btn.on('pointertap', () => this.onSelect(opt.id));
      this.panel.addChild(btn);
      this.buttons.push(btn);
    });
  }

  show(): Promise<Volatility> {
    this.container.visible = true;
    this.backdrop.alpha = 0;
    this.panel.scale.set(0.8);
    this.panel.alpha = 0;

    gsap.to(this.backdrop, { alpha: 1, duration: 0.25 });
    gsap.to(this.panel, {
      alpha: 1,
      pixi: { scaleX: 1, scaleY: 1 },
      duration: 0.35,
      ease: 'back.out(1.5)',
    });

    return new Promise((resolve) => {
      this.resolveSelect = resolve;
    });
  }

  private onSelect(value: Volatility): void {
    if (!this.resolveSelect) return;

    gsap.to(this.backdrop, { alpha: 0, duration: 0.2 });
    gsap.to(this.panel, {
      alpha: 0,
      pixi: { scaleX: 0.9, scaleY: 0.9 },
      duration: 0.2,
      onComplete: () => {
        this.container.visible = false;
        this.resolveSelect?.(value);
        this.resolveSelect = null;
      },
    });
  }

  private createOptionButton(opt: VolatilityOption, w: number, h: number, x: number, y: number): Container {
    const btn = new Container();
    btn.position.set(x, y);
    btn.eventMode = 'static';
    btn.cursor = 'pointer';

    const bg = new Graphics();
    bg.beginFill(opt.color, 0.85);
    bg.drawRoundedRect(-w / 2, -h / 2, w, h, 12);
    bg.endFill();
    btn.addChild(bg);

    const label = new Text(opt.label, new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 18,
      fontWeight: '700',
      fill: '#FFFFFF',
      letterSpacing: 2,
    }));
    label.anchor.set(0.5);
    label.position.set(0, -8);
    btn.addChild(label);

    const subtitle = new Text(opt.subtitle, new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 12,
      fill: 'rgba(255,255,255,0.7)',
    }));
    subtitle.anchor.set(0.5);
    subtitle.position.set(0, 12);
    btn.addChild(subtitle);

    return btn;
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
