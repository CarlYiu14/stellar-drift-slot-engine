/**
 * WinLineOverlay — Draws animated payline overlays using PixiJS Graphics.
 * Glowing lines with GSAP pulsing. Cycles through winning lines with timing.
 */

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import type { WinResult, GridPosition } from '../core/Types.ts';
import { PAYLINES, SYMBOL_SIZE, SYMBOL_GAP } from '../core/GameConfig.ts';

export class WinLineOverlay {
  public container: Container;
  private lines: Graphics[] = [];
  private currentTimeline: gsap.core.Timeline | null = null;

  constructor() {
    this.container = new Container();
  }

  /**
   * Show win lines cycling through each winning line.
   */
  async showWins(wins: readonly WinResult[]): Promise<void> {
    this.clear();

    if (wins.length === 0) return;

    // Draw all lines simultaneously with stagger
    this.currentTimeline = gsap.timeline();

    for (let i = 0; i < wins.length; i++) {
      const win = wins[i]!;
      const payline = PAYLINES[win.lineIndex];
      if (!payline) continue;

      const lineGraphic = this.drawWinLine(payline.positions.slice(0, win.count), payline.color);
      lineGraphic.alpha = 0;
      this.container.addChild(lineGraphic);
      this.lines.push(lineGraphic);

      // Animate in with stagger
      this.currentTimeline.to(lineGraphic, {
        alpha: 1,
        duration: 0.3,
        ease: 'power2.out',
      }, i * 0.15);
    }

    // After all lines are shown, pulse them
    await new Promise<void>((resolve) => {
      this.currentTimeline!.call(() => {
        // Pulse all lines
        for (const line of this.lines) {
          gsap.to(line, {
            alpha: 0.4,
            duration: 0.5,
            ease: 'sine.inOut',
            yoyo: true,
            repeat: 1,
          });
        }
      });

      this.currentTimeline!.to({}, {
        duration: 1.2,
        onComplete: resolve,
      });
    });
  }

  /**
   * Clear all win lines.
   */
  clear(): void {
    this.currentTimeline?.kill();
    this.currentTimeline = null;

    for (const line of this.lines) {
      gsap.killTweensOf(line);
      this.container.removeChild(line);
      line.destroy();
    }
    this.lines = [];
  }

  private drawWinLine(positions: readonly GridPosition[], color: string): Graphics {
    const g = new Graphics();
    const colorNum = parseInt(color.replace('#', ''), 16);

    // Glow layer (wider, semi-transparent)
    g.lineStyle(8, colorNum, 0.2);
    this.tracePath(g, positions);

    // Main line
    g.lineStyle(3, colorNum, 0.8);
    this.tracePath(g, positions);

    // Bright core
    g.lineStyle(1, 0xffffff, 0.6);
    this.tracePath(g, positions);

    // Draw dots at each position
    for (const pos of positions) {
      const cx = pos.col * (SYMBOL_SIZE + SYMBOL_GAP) + SYMBOL_SIZE / 2;
      const cy = pos.row * (SYMBOL_SIZE + SYMBOL_GAP) + SYMBOL_SIZE / 2;

      g.lineStyle(0);
      g.beginFill(colorNum, 0.6);
      g.drawCircle(cx, cy, 8);
      g.endFill();

      g.beginFill(0xffffff, 0.8);
      g.drawCircle(cx, cy, 3);
      g.endFill();
    }

    return g;
  }

  private tracePath(g: Graphics, positions: readonly GridPosition[]): void {
    for (let i = 0; i < positions.length; i++) {
      const pos = positions[i]!;
      const x = pos.col * (SYMBOL_SIZE + SYMBOL_GAP) + SYMBOL_SIZE / 2;
      const y = pos.row * (SYMBOL_SIZE + SYMBOL_GAP) + SYMBOL_SIZE / 2;

      if (i === 0) {
        g.moveTo(x, y);
      } else {
        g.lineTo(x, y);
      }
    }
  }

  destroy(): void {
    this.clear();
    this.container.destroy({ children: true });
  }
}
