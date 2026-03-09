/**
 * Reel — Single reel column with GSAP-driven spin animation.
 * Supports anticipation mode with slowed-down spin, extra symbols, and
 * dramatic elastic easing on stop for suspense when bonus symbols are expected.
 */

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { SymbolView } from './SymbolView.ts';
import type { SymbolId } from '../core/Types.ts';
import {
  GRID_ROWS, SYMBOL_SIZE, SYMBOL_GAP,
  REEL_SPIN_EXTRA_SYMBOLS, REGULAR_SYMBOLS,
} from '../core/GameConfig.ts';
import { ObjectPool } from '../core/ObjectPool.ts';

const VISIBLE_HEIGHT = GRID_ROWS * (SYMBOL_SIZE + SYMBOL_GAP) - SYMBOL_GAP;
const ANTICIPATION_EXTRA_SYMBOLS = 10;

export class Reel {
  public container: Container;
  private symbolContainer: Container;
  private symbols: SymbolView[] = [];
  private targetSymbols: SymbolId[] = [];
  private spinning = false;
  private symbolPool: ObjectPool<SymbolView>;
  private mask: Graphics;
  private readonly colIndex: number;

  constructor(colIndex: number, symbolPool: ObjectPool<SymbolView>) {
    this.colIndex = colIndex;
    this.symbolPool = symbolPool;

    this.container = new Container();
    this.symbolContainer = new Container();

    this.mask = new Graphics();
    this.mask.beginFill(0xffffff);
    this.mask.drawRect(0, 0, SYMBOL_SIZE, VISIBLE_HEIGHT);
    this.mask.endFill();
    this.container.addChild(this.mask);
    this.symbolContainer.mask = this.mask;
    this.container.addChild(this.symbolContainer);

    this.populateInitialSymbols();
  }

  get isSpinning(): boolean {
    return this.spinning;
  }

  setResult(symbols: SymbolId[]): void {
    this.targetSymbols = symbols;
  }

  getVisibleSymbols(): SymbolView[] {
    return this.symbols.slice(0, GRID_ROWS);
  }

  /**
   * Start spinning this reel. When anticipation is true, the reel spins
   * longer with additional symbols and uses a more dramatic stop easing.
   */
  async startSpin(anticipation = false, turbo = false): Promise<void> {
    if (this.spinning) return;
    this.spinning = true;

    this.clearSymbols();

    const extraSymbols = anticipation
      ? REEL_SPIN_EXTRA_SYMBOLS + ANTICIPATION_EXTRA_SYMBOLS
      : REEL_SPIN_EXTRA_SYMBOLS;
    const totalSymbols = extraSymbols + GRID_ROWS;
    const allSymbols: SymbolId[] = [];

    for (let i = 0; i < extraSymbols; i++) {
      allSymbols.push(REGULAR_SYMBOLS[Math.floor(Math.random() * REGULAR_SYMBOLS.length)]!);
    }

    for (let i = 0; i < GRID_ROWS; i++) {
      allSymbols.push(this.targetSymbols[i] ?? this.randomSymbol());
    }

    for (let i = 0; i < totalSymbols; i++) {
      const sym = this.symbolPool.acquire();
      sym.setSymbol(allSymbols[i]!);
      sym.position.set(0, i * (SYMBOL_SIZE + SYMBOL_GAP));
      this.symbolContainer.addChild(sym);
      this.symbols.push(sym);
    }

    const totalHeight = totalSymbols * (SYMBOL_SIZE + SYMBOL_GAP);
    const startY = -(totalHeight - VISIBLE_HEIGHT);
    this.symbolContainer.position.y = startY;

    const speedMul = turbo ? 0.45 : 1;
    const baseDuration = (0.8 + this.colIndex * 0.12) * speedMul;
    const duration = anticipation ? baseDuration + 0.8 * speedMul : baseDuration;
    const ease = anticipation ? 'back.out(1.8)' : 'back.out(1.2)';

    await new Promise<void>((resolve) => {
      gsap.to(this.symbolContainer.position, {
        y: 0,
        duration,
        ease,
        onComplete: () => {
          this.spinning = false;
          this.trimToVisible();
          resolve();
        },
      });
    });
  }

  setSymbolsImmediate(symbols: SymbolId[]): void {
    this.clearSymbols();
    for (let row = 0; row < GRID_ROWS; row++) {
      const sym = this.symbolPool.acquire();
      sym.setSymbol(symbols[row] ?? this.randomSymbol());
      sym.position.set(0, row * (SYMBOL_SIZE + SYMBOL_GAP));
      this.symbolContainer.addChild(sym);
      this.symbols.push(sym);
    }
    this.symbolContainer.position.y = 0;
  }

  async animateTumble(
    removedRows: number[],
    newSymbols: SymbolId[]
  ): Promise<void> {
    const removePromises: Promise<void>[] = [];
    for (const row of removedRows) {
      const sym = this.symbols[row];
      if (sym) {
        removePromises.push(
          new Promise<void>((resolve) => {
            gsap.to(sym, {
              alpha: 0,
              pixi: { scaleX: 0.3, scaleY: 0.3 },
              duration: 0.25,
              ease: 'back.in(2)',
              onComplete: () => {
                this.symbolContainer.removeChild(sym);
                this.symbolPool.release(sym);
                resolve();
              },
            });
          })
        );
      }
    }
    await Promise.all(removePromises);

    const remaining: { sym: SymbolView; symbolId: SymbolId }[] = [];
    for (let row = 0; row < GRID_ROWS; row++) {
      if (!removedRows.includes(row) && this.symbols[row]) {
        remaining.push({ sym: this.symbols[row]!, symbolId: this.symbols[row]!.symbolId });
      }
    }

    const newViews: SymbolView[] = [];
    for (let i = 0; i < newSymbols.length; i++) {
      const sym = this.symbolPool.acquire();
      sym.setSymbol(newSymbols[i]!);
      sym.position.set(0, -(newSymbols.length - i) * (SYMBOL_SIZE + SYMBOL_GAP));
      this.symbolContainer.addChild(sym);
      newViews.push(sym);
    }

    this.symbols = [...newViews, ...remaining.map(r => r.sym)];

    const dropPromises: Promise<void>[] = [];
    for (let i = 0; i < this.symbols.length; i++) {
      const sym = this.symbols[i]!;
      const targetY = i * (SYMBOL_SIZE + SYMBOL_GAP);
      dropPromises.push(
        new Promise<void>((resolve) => {
          gsap.to(sym.position, {
            y: targetY,
            duration: 0.35,
            delay: i * 0.04,
            ease: 'bounce.out',
            onComplete: resolve,
          });
        })
      );
    }
    await Promise.all(dropPromises);
  }

  highlightRows(rows: number[], highlight: boolean): void {
    for (const row of rows) {
      const sym = this.symbols[row];
      if (sym) {
        sym.showGlow(highlight);
      }
    }
  }

  private trimToVisible(): void {
    const excessCount = this.symbols.length - GRID_ROWS;
    for (let i = 0; i < excessCount; i++) {
      const sym = this.symbols[i]!;
      this.symbolContainer.removeChild(sym);
      this.symbolPool.release(sym);
    }
    this.symbols = this.symbols.slice(excessCount);

    for (let i = 0; i < this.symbols.length; i++) {
      this.symbols[i]!.position.set(0, i * (SYMBOL_SIZE + SYMBOL_GAP));
    }
    this.symbolContainer.position.y = 0;
  }

  private clearSymbols(): void {
    for (const sym of this.symbols) {
      this.symbolContainer.removeChild(sym);
      this.symbolPool.release(sym);
    }
    this.symbols = [];
  }

  private populateInitialSymbols(): void {
    for (let row = 0; row < GRID_ROWS; row++) {
      const sym = this.symbolPool.acquire();
      sym.setSymbol(this.randomSymbol());
      sym.position.set(0, row * (SYMBOL_SIZE + SYMBOL_GAP));
      this.symbolContainer.addChild(sym);
      this.symbols.push(sym);
    }
  }

  private randomSymbol(): SymbolId {
    return REGULAR_SYMBOLS[Math.floor(Math.random() * REGULAR_SYMBOLS.length)]!;
  }

  destroy(): void {
    this.clearSymbols();
    this.container.destroy({ children: true });
  }
}
