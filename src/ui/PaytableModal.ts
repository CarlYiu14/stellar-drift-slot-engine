/**
 * PaytableModal — Multi-page info panel showing symbol values, paylines, and rules.
 * Glassmorphic backdrop with slide-in animation.
 */

import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import gsap from 'gsap';
import { SYMBOL_DEFS, PAYLINES, ALL_SYMBOLS, BONUS_SCATTER_COUNT, BONUS_FREE_SPINS } from '../core/GameConfig.ts';
import type { SymbolId } from '../core/Types.ts';

export class PaytableModal {
  public container: Container;
  private backdrop: Graphics;
  private panel: Container;
  private pages: Container[] = [];
  private currentPage = 0;
  private isOpen = false;
  private prevBtn: Container | null = null;
  private nextBtn: Container | null = null;
  private pageIndicator: Text;

  constructor(width: number, height: number) {
    this.container = new Container();
    this.container.visible = false;
    this.container.zIndex = 100;

    // Backdrop
    this.backdrop = new Graphics();
    this.backdrop.beginFill(0x000000, 0.7);
    this.backdrop.drawRect(0, 0, width, height);
    this.backdrop.endFill();
    this.backdrop.eventMode = 'static';
    this.backdrop.on('pointertap', () => this.hide());
    this.container.addChild(this.backdrop);

    // Panel
    this.panel = new Container();
    this.panel.position.set(width / 2, height / 2);
    this.container.addChild(this.panel);

    const panelW = 600;
    const panelH = 450;

    // Panel background
    const panelBg = new Graphics();
    panelBg.beginFill(0x12122a, 0.95);
    panelBg.drawRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);
    panelBg.endFill();
    panelBg.lineStyle(1, 0xFFD700, 0.3);
    panelBg.drawRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);
    this.panel.addChild(panelBg);

    // Title
    const title = new Text('PAYTABLE', new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 24,
      fontWeight: '900',
      fill: '#FFD700',
      letterSpacing: 4,
    }));
    title.anchor.set(0.5, 0);
    title.position.set(0, -panelH / 2 + 20);
    this.panel.addChild(title);

    // Close button
    const closeBtn = this.createButton('✕', panelW / 2 - 30, -panelH / 2 + 20, 24);
    closeBtn.on('pointertap', () => this.hide());
    this.panel.addChild(closeBtn);

    // Build pages
    this.buildSymbolPage(panelW, panelH);
    this.buildPaylinePage(panelW, panelH);
    this.buildRulesPage(panelW, panelH);

    // Navigation
    this.prevBtn = this.createButton('◀', -panelW / 2 + 40, panelH / 2 - 30, 18);
    this.prevBtn.on('pointertap', () => this.changePage(-1));
    this.panel.addChild(this.prevBtn);

    this.nextBtn = this.createButton('▶', panelW / 2 - 40, panelH / 2 - 30, 18);
    this.nextBtn.on('pointertap', () => this.changePage(1));
    this.panel.addChild(this.nextBtn);

    // Page indicator
    this.pageIndicator = new Text('1 / 3', new TextStyle({
      fontFamily: 'Inter, sans-serif',
      fontSize: 13,
      fill: 'rgba(255,255,255,0.5)',
    }));
    this.pageIndicator.anchor.set(0.5);
    this.pageIndicator.position.set(0, panelH / 2 - 30);
    this.panel.addChild(this.pageIndicator);

    this.showPage(0);
  }

  // ─── Public API ───

  async show(): Promise<void> {
    this.isOpen = true;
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
  }

  async hide(): Promise<void> {
    this.isOpen = false;
    gsap.to(this.backdrop, { alpha: 0, duration: 0.2 });
    gsap.to(this.panel, {
      alpha: 0,
      pixi: { scaleX: 0.9, scaleY: 0.9 },
      duration: 0.2,
      onComplete: () => {
        this.container.visible = false;
      },
    });
  }

  get visible(): boolean {
    return this.isOpen;
  }

  // ─── Page Building ───

  private buildSymbolPage(panelW: number, panelH: number): void {
    const page = new Container();
    const startY = -panelH / 2 + 65;

    const symbols: SymbolId[] = ['WILD', 'SCATTER', 'HIGH1', 'HIGH2', 'HIGH3', 'MID1', 'MID2', 'LOW1', 'LOW2', 'LOW3', 'LOW4'];
    const colWidth = panelW / 2 - 40;

    symbols.forEach((id, i) => {
      const def = SYMBOL_DEFS[id];
      const col = i < 6 ? 0 : 1;
      const row = i < 6 ? i : i - 6;
      const x = col === 0 ? -panelW / 4 : panelW / 4;
      const y = startY + row * 52;

      // Symbol emoji
      const emoji = new Text(def.emoji, new TextStyle({ fontSize: 22 }));
      emoji.anchor.set(0.5);
      emoji.position.set(x - 80, y + 10);
      page.addChild(emoji);

      // Symbol name
      const name = new Text(def.name, new TextStyle({
        fontFamily: 'Inter, sans-serif',
        fontSize: 13,
        fontWeight: '600',
        fill: def.color,
      }));
      name.position.set(x - 60, y);
      page.addChild(name);

      // Payouts
      const payoutEntries = Object.entries(def.payouts);
      if (payoutEntries.length > 0) {
        const payStr = payoutEntries.map(([count, mult]) => `×${count}: ${mult}x`).join('  ');
        const payout = new Text(payStr, new TextStyle({
          fontFamily: 'Inter, sans-serif',
          fontSize: 11,
          fill: 'rgba(255,255,255,0.5)',
        }));
        payout.position.set(x - 60, y + 18);
        page.addChild(payout);
      } else if (id === 'SCATTER') {
        const note = new Text(`${BONUS_SCATTER_COUNT}+ triggers Free Spins`, new TextStyle({
          fontFamily: 'Inter, sans-serif', fontSize: 11, fill: '#FF2D7B',
        }));
        note.position.set(x - 60, y + 18);
        page.addChild(note);
      }
    });

    this.panel.addChild(page);
    this.pages.push(page);
  }

  private buildPaylinePage(panelW: number, panelH: number): void {
    const page = new Container();
    const startY = -panelH / 2 + 65;

    const title = new Text('PAYLINES (20 Lines)', new TextStyle({
      fontFamily: 'Inter, sans-serif',
      fontSize: 14,
      fontWeight: '600',
      fill: '#FFFFFF',
    }));
    title.anchor.set(0.5, 0);
    title.position.set(0, startY);
    page.addChild(title);

    // Draw miniature payline diagrams
    const cellSize = 12;
    const lineGap = 2;
    const diagramW = 5 * (cellSize + lineGap);
    const diagramH = 3 * (cellSize + lineGap);
    const perRow = 5;

    for (let i = 0; i < Math.min(PAYLINES.length, 20); i++) {
      const payline = PAYLINES[i]!;
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      const baseX = -panelW / 2 + 60 + col * (diagramW + 40);
      const baseY = startY + 35 + row * (diagramH + 45);

      // Line number
      const num = new Text(`L${i + 1}`, new TextStyle({
        fontFamily: 'Inter, sans-serif', fontSize: 9, fill: payline.color, fontWeight: '600',
      }));
      num.position.set(baseX, baseY - 12);
      page.addChild(num);

      // Grid cells
      const diagram = new Graphics();
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 5; c++) {
          const isOnLine = payline.positions.some(p => p.col === c && p.row === r);
          const cx = baseX + c * (cellSize + lineGap);
          const cy = baseY + r * (cellSize + lineGap);

          diagram.beginFill(isOnLine ? parseInt(payline.color.replace('#', ''), 16) : 0x1a1a2e, isOnLine ? 0.8 : 0.5);
          diagram.drawRoundedRect(cx, cy, cellSize, cellSize, 2);
          diagram.endFill();
        }
      }
      page.addChild(diagram);
    }

    this.panel.addChild(page);
    this.pages.push(page);
  }

  private buildRulesPage(panelW: number, panelH: number): void {
    const page = new Container();
    const startY = -panelH / 2 + 65;

    const rules = [
      { title: 'HOW TO PLAY', text: 'Select your bet and press SPIN. Wins are evaluated\nacross 20 paylines from left to right.' },
      { title: 'WILD SYMBOL ⭐', text: 'Substitutes for all symbols except Scatter and Bonus.\nAppears on all reels.' },
      { title: 'TUMBLE FEATURE', text: 'Winning symbols are removed and new symbols fall\nfrom above. Tumbles continue until no new wins form.' },
      { title: `FREE SPINS 💎`, text: `Land ${BONUS_SCATTER_COUNT}+ Scatter symbols to trigger ${BONUS_FREE_SPINS} Free Spins.\nMultiplier increases progressively during the bonus.` },
      { title: 'AUTO SPIN', text: 'Toggle AUTO to spin continuously. Click again to stop.\nSpins stop automatically when balance is insufficient.' },
    ];

    rules.forEach((rule, i) => {
      const y = startY + i * 68;

      const titleText = new Text(rule.title, new TextStyle({
        fontFamily: 'Outfit, sans-serif', fontSize: 14, fontWeight: '700', fill: '#FFD700',
      }));
      titleText.position.set(-panelW / 2 + 40, y);
      page.addChild(titleText);

      const bodyText = new Text(rule.text, new TextStyle({
        fontFamily: 'Inter, sans-serif', fontSize: 12, fill: 'rgba(255,255,255,0.7)', lineHeight: 18,
      }));
      bodyText.position.set(-panelW / 2 + 40, y + 20);
      page.addChild(bodyText);
    });

    this.panel.addChild(page);
    this.pages.push(page);
  }

  // ─── Navigation ───

  private changePage(delta: number): void {
    const newPage = this.currentPage + delta;
    if (newPage < 0 || newPage >= this.pages.length) return;

    const oldPage = this.pages[this.currentPage];
    if (oldPage) {
      gsap.to(oldPage, { alpha: 0, duration: 0.15 });
    }

    this.currentPage = newPage;
    this.showPage(newPage);
  }

  private showPage(index: number): void {
    this.pages.forEach((p, i) => {
      p.visible = i === index;
      p.alpha = i === index ? 1 : 0;
    });
    this.pageIndicator.text = `${index + 1} / ${this.pages.length}`;
  }

  private createButton(label: string, x: number, y: number, fontSize: number): Container {
    const btn = new Container();
    btn.position.set(x, y);
    btn.eventMode = 'static';
    btn.cursor = 'pointer';

    const bg = new Graphics();
    bg.beginFill(0x1a1a2e, 0.8);
    bg.drawCircle(0, 0, 16);
    bg.endFill();
    bg.lineStyle(1, 0xFFD700, 0.3);
    bg.drawCircle(0, 0, 16);
    btn.addChild(bg);

    const text = new Text(label, new TextStyle({
      fontSize: fontSize,
      fill: '#FFFFFF',
      fontWeight: '600',
    }));
    text.anchor.set(0.5);
    btn.addChild(text);

    return btn;
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
