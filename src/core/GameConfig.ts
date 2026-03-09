/**
 * Centralized game configuration.
 * Defines grid shape, symbol properties, paytable, paylines, and bet levels.
 */

import type { SymbolId, SymbolDefinition, PaylineDefinition } from './Types.ts';

// ─── Grid Configuration ───

export const GRID_COLS = 5;
export const GRID_ROWS = 3;
export const SYMBOL_SIZE = 120;
export const SYMBOL_GAP = 6;

// ─── Visual Configuration ───

export const REEL_SPIN_SPEED = 30; // pixels per frame during spin
export const REEL_SPIN_EXTRA_SYMBOLS = 15; // number of blur symbols before stopping
export const REEL_STOP_STAGGER_MS = 200; // delay between each reel stop
export const ANTICIPATION_DELAY_MS = 800; // extra delay when bonus symbol is anticipated

// ─── Bet Levels ───

export const BET_LEVELS: readonly number[] = [0.20, 0.40, 0.60, 1.00, 2.00, 5.00, 10.00, 20.00, 50.00, 100.00];
export const DEFAULT_BET_INDEX = 3; // $1.00

// ─── Starting Balance ───

export const STARTING_BALANCE = 5000.00;

// ─── Symbol Definitions ───

export const SYMBOL_DEFS: Record<SymbolId, SymbolDefinition> = {
  WILD: {
    id: 'WILD',
    name: 'Supernova',
    color: '#FFD700',
    emoji: '💫',
    payouts: { 3: 2, 4: 8, 5: 25 },
    isSpecial: true,
  },
  SCATTER: {
    id: 'SCATTER',
    name: 'Wormhole',
    color: '#FF2D7B',
    emoji: '🌀',
    payouts: { 3: 1, 4: 5, 5: 15 },
    isSpecial: true,
  },
  BONUS: {
    id: 'BONUS',
    name: 'Black Hole',
    color: '#9B59B6',
    emoji: '🕳️',
    payouts: {},
    isSpecial: true,
  },
  HIGH1: {
    id: 'HIGH1',
    name: 'Nebula',
    color: '#E74C3C',
    emoji: '🌌',
    payouts: { 3: 1.5, 4: 6, 5: 20 },
    isSpecial: false,
  },
  HIGH2: {
    id: 'HIGH2',
    name: 'Comet',
    color: '#3498DB',
    emoji: '☄️',
    payouts: { 3: 1.2, 4: 4, 5: 15 },
    isSpecial: false,
  },
  HIGH3: {
    id: 'HIGH3',
    name: 'Mars',
    color: '#E91E63',
    emoji: '🔴',
    payouts: { 3: 1, 4: 3, 5: 12 },
    isSpecial: false,
  },
  MID1: {
    id: 'MID1',
    name: 'Alien',
    color: '#2ECC71',
    emoji: '👽',
    payouts: { 3: 0.6, 4: 2, 5: 8 },
    isSpecial: false,
  },
  MID2: {
    id: 'MID2',
    name: 'Saturn',
    color: '#1ABC9C',
    emoji: '🪐',
    payouts: { 3: 0.6, 4: 2, 5: 8 },
    isSpecial: false,
  },
  LOW1: {
    id: 'LOW1',
    name: 'Rocket',
    color: '#BDC3C7',
    emoji: '🚀',
    payouts: { 3: 0.3, 4: 0.8, 5: 3 },
    isSpecial: false,
  },
  LOW2: {
    id: 'LOW2',
    name: 'Meteor',
    color: '#95A5A6',
    emoji: '🌠',
    payouts: { 3: 0.3, 4: 0.8, 5: 3 },
    isSpecial: false,
  },
  LOW3: {
    id: 'LOW3',
    name: 'Moon',
    color: '#7F8C8D',
    emoji: '🌙',
    payouts: { 3: 0.2, 4: 0.5, 5: 2 },
    isSpecial: false,
  },
  LOW4: {
    id: 'LOW4',
    name: 'Star',
    color: '#6C7A89',
    emoji: '⭐',
    payouts: { 3: 0.2, 4: 0.5, 5: 2 },
    isSpecial: false,
  },
};

// All symbol IDs in order for reel strip generation
export const ALL_SYMBOLS: readonly SymbolId[] = Object.keys(SYMBOL_DEFS) as SymbolId[];
export const REGULAR_SYMBOLS: readonly SymbolId[] = ALL_SYMBOLS.filter(
  (s) => !SYMBOL_DEFS[s].isSpecial
);

// ─── Payline Definitions (20 lines) ───

const LINE_COLORS = [
  '#FF6B6B', '#FFD93D', '#6BCB77', '#4D96FF', '#FF6BD6',
  '#C084FC', '#F97316', '#06B6D4', '#84CC16', '#FB7185',
  '#A78BFA', '#34D399', '#FBBF24', '#F472B6', '#818CF8',
  '#2DD4BF', '#FB923C', '#E879F9', '#22D3EE', '#A3E635',
];

export const PAYLINES: readonly PaylineDefinition[] = [
  // Row-based lines
  { index: 0, positions: [{ col: 0, row: 1 }, { col: 1, row: 1 }, { col: 2, row: 1 }, { col: 3, row: 1 }, { col: 4, row: 1 }], color: LINE_COLORS[0]! },
  { index: 1, positions: [{ col: 0, row: 0 }, { col: 1, row: 0 }, { col: 2, row: 0 }, { col: 3, row: 0 }, { col: 4, row: 0 }], color: LINE_COLORS[1]! },
  { index: 2, positions: [{ col: 0, row: 2 }, { col: 1, row: 2 }, { col: 2, row: 2 }, { col: 3, row: 2 }, { col: 4, row: 2 }], color: LINE_COLORS[2]! },
  // V-shape
  { index: 3, positions: [{ col: 0, row: 0 }, { col: 1, row: 1 }, { col: 2, row: 2 }, { col: 3, row: 1 }, { col: 4, row: 0 }], color: LINE_COLORS[3]! },
  // Inverted V
  { index: 4, positions: [{ col: 0, row: 2 }, { col: 1, row: 1 }, { col: 2, row: 0 }, { col: 3, row: 1 }, { col: 4, row: 2 }], color: LINE_COLORS[4]! },
  // Zigzags
  { index: 5, positions: [{ col: 0, row: 0 }, { col: 1, row: 1 }, { col: 2, row: 0 }, { col: 3, row: 1 }, { col: 4, row: 0 }], color: LINE_COLORS[5]! },
  { index: 6, positions: [{ col: 0, row: 2 }, { col: 1, row: 1 }, { col: 2, row: 2 }, { col: 3, row: 1 }, { col: 4, row: 2 }], color: LINE_COLORS[6]! },
  // Steps
  { index: 7, positions: [{ col: 0, row: 0 }, { col: 1, row: 0 }, { col: 2, row: 1 }, { col: 3, row: 2 }, { col: 4, row: 2 }], color: LINE_COLORS[7]! },
  { index: 8, positions: [{ col: 0, row: 2 }, { col: 1, row: 2 }, { col: 2, row: 1 }, { col: 3, row: 0 }, { col: 4, row: 0 }], color: LINE_COLORS[8]! },
  // Flat + dip
  { index: 9, positions: [{ col: 0, row: 1 }, { col: 1, row: 0 }, { col: 2, row: 0 }, { col: 3, row: 0 }, { col: 4, row: 1 }], color: LINE_COLORS[9]! },
  { index: 10, positions: [{ col: 0, row: 1 }, { col: 1, row: 2 }, { col: 2, row: 2 }, { col: 3, row: 2 }, { col: 4, row: 1 }], color: LINE_COLORS[10]! },
  // W-shape
  { index: 11, positions: [{ col: 0, row: 0 }, { col: 1, row: 2 }, { col: 2, row: 0 }, { col: 3, row: 2 }, { col: 4, row: 0 }], color: LINE_COLORS[11]! },
  // M-shape
  { index: 12, positions: [{ col: 0, row: 2 }, { col: 1, row: 0 }, { col: 2, row: 2 }, { col: 3, row: 0 }, { col: 4, row: 2 }], color: LINE_COLORS[12]! },
  // Diagonals
  { index: 13, positions: [{ col: 0, row: 0 }, { col: 1, row: 1 }, { col: 2, row: 2 }, { col: 3, row: 2 }, { col: 4, row: 2 }], color: LINE_COLORS[13]! },
  { index: 14, positions: [{ col: 0, row: 2 }, { col: 1, row: 1 }, { col: 2, row: 0 }, { col: 3, row: 0 }, { col: 4, row: 0 }], color: LINE_COLORS[14]! },
  // Complex patterns
  { index: 15, positions: [{ col: 0, row: 1 }, { col: 1, row: 0 }, { col: 2, row: 1 }, { col: 3, row: 2 }, { col: 4, row: 1 }], color: LINE_COLORS[15]! },
  { index: 16, positions: [{ col: 0, row: 1 }, { col: 1, row: 2 }, { col: 2, row: 1 }, { col: 3, row: 0 }, { col: 4, row: 1 }], color: LINE_COLORS[16]! },
  { index: 17, positions: [{ col: 0, row: 0 }, { col: 1, row: 0 }, { col: 2, row: 2 }, { col: 3, row: 0 }, { col: 4, row: 0 }], color: LINE_COLORS[17]! },
  { index: 18, positions: [{ col: 0, row: 2 }, { col: 1, row: 2 }, { col: 2, row: 0 }, { col: 3, row: 2 }, { col: 4, row: 2 }], color: LINE_COLORS[18]! },
  { index: 19, positions: [{ col: 0, row: 0 }, { col: 1, row: 2 }, { col: 2, row: 1 }, { col: 3, row: 2 }, { col: 4, row: 0 }], color: LINE_COLORS[19]! },
];

// ─── Win Tiers ───

export const WIN_TIERS = {
  normal: { minMultiplier: 0, label: '' },
  big: { minMultiplier: 15, label: 'BIG WIN' },
  mega: { minMultiplier: 30, label: 'MEGA WIN' },
  ultra: { minMultiplier: 50, label: 'ULTRA WIN' },
} as const;

// ─── Bonus Configuration ───

export const BONUS_SCATTER_COUNT = 3; // scatters needed to trigger bonus
export const BONUS_FREE_SPINS = 10;
export const BONUS_MULTIPLIER_PROGRESSION = [1, 1, 2, 2, 3, 3, 5, 5, 8, 10];
