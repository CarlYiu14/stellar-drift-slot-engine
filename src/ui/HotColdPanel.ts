/**
 * HotColdPanel — Displays "Hot" (most frequent) and "Cold" (least frequent)
 * symbols from recent spins. Semi-transparent overlay with centered panel.
 */

import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import gsap from 'gsap';
import type { SymbolId } from '../core/Types.ts';
import { SYMBOL_DEFS } from '../core/GameConfig.ts';

export class HotColdPanel {
  public container: Container;
  private backdrop: Graphics;
  private panel: Container;
  private symbolCounts: Map<SymbolId, number> = new Map();
  private totalSpins: number = 0;
  private width: number;
  private height: number;
  private hotTexts: Text[] = [];
  private coldTexts: Text[] = [];
  private totalSpinsText: Text | null = null;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.container = new Container();
    this.container.visible = false;
    this.container.alpha = 0;
    this.container.zIndex = 140;

    // Backdrop — semi-transparent dark, full screen
    this.backdrop = new Graphics();
    this.backdrop.beginFill(0x000000, 0.7);
    this.backdrop.drawRect(0, 0, width, height);
    this.backdrop.endFill();
    this.backdrop.eventMode = 'static';
    this.backdrop.on('pointertap', () => this.hide());
    this.container.addChild(this.backdrop);

    // Centered panel (360x400)
    this.panel = new Container();
    this.panel.position.set(width / 2, height / 2);
    this.container.addChild(this.panel);

    const panelW = 360;
    const panelH = 400;

    // Panel background — dark with gold border
    const panelBg = new Graphics();
    panelBg.beginFill(0x12122a, 0.95);
    panelBg.drawRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);
    panelBg.endFill();
    panelBg.lineStyle(2, 0xFFD700, 0.6);
    panelBg.drawRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);
    this.panel.addChild(panelBg);

    // Title — Orbitron, gold
    const title = new Text('HOT & COLD SYMBOLS', new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 18,
      fontWeight: '700',
      fill: '#FFD700',
      letterSpacing: 3,
    }));
    title.anchor.set(0.5, 0);
    title.position.set(0, -panelH / 2 + 20);
    this.panel.addChild(title);

    // Close button (X) — top-right corner
    const closeBtn = new Container();
    closeBtn.position.set(panelW / 2 - 28, -panelH / 2 + 22);
    closeBtn.eventMode = 'static';
    closeBtn.cursor = 'pointer';
    const closeBg = new Graphics();
    closeBg.beginFill(0x1a1a2e, 0.9);
    closeBg.drawCircle(0, 0, 14);
    closeBg.endFill();
    closeBg.lineStyle(1, 0xFFD700, 0.4);
    closeBg.drawCircle(0, 0, 14);
    closeBtn.addChild(closeBg);
    const closeLabel = new Text('✕', new TextStyle({
      fontSize: 16,
      fill: '#FFFFFF',
      fontWeight: '600',
    }));
    closeLabel.anchor.set(0.5);
    closeBtn.addChild(closeLabel);
    closeBtn.on('pointertap', () => this.hide());
    this.panel.addChild(closeBtn);

    // HOT section header
    const hotHeader = new Text('🔥 HOT', new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 14,
      fontWeight: '600',
      fill: '#FF6B35',
    }));
    hotHeader.position.set(-panelW / 2 + 24, -panelH / 2 + 60);
    this.panel.addChild(hotHeader);

    // HOT entries (top 3)
    for (let i = 0; i < 3; i++) {
      const text = new Text('—', new TextStyle({
        fontFamily: 'Inter, sans-serif',
        fontSize: 12,
        fill: '#FF6B35',
      }));
      text.position.set(-panelW / 2 + 24, -panelH / 2 + 85 + i * 22);
      this.panel.addChild(text);
      this.hotTexts.push(text);
    }

    // COLD section header
    const coldHeader = new Text('❄️ COLD', new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 14,
      fontWeight: '600',
      fill: '#4FC3F7',
    }));
    coldHeader.position.set(-panelW / 2 + 24, -panelH / 2 + 165);
    this.panel.addChild(coldHeader);

    // COLD entries (bottom 3)
    for (let i = 0; i < 3; i++) {
      const text = new Text('—', new TextStyle({
        fontFamily: 'Inter, sans-serif',
        fontSize: 12,
        fill: '#4FC3F7',
      }));
      text.position.set(-panelW / 2 + 24, -panelH / 2 + 190 + i * 22);
      this.panel.addChild(text);
      this.coldTexts.push(text);
    }

    // Total spins tracked
    this.totalSpinsText = new Text('Total spins tracked: 0', new TextStyle({
      fontFamily: 'Inter, sans-serif',
      fontSize: 11,
      fill: 'rgba(255,255,255,0.5)',
    }));
    this.totalSpinsText.anchor.set(0.5, 0);
    this.totalSpinsText.position.set(0, panelH / 2 - 32);
    this.panel.addChild(this.totalSpinsText);
  }

  recordSpin(grid: SymbolId[][]): void {
    this.totalSpins++;
    for (const row of grid) {
      for (const symbolId of row) {
        const current = this.symbolCounts.get(symbolId) ?? 0;
        this.symbolCounts.set(symbolId, current + 1);
      }
    }
    this.refreshDisplay();
  }

  private refreshDisplay(): void {
    const totalSymbols = this.totalSpins * 15; // 5x3 grid
    const entries = Array.from(this.symbolCounts.entries())
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1]); // descending by count

    // HOT — top 3
    const hotEntries = entries.slice(0, 3);
    for (let i = 0; i < 3; i++) {
      const text = this.hotTexts[i]!;
      if (i < hotEntries.length) {
        const [symbolId, count] = hotEntries[i]!;
        const pct = totalSymbols > 0 ? ((count / totalSymbols) * 100).toFixed(1) : '0';
        const name = SYMBOL_DEFS[symbolId]?.name ?? symbolId;
        text.text = `${name}: ${count} (${pct}%)`;
      } else {
        text.text = '—';
      }
    }

    // COLD — bottom 3
    const coldEntries = entries.slice(-3).reverse();
    for (let i = 0; i < 3; i++) {
      const text = this.coldTexts[i]!;
      if (i < coldEntries.length) {
        const [symbolId, count] = coldEntries[i]!;
        const pct = totalSymbols > 0 ? ((count / totalSymbols) * 100).toFixed(1) : '0';
        const name = SYMBOL_DEFS[symbolId]?.name ?? symbolId;
        text.text = `${name}: ${count} (${pct}%)`;
      } else {
        text.text = '—';
      }
    }

    if (this.totalSpinsText) {
      this.totalSpinsText.text = `Total spins tracked: ${this.totalSpins}`;
    }
  }

  show(): void {
    this.refreshDisplay();
    this.container.visible = true;
    this.container.alpha = 0;
    this.backdrop.alpha = 0;
    this.panel.alpha = 0;
    this.panel.scale.set(0.9);

    gsap.to(this.container, { alpha: 1, duration: 0.2 });
    gsap.to(this.backdrop, { alpha: 1, duration: 0.25 });
    gsap.to(this.panel, {
      alpha: 1,
      pixi: { scaleX: 1, scaleY: 1 },
      duration: 0.3,
      ease: 'back.out(1.4)',
    });
  }

  hide(): void {
    gsap.to(this.container, { alpha: 0, duration: 0.2 });
    gsap.to(this.backdrop, { alpha: 0, duration: 0.2 });
    gsap.to(this.panel, {
      alpha: 0,
      pixi: { scaleX: 0.95, scaleY: 0.95 },
      duration: 0.2,
      onComplete: () => {
        this.container.visible = false;
      },
    });
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
