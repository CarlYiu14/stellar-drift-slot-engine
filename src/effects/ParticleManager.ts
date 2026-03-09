/**
 * ParticleManager — Object-pooled particle system for coin explosions,
 * sparkle trails, and starburst effects.
 *
 * Interview point: "Explicitly call .destroy() on temporary particle containers
 * to prevent WebGL memory bloat."
 */

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';

interface Particle {
  graphic: Graphics;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  gravity: number;
  spin: number;
}

export class ParticleManager {
  public container: Container;
  private particles: Particle[] = [];
  private particlePool: Graphics[] = [];
  private maxPoolSize = 300;

  constructor() {
    this.container = new Container();
  }

  /**
   * Emit a burst of particles at the given position.
   */
  emitBurst(
    x: number, y: number,
    count: number = 20,
    config: {
      colors?: number[];
      speed?: number;
      gravity?: number;
      life?: number;
      size?: number;
    } = {}
  ): void {
    const {
      colors = [0xFFD700, 0xFF6B35, 0xFF2D7B, 0xFFFFFF],
      speed = 6,
      gravity = 0.15,
      life = 1.0,
      size = 4,
    } = config;

    for (let i = 0; i < count; i++) {
      const g = this.acquireGraphic();
      const color = colors[Math.floor(Math.random() * colors.length)]!;
      const particleSize = size * (0.5 + Math.random() * 0.5);

      g.clear();
      g.beginFill(color);
      g.drawCircle(0, 0, particleSize);
      g.endFill();
      g.position.set(x, y);
      g.alpha = 1;
      g.scale.set(1);

      this.container.addChild(g);

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.5 + Math.random() * 0.5);

      this.particles.push({
        graphic: g,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 2,
        life,
        maxLife: life,
        gravity,
        spin: (Math.random() - 0.5) * 0.2,
      });
    }
  }

  /**
   * Emit sparkle trail along win line positions.
   */
  emitSparkles(positions: { x: number; y: number }[], count: number = 5): void {
    for (const pos of positions) {
      this.emitBurst(pos.x, pos.y, count, {
        colors: [0xFFD700, 0xFFF8DC, 0xFFFFFF],
        speed: 3,
        gravity: 0.05,
        life: 0.6,
        size: 3,
      });
    }
  }

  /**
   * Coin rain effect for big wins.
   */
  emitCoinRain(width: number, duration: number = 3): void {
    const interval = 50;
    let elapsed = 0;

    const spawn = () => {
      if (elapsed >= duration * 1000) return;

      for (let i = 0; i < 3; i++) {
        const x = Math.random() * width;
        this.emitBurst(x, -20, 1, {
          colors: [0xFFD700, 0xFFA500, 0xDAA520],
          speed: 1,
          gravity: 0.08,
          life: 2.5,
          size: 6,
        });
      }

      elapsed += interval;
      setTimeout(spawn, interval);
    };

    spawn();
  }

  /**
   * Update all particles. Call this each frame.
   */
  update(dt: number): void {
    const dtNorm = dt / 16.67; // Normalized to 60fps

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;

      p.vx *= 0.98;
      p.vy += p.gravity * dtNorm;
      p.graphic.position.x += p.vx * dtNorm;
      p.graphic.position.y += p.vy * dtNorm;
      p.graphic.rotation += p.spin * dtNorm;

      p.life -= dt / 1000;
      const lifeRatio = Math.max(0, p.life / p.maxLife);
      p.graphic.alpha = lifeRatio;
      p.graphic.scale.set(lifeRatio * 0.8 + 0.2);

      if (p.life <= 0) {
        this.releaseGraphic(p.graphic);
        this.particles.splice(i, 1);
      }
    }
  }

  /**
   * Clear all active particles.
   */
  clear(): void {
    for (const p of this.particles) {
      this.releaseGraphic(p.graphic);
    }
    this.particles = [];
  }

  get activeCount(): number {
    return this.particles.length;
  }

  // ─── Object Pool ───

  private acquireGraphic(): Graphics {
    if (this.particlePool.length > 0) {
      return this.particlePool.pop()!;
    }
    return new Graphics();
  }

  private releaseGraphic(g: Graphics): void {
    this.container.removeChild(g);
    g.clear();
    g.alpha = 1;
    g.scale.set(1);
    g.rotation = 0;

    if (this.particlePool.length < this.maxPoolSize) {
      this.particlePool.push(g);
    } else {
      // Explicitly destroy to prevent WebGL memory bloat
      g.destroy();
    }
  }

  destroy(): void {
    this.clear();
    for (const g of this.particlePool) {
      g.destroy();
    }
    this.particlePool.length = 0;
    this.container.destroy({ children: true });
  }
}
