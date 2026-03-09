/**
 * PaytableEditor — In-game editor panel for modifying symbol payout multipliers.
 * Changes apply instantly to SYMBOL_DEFS at runtime.
 */

import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import gsap from 'gsap';
import { SYMBOL_DEFS } from '../core/GameConfig.ts';
import type { SymbolId } from '../core/Types.ts';

const PAYOUT_COUNTS = [3, 4, 5] as const;
const PANEL_W = 500;
const PANEL_H = 450;
const ROW_H = 36;
const GOLD = 0xFFD700;

type OriginalPayouts = Record<SymbolId, Record<number, number>>;

export class PaytableEditor {
  public container: Container;
  private backdrop: Graphics;
  private panel: Container;
  private scrollContent: Container;
  private originalPayouts: OriginalPayouts;
  private width: number;
  private height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.container = new Container();
    this.container.visible = false;
    this.container.zIndex = 100;

    this.originalPayouts = {} as OriginalPayouts;
    for (const [id, def] of Object.entries(SYMBOL_DEFS)) {
      this.originalPayouts[id as SymbolId] = { ...def.payouts };
    }

    this.backdrop = new Graphics();
    this.backdrop.beginFill(0x000000, 0.6);
    this.backdrop.drawRect(0, 0, width, height);
    this.backdrop.endFill();
    this.backdrop.eventMode = 'static';
    this.backdrop.cursor = 'default';
    this.backdrop.on('pointertap', () => this.hide());
    this.container.addChild(this.backdrop);

    this.panel = new Container();
    this.panel.position.set(width / 2, height / 2);
    this.container.addChild(this.panel);

    const panelBg = new Graphics();
    panelBg.beginFill(0x0a0a1a, 0.98);
    panelBg.drawRoundedRect(-PANEL_W / 2, -PANEL_H / 2, PANEL_W, PANEL_H, 12);
    panelBg.endFill();
    panelBg.lineStyle(2, GOLD, 0.6);
    panelBg.drawRoundedRect(-PANEL_W / 2, -PANEL_H / 2, PANEL_W, PANEL_H, 12);
    this.panel.addChild(panelBg);

    const title = new Text('PAYTABLE EDITOR', new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 22,
      fontWeight: '700',
      fill: GOLD,
      letterSpacing: 3,
    }));
    title.anchor.set(0.5, 0);
    title.position.set(0, -PANEL_H / 2 + 18);
    this.panel.addChild(title);

    const subtitle = new Text('Modify symbol payouts — changes apply instantly', new TextStyle({
      fontFamily: 'Inter, sans-serif',
      fontSize: 12,
      fill: 'rgba(255,255,255,0.45)',
    }));
    subtitle.anchor.set(0.5, 0);
    subtitle.position.set(0, -PANEL_H / 2 + 48);
    this.panel.addChild(subtitle);

    const closeBtn = this.createButton('✕', PANEL_W / 2 - 28, -PANEL_H / 2 + 22, 18);
    closeBtn.on('pointertap', () => this.hide());
    this.panel.addChild(closeBtn);

    const scrollMask = new Graphics();
    scrollMask.beginFill(0);
    scrollMask.drawRect(-PANEL_W / 2 + 20, -PANEL_H / 2 + 75, PANEL_W - 40, PANEL_H - 140);
    scrollMask.endFill();
    this.panel.addChild(scrollMask);

    this.scrollContent = new Container();
    this.scrollContent.position.set(-PANEL_W / 2 + 20, -PANEL_H / 2 + 75);
    this.scrollContent.mask = scrollMask;
    this.panel.addChild(this.scrollContent);

    this.buildSymbolRows();

    const resetBtn = this.createButton('Reset Defaults', 0, PANEL_H / 2 - 32, 14);
    resetBtn.on('pointertap', () => this.resetDefaults());
    this.panel.addChild(resetBtn);

    this.panel.eventMode = 'static';
    this.panel.on('pointertap', (e) => e.stopPropagation());
  }

  private buildSymbolRows(): void {
    let y = 0;
    for (const [symbolId, def] of Object.entries(SYMBOL_DEFS)) {
      const row = new Container();
      row.position.set(0, y);

      const nameText = new Text(symbolId, new TextStyle({
        fontFamily: 'Orbitron, sans-serif',
        fontSize: 13,
        fontWeight: '600',
        fill: '#FFFFFF',
      }));
      nameText.position.set(0, 8);
      row.addChild(nameText);

      const payouts = def.payouts;
      const baseStep = this.getBaseStep(symbolId as SymbolId);
      let x = 120;

      for (const count of PAYOUT_COUNTS) {
        const val = payouts[count] ?? 0;
        const valText = new Text(this.formatVal(val), new TextStyle({
          fontFamily: 'monospace',
          fontSize: 13,
          fill: '#E0E0E0',
        }));
        valText.position.set(x, 8);
        valText.anchor.set(0, 0);
        row.addChild(valText);

        const upBtn = this.createSmallButton('+', x + 50, 4, 14);
        upBtn.on('pointertap', () => this.adjust(symbolId as SymbolId, count, baseStep, valText));
        row.addChild(upBtn);

        const downBtn = this.createSmallButton('−', x + 80, 4, 14);
        downBtn.on('pointertap', () => this.adjust(symbolId as SymbolId, count, -baseStep, valText));
        row.addChild(downBtn);

        x += 110;
      }

      this.scrollContent.addChild(row);
      y += ROW_H;
    }
  }

  private getBaseStep(symbolId: SymbolId): number {
    const payouts = SYMBOL_DEFS[symbolId].payouts;
    const vals = Object.values(payouts).filter((v) => v > 0);
    if (vals.length === 0) return 0.1;
    const min = Math.min(...vals);
    return min >= 1 ? 1 : 0.1;
  }

  private formatVal(v: number): string {
    return v % 1 === 0 ? String(v) : v.toFixed(1);
  }

  private adjust(symbolId: SymbolId, count: number, delta: number, valText: Text): void {
    const def = SYMBOL_DEFS[symbolId];
    const current = def.payouts[count] ?? 0;
    let next = Math.max(0, current + delta);
    next = Math.round(next * 10) / 10;
    (def.payouts as Record<number, number>)[count] = next;
    valText.text = this.formatVal(next);
  }

  private resetDefaults(): void {
    for (const [symbolId, orig] of Object.entries(this.originalPayouts)) {
      const def = SYMBOL_DEFS[symbolId as SymbolId];
      for (const [k, v] of Object.entries(orig)) {
        (def.payouts as Record<number, number>)[Number(k)] = v;
      }
    }
    this.scrollContent.removeChildren();
    this.buildSymbolRows();
  }

  private createButton(label: string, x: number, y: number, fontSize: number): Container {
    const btn = new Container();
    btn.position.set(x, y);
    btn.eventMode = 'static';
    btn.cursor = 'pointer';

    const w = label.length > 2 ? 140 : 32;
    const h = 28;
    const g = new Graphics();
    g.beginFill(0x1a1a2e, 0.9);
    g.drawRoundedRect(-w / 2, -h / 2, w, h, 6);
    g.endFill();
    g.lineStyle(1, GOLD, 0.4);
    g.drawRoundedRect(-w / 2, -h / 2, w, h, 6);
    btn.addChild(g);

    const t = new Text(label, new TextStyle({ fontSize, fill: '#FFFFFF', fontWeight: '600' }));
    t.anchor.set(0.5);
    btn.addChild(t);
    return btn;
  }

  private createSmallButton(label: string, x: number, y: number, fontSize: number): Container {
    const btn = new Container();
    btn.position.set(x, y);
    btn.eventMode = 'static';
    btn.cursor = 'pointer';

    const g = new Graphics();
    g.beginFill(0x2a2a4a, 0.9);
    g.drawRoundedRect(0, 0, 24, 22, 4);
    g.endFill();
    g.lineStyle(1, GOLD, 0.3);
    g.drawRoundedRect(0, 0, 24, 22, 4);
    btn.addChild(g);

    const t = new Text(label, new TextStyle({ fontSize, fill: '#FFFFFF', fontWeight: '600' }));
    t.anchor.set(0.5);
    t.position.set(12, 11);
    btn.addChild(t);
    return btn;
  }

  show(): void {
    this.container.visible = true;
    this.container.alpha = 0;
    gsap.to(this.container, { alpha: 1, duration: 0.25 });
  }

  hide(): void {
    gsap.to(this.container, {
      alpha: 0,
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
