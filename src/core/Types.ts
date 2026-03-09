/**
 * Core type definitions for the Slot Game Engine.
 * Uses TypeScript discriminated unions for type-safe event handling.
 */

// ─── Symbol Definitions ───

export type SymbolId =
  | 'WILD'
  | 'SCATTER'
  | 'BONUS'
  | 'HIGH1'
  | 'HIGH2'
  | 'HIGH3'
  | 'MID1'
  | 'MID2'
  | 'LOW1'
  | 'LOW2'
  | 'LOW3'
  | 'LOW4';

export interface SymbolDefinition {
  readonly id: SymbolId;
  readonly name: string;
  readonly color: string;
  readonly emoji: string;
  readonly payouts: Record<number, number>; // count → multiplier
  readonly isSpecial: boolean;
}

// ─── Grid & Position ───

export interface GridPosition {
  readonly col: number;
  readonly row: number;
}

export type SymbolGrid = SymbolId[][];

// ─── Payline ───

export interface PaylineDefinition {
  readonly index: number;
  readonly positions: readonly GridPosition[];
  readonly color: string;
}

// ─── Win Result ───

export interface WinResult {
  readonly lineIndex: number;
  readonly positions: readonly GridPosition[];
  readonly symbolId: SymbolId;
  readonly count: number;
  readonly payout: number;
}

// ─── Game Events (Discriminated Union) ───

export type GameEvent =
  | SpinResultEvent
  | WinLineEvent
  | TumbleEvent
  | BonusTriggerEvent
  | BonusSpinResultEvent
  | BonusCompleteEvent
  | NoWinEvent;

export interface SpinResultEvent {
  readonly type: 'SPIN_RESULT';
  readonly grid: SymbolGrid;
}

export interface WinLineEvent {
  readonly type: 'WIN_LINE';
  readonly wins: readonly WinResult[];
  readonly totalPayout: number;
}

export interface TumbleEvent {
  readonly type: 'TUMBLE';
  readonly removedPositions: readonly GridPosition[];
  readonly newGrid: SymbolGrid;
  readonly cascadeIndex: number;
}

export interface BonusTriggerEvent {
  readonly type: 'BONUS_TRIGGER';
  readonly freeSpins: number;
  readonly multiplier: number;
}

export interface BonusSpinResultEvent {
  readonly type: 'BONUS_SPIN_RESULT';
  readonly grid: SymbolGrid;
  readonly multiplier: number;
  readonly spinIndex: number;
  readonly totalSpins: number;
}

export interface BonusCompleteEvent {
  readonly type: 'BONUS_COMPLETE';
  readonly totalWin: number;
  readonly totalSpins: number;
}

export interface NoWinEvent {
  readonly type: 'NO_WIN';
}

// ─── Server Response ───

export interface SpinResponse {
  readonly events: readonly GameEvent[];
  readonly balance: number;
  readonly totalWin: number;
}

// ─── Game State ───

export const GameState = {
  LOADING: 'LOADING',
  IDLE: 'IDLE',
  SPINNING: 'SPINNING',
  EVALUATING: 'EVALUATING',
  WIN_PRESENT: 'WIN_PRESENT',
  TUMBLE: 'TUMBLE',
  BONUS_INTRO: 'BONUS_INTRO',
  BONUS_SPIN: 'BONUS_SPIN',
  BONUS_COMPLETE: 'BONUS_COMPLETE',
} as const;

export type GameState = (typeof GameState)[keyof typeof GameState];

// ─── Engine Events (Internal Bus) ───

export interface EngineEventMap {
  'spin:requested': { betAmount: number };
  'spin:started': undefined;
  'spin:result': SpinResponse;
  'reels:stopped': { grid: SymbolGrid };
  'win:line': { wins: readonly WinResult[]; totalPayout: number };
  'win:bigwin': { tier: 'BIG' | 'MEGA' | 'ULTRA'; amount: number };
  'win:presented': undefined;
  'tumble:start': { removedPositions: readonly GridPosition[]; newGrid: SymbolGrid; cascadeIndex: number };
  'tumble:complete': undefined;
  'bonus:trigger': { freeSpins: number; multiplier: number };
  'bonus:spin-result': BonusSpinResultEvent;
  'bonus:complete': { totalWin: number };
  'state:changed': { from: GameState; to: GameState };
  'balance:updated': { balance: number };
  'bet:changed': { betAmount: number };
  'ui:spin-button': undefined;
  'ui:stop-button': undefined;
  'ui:autospin-toggle': { enabled: boolean };
  'ui:settings-toggle': undefined;
  'ui:paytable-toggle': undefined;
  'ui:bet-change': { direction: 'up' | 'down' };
  'audio:play': { key: string; volume?: number };
  'audio:stop': { key: string };
  'resize': { width: number; height: number; scale: number };
}

// ─── Asset Manifest ───

export interface AssetEntry {
  readonly alias: string;
  readonly src: string;
}

export interface AssetManifest {
  readonly textures: readonly AssetEntry[];
  readonly spines: readonly AssetEntry[];
  readonly audio: readonly AssetEntry[];
}
