/**
 * MockServer — Simulates a Remote Gaming Server (RGS).
 * Returns pre-calculated JSON event arrays. The frontend is purely an interpreter.
 *
 * Interview quote: "The frontend is simply just calling a bet amount.
 * It receives the full package of events and just kind of interprets plain text JSON data."
 */

import type {
  SymbolId, SymbolGrid, GameEvent, SpinResponse,
  WinResult, GridPosition,
} from '../core/Types.ts';
import {
  GRID_COLS, GRID_ROWS, REGULAR_SYMBOLS, PAYLINES,
  SYMBOL_DEFS, BONUS_SCATTER_COUNT, BONUS_FREE_SPINS,
  BONUS_MULTIPLIER_PROGRESSION,
} from '../core/GameConfig.ts';

export type Volatility = 'low' | 'medium' | 'high';

export class MockServer {
  private balance: number;
  private spinCounter = 0;
  private volatility: Volatility = 'medium';

  constructor(initialBalance: number) {
    this.balance = initialBalance;
  }

  setVolatility(v: Volatility): void {
    this.volatility = v;
  }

  getVolatility(): Volatility {
    return this.volatility;
  }

  /**
   * Process a spin request. Returns the complete event sequence.
   */
  async spin(betAmount: number): Promise<SpinResponse> {
    // Simulate network latency
    await this.delay(150 + Math.random() * 200);

    if (betAmount > this.balance) {
      return { events: [{ type: 'NO_WIN' }], balance: this.balance, totalWin: 0 };
    }

    this.balance -= betAmount;
    this.spinCounter++;

    // Decide what kind of result to generate
    const events: GameEvent[] = [];
    let totalWin = 0;

    // Generate the initial grid
    const grid = this.generateGrid();
    events.push({ type: 'SPIN_RESULT', grid });

    // Check for bonus trigger (scatter count)
    const scatterCount = this.countSymbol(grid, 'SCATTER');

    // Every 12th spin is a guaranteed bonus for demo purposes
    const forceBonus = this.spinCounter % 12 === 0;

    if (scatterCount >= BONUS_SCATTER_COUNT || forceBonus) {
      // Bonus trigger
      const freeSpins = BONUS_FREE_SPINS;
      events.push({
        type: 'BONUS_TRIGGER',
        freeSpins,
        multiplier: 1,
      });

      // Generate bonus spin results
      let bonusTotalWin = 0;
      for (let i = 0; i < freeSpins; i++) {
        const multiplier = BONUS_MULTIPLIER_PROGRESSION[i] ?? 1;
        const bonusGrid = this.generateWinningGrid(0.6); // Higher win rate in bonus
        const bonusWins = this.evaluateWins(bonusGrid, betAmount);
        const spinWin = bonusWins.reduce((sum, w) => sum + w.payout, 0) * multiplier;
        bonusTotalWin += spinWin;

        events.push({
          type: 'BONUS_SPIN_RESULT',
          grid: bonusGrid,
          multiplier,
          spinIndex: i,
          totalSpins: freeSpins,
        });

        // Add win events within bonus
        if (bonusWins.length > 0) {
          events.push({
            type: 'WIN_LINE',
            wins: bonusWins,
            totalPayout: spinWin,
          });
        }
      }

      totalWin = bonusTotalWin;
      events.push({
        type: 'BONUS_COMPLETE',
        totalWin: bonusTotalWin,
        totalSpins: freeSpins,
      });
    } else {
      // Base game — evaluate wins and tumbles
      const result = this.evaluateWithTumbles(grid, betAmount);
      events.push(...result.events);
      totalWin = result.totalWin;
    }

    this.balance += totalWin;

    return {
      events,
      balance: this.balance,
      totalWin,
    };
  }

  getBalance(): number {
    return this.balance;
  }

  // ─── Private Methods ───

  private evaluateWithTumbles(
    grid: SymbolGrid,
    betAmount: number
  ): { events: GameEvent[]; totalWin: number } {
    const events: GameEvent[] = [];
    let currentGrid = grid.map(col => [...col]);
    let totalWin = 0;
    let cascadeIndex = 0;

    while (true) {
      const wins = this.evaluateWins(currentGrid, betAmount);
      if (wins.length === 0) {
        if (cascadeIndex === 0) {
          events.push({ type: 'NO_WIN' });
        }
        break;
      }

      const payout = wins.reduce((sum, w) => sum + w.payout, 0);
      totalWin += payout;

      events.push({ type: 'WIN_LINE', wins, totalPayout: payout });

      // Collect positions to remove
      const removeSet = new Set<string>();
      for (const win of wins) {
        for (const pos of win.positions) {
          removeSet.add(`${pos.col},${pos.row}`);
        }
      }

      const removedPositions: GridPosition[] = [...removeSet].map(key => {
        const [col, row] = key.split(',').map(Number);
        return { col: col!, row: row! };
      });

      // Apply tumble: remove winning symbols, cascade down, fill from top
      currentGrid = this.applyTumble(currentGrid, removedPositions);

      events.push({
        type: 'TUMBLE',
        removedPositions,
        newGrid: currentGrid.map(col => [...col]),
        cascadeIndex,
      });

      cascadeIndex++;

      // Safety: max 8 cascades
      if (cascadeIndex >= 8) break;
    }

    return { events, totalWin };
  }

  private applyTumble(grid: SymbolGrid, removedPositions: readonly GridPosition[]): SymbolGrid {
    const newGrid: SymbolId[][] = grid.map(col => [...col]);

    // Group removed positions by column
    const removedByCol = new Map<number, Set<number>>();
    for (const pos of removedPositions) {
      if (!removedByCol.has(pos.col)) {
        removedByCol.set(pos.col, new Set());
      }
      removedByCol.get(pos.col)!.add(pos.row);
    }

    // For each column, remove symbols and cascade
    for (const [col, rows] of removedByCol) {
      const column = newGrid[col]!;
      // Keep non-removed symbols
      const remaining = column.filter((_, i) => !rows.has(i));
      // Fill from top with new random symbols
      const newCount = column.length - remaining.length;
      const newSymbols: SymbolId[] = [];
      for (let i = 0; i < newCount; i++) {
        newSymbols.push(this.randomSymbol());
      }
      // New symbols on top, remaining cascade down
      newGrid[col] = [...newSymbols, ...remaining];
    }

    return newGrid;
  }

  private evaluateWins(grid: SymbolGrid, betAmount: number): WinResult[] {
    const wins: WinResult[] = [];

    for (const payline of PAYLINES) {
      const symbolsOnLine: SymbolId[] = payline.positions.map(
        pos => grid[pos.col]![pos.row]!
      );

      // Find the longest matching sequence from left
      const firstSymbol = symbolsOnLine[0]!;
      const matchSymbol = firstSymbol === 'WILD'
        ? symbolsOnLine.find(s => s !== 'WILD') ?? 'WILD'
        : firstSymbol;

      let count = 0;
      for (const sym of symbolsOnLine) {
        if (sym === matchSymbol || sym === 'WILD') {
          count++;
        } else {
          break;
        }
      }

      if (count >= 3) {
        const def = SYMBOL_DEFS[matchSymbol];
        const multiplier = def.payouts[count];
        if (multiplier !== undefined && multiplier > 0) {
          wins.push({
            lineIndex: payline.index,
            positions: payline.positions.slice(0, count),
            symbolId: matchSymbol,
            count,
            payout: multiplier * betAmount,
          });
        }
      }
    }

    return wins;
  }

  private generateGrid(): SymbolGrid {
    const winFreq = this.volatility === 'low' ? 2 : this.volatility === 'high' ? 5 : 3;
    const winProb = this.volatility === 'low' ? 0.7 : this.volatility === 'high' ? 0.3 : 0.5;
    if (this.spinCounter % winFreq === 0) {
      return this.generateWinningGrid(winProb);
    }
    return this.generateRandomGrid();
  }

  private generateRandomGrid(): SymbolGrid {
    const grid: SymbolId[][] = [];
    for (let col = 0; col < GRID_COLS; col++) {
      const column: SymbolId[] = [];
      for (let row = 0; row < GRID_ROWS; row++) {
        column.push(this.randomSymbol());
      }
      grid.push(column);
    }
    return grid;
  }

  private generateWinningGrid(winProbability: number): SymbolGrid {
    const grid = this.generateRandomGrid();

    if (Math.random() < winProbability) {
      // Force a win on the middle payline
      const winSymbol = REGULAR_SYMBOLS[Math.floor(Math.random() * REGULAR_SYMBOLS.length)]!;
      const winCount = Math.random() < 0.3 ? 5 : Math.random() < 0.5 ? 4 : 3;

      for (let col = 0; col < winCount; col++) {
        grid[col]![1] = winSymbol; // Middle row
      }

      // Sometimes add a second win line for tumble potential
      if (Math.random() < 0.4) {
        const secondSymbol = REGULAR_SYMBOLS[Math.floor(Math.random() * REGULAR_SYMBOLS.length)]!;
        for (let col = 0; col < 3; col++) {
          grid[col]![0] = secondSymbol; // Top row
        }
      }
    }

    // Occasionally add scatter symbols
    if (Math.random() < 0.15) {
      const positions = this.randomPositions(BONUS_SCATTER_COUNT);
      for (const pos of positions) {
        grid[pos.col]![pos.row] = 'SCATTER';
      }
    }

    return grid;
  }

  private randomSymbol(): SymbolId {
    const v = this.volatility;
    const weights: [SymbolId, number][] = v === 'low' ? [
      ['WILD', 4], ['SCATTER', 2], ['BONUS', 1],
      ['HIGH1', 3], ['HIGH2', 3], ['HIGH3', 3],
      ['MID1', 10], ['MID2', 10],
      ['LOW1', 14], ['LOW2', 14], ['LOW3', 16], ['LOW4', 16],
    ] : v === 'high' ? [
      ['WILD', 1], ['SCATTER', 1], ['BONUS', 1],
      ['HIGH1', 7], ['HIGH2', 8], ['HIGH3', 8],
      ['MID1', 6], ['MID2', 6],
      ['LOW1', 10], ['LOW2', 10], ['LOW3', 10], ['LOW4', 10],
    ] : [
      ['WILD', 2], ['SCATTER', 1], ['BONUS', 1],
      ['HIGH1', 4], ['HIGH2', 5], ['HIGH3', 5],
      ['MID1', 8], ['MID2', 8],
      ['LOW1', 12], ['LOW2', 12], ['LOW3', 14], ['LOW4', 14],
    ];
    const totalWeight = weights.reduce((sum, [, w]) => sum + w, 0);
    let rand = Math.random() * totalWeight;
    for (const [symbol, weight] of weights) {
      rand -= weight;
      if (rand <= 0) return symbol;
    }
    return 'LOW1';
  }

  private countSymbol(grid: SymbolGrid, symbol: SymbolId): number {
    let count = 0;
    for (const col of grid) {
      for (const s of col) {
        if (s === symbol) count++;
      }
    }
    return count;
  }

  private randomPositions(count: number): GridPosition[] {
    const all: GridPosition[] = [];
    for (let col = 0; col < GRID_COLS; col++) {
      for (let row = 0; row < GRID_ROWS; row++) {
        all.push({ col, row });
      }
    }
    // Shuffle and pick
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [all[i], all[j]] = [all[j]!, all[i]!];
    }
    return all.slice(0, count);
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
