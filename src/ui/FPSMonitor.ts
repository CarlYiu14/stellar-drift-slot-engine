/**
 * FPSMonitor — Dev overlay showing FPS, frame time, pool stats,
 * particle count, estimated draw calls, and JS heap memory.
 */

import { Container, Text, TextStyle, Graphics } from 'pixi.js';

interface PerformanceMemory {
  usedJSHeapSize: number;
  totalJSHeapSize: number;
}

export class FPSMonitor {
  public container: Container;
  private fpsText: Text;
  private statsText: Text;
  private bg: Graphics;
  private frameTimes: number[] = [];
  private lastTime: number = performance.now();
  private visible = true;

  constructor() {
    this.container = new Container();

    this.bg = new Graphics();
    this.bg.beginFill(0x000000, 0.7);
    this.bg.drawRoundedRect(0, 0, 220, 110, 6);
    this.bg.endFill();
    this.container.addChild(this.bg);

    const style = new TextStyle({
      fontFamily: 'monospace',
      fontSize: 11,
      fill: '#00FF88',
      lineHeight: 15,
    });

    this.fpsText = new Text('FPS: --', style);
    this.fpsText.position.set(8, 6);
    this.container.addChild(this.fpsText);

    this.statsText = new Text('', new TextStyle({
      fontFamily: 'monospace',
      fontSize: 10,
      fill: '#88AAFF',
      lineHeight: 14,
    }));
    this.statsText.position.set(8, 24);
    this.container.addChild(this.statsText);

    this.container.position.set(10, 10);
    this.container.zIndex = 9999;
  }

  update(
    poolStats?: { active: number; available: number; total: number },
    particleCount?: number,
    stageChildCount?: number,
  ): void {
    if (!this.visible) return;

    const now = performance.now();
    const dt = now - this.lastTime;
    this.lastTime = now;

    this.frameTimes.push(dt);
    if (this.frameTimes.length > 60) this.frameTimes.shift();

    const avgDt = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    const fps = Math.round(1000 / avgDt);

    const fpsColor = fps >= 55 ? '#00FF88' : fps >= 30 ? '#FFD700' : '#FF4444';
    this.fpsText.style.fill = fpsColor;
    this.fpsText.text = `FPS: ${fps} (${avgDt.toFixed(1)}ms)`;

    const lines: string[] = [];
    if (poolStats) {
      lines.push(`Pool: ${poolStats.active}/${poolStats.total} active`);
    }
    if (particleCount !== undefined) {
      lines.push(`Particles: ${particleCount}`);
    }
    if (stageChildCount !== undefined) {
      lines.push(`Draw calls: ~${stageChildCount}`);
    }

    const mem = (performance as unknown as { memory?: PerformanceMemory }).memory;
    if (mem) {
      const usedMB = (mem.usedJSHeapSize / 1048576).toFixed(1);
      const totalMB = (mem.totalJSHeapSize / 1048576).toFixed(1);
      lines.push(`Heap: ${usedMB}/${totalMB} MB`);
    }

    this.statsText.text = lines.join('\n');
  }

  toggle(): void {
    this.visible = !this.visible;
    this.container.visible = this.visible;
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
