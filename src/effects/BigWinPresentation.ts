/**
 * BigWinPresentation — Tiered celebration system.
 * Win → Big Win → Mega Win → Ultra Win.
 * Screen darkening, scaling text, coin rain, screen shake.
 */

import { Container, Graphics, Text, TextStyle, ColorMatrixFilter } from 'pixi.js';
import gsap from 'gsap';
import { ParticleManager } from './ParticleManager.ts';

export type WinTier = 'BIG' | 'MEGA' | 'ULTRA';

const TIER_CONFIG: Record<WinTier, { label: string; color: string; glowColor: string; fontSize: number }> = {
  BIG: { label: 'BIG WIN!', color: '#FFD700', glowColor: '#FF6B35', fontSize: 72 },
  MEGA: { label: 'MEGA WIN!', color: '#FF2D7B', glowColor: '#FF6B35', fontSize: 84 },
  ULTRA: { label: '🔥 ULTRA WIN! 🔥', color: '#FF2D7B', glowColor: '#FFD700', fontSize: 92 },
};

export class BigWinPresentation {
  public container: Container;
  private overlay: Graphics;
  private textDisplay: Text;
  private amountDisplay: Text;
  private particles: ParticleManager;
  private timeline: gsap.core.Timeline | null = null;
  private width: number;
  private height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.container = new Container();
    this.container.visible = false;

    // Dark overlay
    this.overlay = new Graphics();
    this.overlay.beginFill(0x000000, 0.75);
    this.overlay.drawRect(0, 0, width, height);
    this.overlay.endFill();
    this.container.addChild(this.overlay);

    // Tier label
    this.textDisplay = new Text('', new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 72,
      fontWeight: '900',
      fill: '#FFD700',
      stroke: '#000000',
      strokeThickness: 6,
      dropShadow: true,
      dropShadowColor: '#000000',
      dropShadowDistance: 4,
      dropShadowBlur: 8,
      align: 'center',
    }));
    this.textDisplay.anchor.set(0.5);
    this.textDisplay.position.set(width / 2, height / 2 - 40);
    this.container.addChild(this.textDisplay);

    // Win amount
    this.amountDisplay = new Text('', new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 48,
      fontWeight: '700',
      fill: '#FFFFFF',
      stroke: '#000000',
      strokeThickness: 4,
      dropShadow: true,
      dropShadowColor: '#000000',
      dropShadowDistance: 2,
      dropShadowBlur: 6,
      align: 'center',
    }));
    this.amountDisplay.anchor.set(0.5);
    this.amountDisplay.position.set(width / 2, height / 2 + 40);
    this.container.addChild(this.amountDisplay);

    // Particles
    this.particles = new ParticleManager();
    this.container.addChild(this.particles.container);
  }

  /**
   * Show the big win presentation.
   */
  async show(tier: WinTier, amount: number): Promise<void> {
    this.timeline?.kill();
    this.container.visible = true;

    const config = TIER_CONFIG[tier];
    this.textDisplay.text = config.label;
    this.textDisplay.style.fontSize = config.fontSize;
    this.textDisplay.style.fill = config.color;

    const rainbowFilter = new ColorMatrixFilter();
    this.textDisplay.filters = [rainbowFilter];
    const hueProxy = { hue: 0 };
    gsap.to(hueProxy, {
      hue: 360,
      duration: 2,
      repeat: 2,
      ease: 'none',
      onUpdate() { rainbowFilter.hue(hueProxy.hue, false); },
    });

    // Start coin rain
    this.particles.emitCoinRain(this.width, 3);

    // Animate the presentation
    this.timeline = gsap.timeline();

    // Overlay fade in
    this.overlay.alpha = 0;
    this.timeline.to(this.overlay, { alpha: 0.75, duration: 0.3 });

    // Text slam in
    this.textDisplay.scale.set(3);
    this.textDisplay.alpha = 0;
    this.timeline.to(this.textDisplay, {
      alpha: 1,
      pixi: { scaleX: 1, scaleY: 1 },
      duration: 0.5,
      ease: 'back.out(2)',
    }, '-=0.1');

    // Screen shake
    const origX = this.container.position.x;
    const origY = this.container.position.y;
    this.timeline.call(() => {
      gsap.to(this.container.position, {
        x: origX + 5,
        duration: 0.04,
        yoyo: true,
        repeat: 10,
        onComplete: () => { this.container.position.set(origX, origY); },
      });
    });

    // Count up the amount
    const counterObj = { value: 0 };
    this.amountDisplay.alpha = 0;
    this.timeline.to(this.amountDisplay, { alpha: 1, duration: 0.3 }, '-=0.2');
    this.timeline.to(counterObj, {
      value: amount,
      duration: 2,
      ease: 'power2.out',
      onUpdate: () => {
        this.amountDisplay.text = `$${counterObj.value.toFixed(2)}`;
      },
    }, '-=0.2');

    // Text pulse
    this.timeline.to(this.textDisplay, {
      pixi: { scaleX: 1.08, scaleY: 1.08 },
      duration: 0.4,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: 3,
    }, '-=1.5');

    // Hold then fade out
    this.timeline.to({}, { duration: 1 });
    this.timeline.to(this.container, {
      alpha: 0,
      duration: 0.5,
      onComplete: () => {
        this.container.visible = false;
        this.container.alpha = 1;
        this.particles.clear();
      },
    });

    await new Promise<void>((resolve) => {
      this.timeline!.eventCallback('onComplete', resolve);
    });
  }

  /**
   * Update particles (call each frame).
   */
  update(dt: number): void {
    if (this.container.visible) {
      this.particles.update(dt);
    }
  }

  /**
   * Force hide.
   */
  hide(): void {
    this.timeline?.kill();
    this.container.visible = false;
    this.particles.clear();
  }

  destroy(): void {
    this.timeline?.kill();
    this.particles.destroy();
    this.container.destroy({ children: true });
  }
}
