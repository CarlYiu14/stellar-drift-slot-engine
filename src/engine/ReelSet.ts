/**
 * ReelSet — Orchestrates 5 reels with staggered spin/stop timing.
 * Supports anticipation delays when bonus-triggering scatter patterns are detected.
 */

import { Container, Graphics } from 'pixi.js';
import { Reel } from './Reel.ts';
import { SymbolView } from './SymbolView.ts';
import { ObjectPool } from '../core/ObjectPool.ts';
import type { SymbolId, SymbolGrid, GridPosition } from '../core/Types.ts';
import { GRID_COLS, GRID_ROWS, SYMBOL_SIZE, SYMBOL_GAP, BONUS_SCATTER_COUNT } from '../core/GameConfig.ts';

export class ReelSet {
  public container: Container;
  public reels: Reel[] = [];
  private symbolPool: ObjectPool<SymbolView>;
  private frame: Graphics;

  constructor() {
    this.container = new Container();

    this.symbolPool = new ObjectPool<SymbolView>(
      () => new SymbolView(),
      GRID_COLS * GRID_ROWS * 3,
      200
    );

    for (let col = 0; col < GRID_COLS; col++) {
      const reel = new Reel(col, this.symbolPool);
      reel.container.position.set(col * (SYMBOL_SIZE + SYMBOL_GAP), 0);
      this.container.addChild(reel.container);
      this.reels.push(reel);
    }

    this.frame = new Graphics();
    this.drawFrame();
    this.container.addChild(this.frame);
  }

  get totalWidth(): number {
    return GRID_COLS * (SYMBOL_SIZE + SYMBOL_GAP) - SYMBOL_GAP;
  }

  get totalHeight(): number {
    return GRID_ROWS * (SYMBOL_SIZE + SYMBOL_GAP) - SYMBOL_GAP;
  }

  /**
   * Spin all reels with the given result grid.
   * Detects scatter patterns and applies anticipation delays on later reels.
   */
  async spin(grid: SymbolGrid, turbo = false): Promise<void> {
    for (let col = 0; col < GRID_COLS; col++) {
      this.reels[col]!.setResult(grid[col] ?? []);
    }

    const anticipationReels = this.detectAnticipation(grid);

    const promises: Promise<void>[] = [];
    for (let col = 0; col < GRID_COLS; col++) {
      const isAnticipation = anticipationReels.has(col);
      promises.push(this.reels[col]!.startSpin(isAnticipation, turbo));
    }
    await Promise.all(promises);
  }

  /**
   * Detect which reels should have anticipation delays.
   * If 2+ scatters appear before a reel, that reel gets anticipation.
   */
  private detectAnticipation(grid: SymbolGrid): Set<number> {
    const anticipationCols = new Set<number>();
    let scatterCount = 0;

    for (let col = 0; col < GRID_COLS; col++) {
      const column = grid[col] ?? [];
      for (const sym of column) {
        if (sym === 'SCATTER') scatterCount++;
      }

      if (scatterCount >= BONUS_SCATTER_COUNT - 1 && col < GRID_COLS - 1) {
        for (let c = col + 1; c < GRID_COLS; c++) {
          anticipationCols.add(c);
        }
        break;
      }
    }

    return anticipationCols;
  }

  setGridImmediate(grid: SymbolGrid): void {
    for (let col = 0; col < GRID_COLS; col++) {
      this.reels[col]!.setSymbolsImmediate(grid[col] ?? []);
    }
  }

  async animateTumble(
    removedPositions: readonly GridPosition[],
    newGrid: SymbolGrid
  ): Promise<void> {
    const removedByCol = new Map<number, number[]>();
    for (const pos of removedPositions) {
      if (!removedByCol.has(pos.col)) removedByCol.set(pos.col, []);
      removedByCol.get(pos.col)!.push(pos.row);
    }

    const promises: Promise<void>[] = [];
    for (const [col, rows] of removedByCol) {
      const reel = this.reels[col];
      if (!reel) continue;
      const newColSymbols = newGrid[col] ?? [];
      const newSymbolsForTumble = newColSymbols.slice(0, rows.length);
      promises.push(reel.animateTumble(rows, newSymbolsForTumble));
    }
    await Promise.all(promises);
  }

  highlightPositions(positions: readonly GridPosition[], highlight: boolean): void {
    if (!highlight) {
      for (const reel of this.reels) {
        reel.highlightRows([0, 1, 2], false);
      }
      return;
    }
    const byCol = new Map<number, number[]>();
    for (const pos of positions) {
      if (!byCol.has(pos.col)) byCol.set(pos.col, []);
      byCol.get(pos.col)!.push(pos.row);
    }
    for (const [col, rows] of byCol) {
      this.reels[col]?.highlightRows(rows, true);
    }
  }

  clearHighlights(): void {
    this.highlightPositions([], false);
  }

  getPoolStats(): { active: number; available: number; total: number } {
    return {
      active: this.symbolPool.activeCount,
      available: this.symbolPool.availableCount,
      total: this.symbolPool.totalCount,
    };
  }

  private drawFrame(): void {
    const pad = 12;
    const w = this.totalWidth + pad * 2;
    const h = this.totalHeight + pad * 2;

    this.frame.clear();
    this.frame.lineStyle(3, 0xffd700, 0.15);
    this.frame.drawRoundedRect(-pad - 3, -pad - 3, w + 6, h + 6, 18);
    this.frame.lineStyle(2, 0xffd700, 0.4);
    this.frame.drawRoundedRect(-pad, -pad, w, h, 14);
    this.frame.lineStyle(1, 0x000000, 0.5);
    this.frame.drawRoundedRect(-pad + 2, -pad + 2, w - 4, h - 4, 12);
  }

  destroy(): void {
    this.symbolPool.destroy();
    this.container.destroy({ children: true });
  }
}
