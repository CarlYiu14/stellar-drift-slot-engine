/**
 * GameController — Top-level orchestrator.
 * Initializes PixiJS layers, wires EventBus, ReelSet, UI, effects,
 * and contains the main game loop with async animation queue.
 *
 * Architecture: The frontend is an event interpreter — the MockServer returns
 * a GameEvent[] array that drives all animations sequentially through
 * an asynchronous event queue.
 */

import { Application, Container, Graphics, Text, TextStyle } from 'pixi.js';
import gsap from 'gsap';
import { PixiPlugin } from 'gsap/PixiPlugin';
import * as PIXI from 'pixi.js';

import { EventBus } from '../core/EventBus.ts';
import { ResponsiveManager } from '../core/ResponsiveManager.ts';
import { TouchGesture } from '../core/TouchGesture.ts';
import {
  STARTING_BALANCE, SYMBOL_SIZE, SYMBOL_GAP, GRID_COLS, GRID_ROWS,
  WIN_TIERS,
} from '../core/GameConfig.ts';
import type {
  GameEvent, SpinResponse, SymbolGrid, WinResult, GridPosition,
} from '../core/Types.ts';
import { MockServer } from '../server/MockServer.ts';
import type { Volatility } from '../server/MockServer.ts';
import { ReelSet } from '../engine/ReelSet.ts';
import { WinLineOverlay } from '../effects/WinLineOverlay.ts';
import { ParticleManager } from '../effects/ParticleManager.ts';
import { BigWinPresentation } from '../effects/BigWinPresentation.ts';
import { HUD } from '../ui/HUD.ts';
import { FPSMonitor } from '../ui/FPSMonitor.ts';
import { PaytableModal } from '../ui/PaytableModal.ts';
import { GambleModal } from '../ui/GambleModal.ts';
import { StatsPanel } from '../ui/StatsPanel.ts';
import { JackpotDisplay } from '../ui/JackpotDisplay.ts';
import { VolatilitySelector } from '../ui/VolatilitySelector.ts';
import { HotColdPanel } from '../ui/HotColdPanel.ts';
import { EnergyBar } from '../ui/EnergyBar.ts';
import { DailyQuests } from '../ui/DailyQuests.ts';
import { PaytableEditor } from '../ui/PaytableEditor.ts';
import { ThemeSwitcher } from '../ui/ThemeSwitcher.ts';
import type { ThemePalette } from '../ui/ThemeSwitcher.ts';
import { Achievements } from '../ui/Achievements.ts';
import { AudioManager } from '../audio/AudioManager.ts';

gsap.registerPlugin(PixiPlugin);
PixiPlugin.registerPIXI(PIXI);

type EngineState = 'IDLE' | 'SPINNING' | 'PRESENTING' | 'BONUS' | 'GAMBLE';

export class GameController {
  private app: Application;
  private eventBus: EventBus;
  private responsive: ResponsiveManager;
  private touchGesture: TouchGesture;
  private server: MockServer;
  private reelSet: ReelSet;
  private winLines: WinLineOverlay;
  private particles: ParticleManager;
  private bigWin: BigWinPresentation;
  private hud: HUD;
  private fpsMonitor: FPSMonitor;
  private paytable: PaytableModal;
  private gambleModal: GambleModal;
  private statsPanel: StatsPanel;
  private jackpotDisplay: JackpotDisplay;
  private volatilitySelector: VolatilitySelector;
  private hotColdPanel: HotColdPanel;
  private energyBar: EnergyBar;
  private dailyQuests: DailyQuests;
  private paytableEditor: PaytableEditor;
  private themeSwitcher: ThemeSwitcher;
  private achievements: Achievements;
  private audio: AudioManager;
  private background: Container;
  private gameLayer: Container;
  private effectsLayer: Container;
  private uiLayer: Container;
  private overlayLayer: Container;

  private state: EngineState = 'IDLE';
  private balance: number;
  private betAmount: number;
  private turboMode = false;
  private turboButtonBg: Graphics | null = null;
  private turboButtonText: Text | null = null;
  private currentVolatility: Volatility = 'medium';
  private isBonusMode = false;
  private bonusSpinsRemaining = 0;
  private bonusTotalWin = 0;
  private bonusMultiplier = 1;
  private bonusInfoText: Text | null = null;
  private bonusOverlay: Graphics | null = null;
  private lastSpinTotalWin = 0;

  constructor(app: Application, container: HTMLElement) {
    this.app = app;
    this.eventBus = new EventBus();
    this.balance = STARTING_BALANCE;
    this.betAmount = 1;
    this.server = new MockServer(this.balance);

    this.background = new Container();
    this.gameLayer = new Container();
    this.effectsLayer = new Container();
    this.uiLayer = new Container();
    this.overlayLayer = new Container();

    this.app.stage.addChild(this.background);
    this.app.stage.addChild(this.gameLayer);
    this.app.stage.addChild(this.effectsLayer);
    this.app.stage.addChild(this.uiLayer);
    this.app.stage.addChild(this.overlayLayer);
    this.app.stage.sortableChildren = true;

    this.createBackground();

    this.responsive = new ResponsiveManager(this.app, this.eventBus, container);
    this.touchGesture = new TouchGesture(container, this.eventBus);

    const { width: dw, height: dh } = this.responsive.getDesignSize();

    // ─── Reel Set ───
    this.reelSet = new ReelSet();
    const reelTotalW = GRID_COLS * (SYMBOL_SIZE + SYMBOL_GAP) - SYMBOL_GAP;
    const reelTotalH = GRID_ROWS * (SYMBOL_SIZE + SYMBOL_GAP) - SYMBOL_GAP;
    const reelX = (dw - reelTotalW) / 2;
    const reelY = 90;
    this.reelSet.container.position.set(reelX, reelY);
    this.gameLayer.addChild(this.reelSet.container);

    this.createReelFrame(reelX, reelY, reelTotalW, reelTotalH);
    this.createMascot(reelX + reelTotalW + 55, reelY + reelTotalH / 2);

    // ─── Jackpot Display (bottom bar, left of WIN) ───
    this.jackpotDisplay = new JackpotDisplay(10000);
    this.jackpotDisplay.container.position.set(dw - 260, dh - 35);
    this.uiLayer.addChild(this.jackpotDisplay.container);

    // ─── Win Line Overlay ───
    this.winLines = new WinLineOverlay();
    this.winLines.container.position.copyFrom(this.reelSet.container.position);
    this.effectsLayer.addChild(this.winLines.container);

    // ─── Particle Manager ───
    this.particles = new ParticleManager();
    this.effectsLayer.addChild(this.particles.container);

    // ─── Big Win ───
    this.bigWin = new BigWinPresentation(dw, dh);
    this.overlayLayer.addChild(this.bigWin.container);

    // ─── HUD ───
    this.hud = new HUD(this.eventBus, dw);
    this.hud.container.position.set(0, dh - 70);
    this.uiLayer.addChild(this.hud.container);
    this.hud.updateBalance(this.balance);

    // ─── FPS Monitor (dev only) ───
    this.fpsMonitor = new FPSMonitor();
    this.fpsMonitor.container.visible = import.meta.env.DEV;
    this.overlayLayer.addChild(this.fpsMonitor.container);

    // ─── Modals ───
    this.paytable = new PaytableModal(dw, dh);
    this.overlayLayer.addChild(this.paytable.container);

    this.gambleModal = new GambleModal(dw, dh);
    this.overlayLayer.addChild(this.gambleModal.container);

    this.statsPanel = new StatsPanel(dw, dh);
    this.overlayLayer.addChild(this.statsPanel.container);

    this.volatilitySelector = new VolatilitySelector(dw, dh);
    this.overlayLayer.addChild(this.volatilitySelector.container);

    this.hotColdPanel = new HotColdPanel(dw, dh);
    this.overlayLayer.addChild(this.hotColdPanel.container);

    this.dailyQuests = new DailyQuests(dw, dh);
    this.overlayLayer.addChild(this.dailyQuests.container);

    this.paytableEditor = new PaytableEditor(dw, dh);
    this.overlayLayer.addChild(this.paytableEditor.container);

    this.themeSwitcher = new ThemeSwitcher(dw, dh);
    this.overlayLayer.addChild(this.themeSwitcher.container);

    this.achievements = new Achievements(dw, dh);
    this.overlayLayer.addChild(this.achievements.container);
    this.overlayLayer.addChild(this.achievements.getToastContainer());

    // ─── Energy Bar (left edge) ───
    this.energyBar = new EnergyBar();
    this.energyBar.container.position.set(12, 145);
    this.energyBar.onLevelUp = () => {
      this.jackpotDisplay.addContribution(this.betAmount * 10);
      this.particles.emitCoinRain(1280, 1);
      AudioManager.vibrate(100);
    };
    this.uiLayer.addChild(this.energyBar.container);

    // ─── Top-Right Buttons (two rows) ───
    this.audio = new AudioManager();
    // Row 1
    this.createTopButton('ℹ', dw - 50, 35, () => this.paytable.show());
    this.createMuteButton(dw - 95, 35);
    this.createTopButton('🔄', dw - 140, 35, () => this.resetGame());
    this.createTopButton('📊', dw - 185, 35, () => this.statsPanel.show());
    // Row 2
    this.createTurboButton(dw - 50, 78);
    this.createTopButton('🎯', dw - 95, 78, () => this.showVolatilitySelector());
    this.createTopButton('📈', dw - 140, 78, () => this.hotColdPanel.show());
    this.createTopButton('🎁', dw - 185, 78, () => this.dailyQuests.show());
    this.createTopButton('⚙', dw - 230, 35, () => this.paytableEditor.show());
    this.createTopButton('📸', dw - 230, 78, () => this.takeScreenshot());
    this.createTopButton('🎨', dw - 275, 35, () => this.showThemeSwitcher());
    this.createTopButton('🏆', dw - 275, 78, () => this.achievements.show());

    // ─── Wire Events ───
    this.eventBus.on('ui:spin-button', () => this.onSpinRequested());
    this.eventBus.on('ui:autospin-toggle', () => {
      this.audio.play('auto_toggle');
    });
    this.eventBus.on('bet:changed', (data) => {
      this.betAmount = data.betAmount;
      this.audio.play('bet_change');
    });
    this.eventBus.on('balance:updated', (data) => {
      this.balance = data.balance;
      this.server = new MockServer(this.balance);
      this.server.setVolatility(this.currentVolatility);
    });

    // ─── Game Loop ───
    this.app.ticker.add(() => {
      const dt = this.app.ticker.deltaMS;
      this.particles.update(dt);
      this.bigWin.update(dt);
      this.jackpotDisplay.update(dt);
      if (import.meta.env.DEV) {
        let childCount = 0;
        this.app.stage.children.forEach(layer => {
          childCount += (layer as Container).children?.length ?? 0;
        });
        this.fpsMonitor.update(
          this.reelSet.getPoolStats(),
          this.particles.activeCount,
          childCount
        );
      }
    });
  }

  // ═══════════════════════════════════════
  //  MAIN SPIN FLOW
  // ═══════════════════════════════════════

  private async onSpinRequested(): Promise<void> {
    if (this.state !== 'IDLE') return;
    if (this.betAmount > this.balance) return;

    this.state = 'SPINNING';
    this.hud.setSpinning(true);
    this.touchGesture.setEnabled(false);
    this.winLines.clear();
    this.reelSet.clearHighlights();
    this.audio.play('spin_click');
    this.audio.startBGM();

    this.balance -= this.betAmount;
    this.hud.updateBalance(this.balance);
    this.hud.recordBetDeduction();

    this.statsPanel.recordSpin(this.betAmount);
    this.jackpotDisplay.addContribution(this.betAmount);

    const response = await this.server.spin(this.betAmount);
    this.lastSpinTotalWin = response.totalWin;

    // Track symbols for hot/cold + energy
    const spinGrid = response.events.find(e => e.type === 'SPIN_RESULT');
    if (spinGrid && spinGrid.type === 'SPIN_RESULT') {
      this.hotColdPanel.recordSpin(spinGrid.grid);
      const crystalCount = spinGrid.grid.flat().filter(s => s === 'HIGH1' || s === 'WILD').length;
      if (crystalCount > 0) this.energyBar.addEnergy(crystalCount * 8);
    }

    this.dailyQuests.recordSpin();
    this.achievements.recordSpin();

    await this.processEventQueue(response);

    this.balance = response.balance;
    this.hud.updateBalance(this.balance);

    if (response.totalWin > 0) {
      this.statsPanel.recordWin(response.totalWin, this.betAmount);
      this.dailyQuests.recordWin(response.totalWin);
      this.achievements.recordWin();
      this.achievements.recordBalance(this.balance);
      this.achievements.recordLevel(this.energyBar.getLevel());
      AudioManager.vibrate([50, 30, 50]);
    } else {
      this.statsPanel.recordLoss();
    }

    // Offer gamble on non-bonus wins above threshold
    if (response.totalWin > 0 && !this.isBonusMode && response.totalWin >= this.betAmount * 2) {
      await this.offerGamble(response.totalWin);
    }

    this.state = 'IDLE';
    this.hud.setSpinning(false);
    this.touchGesture.setEnabled(true);

    if (this.hud.getAutoSpinActive()) {
      const delay = this.turboMode ? 200 : 500;
      if (this.balance >= this.betAmount) {
        setTimeout(() => this.onSpinRequested(), delay);
      } else {
        this.hud.deactivateAutoSpin();
      }
    }
  }

  // ═══════════════════════════════════════
  //  GAMBLE FEATURE
  // ═══════════════════════════════════════

  private async offerGamble(winAmount: number): Promise<void> {
    this.state = 'GAMBLE';
    const result = await this.gambleModal.show(winAmount);

    if (result.collected) {
      this.statsPanel.recordGamble(true);
      this.dailyQuests.recordGambleWin();
      this.achievements.recordGambleWin();
      if (result.finalAmount > winAmount) {
        const extra = result.finalAmount - winAmount;
        this.balance += extra;
        this.hud.updateBalance(this.balance);
        this.hud.recordWinPayout(extra);
        this.statsPanel.recordWin(extra, this.betAmount);
      }
    } else {
      this.statsPanel.recordGamble(false);
      this.balance -= winAmount;
      this.hud.updateBalance(this.balance);
      this.hud.recordWinPayout(-winAmount);
    }
  }

  // ═══════════════════════════════════════
  //  RESET
  // ═══════════════════════════════════════

  private resetGame(): void {
    if (this.state !== 'IDLE') return;

    this.balance = STARTING_BALANCE;
    this.betAmount = 1;
    this.server = new MockServer(this.balance);
    this.server.setVolatility(this.currentVolatility);
    this.hud.reset(this.balance, this.betAmount);
    this.jackpotDisplay.reset();
    this.energyBar.reset();

    const flash = new Graphics();
    flash.beginFill(0xFFD700, 0.15);
    flash.drawRect(0, 0, 1280, 720);
    flash.endFill();
    this.overlayLayer.addChild(flash);
    gsap.to(flash, {
      alpha: 0,
      duration: 0.5,
      onComplete: () => {
        this.overlayLayer.removeChild(flash);
        flash.destroy();
      },
    });

    this.audio.play('bet_change');
  }

  // ═══════════════════════════════════════
  //  ASYNC EVENT QUEUE
  // ═══════════════════════════════════════

  private async processEventQueue(response: SpinResponse): Promise<void> {
    for (const event of response.events) {
      await this.processEvent(event, response);
    }
  }

  private async processEvent(event: GameEvent, response: SpinResponse): Promise<void> {
    switch (event.type) {
      case 'SPIN_RESULT':
        await this.handleSpinResult(event.grid);
        this.audio.play('reel_stop');
        AudioManager.vibrate(15);
        break;

      case 'WIN_LINE':
        await this.handleWinLine(event.wins, event.totalPayout, response);
        break;

      case 'TUMBLE':
        await this.handleTumble(event.removedPositions, event.newGrid, event.cascadeIndex);
        break;

      case 'BONUS_TRIGGER':
        await this.handleBonusTrigger(event.freeSpins, event.multiplier);
        break;

      case 'BONUS_SPIN_RESULT':
        await this.handleBonusSpinResult(event.grid, event.multiplier, event.spinIndex, event.totalSpins);
        break;

      case 'BONUS_COMPLETE':
        await this.handleBonusComplete(event.totalWin);
        break;

      case 'NO_WIN':
        this.audio.play('no_win');
        break;
    }
  }

  // ═══════════════════════════════════════
  //  EVENT HANDLERS
  // ═══════════════════════════════════════

  private async handleSpinResult(grid: SymbolGrid): Promise<void> {
    await this.reelSet.spin(grid, this.turboMode);
  }

  private async handleWinLine(
    wins: readonly WinResult[],
    totalPayout: number,
    _response: SpinResponse
  ): Promise<void> {
    this.state = 'PRESENTING';

    const allPositions = wins.flatMap(w => [...w.positions]);
    this.reelSet.highlightPositions(allPositions, true);

    for (const pos of allPositions) {
      const reelX = this.reelSet.container.position.x;
      const reelY = this.reelSet.container.position.y;
      const x = reelX + pos.col * (SYMBOL_SIZE + SYMBOL_GAP) + SYMBOL_SIZE / 2;
      const y = reelY + pos.row * (SYMBOL_SIZE + SYMBOL_GAP) + SYMBOL_SIZE / 2;
      this.particles.emitBurst(x, y, 8, {
        colors: [0xFFD700, 0xFF6B35, 0xFFFFFF],
        speed: 4,
        life: 0.8,
        size: 3,
      });
    }

    await this.winLines.showWins(wins);
    const avgCol = allPositions.reduce((s, p) => s + p.col, 0) / (allPositions.length || 1);
    const pan = (avgCol / (GRID_COLS - 1)) * 2 - 1;
    this.audio.playSpatial('win_line', pan);

    this.hud.recordWinPayout(totalPayout);

    const multiplier = totalPayout / this.betAmount;
    if (multiplier >= WIN_TIERS.ultra.minMultiplier) {
      this.audio.play('win_ultra');
      AudioManager.vibrate([100, 50, 100, 50, 200]);
      this.achievements.recordBigWin();
      await this.bigWin.show('ULTRA', totalPayout);
    } else if (multiplier >= WIN_TIERS.mega.minMultiplier) {
      this.audio.play('win_mega');
      AudioManager.vibrate([100, 50, 100]);
      this.achievements.recordBigWin();
      await this.bigWin.show('MEGA', totalPayout);
    } else if (multiplier >= WIN_TIERS.big.minMultiplier) {
      this.audio.play('win_big');
      AudioManager.vibrate([80, 40, 80]);
      this.achievements.recordBigWin();
      await this.bigWin.show('BIG', totalPayout);
    } else {
      this.audio.play('win_small');
    }

    await this.delay(150);
    this.reelSet.clearHighlights();
    this.winLines.clear();
  }

  private async handleTumble(
    removedPositions: readonly GridPosition[],
    newGrid: SymbolGrid,
    _cascadeIndex: number
  ): Promise<void> {
    for (const pos of removedPositions) {
      const reelX = this.reelSet.container.position.x;
      const reelY = this.reelSet.container.position.y;
      const x = reelX + pos.col * (SYMBOL_SIZE + SYMBOL_GAP) + SYMBOL_SIZE / 2;
      const y = reelY + pos.row * (SYMBOL_SIZE + SYMBOL_GAP) + SYMBOL_SIZE / 2;
      this.particles.emitBurst(x, y, 12, {
        colors: [0xFF6B6B, 0xFF2D7B, 0xFFD700],
        speed: 5,
        life: 0.6,
      });
    }

    this.audio.play('tumble_remove');
    await this.reelSet.animateTumble(removedPositions, newGrid);
    this.audio.play('tumble_land');
    await this.delay(200);
  }

  private async handleBonusTrigger(freeSpins: number, multiplier: number): Promise<void> {
    this.state = 'PRESENTING';
    this.isBonusMode = true;
    this.bonusSpinsRemaining = freeSpins;
    this.bonusTotalWin = 0;
    this.bonusMultiplier = multiplier;

    this.statsPanel.recordBonus();
    this.dailyQuests.recordBonus();
    this.achievements.recordBonus();
    this.audio.play('bonus_trigger');
    AudioManager.vibrate([100, 50, 100, 50, 100]);

    // Free Spin visual: overlay the background with a supernova tint
    this.bonusOverlay = new Graphics();
    this.bonusOverlay.beginFill(0x4B0040, 0.25);
    this.bonusOverlay.drawRect(-500, -500, 2280, 1720);
    this.bonusOverlay.endFill();
    this.bonusOverlay.alpha = 0;
    this.background.addChild(this.bonusOverlay);
    gsap.to(this.bonusOverlay, { alpha: 1, duration: 0.8, ease: 'power2.out' });

    const flash = new Graphics();
    flash.beginFill(0xFFD700, 0.3);
    flash.drawRect(0, 0, 1280, 720);
    flash.endFill();
    this.overlayLayer.addChild(flash);
    await new Promise<void>((resolve) => {
      gsap.to(flash, {
        alpha: 0, duration: 0.8,
        onComplete: () => {
          this.overlayLayer.removeChild(flash);
          flash.destroy();
          resolve();
        },
      });
    });

    const introText = new Text(`FREE SPINS!\n${freeSpins} Spins`, new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 56,
      fontWeight: '900',
      fill: '#FFD700',
      stroke: '#000',
      strokeThickness: 5,
      align: 'center',
      dropShadow: true,
      dropShadowColor: '#000',
      dropShadowDistance: 3,
      dropShadowBlur: 6,
    }));
    introText.anchor.set(0.5);
    introText.position.set(640, 300);
    introText.alpha = 0;
    introText.scale.set(0.3);
    this.overlayLayer.addChild(introText);

    await new Promise<void>((resolve) => {
      const tl = gsap.timeline();
      tl.to(introText, { alpha: 1, pixi: { scaleX: 1, scaleY: 1 }, duration: 0.6, ease: 'back.out(2)' });
      tl.to({}, { duration: 1.5 });
      tl.to(introText, {
        alpha: 0, pixi: { scaleX: 0.8, scaleY: 0.8 }, duration: 0.4,
        onComplete: () => {
          this.overlayLayer.removeChild(introText);
          introText.destroy();
          resolve();
        },
      });
    });

    this.bonusInfoText = new Text('', new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 16,
      fontWeight: '700',
      fill: '#FFD700',
      stroke: '#000',
      strokeThickness: 2,
    }));
    this.bonusInfoText.anchor.set(0.5, 0);
    this.bonusInfoText.position.set(640, 56);
    this.overlayLayer.addChild(this.bonusInfoText);
  }

  private async handleBonusSpinResult(
    grid: SymbolGrid,
    multiplier: number,
    spinIndex: number,
    totalSpins: number
  ): Promise<void> {
    this.bonusMultiplier = multiplier;
    this.bonusSpinsRemaining = totalSpins - spinIndex - 1;

    if (this.bonusInfoText) {
      this.bonusInfoText.text = `FREE SPINS: ${spinIndex + 1}/${totalSpins}  |  Multiplier: x${multiplier}  |  Won: $${this.bonusTotalWin.toFixed(2)}`;
    }

    await this.reelSet.spin(grid);
    await this.delay(300);
  }

  private async handleBonusComplete(totalWin: number): Promise<void> {
    this.isBonusMode = false;

    if (this.bonusInfoText) {
      this.overlayLayer.removeChild(this.bonusInfoText);
      this.bonusInfoText.destroy();
      this.bonusInfoText = null;
    }

    // Fade out the bonus visual overlay
    if (this.bonusOverlay) {
      gsap.to(this.bonusOverlay, {
        alpha: 0,
        duration: 1.0,
        ease: 'power2.in',
        onComplete: () => {
          if (this.bonusOverlay) {
            this.background.removeChild(this.bonusOverlay);
            this.bonusOverlay.destroy();
            this.bonusOverlay = null;
          }
        },
      });
    }

    if (totalWin > 0) {
      const summaryText = new Text(`BONUS COMPLETE!\nTotal Win: $${totalWin.toFixed(2)}`, new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 48,
        fontWeight: '900',
        fill: '#FFD700',
        stroke: '#000',
        strokeThickness: 5,
        align: 'center',
        dropShadow: true,
        dropShadowColor: '#000',
        dropShadowDistance: 3,
        dropShadowBlur: 6,
      }));
      summaryText.anchor.set(0.5);
      summaryText.position.set(640, 300);
      summaryText.alpha = 0;
      this.overlayLayer.addChild(summaryText);

      this.particles.emitCoinRain(1280, 2);

      await new Promise<void>((resolve) => {
        const tl = gsap.timeline();
        tl.to(summaryText, { alpha: 1, pixi: { scaleX: 1, scaleY: 1 }, duration: 0.6, ease: 'back.out(2)' });
        tl.to({}, { duration: 2.5 });
        tl.to(summaryText, {
          alpha: 0, duration: 0.5,
          onComplete: () => {
            this.overlayLayer.removeChild(summaryText);
            summaryText.destroy();
            resolve();
          },
        });
      });
    }

    this.hud.recordWinPayout(totalWin);
    if (totalWin > 0) {
      this.audio.play('bonus_complete');
    }
  }

  // ═══════════════════════════════════════
  //  UI BUILDERS
  // ═══════════════════════════════════════

  private createTopButton(label: string, x: number, y: number, onClick: () => void): void {
    const btn = new Container();
    btn.position.set(x, y);
    btn.eventMode = 'static';
    btn.cursor = 'pointer';
    const bg = new Graphics();
    bg.beginFill(0x1a1a2e, 0.8);
    bg.drawCircle(0, 0, 18);
    bg.endFill();
    bg.lineStyle(1, 0xFFD700, 0.4);
    bg.drawCircle(0, 0, 18);
    btn.addChild(bg);
    const text = new Text(label, new TextStyle({ fontSize: 16, fill: '#FFD700', fontWeight: '600' }));
    text.anchor.set(0.5);
    btn.addChild(text);
    btn.on('pointertap', onClick);
    this.uiLayer.addChild(btn);
  }

  private createMuteButton(x: number, y: number): void {
    const btn = new Container();
    btn.position.set(x, y);
    btn.eventMode = 'static';
    btn.cursor = 'pointer';
    const bg = new Graphics();
    bg.beginFill(0x1a1a2e, 0.8);
    bg.drawCircle(0, 0, 18);
    bg.endFill();
    bg.lineStyle(1, 0xFFD700, 0.4);
    bg.drawCircle(0, 0, 18);
    btn.addChild(bg);
    const label = new Text('🔊', new TextStyle({ fontSize: 16 }));
    label.anchor.set(0.5);
    btn.addChild(label);
    btn.on('pointertap', () => {
      const muted = this.audio.toggleMute();
      label.text = muted ? '🔇' : '🔊';
    });
    this.uiLayer.addChild(btn);
  }

  // ═══════════════════════════════════════
  //  TURBO / VOLATILITY / SCREENSHOT
  // ═══════════════════════════════════════

  private createTurboButton(x: number, y: number): void {
    const btn = new Container();
    btn.position.set(x, y);
    btn.eventMode = 'static';
    btn.cursor = 'pointer';

    const bg = new Graphics();
    bg.beginFill(0x1a1a2e, 0.8);
    bg.drawCircle(0, 0, 18);
    bg.endFill();
    bg.lineStyle(1, 0xFFD700, 0.4);
    bg.drawCircle(0, 0, 18);
    btn.addChild(bg);
    this.turboButtonBg = bg;

    const text = new Text('⚡', new TextStyle({ fontSize: 16, fill: '#FFD700', fontWeight: '600' }));
    text.anchor.set(0.5);
    btn.addChild(text);
    this.turboButtonText = text;

    btn.on('pointertap', () => this.toggleTurbo());
    this.uiLayer.addChild(btn);
  }

  private toggleTurbo(): void {
    this.turboMode = !this.turboMode;
    this.updateTurboVisual();
    this.audio.play('bet_change');
  }

  private updateTurboVisual(): void {
    if (!this.turboButtonBg) return;
    this.turboButtonBg.clear();
    if (this.turboMode) {
      this.turboButtonBg.beginFill(0xFFAA00, 0.9);
      this.turboButtonBg.drawCircle(0, 0, 18);
      this.turboButtonBg.endFill();
      this.turboButtonBg.lineStyle(2, 0xFFFF00, 0.8);
      this.turboButtonBg.drawCircle(0, 0, 18);
    } else {
      this.turboButtonBg.beginFill(0x1a1a2e, 0.8);
      this.turboButtonBg.drawCircle(0, 0, 18);
      this.turboButtonBg.endFill();
      this.turboButtonBg.lineStyle(1, 0xFFD700, 0.4);
      this.turboButtonBg.drawCircle(0, 0, 18);
    }
  }

  private async showVolatilitySelector(): Promise<void> {
    if (this.state !== 'IDLE') return;
    const choice = await this.volatilitySelector.show();
    this.currentVolatility = choice;
    this.server.setVolatility(choice);
  }

  private takeScreenshot(): void {
    try {
      const canvas = this.app.view as HTMLCanvasElement;
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `stellar-drift-${Date.now()}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      // Canvas tainted or unsupported
    }
  }

  private async showThemeSwitcher(): Promise<void> {
    if (this.state !== 'IDLE') return;
    const palette = await this.themeSwitcher.show();
    this.applyTheme(palette);
  }

  private applyTheme(palette: ThemePalette): void {
    this.app.renderer.background.color = palette.bgColor;
    gsap.to(this.background, { alpha: 0.2, duration: 0.4, yoyo: true, repeat: 1, ease: 'sine.inOut' });
  }

  // ═══════════════════════════════════════
  //  BACKGROUND
  // ═══════════════════════════════════════

  private createBackground(): void {
    const bg = new Graphics();
    bg.beginFill(0x050510);
    bg.drawRect(-500, -500, 2280, 1720);
    bg.endFill();
    bg.beginFill(0x0a0620, 0.7);
    bg.drawRect(-500, -500, 2280, 1720);
    bg.endFill();
    this.background.addChild(bg);

    // ═══════════════════════════════════════
    //  MILKY WAY BAND (diagonal luminous lane)
    // ═══════════════════════════════════════
    const milkyWay = new Graphics();
    for (let i = 0; i < 14; i++) {
      const mx = -100 + i * 110;
      const my = 500 - i * 40 + (Math.random() - 0.5) * 60;
      milkyWay.beginFill(0x8888CC, 0.015 + Math.random() * 0.01);
      milkyWay.drawEllipse(mx, my, 80 + Math.random() * 40, 40 + Math.random() * 30);
      milkyWay.endFill();
    }
    this.background.addChild(milkyWay);

    // ═══════════════════════════════════════
    //  NEBULAE (30+ patches across the canvas)
    // ═══════════════════════════════════════
    const nebula = new Graphics();
    const nebulaData: [number, number, number, number, number, number][] = [
      [0x4B0082, 180, 130, 260, 160, 0.09], [0x6A0DAD, 230, 110, 180, 100, 0.06],
      [0x0047AB, 1080, 560, 220, 130, 0.08], [0x1E90FF, 1020, 590, 160, 95, 0.05],
      [0xFF1493, 1220, 280, 130, 190, 0.05], [0x00CED1, 1100, 80, 150, 80, 0.04],
      [0xFF4500, 50, 350, 100, 140, 0.03], [0x9400D3, 400, 500, 180, 120, 0.04],
      [0x00BFFF, 750, 650, 140, 90, 0.035], [0xFF6347, 320, 300, 100, 150, 0.025],
      [0x7B68EE, 900, 100, 170, 100, 0.04], [0x20B2AA, 50, 100, 120, 80, 0.03],
      [0xDA70D6, 640, 360, 300, 200, 0.03], [0x9370DB, 600, 380, 200, 140, 0.02],
      [0x483D8B, 1200, 600, 160, 110, 0.035], [0x191970, 500, 200, 140, 100, 0.03],
      [0x8B008B, 150, 680, 120, 80, 0.025], [0x006400, 1050, 350, 100, 70, 0.02],
      [0xB22222, 800, 500, 90, 130, 0.02], [0x4169E1, 250, 600, 110, 80, 0.03],
      [0xFF69B4, 950, 50, 100, 60, 0.025], [0x00FA9A, 1280, 400, 100, 140, 0.02],
      [0x8A2BE2, 350, 150, 80, 60, 0.03], [0x5F9EA0, 700, 100, 100, 70, 0.025],
      [0xCD5C5C, 100, 450, 90, 60, 0.02], [0x6495ED, 1150, 200, 110, 80, 0.03],
    ];
    for (const [color, nx, ny, rw, rh, a] of nebulaData) {
      nebula.beginFill(color, a);
      nebula.drawEllipse(nx, ny, rw, rh);
      nebula.endFill();
    }
    this.background.addChild(nebula);
    gsap.to(nebula, { pixi: { x: 10, y: 6 }, duration: 14, ease: 'sine.inOut', yoyo: true, repeat: -1 });

    // ═══════════════════════════════════════
    //  COSMIC DUST LANES (subtle streaky bands)
    // ═══════════════════════════════════════
    const dustLanes = new Graphics();
    for (let i = 0; i < 20; i++) {
      const dx = Math.random() * 1600 - 200;
      const dy = Math.random() * 900 - 100;
      const angle = Math.random() * Math.PI;
      dustLanes.beginFill(0x443366, 0.02 + Math.random() * 0.015);
      dustLanes.drawEllipse(dx, dy, 60 + Math.random() * 100, 8 + Math.random() * 15);
      dustLanes.endFill();
      dustLanes.rotation = angle * 0.1;
    }
    this.background.addChild(dustLanes);

    // ═══════════════════════════════════════
    //  SPIRAL GALAXIES (3 at different positions/scales)
    // ═══════════════════════════════════════
    const galaxyConfigs = [
      { x: 1180, y: 120, scale: 1, alpha: 0.25, speed: 120 },
      { x: 200, y: 50, scale: 0.5, alpha: 0.15, speed: 200 },
      { x: 950, y: 680, scale: 0.6, alpha: 0.12, speed: 160 },
    ];
    for (const gc of galaxyConfigs) {
      const galaxy = new Container();
      galaxy.position.set(gc.x, gc.y);
      galaxy.alpha = gc.alpha;
      galaxy.scale.set(gc.scale);
      const core = new Graphics();
      core.beginFill(0xFFEECC, 0.6);
      core.drawCircle(0, 0, 8);
      core.endFill();
      core.beginFill(0xFFD700, 0.3);
      core.drawCircle(0, 0, 15);
      core.endFill();
      galaxy.addChild(core);
      const arms = new Graphics();
      for (let arm = 0; arm < 2; arm++) {
        arms.lineStyle(1.5, 0xCCBBFF, 0.3);
        const offset = arm * Math.PI;
        for (let t = 0.3; t < 4; t += 0.1) {
          const r = t * 8;
          const a = t * 1.2 + offset;
          const gx = Math.cos(a) * r;
          const gy = Math.sin(a) * r * 0.6;
          if (t < 0.4) arms.moveTo(gx, gy); else arms.lineTo(gx, gy);
        }
      }
      for (let i = 0; i < 20; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * 30 + 5;
        arms.beginFill(0xDDCCFF, 0.3);
        arms.drawCircle(Math.cos(a) * d, Math.sin(a) * d * 0.6, 0.5 + Math.random());
        arms.endFill();
      }
      galaxy.addChild(arms);
      this.background.addChild(galaxy);
      gsap.to(galaxy, { pixi: { rotation: 360 }, duration: gc.speed, ease: 'none', repeat: -1 });
    }

    // ═══════════════════════════════════════
    //  STARS (800+ white, 60 gold, 50 colored, cross-shaped bright stars)
    // ═══════════════════════════════════════
    const starsGfx = new Graphics();
    for (let i = 0; i < 800; i++) {
      const sx = Math.random() * 1800 - 250;
      const sy = Math.random() * 1200 - 250;
      const size = Math.random() * 1.5 + 0.3;
      const alpha = Math.random() * 0.6 + 0.1;
      starsGfx.beginFill(0xFFFFFF, alpha);
      starsGfx.drawCircle(sx, sy, size);
      starsGfx.endFill();
    }
    for (let i = 0; i < 60; i++) {
      const sx = Math.random() * 1800 - 250;
      const sy = Math.random() * 1200 - 250;
      starsGfx.beginFill(0xFFD700, 0.4 + Math.random() * 0.3);
      starsGfx.drawCircle(sx, sy, 1 + Math.random() * 0.8);
      starsGfx.endFill();
    }
    const starColors = [0x87CEEB, 0x00CED1, 0xFF69B4, 0x7B68EE, 0x98FB98, 0xFFB6C1, 0xFF6347, 0x40E0D0, 0xDDA0DD, 0xFFA07A];
    for (let i = 0; i < 50; i++) {
      const sx = Math.random() * 1800 - 250;
      const sy = Math.random() * 1200 - 250;
      const color = starColors[Math.floor(Math.random() * starColors.length)]!;
      starsGfx.beginFill(color, 0.35 + Math.random() * 0.2);
      starsGfx.drawCircle(sx, sy, 0.8 + Math.random() * 1);
      starsGfx.endFill();
    }
    // Bright cross-shaped stars
    for (let i = 0; i < 15; i++) {
      const sx = Math.random() * 1400 - 50;
      const sy = Math.random() * 800 - 50;
      const arm = 3 + Math.random() * 4;
      starsGfx.lineStyle(1, 0xFFFFFF, 0.3 + Math.random() * 0.2);
      starsGfx.moveTo(sx - arm, sy);
      starsGfx.lineTo(sx + arm, sy);
      starsGfx.moveTo(sx, sy - arm);
      starsGfx.lineTo(sx, sy + arm);
      starsGfx.beginFill(0xFFFFFF, 0.7);
      starsGfx.drawCircle(sx, sy, 1);
      starsGfx.endFill();
    }
    this.background.addChild(starsGfx);
    gsap.to(starsGfx, { alpha: 0.5, duration: 2.5, ease: 'sine.inOut', yoyo: true, repeat: -1 });

    // Second star layer (different twinkle timing)
    const starsLayer2 = new Graphics();
    for (let i = 0; i < 300; i++) {
      const sx = Math.random() * 1800 - 250;
      const sy = Math.random() * 1200 - 250;
      starsLayer2.beginFill(0xFFFFFF, Math.random() * 0.4 + 0.05);
      starsLayer2.drawCircle(sx, sy, Math.random() * 1.2 + 0.2);
      starsLayer2.endFill();
    }
    this.background.addChild(starsLayer2);
    gsap.to(starsLayer2, { alpha: 0.4, duration: 3.5, ease: 'sine.inOut', yoyo: true, repeat: -1 });

    // ═══════════════════════════════════════
    //  STAR CLUSTERS (10 dense clusters)
    // ═══════════════════════════════════════
    const starCluster = new Graphics();
    const clusterPositions = [
      { cx: 200, cy: 400, count: 25 }, { cx: 1050, cy: 200, count: 20 },
      { cx: 800, cy: 50, count: 18 }, { cx: 60, cy: 100, count: 15 },
      { cx: 1200, cy: 650, count: 15 }, { cx: 500, cy: 680, count: 12 },
      { cx: 1100, cy: 400, count: 18 }, { cx: 350, cy: 250, count: 15 },
      { cx: 700, cy: 400, count: 12 }, { cx: 950, cy: 550, count: 14 },
    ];
    for (const cluster of clusterPositions) {
      for (let i = 0; i < cluster.count; i++) {
        const sx = cluster.cx + (Math.random() - 0.5) * 60;
        const sy = cluster.cy + (Math.random() - 0.5) * 40;
        starCluster.beginFill(0xFFFFFF, 0.3 + Math.random() * 0.5);
        starCluster.drawCircle(sx, sy, 0.4 + Math.random() * 1.2);
        starCluster.endFill();
      }
    }
    this.background.addChild(starCluster);

    // ═══════════════════════════════════════
    //  CONSTELLATIONS (12 patterns)
    // ═══════════════════════════════════════
    const constellations = new Graphics();
    constellations.alpha = 0.15;
    const constellationSets: number[][][] = [
      [[120, 80], [150, 120], [180, 90], [200, 140], [160, 160], [140, 200]],
      [[1150, 450], [1170, 430], [1190, 460], [1210, 440], [1230, 470]],
      [[550, 650], [620, 620], [585, 680]],
      [[60, 430], [90, 420], [120, 425], [150, 415], [160, 390], [175, 370], [200, 380]],
      [[300, 60], [330, 80], [360, 55], [390, 75], [370, 100]],
      [[850, 30], [880, 50], [870, 80], [900, 60], [920, 40]],
      [[50, 550], [80, 570], [100, 540], [130, 560]],
      [[1240, 100], [1260, 130], [1250, 160], [1270, 140]],
      [[450, 680], [480, 660], [510, 685], [490, 700]],
      [[750, 680], [780, 660], [810, 670], [800, 695], [770, 700]],
      [[400, 40], [430, 55], [420, 80], [450, 70], [460, 45]],
      [[1000, 680], [1030, 665], [1060, 680], [1045, 700]],
    ];
    for (const pts of constellationSets) {
      constellations.lineStyle(1, 0x88AAFF, 0.4);
      for (let i = 0; i < pts.length - 1; i++) {
        constellations.moveTo(pts[i]![0]!, pts[i]![1]!);
        constellations.lineTo(pts[i + 1]![0]!, pts[i + 1]![1]!);
      }
      if (pts.length >= 3 && Math.random() > 0.5) {
        constellations.lineTo(pts[0]![0]!, pts[0]![1]!);
      }
      for (const [px, py] of pts) {
        constellations.beginFill(0xAABBFF, 0.8);
        constellations.drawCircle(px!, py!, 1.3);
        constellations.endFill();
      }
    }
    this.background.addChild(constellations);
    gsap.to(constellations, { alpha: 0.08, duration: 5, ease: 'sine.inOut', yoyo: true, repeat: -1 });

    // ═══════════════════════════════════════
    //  PLANETS (15 total — diverse sizes, colors, rings)
    // ═══════════════════════════════════════
    const planets = new Graphics();
    // Planet 1 — Large purple with rings (bottom-left)
    planets.beginFill(0x2E1A47, 0.45); planets.drawCircle(80, 600, 55); planets.endFill();
    planets.beginFill(0x4B2D7A, 0.35); planets.drawCircle(74, 594, 44); planets.endFill();
    planets.beginFill(0x6B4FBB, 0.15); planets.drawEllipse(62, 588, 20, 35); planets.endFill();
    planets.lineStyle(2, 0x8B6FDB, 0.2); planets.drawEllipse(80, 608, 78, 14);
    planets.lineStyle(1, 0xAA88FF, 0.1); planets.drawEllipse(80, 610, 85, 12);
    // Planet 2 — Red Mars-like (top)
    planets.lineStyle(0); planets.beginFill(0x8B2500, 0.3); planets.drawCircle(350, 50, 15); planets.endFill();
    planets.beginFill(0xCD4F39, 0.15); planets.drawCircle(347, 47, 10); planets.endFill();
    // Planet 3 — Blue Neptune (right)
    planets.beginFill(0x1C3A5F, 0.25); planets.drawCircle(1250, 500, 22); planets.endFill();
    planets.beginFill(0x4682B4, 0.15); planets.drawCircle(1246, 496, 16); planets.endFill();
    planets.beginFill(0x87CEEB, 0.08); planets.drawCircle(1242, 492, 8); planets.endFill();
    // Planet 4 — Tiny grey moon
    planets.beginFill(0x555555, 0.2); planets.drawCircle(900, 640, 8); planets.endFill();
    planets.beginFill(0x777777, 0.1); planets.drawCircle(898, 638, 5); planets.endFill();
    // Planet 5 — Gas giant (top-left off-screen)
    planets.beginFill(0x8B4513, 0.2); planets.drawCircle(-30, -20, 70); planets.endFill();
    planets.beginFill(0xD2691E, 0.12); planets.drawCircle(-35, -25, 55); planets.endFill();
    planets.beginFill(0xDEB887, 0.06); planets.drawEllipse(-50, -30, 25, 40); planets.endFill();
    planets.lineStyle(2, 0xDEB887, 0.08); planets.drawEllipse(-25, -10, 90, 18);
    // Planet 6 — Green
    planets.lineStyle(0); planets.beginFill(0x228B22, 0.15); planets.drawCircle(640, 680, 12); planets.endFill();
    planets.beginFill(0x32CD32, 0.08); planets.drawCircle(637, 677, 8); planets.endFill();
    // Planet 7 — Golden yellow (top center)
    planets.beginFill(0xDAA520, 0.18); planets.drawCircle(560, 20, 18); planets.endFill();
    planets.beginFill(0xFFD700, 0.1); planets.drawCircle(556, 16, 12); planets.endFill();
    // Planet 8 — Ice blue (right edge)
    planets.beginFill(0x5F9EA0, 0.2); planets.drawCircle(1300, 300, 30); planets.endFill();
    planets.beginFill(0x87CEEB, 0.12); planets.drawCircle(1296, 296, 22); planets.endFill();
    planets.beginFill(0xADD8E6, 0.06); planets.drawCircle(1290, 290, 12); planets.endFill();
    planets.lineStyle(1, 0xADD8E6, 0.1); planets.drawEllipse(1300, 308, 42, 8);
    // Planet 9 — Tiny pink
    planets.lineStyle(0); planets.beginFill(0xFF69B4, 0.15); planets.drawCircle(480, 680, 6); planets.endFill();
    // Planet 10 — Dark teal (left mid)
    planets.beginFill(0x008080, 0.12); planets.drawCircle(-20, 350, 35); planets.endFill();
    planets.beginFill(0x20B2AA, 0.07); planets.drawCircle(-25, 345, 25); planets.endFill();
    // Planet 11 — Orange-red (bottom center)
    planets.beginFill(0xFF6347, 0.12); planets.drawCircle(750, 710, 20); planets.endFill();
    planets.beginFill(0xFF7F50, 0.06); planets.drawCircle(747, 707, 14); planets.endFill();
    // Planet 12 — Tiny white dwarf
    planets.beginFill(0xDDDDFF, 0.2); planets.drawCircle(1100, 680, 4); planets.endFill();
    // Planet 13 — Lavender (top right)
    planets.beginFill(0x9370DB, 0.15); planets.drawCircle(1050, 30, 10); planets.endFill();
    planets.beginFill(0xBA55D3, 0.08); planets.drawCircle(1048, 28, 7); planets.endFill();
    // Planet 14 — Dark crimson (bottom-left edge)
    planets.beginFill(0x8B0000, 0.12); planets.drawCircle(200, 720, 25); planets.endFill();
    planets.beginFill(0xDC143C, 0.06); planets.drawCircle(196, 716, 18); planets.endFill();
    // Planet 15 — Cyan moon (top)
    planets.beginFill(0x00CED1, 0.1); planets.drawCircle(800, -10, 15); planets.endFill();
    this.background.addChild(planets);

    // ═══════════════════════════════════════
    //  ASTEROID BELTS (50+ rocks, 2 bands)
    // ═══════════════════════════════════════
    const asteroidBelt = new Container();
    const asteroidBands = [
      { yBase: 560, yRange: 120, xStart: 40, xRange: 1200, count: 25 },
      { yBase: 80, yRange: 60, xStart: 600, xRange: 500, count: 15 },
      { yBase: 400, yRange: 40, xStart: 0, xRange: 200, count: 12 },
    ];
    for (const band of asteroidBands) {
      for (let i = 0; i < band.count; i++) {
        const ast = new Graphics();
        const size = 1.5 + Math.random() * 4;
        const shade = 0x333333 + Math.floor(Math.random() * 0x333333);
        ast.beginFill(shade, 0.25 + Math.random() * 0.2);
        ast.moveTo(0, -size);
        ast.lineTo(size * 0.7, -size * 0.3);
        ast.lineTo(size, size * 0.4);
        ast.lineTo(size * 0.3, size);
        ast.lineTo(-size * 0.5, size * 0.6);
        ast.lineTo(-size, -size * 0.2);
        ast.closePath();
        ast.endFill();
        const bx = Math.random() * band.xRange + band.xStart;
        const by = band.yBase + Math.random() * band.yRange;
        ast.position.set(bx, by);
        asteroidBelt.addChild(ast);
        gsap.to(ast, {
          pixi: { x: bx + (Math.random() - 0.5) * 20, y: by + (Math.random() - 0.5) * 15, rotation: 360 },
          duration: 15 + Math.random() * 25, ease: 'sine.inOut', yoyo: true, repeat: -1,
        });
      }
    }
    this.background.addChild(asteroidBelt);

    // ═══════════════════════════════════════
    //  AURORA (20+ bands across the central area)
    // ═══════════════════════════════════════
    const aurora = new Graphics();
    const auroraColors = [0x00FF88, 0x00CCFF, 0x8844FF, 0x00FF88, 0x44FFAA, 0xFF44CC, 0x00FFDD];
    for (let i = 0; i < 22; i++) {
      const ax = 200 + i * 50 + (Math.random() - 0.5) * 30;
      const color = auroraColors[i % auroraColors.length]!;
      aurora.beginFill(color, 0.008 + Math.random() * 0.008);
      aurora.drawEllipse(ax, 360, 25 + Math.random() * 25, 200 + Math.random() * 100);
      aurora.endFill();
    }
    this.background.addChild(aurora);
    gsap.to(aurora, { alpha: 0.3, duration: 6, ease: 'sine.inOut', yoyo: true, repeat: -1 });

    // ═══════════════════════════════════════
    //  SPACE STATIONS (3 at different positions)
    // ═══════════════════════════════════════
    const stationConfigs = [
      { x: 1100, y: 60, scale: 1, dur: 30 },
      { x: 300, y: 680, scale: 0.6, dur: 40 },
      { x: 50, y: 50, scale: 0.5, dur: 35 },
    ];
    for (const sc of stationConfigs) {
      const station = new Graphics();
      station.alpha = 0.12;
      station.beginFill(0x888888); station.drawRect(-15, -3, 30, 6); station.endFill();
      station.beginFill(0x4444AA); station.drawRect(-30, -10, 12, 20); station.drawRect(18, -10, 12, 20); station.endFill();
      station.beginFill(0xAAAAAA); station.drawCircle(0, 0, 4); station.endFill();
      station.position.set(sc.x, sc.y);
      station.scale.set(sc.scale);
      this.background.addChild(station);
      gsap.to(station, { pixi: { x: sc.x + 30, y: sc.y - 10 }, duration: sc.dur, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    }

    // ═══════════════════════════════════════
    //  SHOOTING STARS (6 with staggered timings)
    // ═══════════════════════════════════════
    for (let s = 0; s < 6; s++) {
      const ss = new Graphics();
      const sz = 1 + (s % 3) * 0.5;
      ss.beginFill(0xFFFFFF, 0.85); ss.drawCircle(0, 0, sz); ss.endFill();
      ss.lineStyle(1, 0xFFFFFF, 0.4); ss.moveTo(0, 0); ss.lineTo(20 + s * 5, 10 + s * 3);
      ss.lineStyle(1, 0xFFFFFF, 0.1); ss.moveTo(20 + s * 5, 10 + s * 3); ss.lineTo(45 + s * 8, 22 + s * 5);
      ss.alpha = 0;
      this.background.addChild(ss);
      const animateSS = () => {
        const startX = Math.random() * 900 + 150;
        const startY = Math.random() * 350 + 20;
        ss.position.set(startX, startY);
        const tl = gsap.timeline({ onComplete: () => { setTimeout(animateSS, Math.random() * 12000 + 5000 + s * 2000); } });
        tl.to(ss, { alpha: 0.9, duration: 0.1 });
        tl.to(ss, { pixi: { x: startX - 180 - s * 20, y: startY + 90 + s * 15 }, duration: 0.4 + s * 0.08, ease: 'power1.in' });
        tl.to(ss, { alpha: 0, duration: 0.2 }, '-=0.15');
      };
      setTimeout(animateSS, 1500 + s * 3500);
    }

    // ═══════════════════════════════════════
    //  UFO FLEET (3 UFOs with different routes)
    // ═══════════════════════════════════════
    for (let u = 0; u < 3; u++) {
      const ufo = new Container();
      ufo.alpha = 0;
      ufo.scale.set(0.7 + u * 0.2);
      const uBody = new Graphics();
      uBody.beginFill(0x888899, 0.6); uBody.drawEllipse(0, 0, 16, 5); uBody.endFill();
      uBody.beginFill(0x66DDFF, 0.5); uBody.drawEllipse(0, -4, 7, 5); uBody.endFill();
      const lightColors = [0x00FF00, 0xFF0000, 0xFFFF00, 0x00CCFF, 0xFF44FF];
      for (let l = 0; l < 3; l++) {
        uBody.beginFill(lightColors[(u * 3 + l) % lightColors.length]!, 0.7);
        uBody.drawCircle(-8 + l * 8, 1, 1.5);
        uBody.endFill();
      }
      ufo.addChild(uBody);
      this.background.addChild(ufo);
      const animateUFO = () => {
        const goRight = u % 2 === 0;
        const startY = Math.random() * 300 + 50 + u * 100;
        ufo.position.set(goRight ? -40 : 1320, startY);
        const tl = gsap.timeline({ onComplete: () => { setTimeout(animateUFO, Math.random() * 20000 + 15000 + u * 5000); } });
        tl.to(ufo, { alpha: 0.35, duration: 0.5 });
        tl.to(ufo, {
          pixi: { x: goRight ? 1320 : -40, y: startY + (Math.random() - 0.5) * 150 },
          duration: 7 + Math.random() * 5, ease: 'sine.inOut',
        });
        tl.to(ufo, { alpha: 0, duration: 0.5 }, '-=1');
      };
      setTimeout(animateUFO, 8000 + u * 7000);
    }

    // ═══════════════════════════════════════
    //  ORBITAL ARCS (8 sweeping curves)
    // ═══════════════════════════════════════
    const orbits = new Graphics();
    orbits.alpha = 0.06;
    const arcConfigs = [
      { cx: 640, cy: 400, r: 400, start: -0.4, end: 0.8, color: 0x8888FF },
      { cx: 640, cy: 380, r: 500, start: -0.3, end: 0.5, color: 0xFF88FF },
      { cx: 200, cy: 600, r: 200, start: -0.6, end: 0.4, color: 0x88FFAA },
      { cx: 1100, cy: 200, r: 300, start: 0.5, end: 1.5, color: 0xFFAA88 },
      { cx: 400, cy: 100, r: 250, start: 0.2, end: 1.0, color: 0xAAAAFF },
      { cx: 900, cy: 600, r: 180, start: -0.5, end: 0.6, color: 0xFF88CC },
      { cx: 80, cy: 360, r: 150, start: -0.3, end: 0.8, color: 0x88FFFF },
      { cx: 1200, cy: 500, r: 220, start: 0.3, end: 1.2, color: 0xCCFF88 },
    ];
    for (const ac of arcConfigs) {
      orbits.lineStyle(1, ac.color, 0.3);
      orbits.arc(ac.cx, ac.cy, ac.r, ac.start, ac.end);
    }
    this.background.addChild(orbits);

    // ═══════════════════════════════════════
    //  FLOATING COSMIC DUST (20 particles)
    // ═══════════════════════════════════════
    for (let i = 0; i < 20; i++) {
      const dust = new Graphics();
      dust.beginFill(0xFFFFFF, 0.05 + Math.random() * 0.06);
      dust.drawCircle(0, 0, 15 + Math.random() * 30);
      dust.endFill();
      const dx = Math.random() * 1400 - 100;
      const dy = Math.random() * 850 - 50;
      dust.position.set(dx, dy);
      this.background.addChild(dust);
      gsap.to(dust, {
        pixi: { x: dx + (Math.random() - 0.5) * 70, y: dy + (Math.random() - 0.5) * 50 },
        duration: 18 + Math.random() * 18, ease: 'sine.inOut', yoyo: true, repeat: -1,
      });
    }

    // ═══════════════════════════════════════
    //  BLACK HOLE (subtle gravitational lens effect)
    // ═══════════════════════════════════════
    const blackHole = new Graphics();
    blackHole.beginFill(0x000000, 0.6); blackHole.drawCircle(0, 0, 12); blackHole.endFill();
    blackHole.lineStyle(1.5, 0xFF6600, 0.15); blackHole.drawCircle(0, 0, 16); blackHole.endFill();
    blackHole.lineStyle(1, 0xFF4400, 0.08); blackHole.drawCircle(0, 0, 22);
    blackHole.lineStyle(0.5, 0xFF8800, 0.05); blackHole.drawCircle(0, 0, 28);
    blackHole.position.set(1160, 390);
    this.background.addChild(blackHole);
    gsap.to(blackHole, { pixi: { rotation: 360 }, duration: 40, ease: 'none', repeat: -1 });

    // ═══════════════════════════════════════
    //  SUPERNOVA REMNANT (expanding colorful ring)
    // ═══════════════════════════════════════
    const supernova = new Graphics();
    supernova.alpha = 0.08;
    supernova.lineStyle(2, 0xFF4444, 0.4); supernova.drawCircle(0, 0, 30);
    supernova.lineStyle(1.5, 0xFF8844, 0.3); supernova.drawCircle(0, 0, 38);
    supernova.lineStyle(1, 0xFFCC44, 0.2); supernova.drawCircle(0, 0, 45);
    supernova.lineStyle(0.5, 0xFFFF88, 0.1); supernova.drawCircle(0, 0, 52);
    supernova.beginFill(0xFFFFFF, 0.4); supernova.drawCircle(0, 0, 3); supernova.endFill();
    supernova.position.set(180, 320);
    this.background.addChild(supernova);
    gsap.to(supernova, { alpha: 0.04, duration: 5, ease: 'sine.inOut', yoyo: true, repeat: -1 });

    // ═══════════════════════════════════════
    //  PULSAR BEAMS (rotating light rays)
    // ═══════════════════════════════════════
    const pulsar = new Graphics();
    pulsar.alpha = 0.06;
    pulsar.beginFill(0xFFFFFF, 0.8); pulsar.drawCircle(0, 0, 2); pulsar.endFill();
    pulsar.lineStyle(1.5, 0x88CCFF, 0.3);
    pulsar.moveTo(-60, 0); pulsar.lineTo(60, 0);
    pulsar.lineStyle(0.8, 0x88CCFF, 0.15);
    pulsar.moveTo(0, -40); pulsar.lineTo(0, 40);
    pulsar.position.set(950, 250);
    this.background.addChild(pulsar);
    gsap.to(pulsar, { pixi: { rotation: 360 }, duration: 8, ease: 'none', repeat: -1 });

    // ═══════════════════════════════════════
    //  LENS FLARES (subtle hexagonal glows)
    // ═══════════════════════════════════════
    const lensFlares = new Graphics();
    const flarePositions = [[400, 120], [900, 80], [1150, 350], [250, 500], [700, 680], [100, 200], [1050, 580]];
    for (const [fx, fy] of flarePositions) {
      lensFlares.beginFill(0xFFFFFF, 0.04); lensFlares.drawCircle(fx!, fy!, 8); lensFlares.endFill();
      lensFlares.beginFill(0xFFDDAA, 0.02); lensFlares.drawCircle(fx!, fy!, 16); lensFlares.endFill();
    }
    this.background.addChild(lensFlares);
    gsap.to(lensFlares, { alpha: 0.3, duration: 4, ease: 'sine.inOut', yoyo: true, repeat: -1 });

    // ═══════════════════════════════════════
    //  SATELLITES (4 at different orbits)
    // ═══════════════════════════════════════
    const satConfigs = [
      { x: 450, y: 30, dx: 500, dy: 25, dur: 25 },
      { x: 800, y: 680, dx: 850, dy: 690, dur: 35 },
      { x: 1250, y: 250, dx: 1230, dy: 240, dur: 30 },
      { x: 150, y: 650, dx: 180, dy: 640, dur: 28 },
    ];
    for (const sc of satConfigs) {
      const sat = new Container();
      sat.alpha = 0.2;
      const body = new Graphics();
      body.beginFill(0xBBBBCC); body.drawRect(-3, -2, 6, 4); body.endFill();
      body.beginFill(0x4466CC, 0.8); body.drawRect(-14, -6, 8, 12); body.drawRect(6, -6, 8, 12); body.endFill();
      body.beginFill(0xFF4444, 0.7); body.drawCircle(0, -3, 1.5); body.endFill();
      sat.addChild(body);
      sat.position.set(sc.x, sc.y);
      this.background.addChild(sat);
      gsap.to(sat, { pixi: { x: sc.dx, y: sc.dy, rotation: 15 }, duration: sc.dur, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    }

    // ═══════════════════════════════════════
    //  COMETS (3 with periodic appearances)
    // ═══════════════════════════════════════
    for (let c = 0; c < 3; c++) {
      const comet = new Graphics();
      comet.alpha = 0;
      comet.beginFill(0x66CCFF, 0.7); comet.drawCircle(0, 0, 2 + c); comet.endFill();
      comet.lineStyle(1.5 + c * 0.5, 0x66CCFF, 0.3); comet.moveTo(0, 0); comet.lineTo(30 + c * 10, 15 + c * 5);
      comet.lineStyle(0.8, 0x66CCFF, 0.1); comet.moveTo(30 + c * 10, 15 + c * 5); comet.lineTo(60 + c * 15, 30 + c * 8);
      this.background.addChild(comet);
      const animateC = () => {
        const cx = Math.random() * 500 + 400 + c * 200;
        const cy = Math.random() * 300 + 100 + c * 100;
        comet.position.set(cx, cy);
        const tl = gsap.timeline({ onComplete: () => { setTimeout(animateC, Math.random() * 15000 + 10000 + c * 5000); } });
        tl.to(comet, { alpha: 0.6, duration: 0.2 });
        tl.to(comet, { pixi: { x: cx - 200 - c * 50, y: cy + 100 + c * 30 }, duration: 0.7 + c * 0.2, ease: 'power1.in' });
        tl.to(comet, { alpha: 0, duration: 0.25 }, '-=0.2');
      };
      setTimeout(animateC, 4000 + c * 6000);
    }

    // ═══════════════════════════════════════
    //  WARP LINES (50 radial streaks)
    // ═══════════════════════════════════════
    const warpLines = new Graphics();
    warpLines.alpha = 0.04;
    for (let i = 0; i < 50; i++) {
      const angle = Math.random() * Math.PI * 2;
      const innerR = 250 + Math.random() * 80;
      const outerR = innerR + 30 + Math.random() * 70;
      warpLines.lineStyle(0.8, 0xBBCCFF, 0.2 + Math.random() * 0.3);
      warpLines.moveTo(640 + Math.cos(angle) * innerR, 360 + Math.sin(angle) * innerR);
      warpLines.lineTo(640 + Math.cos(angle) * outerR, 360 + Math.sin(angle) * outerR);
    }
    this.background.addChild(warpLines);
    gsap.to(warpLines, { alpha: 0.02, duration: 4, ease: 'sine.inOut', yoyo: true, repeat: -1 });

    // ═══════════════════════════════════════
    //  COSMIC RAYS (thin bright diagonal lines)
    // ═══════════════════════════════════════
    const cosmicRays = new Graphics();
    cosmicRays.alpha = 0.03;
    for (let i = 0; i < 12; i++) {
      const x1 = Math.random() * 1400;
      const y1 = Math.random() * 800;
      const len = 50 + Math.random() * 100;
      const angle = Math.random() * Math.PI;
      cosmicRays.lineStyle(0.5, 0xDDDDFF, 0.4);
      cosmicRays.moveTo(x1, y1);
      cosmicRays.lineTo(x1 + Math.cos(angle) * len, y1 + Math.sin(angle) * len);
    }
    this.background.addChild(cosmicRays);

    // ═══════════════════════════════════════
    //  ROCKET SHIPS (3 at different positions/angles)
    // ═══════════════════════════════════════
    const rocketConfigs = [
      { x: 40, y: 280, rot: -0.3, s: 0.8, a: 0.18 },
      { x: 1260, y: 450, rot: 0.5, s: 0.5, a: 0.12 },
      { x: 600, y: 700, rot: -0.8, s: 0.4, a: 0.1 },
    ];
    for (const rc of rocketConfigs) {
      const rk = new Container();
      rk.alpha = rc.a;
      rk.scale.set(rc.s);
      const rb = new Graphics();
      rb.beginFill(0xCCCCDD);
      rb.moveTo(0, -20); rb.lineTo(7, -6); rb.lineTo(7, 12); rb.lineTo(0, 16); rb.lineTo(-7, 12); rb.lineTo(-7, -6); rb.closePath();
      rb.endFill();
      rb.beginFill(0xFF3333, 0.7); rb.moveTo(0, -20); rb.lineTo(5, -12); rb.lineTo(-5, -12); rb.closePath(); rb.endFill();
      rb.beginFill(0x44AAFF, 0.8); rb.drawCircle(0, -2, 3); rb.endFill();
      rb.beginFill(0xFF6633, 0.6); rb.moveTo(-4, 16); rb.lineTo(0, 24); rb.lineTo(4, 16); rb.closePath(); rb.endFill();
      rb.beginFill(0xFFCC00, 0.4); rb.moveTo(-2, 16); rb.lineTo(0, 21); rb.lineTo(2, 16); rb.closePath(); rb.endFill();
      rk.addChild(rb);
      rk.position.set(rc.x, rc.y);
      rk.rotation = rc.rot;
      this.background.addChild(rk);
      gsap.to(rk, { pixi: { y: rc.y - 20, x: rc.x + 10 }, duration: 12, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    }

    // ═══════════════════════════════════════
    //  SPACE PROBES / DEBRIS
    // ═══════════════════════════════════════
    const debris = new Graphics();
    debris.alpha = 0.1;
    const debrisItems = [
      [300, 600], [700, 30], [1100, 500], [50, 500], [900, 700],
      [400, 400], [1200, 100], [250, 150], [850, 350], [550, 550],
    ];
    for (const [dx, dy] of debrisItems) {
      const size = 1 + Math.random() * 3;
      debris.beginFill(0x888888, 0.5);
      debris.drawRect(dx! - size / 2, dy! - size / 2, size, size * 0.5);
      debris.endFill();
    }
    this.background.addChild(debris);

    // ═══════════════════════════════════════
    //  SOLAR WIND STREAMERS
    // ═══════════════════════════════════════
    const solarWind = new Graphics();
    solarWind.alpha = 0.03;
    for (let i = 0; i < 8; i++) {
      const sx = -100 + i * 200;
      solarWind.lineStyle(1, 0xFFDD88, 0.15);
      solarWind.moveTo(sx, -50);
      solarWind.bezierCurveTo(sx + 50, 200, sx - 30, 500, sx + 20, 780);
    }
    this.background.addChild(solarWind);
    gsap.to(solarWind, { pixi: { x: 15 }, duration: 20, ease: 'sine.inOut', yoyo: true, repeat: -1 });

    // ═══════════════════════════════════════
    //  TITLE
    // ═══════════════════════════════════════
    const title = new Text('S T E L L A R   D R I F T', new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 24,
      fontWeight: '700',
      fill: '#FFD700',
      letterSpacing: 4,
      dropShadow: true,
      dropShadowColor: '#4B0082',
      dropShadowDistance: 0,
      dropShadowBlur: 12,
    }));
    title.anchor.set(0.5, 0);
    title.position.set(640, 25);
    title.alpha = 0.85;
    this.background.addChild(title);
    gsap.to(title, { alpha: 0.6, duration: 3, ease: 'sine.inOut', yoyo: true, repeat: -1 });

    // ═══════════════════════════════════════
    //  MASCOT CHARACTERS (7 total)
    // ═══════════════════════════════════════
    this.createAstronaut(70, 200);
    this.createGreyAlien(170, 530);
    this.createXenoCreature(1220, 170);
    this.createSpaceJellyfish(1180, 620);
    this.createSpaceCat(1240, 450);
    this.createFloatingDrone(40, 420);
    this.createBabyAlien(520, 690);
  }

  /**
   * Floating astronaut character drifting diagonally at ~45°
   */
  private createAstronaut(x: number, y: number): void {
    const astro = new Container();
    astro.position.set(x, y);
    astro.scale.set(0.7);

    const glow = new Graphics();
    glow.beginFill(0x4488CC, 0.15);
    glow.drawCircle(0, 0, 38);
    glow.endFill();
    astro.addChild(glow);

    // Helmet
    const helmet = new Graphics();
    helmet.beginFill(0xEEEEEE);
    helmet.drawCircle(0, -18, 14);
    helmet.endFill();
    helmet.beginFill(0x224466, 0.8);
    helmet.drawCircle(0, -18, 10);
    helmet.endFill();
    helmet.beginFill(0x88CCFF, 0.3);
    helmet.drawCircle(-3, -21, 5);
    helmet.endFill();
    astro.addChild(helmet);

    // Body suit
    const suit = new Graphics();
    suit.beginFill(0xDDDDEE);
    suit.drawRoundedRect(-10, -6, 20, 24, 6);
    suit.endFill();
    suit.beginFill(0xFF4444, 0.5);
    suit.drawRect(-3, 0, 6, 8);
    suit.endFill();
    astro.addChild(suit);

    // Backpack (life support)
    const pack = new Graphics();
    pack.beginFill(0xAAAABB);
    pack.drawRoundedRect(10, -4, 8, 16, 3);
    pack.endFill();
    astro.addChild(pack);

    // Arms (floating outward)
    const arms = new Graphics();
    arms.beginFill(0xDDDDEE);
    arms.drawRoundedRect(-20, -2, 10, 5, 2);
    arms.drawRoundedRect(10, 6, 10, 5, 2);
    arms.endFill();
    astro.addChild(arms);

    // Legs
    const legs = new Graphics();
    legs.beginFill(0xDDDDEE);
    legs.drawRoundedRect(-8, 18, 6, 10, 2);
    legs.drawRoundedRect(2, 18, 6, 10, 2);
    legs.endFill();
    astro.addChild(legs);

    // Tether line
    const tether = new Graphics();
    tether.lineStyle(1, 0xAAAABB, 0.3);
    tether.moveTo(18, 4);
    tether.bezierCurveTo(40, -10, 60, 20, 80, 5);
    astro.addChild(tether);

    astro.rotation = Math.PI / 5;

    this.background.addChild(astro);

    gsap.to(astro, {
      pixi: { x: x + 25, y: y - 30, rotation: astro.rotation * (180 / Math.PI) + 8 },
      duration: 8,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
    });
  }

  /**
   * Classic grey alien (big head, big eyes, small body)
   */
  private createGreyAlien(x: number, y: number): void {
    const alien = new Container();
    alien.position.set(x, y);
    alien.scale.set(0.65);

    const glow = new Graphics();
    glow.beginFill(0x44FF88, 0.1);
    glow.drawCircle(0, -5, 36);
    glow.endFill();
    alien.addChild(glow);

    // Big head
    const head = new Graphics();
    head.beginFill(0xAABBBB);
    head.drawEllipse(0, -20, 18, 22);
    head.endFill();
    head.beginFill(0xCCDDDD, 0.4);
    head.drawEllipse(-4, -26, 10, 12);
    head.endFill();
    alien.addChild(head);

    // Big almond eyes
    const leftEye = new Graphics();
    leftEye.beginFill(0x111111);
    leftEye.drawEllipse(-8, -22, 6, 8);
    leftEye.endFill();
    leftEye.beginFill(0x003322, 0.6);
    leftEye.drawEllipse(-8, -22, 5, 7);
    leftEye.endFill();
    leftEye.beginFill(0x00FF88, 0.3);
    leftEye.drawCircle(-6, -24, 2);
    leftEye.endFill();
    alien.addChild(leftEye);

    const rightEye = new Graphics();
    rightEye.beginFill(0x111111);
    rightEye.drawEllipse(8, -22, 6, 8);
    rightEye.endFill();
    rightEye.beginFill(0x003322, 0.6);
    rightEye.drawEllipse(8, -22, 5, 7);
    rightEye.endFill();
    rightEye.beginFill(0x00FF88, 0.3);
    rightEye.drawCircle(10, -24, 2);
    rightEye.endFill();
    alien.addChild(rightEye);

    // Small mouth
    const mouth = new Graphics();
    mouth.lineStyle(1.5, 0x556655, 0.5);
    mouth.arc(0, -12, 4, 0.2, Math.PI - 0.2);
    alien.addChild(mouth);

    // Tiny body
    const body = new Graphics();
    body.beginFill(0x99AAAA);
    body.drawRoundedRect(-8, 0, 16, 18, 5);
    body.endFill();
    alien.addChild(body);

    // Thin arms
    const arms = new Graphics();
    arms.lineStyle(3, 0x99AAAA);
    arms.moveTo(-8, 4);
    arms.bezierCurveTo(-18, 8, -22, 16, -16, 20);
    arms.moveTo(8, 4);
    arms.bezierCurveTo(18, 8, 22, 16, 16, 20);
    alien.addChild(arms);

    // Thin legs
    const legs = new Graphics();
    legs.lineStyle(3, 0x99AAAA);
    legs.moveTo(-4, 18);
    legs.lineTo(-6, 30);
    legs.moveTo(4, 18);
    legs.lineTo(6, 30);
    alien.addChild(legs);

    this.background.addChild(alien);

    gsap.to(alien, {
      pixi: { y: y - 8 },
      duration: 2.5,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
    });

    gsap.to([leftEye, rightEye], {
      pixi: { scaleY: 0.15 },
      duration: 0.15,
      ease: 'power2.in',
      yoyo: true,
      repeat: -1,
      repeatDelay: 4,
    });
  }

  /**
   * Alien xenomorph-style creature (stylized, cute-ified for consistency)
   */
  private createXenoCreature(x: number, y: number): void {
    const xeno = new Container();
    xeno.position.set(x, y);
    xeno.scale.set(0.55);

    const glow = new Graphics();
    glow.beginFill(0x8844FF, 0.1);
    glow.drawCircle(0, 0, 35);
    glow.endFill();
    xeno.addChild(glow);

    // Elongated head
    const head = new Graphics();
    head.beginFill(0x2A1A3A);
    head.drawEllipse(0, -22, 10, 24);
    head.endFill();
    head.beginFill(0x3D2C4D, 0.6);
    head.drawEllipse(-2, -30, 6, 14);
    head.endFill();
    xeno.addChild(head);

    // Glowing eyes
    const eye1 = new Graphics();
    eye1.beginFill(0xCC00FF);
    eye1.drawCircle(-5, -18, 3);
    eye1.endFill();
    eye1.beginFill(0xFF44FF, 0.5);
    eye1.drawCircle(-4, -19, 1.5);
    eye1.endFill();
    xeno.addChild(eye1);

    const eye2 = new Graphics();
    eye2.beginFill(0xCC00FF);
    eye2.drawCircle(5, -18, 3);
    eye2.endFill();
    eye2.beginFill(0xFF44FF, 0.5);
    eye2.drawCircle(6, -19, 1.5);
    eye2.endFill();
    xeno.addChild(eye2);

    // Body
    const body = new Graphics();
    body.beginFill(0x2A1A3A);
    body.drawRoundedRect(-9, -2, 18, 26, 6);
    body.endFill();
    body.beginFill(0x3D2C4D, 0.4);
    body.drawEllipse(0, 6, 7, 10);
    body.endFill();
    xeno.addChild(body);

    // Spiny ridges on back
    const spines = new Graphics();
    spines.beginFill(0x4A3A5A, 0.7);
    for (let i = 0; i < 4; i++) {
      const sy = -36 + i * 10;
      spines.drawEllipse(0, sy, 3, 5);
    }
    spines.endFill();
    xeno.addChild(spines);

    // Tail
    const tail = new Graphics();
    tail.lineStyle(3, 0x2A1A3A);
    tail.moveTo(0, 24);
    tail.bezierCurveTo(10, 30, 20, 35, 25, 28);
    tail.lineStyle(2, 0x2A1A3A);
    tail.bezierCurveTo(30, 22, 32, 18, 28, 15);
    xeno.addChild(tail);

    // Claws
    const claws = new Graphics();
    claws.lineStyle(2, 0x2A1A3A);
    claws.moveTo(-9, 4);
    claws.lineTo(-18, 8);
    claws.lineTo(-15, 14);
    claws.moveTo(9, 4);
    claws.lineTo(18, 8);
    claws.lineTo(15, 14);
    xeno.addChild(claws);

    this.background.addChild(xeno);

    gsap.to(xeno, {
      pixi: { y: y + 10, x: x - 5 },
      duration: 3,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
    });

    gsap.to([eye1, eye2], {
      alpha: 0.3,
      duration: 0.8,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
      repeatDelay: 2,
    });
  }

  /**
   * Bioluminescent space jellyfish floating gently
   */
  private createSpaceJellyfish(x: number, y: number): void {
    const jelly = new Container();
    jelly.position.set(x, y);
    jelly.scale.set(0.6);

    // Bell/dome
    const bell = new Graphics();
    bell.beginFill(0x4488FF, 0.25);
    bell.drawEllipse(0, -10, 16, 14);
    bell.endFill();
    bell.beginFill(0x66BBFF, 0.15);
    bell.drawEllipse(-3, -14, 8, 8);
    bell.endFill();
    bell.beginFill(0x88DDFF, 0.1);
    bell.drawCircle(-5, -16, 3);
    bell.endFill();
    jelly.addChild(bell);

    // Bioluminescent dots
    const dots = new Graphics();
    const dotColors = [0x00FFCC, 0x44FFAA, 0x88FFDD, 0x22FFBB];
    for (let i = 0; i < 6; i++) {
      const dx = (Math.random() - 0.5) * 20;
      const dy = -10 + Math.random() * 10;
      dots.beginFill(dotColors[i % dotColors.length]!, 0.5);
      dots.drawCircle(dx, dy, 1 + Math.random());
      dots.endFill();
    }
    jelly.addChild(dots);

    // Tentacles
    const tentacles = new Graphics();
    tentacles.lineStyle(1.5, 0x4488FF, 0.3);
    for (let t = 0; t < 5; t++) {
      const tx = -8 + t * 4;
      tentacles.moveTo(tx, 2);
      tentacles.bezierCurveTo(
        tx + (Math.random() - 0.5) * 8, 15,
        tx + (Math.random() - 0.5) * 10, 25,
        tx + (Math.random() - 0.5) * 6, 30 + Math.random() * 10
      );
    }
    jelly.addChild(tentacles);

    this.background.addChild(jelly);

    gsap.to(jelly, {
      pixi: { y: y - 15, x: x + 8 },
      duration: 5,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
    });

    gsap.to(dots, {
      alpha: 0.3,
      duration: 1.5,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
    });
  }

  /**
   * Cute space cat in a tiny helmet
   */
  private createSpaceCat(x: number, y: number): void {
    const cat = new Container();
    cat.position.set(x, y);
    cat.scale.set(0.6);

    const glow = new Graphics();
    glow.beginFill(0xFFAA44, 0.1);
    glow.drawCircle(0, 0, 34);
    glow.endFill();
    cat.addChild(glow);

    // Helmet dome
    const helmet = new Graphics();
    helmet.beginFill(0xDDDDEE, 0.8);
    helmet.drawCircle(0, -8, 20);
    helmet.endFill();
    helmet.beginFill(0x224466, 0.5);
    helmet.drawCircle(0, -8, 16);
    helmet.endFill();
    helmet.beginFill(0x88CCFF, 0.2);
    helmet.drawCircle(-4, -12, 7);
    helmet.endFill();
    cat.addChild(helmet);

    // Face behind visor
    const face = new Graphics();
    face.beginFill(0xFFAA55);
    face.drawCircle(0, -8, 13);
    face.endFill();
    cat.addChild(face);

    // Ears poking through helmet
    const ears = new Graphics();
    ears.beginFill(0xFFAA55);
    ears.moveTo(-10, -22); ears.lineTo(-6, -32); ears.lineTo(-2, -22); ears.closePath();
    ears.moveTo(2, -22); ears.lineTo(6, -32); ears.lineTo(10, -22); ears.closePath();
    ears.endFill();
    ears.beginFill(0xFF8899, 0.5);
    ears.moveTo(-8, -23); ears.lineTo(-6, -29); ears.lineTo(-4, -23); ears.closePath();
    ears.moveTo(4, -23); ears.lineTo(6, -29); ears.lineTo(8, -23); ears.closePath();
    ears.endFill();
    cat.addChild(ears);

    // Eyes
    const leyeC = new Graphics();
    leyeC.beginFill(0x44FF44); leyeC.drawEllipse(-5, -10, 3, 4); leyeC.endFill();
    leyeC.beginFill(0x111111); leyeC.drawEllipse(-5, -10, 1.5, 3); leyeC.endFill();
    cat.addChild(leyeC);
    const reyeC = new Graphics();
    reyeC.beginFill(0x44FF44); reyeC.drawEllipse(5, -10, 3, 4); reyeC.endFill();
    reyeC.beginFill(0x111111); reyeC.drawEllipse(5, -10, 1.5, 3); reyeC.endFill();
    cat.addChild(reyeC);

    // Nose + mouth
    const nose = new Graphics();
    nose.beginFill(0xFF6677); nose.drawCircle(0, -5, 1.5); nose.endFill();
    nose.lineStyle(1, 0x886655, 0.5);
    nose.moveTo(0, -3.5); nose.lineTo(-3, -1); nose.moveTo(0, -3.5); nose.lineTo(3, -1);
    cat.addChild(nose);

    // Body
    const body = new Graphics();
    body.beginFill(0xFFAA55);
    body.drawRoundedRect(-8, 4, 16, 18, 5);
    body.endFill();
    cat.addChild(body);

    // Tail
    const tail = new Graphics();
    tail.lineStyle(3, 0xFFAA55);
    tail.moveTo(8, 18); tail.bezierCurveTo(16, 14, 20, 8, 15, 2);
    cat.addChild(tail);

    this.background.addChild(cat);
    gsap.to(cat, { pixi: { y: y - 8, rotation: 3 }, duration: 2.5, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    gsap.to([leyeC, reyeC], { pixi: { scaleY: 0.1 }, duration: 0.12, ease: 'power2.in', yoyo: true, repeat: -1, repeatDelay: 3.5 });
  }

  /**
   * Floating helper drone/robot with blinking light
   */
  private createFloatingDrone(x: number, y: number): void {
    const drone = new Container();
    drone.position.set(x, y);
    drone.scale.set(0.5);

    const glow = new Graphics();
    glow.beginFill(0x44AAFF, 0.12);
    glow.drawCircle(0, 0, 30);
    glow.endFill();
    drone.addChild(glow);

    // Main sphere body
    const body = new Graphics();
    body.beginFill(0x778899);
    body.drawCircle(0, 0, 14);
    body.endFill();
    body.beginFill(0x8899AA, 0.5);
    body.drawCircle(-3, -4, 8);
    body.endFill();
    drone.addChild(body);

    // Lens/eye
    const lens = new Graphics();
    lens.beginFill(0x00CCFF);
    lens.drawCircle(0, -2, 6);
    lens.endFill();
    lens.beginFill(0xFFFFFF, 0.4);
    lens.drawCircle(-2, -4, 2);
    lens.endFill();
    drone.addChild(lens);

    // Antenna
    const ant = new Graphics();
    ant.lineStyle(1.5, 0x778899);
    ant.moveTo(0, -14); ant.lineTo(0, -22);
    ant.beginFill(0xFF4444, 0.8);
    ant.drawCircle(0, -23, 2);
    ant.endFill();
    drone.addChild(ant);

    // Rotors
    const rotor = new Graphics();
    rotor.lineStyle(1, 0x556677, 0.5);
    rotor.moveTo(-18, -10); rotor.lineTo(18, -10);
    drone.addChild(rotor);

    this.background.addChild(drone);
    gsap.to(drone, { pixi: { y: y - 12, x: x + 8 }, duration: 3, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    gsap.to(ant, { alpha: 0.3, duration: 0.5, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    gsap.to(rotor, { pixi: { rotation: 360 }, duration: 2, ease: 'none', repeat: -1 });
  }

  /**
   * Baby alien hatching from an egg
   */
  private createBabyAlien(x: number, y: number): void {
    const baby = new Container();
    baby.position.set(x, y);
    baby.scale.set(0.55);

    const glow = new Graphics();
    glow.beginFill(0x88FF44, 0.08);
    glow.drawCircle(0, 0, 30);
    glow.endFill();
    baby.addChild(glow);

    // Broken egg shell
    const shell = new Graphics();
    shell.beginFill(0xEEEEDD);
    shell.moveTo(-14, 4); shell.lineTo(-12, -6); shell.lineTo(-6, -8); shell.lineTo(0, -4);
    shell.lineTo(6, -8); shell.lineTo(12, -6); shell.lineTo(14, 4);
    shell.lineTo(10, 10); shell.lineTo(-10, 10); shell.closePath();
    shell.endFill();
    shell.beginFill(0xDDDDCC, 0.6);
    shell.drawEllipse(0, 8, 14, 8);
    shell.endFill();
    baby.addChild(shell);

    // Baby alien body
    const bBody = new Graphics();
    bBody.beginFill(0x88DD44);
    bBody.drawEllipse(0, -8, 8, 12);
    bBody.endFill();
    bBody.beginFill(0xAAEE66, 0.5);
    bBody.drawEllipse(-2, -12, 5, 6);
    bBody.endFill();
    baby.addChild(bBody);

    // Big cute eyes
    const beye1 = new Graphics();
    beye1.beginFill(0x111111); beye1.drawCircle(-4, -12, 4); beye1.endFill();
    beye1.beginFill(0xFFFFFF, 0.6); beye1.drawCircle(-3, -13, 1.5); beye1.endFill();
    baby.addChild(beye1);
    const beye2 = new Graphics();
    beye2.beginFill(0x111111); beye2.drawCircle(4, -12, 4); beye2.endFill();
    beye2.beginFill(0xFFFFFF, 0.6); beye2.drawCircle(5, -13, 1.5); beye2.endFill();
    baby.addChild(beye2);

    // Tiny arms waving
    const arms = new Graphics();
    arms.lineStyle(2.5, 0x88DD44);
    arms.moveTo(-8, -6); arms.lineTo(-14, -10);
    arms.moveTo(8, -6); arms.lineTo(14, -10);
    baby.addChild(arms);

    this.background.addChild(baby);
    gsap.to(baby, { pixi: { y: y - 5 }, duration: 1.8, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    gsap.to(arms, { pixi: { rotation: 8 }, duration: 0.6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    gsap.to([beye1, beye2], { pixi: { scaleY: 0.15 }, duration: 0.12, ease: 'power2.in', yoyo: true, repeat: -1, repeatDelay: 2.5 });
  }

  private createReelFrame(x: number, y: number, w: number, h: number): void {
    const padding = 14;
    const rx = x - padding;
    const ry = y - padding;
    const rw = w + padding * 2;
    const rh = h + padding * 2;
    const radius = 12;

    const shadow = new Graphics();
    shadow.beginFill(0x000000, 0.4);
    shadow.drawRoundedRect(rx + 4, ry + 4, rw, rh, radius);
    shadow.endFill();
    this.gameLayer.addChildAt(shadow, 0);

    const inner = new Graphics();
    inner.beginFill(0x0a0a18, 0.85);
    inner.drawRoundedRect(rx, ry, rw, rh, radius);
    inner.endFill();
    this.gameLayer.addChildAt(inner, 1);

    const border = new Graphics();
    border.lineStyle(3, 0xFFD700, 0.9);
    border.drawRoundedRect(rx, ry, rw, rh, radius);
    border.lineStyle(1, 0xFFD700, 0.2);
    border.drawRoundedRect(rx - 3, ry - 3, rw + 6, rh + 6, radius + 3);
    this.gameLayer.addChild(border);
  }

  private createMascot(x: number, y: number): void {
    const mascot = new Container();
    mascot.position.set(x, y);

    const glow = new Graphics();
    glow.beginFill(0x3D2C7C, 0.3);
    glow.drawCircle(30, 0, 48);
    glow.endFill();
    mascot.addChild(glow);

    const body = new Graphics();
    body.beginFill(0x6B4FBB);
    body.drawRoundedRect(5, -30, 50, 55, 15);
    body.endFill();
    body.beginFill(0x8B6FDB, 0.5);
    body.drawRoundedRect(12, -20, 36, 35, 10);
    body.endFill();
    mascot.addChild(body);

    const leftEye = new Graphics();
    leftEye.beginFill(0x00FFCC);
    leftEye.drawCircle(20, -12, 5);
    leftEye.endFill();
    leftEye.beginFill(0xFFFFFF);
    leftEye.drawCircle(21, -13, 2);
    leftEye.endFill();
    mascot.addChild(leftEye);

    const rightEye = new Graphics();
    rightEye.beginFill(0x00FFCC);
    rightEye.drawCircle(40, -12, 5);
    rightEye.endFill();
    rightEye.beginFill(0xFFFFFF);
    rightEye.drawCircle(41, -13, 2);
    rightEye.endFill();
    mascot.addChild(rightEye);

    const smile = new Graphics();
    smile.lineStyle(2, 0x00FFCC, 0.7);
    smile.arc(30, -2, 10, 0.2, Math.PI - 0.2);
    mascot.addChild(smile);

    const antenna = new Graphics();
    antenna.lineStyle(2, 0x8B6FDB);
    antenna.moveTo(30, -30);
    antenna.lineTo(30, -42);
    antenna.beginFill(0xFFD700);
    antenna.drawCircle(30, -44, 3);
    antenna.endFill();
    mascot.addChild(antenna);

    const leftArm = new Graphics();
    leftArm.beginFill(0x6B4FBB);
    leftArm.drawRoundedRect(-5, -10, 12, 8, 4);
    leftArm.endFill();
    mascot.addChild(leftArm);

    const rightArm = new Graphics();
    rightArm.beginFill(0x6B4FBB);
    rightArm.drawRoundedRect(53, -10, 12, 8, 4);
    rightArm.endFill();
    mascot.addChild(rightArm);

    gsap.to(mascot, { pixi: { y: y - 6 }, duration: 1.5, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    gsap.to([leftEye, rightEye], {
      pixi: { scaleY: 0.1 },
      duration: 0.12,
      ease: 'power2.in',
      yoyo: true,
      repeat: -1,
      repeatDelay: 3,
    });

    this.gameLayer.addChild(mascot);
  }

  // ═══════════════════════════════════════
  //  UTILITY
  // ═══════════════════════════════════════

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  destroy(): void {
    this.responsive.destroy();
    this.touchGesture.destroy();
    this.reelSet.destroy();
    this.winLines.destroy();
    this.particles.destroy();
    this.bigWin.destroy();
    this.hud.destroy();
    this.fpsMonitor.destroy();
    this.paytable.destroy();
    this.gambleModal.destroy();
    this.statsPanel.destroy();
    this.jackpotDisplay.destroy();
    this.hotColdPanel.destroy();
    this.dailyQuests.destroy();
    this.paytableEditor.destroy();
    this.themeSwitcher.destroy();
    this.achievements.destroy();
    this.energyBar.destroy();
    this.audio.destroy();
    this.app.destroy(true);
  }
}
