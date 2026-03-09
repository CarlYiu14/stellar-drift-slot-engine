/**
 * SymbolView — Renders a single slot symbol using procedural PixiJS Graphics.
 * Object-pooled via the Poolable interface.
 *
 * Custom-drawn space-themed icons replace emoji for a polished, consistent look.
 * Each symbol has a unique procedural graphic with gradients, glow, and detail.
 */

import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import gsap from 'gsap';
import type { SymbolId } from '../core/Types.ts';
import { SYMBOL_DEFS, SYMBOL_SIZE } from '../core/GameConfig.ts';
import type { Poolable } from '../core/ObjectPool.ts';

const HALF = SYMBOL_SIZE / 2;
const ICON_CENTER_Y = HALF - 6;

export class SymbolView extends Container implements Poolable {
  private bg: Graphics;
  private iconContainer: Container;
  private label: Text;
  private border: Graphics;
  private _symbolId: SymbolId = 'LOW1';
  private glowGraphic: Graphics;
  private idleTween: gsap.core.Tween | null = null;

  constructor() {
    super();

    this.bg = new Graphics();
    this.addChild(this.bg);

    this.border = new Graphics();
    this.addChild(this.border);

    this.glowGraphic = new Graphics();
    this.glowGraphic.alpha = 0;
    this.addChild(this.glowGraphic);

    this.iconContainer = new Container();
    this.iconContainer.position.set(HALF, ICON_CENTER_Y);
    this.addChild(this.iconContainer);

    const labelStyle = new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 10,
      fontWeight: '600',
      fill: '#ffffff',
      align: 'center',
      letterSpacing: 1,
    });
    this.label = new Text('', labelStyle);
    this.label.anchor.set(0.5);
    this.label.position.set(HALF, SYMBOL_SIZE - 14);
    this.addChild(this.label);
  }

  get symbolId(): SymbolId {
    return this._symbolId;
  }

  setSymbol(id: SymbolId): void {
    this._symbolId = id;
    const def = SYMBOL_DEFS[id];

    // Background
    this.bg.clear();
    const color = this.hexToNumber(def.color);
    const darkColor = this.darkenColor(color, 0.3);

    this.bg.beginFill(darkColor, 0.85);
    this.bg.drawRoundedRect(2, 2, SYMBOL_SIZE - 4, SYMBOL_SIZE - 4, 12);
    this.bg.endFill();

    // Inner highlight
    this.bg.beginFill(color, 0.25);
    this.bg.drawRoundedRect(6, 6, SYMBOL_SIZE - 12, SYMBOL_SIZE / 2 - 6, 10);
    this.bg.endFill();

    // Border
    this.border.clear();
    this.border.lineStyle(2, color, 0.6);
    this.border.drawRoundedRect(2, 2, SYMBOL_SIZE - 4, SYMBOL_SIZE - 4, 12);

    // Glow for win highlighting
    this.glowGraphic.clear();
    this.glowGraphic.beginFill(color, 0.4);
    this.glowGraphic.drawRoundedRect(-4, -4, SYMBOL_SIZE + 8, SYMBOL_SIZE + 8, 16);
    this.glowGraphic.endFill();

    // Custom icon
    this.iconContainer.removeChildren();
    const iconGfx = this.drawSymbolIcon(id, color);
    this.iconContainer.addChild(iconGfx);

    // Label
    this.label.text = def.name.toUpperCase();

    // Start idle animation
    this.startIdleAnimation();
  }

  showGlow(visible: boolean): void {
    this.glowGraphic.alpha = visible ? 0.6 : 0;
  }

  // ─── Idle Animation ───

  private startIdleAnimation(): void {
    if (this.idleTween) this.idleTween.kill();
    this.idleTween = gsap.to(this.iconContainer, {
      pixi: { y: ICON_CENTER_Y - 2 },
      duration: 1.5 + Math.random() * 0.5,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
    });
  }

  // ─── Poolable Interface ───

  reset(): void {
    this.alpha = 1;
    this.scale.set(1);
    this.rotation = 0;
    this.position.set(0, 0);
    this.visible = true;
    this.glowGraphic.alpha = 0;
    if (this.idleTween) {
      this.idleTween.kill();
      this.idleTween = null;
    }
    this.iconContainer.position.set(HALF, ICON_CENTER_Y);
  }

  override destroy(): void {
    if (this.idleTween) this.idleTween.kill();
    super.destroy({ children: true });
  }

  // ═══════════════════════════════════════
  //  CUSTOM-DRAWN SYMBOL ICONS
  // ═══════════════════════════════════════

  private drawSymbolIcon(id: SymbolId, color: number): Graphics {
    switch (id) {
      case 'WILD': return this.drawSupernova(color);
      case 'SCATTER': return this.drawWormhole(color);
      case 'BONUS': return this.drawBlackHole(color);
      case 'HIGH1': return this.drawNebula(color);
      case 'HIGH2': return this.drawComet(color);
      case 'HIGH3': return this.drawMars(color);
      case 'MID1': return this.drawAlien(color);
      case 'MID2': return this.drawSaturn(color);
      case 'LOW1': return this.drawRocket(color);
      case 'LOW2': return this.drawMeteor(color);
      case 'LOW3': return this.drawMoon(color);
      case 'LOW4': return this.drawStar(color);
      default: return this.drawStar(color);
    }
  }

  /** ⭐ Supernova (WILD) — exploding star with rays */
  private drawSupernova(color: number): Graphics {
    const g = new Graphics();
    // Outer glow
    g.beginFill(color, 0.15);
    g.drawCircle(0, 0, 24);
    g.endFill();
    // Core
    g.beginFill(0xFFFFFF, 0.9);
    g.drawCircle(0, 0, 8);
    g.endFill();
    g.beginFill(color, 0.7);
    g.drawCircle(0, 0, 12);
    g.endFill();
    // Rays
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const len = i % 2 === 0 ? 22 : 16;
      g.lineStyle(2, 0xFFFFFF, 0.6);
      g.moveTo(Math.cos(angle) * 10, Math.sin(angle) * 10);
      g.lineTo(Math.cos(angle) * len, Math.sin(angle) * len);
    }
    // Cross sparkles
    g.lineStyle(1, color, 0.8);
    g.moveTo(-20, 0); g.lineTo(20, 0);
    g.moveTo(0, -20); g.lineTo(0, 20);
    return g;
  }

  /** 🌀 Wormhole (SCATTER) — spiral vortex */
  private drawWormhole(color: number): Graphics {
    const g = new Graphics();
    // Outer ring
    g.beginFill(color, 0.1);
    g.drawCircle(0, 0, 22);
    g.endFill();
    // Spiral arms
    for (let arm = 0; arm < 3; arm++) {
      g.lineStyle(2, color, 0.7);
      const offset = arm * ((Math.PI * 2) / 3);
      for (let t = 0.3; t < 3; t += 0.12) {
        const r = t * 6;
        const angle = t * 1.5 + offset;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (t < 0.42) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
    }
    // Center bright dot
    g.beginFill(0xFFFFFF, 0.9);
    g.drawCircle(0, 0, 4);
    g.endFill();
    return g;
  }

  /** 🕳️ Black Hole (BONUS) — dark core with accretion disk */
  private drawBlackHole(color: number): Graphics {
    const g = new Graphics();
    // Accretion disk outer glow
    g.lineStyle(3, color, 0.3);
    g.drawEllipse(0, 3, 22, 8);
    g.lineStyle(2, 0xFFFFFF, 0.15);
    g.drawEllipse(0, 3, 25, 10);
    // Dark core
    g.beginFill(0x000000, 0.9);
    g.drawCircle(0, 0, 10);
    g.endFill();
    // Event horizon glow
    g.lineStyle(2, color, 0.6);
    g.drawCircle(0, 0, 11);
    // Inner ring
    g.lineStyle(1, 0xFFFFFF, 0.3);
    g.drawCircle(0, 0, 7);
    return g;
  }

  /** 🌌 Nebula (HIGH1) — colorful cloud */
  private drawNebula(color: number): Graphics {
    const g = new Graphics();
    g.beginFill(color, 0.3);
    g.drawEllipse(0, 0, 22, 16);
    g.endFill();
    g.beginFill(0xFF6B6B, 0.2);
    g.drawEllipse(-5, -3, 14, 10);
    g.endFill();
    g.beginFill(0x6BD4FF, 0.2);
    g.drawEllipse(6, 4, 12, 9);
    g.endFill();
    // Embedded stars
    for (let i = 0; i < 5; i++) {
      g.beginFill(0xFFFFFF, 0.7);
      g.drawCircle(
        (Math.random() - 0.5) * 30,
        (Math.random() - 0.5) * 20,
        1
      );
      g.endFill();
    }
    return g;
  }

  /** ☄️ Comet (HIGH2) — head with tail */
  private drawComet(color: number): Graphics {
    const g = new Graphics();
    // Tail (wider streak)
    g.lineStyle(4, color, 0.2);
    g.moveTo(8, -8);
    g.lineTo(-20, 16);
    g.lineStyle(2, 0xFFFFFF, 0.3);
    g.moveTo(6, -6);
    g.lineTo(-18, 14);
    g.lineStyle(1, color, 0.1);
    g.moveTo(10, -10);
    g.lineTo(-22, 18);
    // Head
    g.beginFill(0xFFFFFF, 0.8);
    g.drawCircle(8, -8, 6);
    g.endFill();
    g.beginFill(color, 0.6);
    g.drawCircle(8, -8, 8);
    g.endFill();
    return g;
  }

  /** 🔴 Mars (HIGH3) — red planet with surface details */
  private drawMars(color: number): Graphics {
    const g = new Graphics();
    g.beginFill(color, 0.6);
    g.drawCircle(0, 0, 16);
    g.endFill();
    // Dark spots
    g.beginFill(0x8B0000, 0.3);
    g.drawEllipse(-4, -2, 6, 4);
    g.endFill();
    g.beginFill(0x8B0000, 0.2);
    g.drawEllipse(5, 5, 4, 3);
    g.endFill();
    // Polar cap
    g.beginFill(0xFFDDCC, 0.3);
    g.drawEllipse(0, -13, 8, 4);
    g.endFill();
    // Highlight crescent
    g.beginFill(0xFFFFFF, 0.1);
    g.drawEllipse(-8, -4, 6, 12);
    g.endFill();
    return g;
  }

  /** 👽 Alien (MID1) — cute alien face */
  private drawAlien(color: number): Graphics {
    const g = new Graphics();
    // Head
    g.beginFill(color, 0.6);
    g.drawEllipse(0, 0, 14, 18);
    g.endFill();
    // Large eyes
    g.beginFill(0x000000, 0.8);
    g.drawEllipse(-6, -3, 5, 7);
    g.drawEllipse(6, -3, 5, 7);
    g.endFill();
    // Eye shine
    g.beginFill(0xFFFFFF, 0.8);
    g.drawCircle(-5, -5, 2);
    g.drawCircle(7, -5, 2);
    g.endFill();
    // Mouth
    g.lineStyle(1, 0x004400, 0.5);
    g.arc(0, 5, 5, 0.2, Math.PI - 0.2);
    return g;
  }

  /** 🪐 Saturn (MID2) — planet with iconic ring */
  private drawSaturn(color: number): Graphics {
    const g = new Graphics();
    // Planet body
    g.beginFill(color, 0.5);
    g.drawCircle(0, 0, 13);
    g.endFill();
    // Highlight
    g.beginFill(0xFFFFFF, 0.1);
    g.drawEllipse(-5, -3, 5, 10);
    g.endFill();
    // Ring
    g.lineStyle(3, color, 0.4);
    g.drawEllipse(0, 2, 22, 6);
    g.lineStyle(1, 0xFFFFFF, 0.2);
    g.drawEllipse(0, 2, 24, 7);
    return g;
  }

  /** 🚀 Rocket (LOW1) — sleek spaceship */
  private drawRocket(color: number): Graphics {
    const g = new Graphics();
    // Body
    g.beginFill(color, 0.7);
    g.moveTo(0, -18);
    g.lineTo(6, -5);
    g.lineTo(6, 10);
    g.lineTo(0, 14);
    g.lineTo(-6, 10);
    g.lineTo(-6, -5);
    g.closePath();
    g.endFill();
    // Nose cone
    g.beginFill(0xFF4444, 0.7);
    g.moveTo(0, -18);
    g.lineTo(4, -10);
    g.lineTo(-4, -10);
    g.closePath();
    g.endFill();
    // Window
    g.beginFill(0x66DDFF, 0.8);
    g.drawCircle(0, -3, 3);
    g.endFill();
    // Fins
    g.beginFill(0xFF6644, 0.6);
    g.moveTo(-6, 8); g.lineTo(-12, 14); g.lineTo(-6, 12); g.closePath();
    g.moveTo(6, 8); g.lineTo(12, 14); g.lineTo(6, 12); g.closePath();
    g.endFill();
    // Flame
    g.beginFill(0xFF8800, 0.7);
    g.moveTo(-3, 14); g.lineTo(0, 20); g.lineTo(3, 14); g.closePath();
    g.endFill();
    g.beginFill(0xFFFF00, 0.5);
    g.moveTo(-2, 14); g.lineTo(0, 18); g.lineTo(2, 14); g.closePath();
    g.endFill();
    return g;
  }

  /** 🌠 Meteor (LOW2) — flaming rock */
  private drawMeteor(color: number): Graphics {
    const g = new Graphics();
    // Tail flames
    g.lineStyle(3, 0xFF6600, 0.3);
    g.moveTo(5, -5); g.lineTo(18, -14);
    g.lineStyle(2, 0xFFAA00, 0.2);
    g.moveTo(3, -3); g.lineTo(15, -16);
    g.lineStyle(1, 0xFFDD00, 0.15);
    g.moveTo(7, -3); g.lineTo(20, -12);
    // Rock body (irregular)
    g.beginFill(color, 0.6);
    g.moveTo(-6, -8);
    g.lineTo(4, -10);
    g.lineTo(10, -4);
    g.lineTo(8, 6);
    g.lineTo(-2, 10);
    g.lineTo(-10, 4);
    g.lineTo(-8, -4);
    g.closePath();
    g.endFill();
    // Dark crater
    g.beginFill(0x444444, 0.3);
    g.drawCircle(1, 0, 3);
    g.endFill();
    return g;
  }

  /** 🌙 Moon (LOW3) — crescent moon */
  private drawMoon(color: number): Graphics {
    const g = new Graphics();
    // Full moon
    g.beginFill(color, 0.5);
    g.drawCircle(0, 0, 14);
    g.endFill();
    // Cut-out (crescent effect)
    g.beginFill(0x080818, 0.7);
    g.drawCircle(6, -3, 12);
    g.endFill();
    // Subtle craters on visible part
    g.beginFill(0x555555, 0.2);
    g.drawCircle(-6, 3, 3);
    g.drawCircle(-8, -5, 2);
    g.endFill();
    return g;
  }

  /** ⭐ Star (LOW4) — five-pointed star */
  private drawStar(color: number): Graphics {
    const g = new Graphics();
    // Glow
    g.beginFill(color, 0.15);
    g.drawCircle(0, 0, 18);
    g.endFill();
    // Star shape
    g.beginFill(color, 0.7);
    const spikes = 5;
    const outerR = 14;
    const innerR = 6;
    g.moveTo(0, -outerR);
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      g.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    g.closePath();
    g.endFill();
    // Center shine
    g.beginFill(0xFFFFFF, 0.5);
    g.drawCircle(0, 0, 3);
    g.endFill();
    return g;
  }

  // ─── Helpers ───

  private hexToNumber(hex: string): number {
    return parseInt(hex.replace('#', ''), 16);
  }

  private darkenColor(color: number, factor: number): number {
    const r = Math.floor(((color >> 16) & 0xff) * (1 - factor));
    const g = Math.floor(((color >> 8) & 0xff) * (1 - factor));
    const b = Math.floor((color & 0xff) * (1 - factor));
    return (r << 16) | (g << 8) | b;
  }
}
