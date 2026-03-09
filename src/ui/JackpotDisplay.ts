/**
 * JackpotDisplay — Progressive jackpot counter with animated number ticker.
 * Uses custom easing for smooth value transitions, creating an authentic casino feel.
 */

import { Container, Graphics, Text, TextStyle, ColorMatrixFilter } from 'pixi.js';
import gsap from 'gsap';

export class JackpotDisplay {
  public container: Container;
  private displayValue = 0;
  private targetValue = 0;
  private valueText: Text;
  private glowGraphic: Graphics;
  private incrementRate: number;
  private readonly initialValue: number;

  constructor(initialValue: number = 10000) {
    this.initialValue = initialValue;
    this.container = new Container();
    this.displayValue = initialValue;
    this.targetValue = initialValue;
    this.incrementRate = 0.47;

    const bg = new Graphics();
    bg.beginFill(0x0a0a1a, 0.7);
    bg.drawRoundedRect(-90, -22, 180, 44, 10);
    bg.endFill();
    bg.lineStyle(1, 0xFFD700, 0.4);
    bg.drawRoundedRect(-90, -22, 180, 44, 10);
    this.container.addChild(bg);

    this.glowGraphic = new Graphics();
    this.glowGraphic.beginFill(0xFFD700, 0.06);
    this.glowGraphic.drawRoundedRect(-96, -28, 192, 56, 14);
    this.glowGraphic.endFill();
    this.container.addChild(this.glowGraphic);

    const label = new Text('JACKPOT', new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 9,
      fontWeight: '600',
      fill: 'rgba(255,215,0,0.6)',
      letterSpacing: 3,
    }));
    label.anchor.set(0.5);
    label.position.set(0, -10);
    this.container.addChild(label);

    this.valueText = new Text(this.formatValue(initialValue), new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 18,
      fontWeight: '700',
      fill: '#FFD700',
      letterSpacing: 1,
    }));
    this.valueText.anchor.set(0.5);
    this.valueText.position.set(0, 8);
    this.container.addChild(this.valueText);

    gsap.to(this.glowGraphic, {
      alpha: 0.3,
      duration: 1.5,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
    });

    const colorShift = new ColorMatrixFilter();
    this.container.filters = [colorShift];
    gsap.to({ hue: 0 }, {
      hue: 15,
      duration: 3,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
      onUpdate() { colorShift.hue(this.targets()[0].hue as number, false); },
    });
  }

  addContribution(betAmount: number): void {
    this.targetValue += betAmount * 0.02;
  }

  async triggerWin(): Promise<number> {
    const wonAmount = this.targetValue;

    gsap.fromTo(this.valueText,
      { pixi: { scaleX: 1, scaleY: 1 } },
      {
        pixi: { scaleX: 1.3, scaleY: 1.3 },
        duration: 0.3,
        ease: 'back.out(3)',
        yoyo: true,
        repeat: 3,
      }
    );

    gsap.to(this.valueText.style, {
      duration: 0.15,
      onUpdate: () => { this.valueText.style.fill = '#FFFFFF'; },
      onComplete: () => { this.valueText.style.fill = '#FFD700'; },
      yoyo: true,
      repeat: 5,
    });

    await new Promise<void>(resolve => setTimeout(resolve, 2000));

    this.targetValue = this.initialValue;
    this.displayValue = this.initialValue;
    this.valueText.text = this.formatValue(this.initialValue);

    return wonAmount;
  }

  reset(): void {
    this.targetValue = this.initialValue;
    this.displayValue = this.initialValue;
    this.valueText.text = this.formatValue(this.initialValue);
  }

  update(dt: number): void {
    this.targetValue += this.incrementRate * (dt / 1000);

    if (Math.abs(this.displayValue - this.targetValue) > 0.5) {
      this.displayValue += (this.targetValue - this.displayValue) * 0.1;
      this.valueText.text = this.formatValue(this.displayValue);
    }
  }

  getValue(): number {
    return this.targetValue;
  }

  private formatValue(value: number): string {
    return `$${Math.floor(value).toLocaleString('en-US')}`;
  }

  destroy(): void {
    gsap.killTweensOf(this.glowGraphic);
    gsap.killTweensOf(this.valueText);
    this.container.destroy({ children: true });
  }
}
