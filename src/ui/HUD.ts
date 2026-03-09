/**
 * HUD — Transparent overlay with balance, bet, cumulative win tracker,
 * green SPIN / red STOP button, auto-spin toggle, and balance top-up from WIN.
 * No separated bar — floats over the starry background.
 */

import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import gsap from 'gsap';
import type { EventBus } from '../core/EventBus.ts';

export class HUD {
  public container: Container;
  private balanceText: Text;
  private betText: Text;
  private winText: Text;
  private spinButton: Container;
  private spinButtonBg: Graphics;
  private spinButtonLabel: Text;
  private spinPulse: gsap.core.Tween | null = null;
  private betUpBtn: Container;
  private betDownBtn: Container;
  private balanceTopUpBtn: Container;
  private autoSpinBtn: Container;
  private autoSpinActive = false;
  private currentBet = 1;
  private currentBalance = 5000;
  private cumulativeWin = 0;
  private isSpinning = false;
  private eventBus: EventBus;
  private designWidth: number;

  // Bet levels — capped at $1000
  private static readonly BASE_BETS = [
    0.10, 0.25, 0.50, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000
  ];
  private static readonly MAX_BET = 1000;

  constructor(eventBus: EventBus, designWidth: number) {
    this.eventBus = eventBus;
    this.designWidth = designWidth;
    this.container = new Container();

    // ─── Info texts ───
    const labelStyle = new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 11,
      fontWeight: '600',
      fill: 'rgba(255,255,255,0.5)',
      letterSpacing: 2,
      align: 'center',
    });

    const valueStyle = new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 22,
      fontWeight: '700',
      fill: '#FFFFFF',
      align: 'center',
    });

    // ─── Balance (left) ───
    const balanceLabel = new Text('BALANCE', labelStyle);
    balanceLabel.anchor.set(0.5, 0);
    balanceLabel.position.set(100, 8);
    this.container.addChild(balanceLabel);

    this.balanceText = new Text('$5,000.00', valueStyle);
    this.balanceText.anchor.set(0.5, 0);
    this.balanceText.position.set(100, 28);
    this.container.addChild(this.balanceText);

    // Balance top-up button (+) — add WIN money to BALANCE
    this.balanceTopUpBtn = this.createSmallButton('+', 190, 38);
    this.container.addChild(this.balanceTopUpBtn);
    this.balanceTopUpBtn.on('pointertap', () => this.topUpBalance());
    this.balanceTopUpBtn.visible = false; // Hidden initially (WIN is 0)

    // ─── Bet (left-center) ───
    const betLabel = new Text('BET', labelStyle);
    betLabel.anchor.set(0.5, 0);
    betLabel.position.set(300, 8);
    this.container.addChild(betLabel);

    this.betText = new Text(`$${this.currentBet.toFixed(2)}`, valueStyle);
    this.betText.anchor.set(0.5, 0);
    this.betText.position.set(300, 28);
    this.container.addChild(this.betText);

    // Bet up/down buttons (spread wider to avoid overlapping text)
    this.betDownBtn = this.createSmallButton('−', 230, 38);
    this.container.addChild(this.betDownBtn);
    this.betDownBtn.on('pointertap', () => this.changeBet('down'));

    this.betUpBtn = this.createSmallButton('+', 370, 38);
    this.container.addChild(this.betUpBtn);
    this.betUpBtn.on('pointertap', () => this.changeBet('up'));

    // ─── Win (right) — cumulative profit/loss ───
    const winLabel = new Text('WIN', labelStyle);
    winLabel.anchor.set(0.5, 0);
    winLabel.position.set(designWidth - 100, 8);
    this.container.addChild(winLabel);

    const winValueStyle = new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 22,
      fontWeight: '700',
      fill: '#FFD700',
      align: 'center',
    });
    this.winText = new Text('$0.00', winValueStyle);
    this.winText.anchor.set(0.5, 0);
    this.winText.position.set(designWidth - 100, 28);
    this.container.addChild(this.winText);

    // ─── Spin Button (center, raised higher) ───
    this.spinButton = new Container();
    this.spinButton.position.set(designWidth / 2, 18);
    this.spinButton.eventMode = 'static';
    this.spinButton.cursor = 'pointer';

    this.spinButtonBg = new Graphics();
    this.drawSpinButtonBg(false);
    this.spinButton.addChild(this.spinButtonBg);

    this.spinButtonLabel = new Text('SPIN', new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 18,
      fill: '#FFFFFF',
      fontWeight: '900',
      letterSpacing: 2,
    }));
    this.spinButtonLabel.anchor.set(0.5);
    this.spinButton.addChild(this.spinButtonLabel);

    this.spinButton.on('pointertap', () => this.onSpinClick());
    this.container.addChild(this.spinButton);

    // Start idle pulse
    this.startIdlePulse();

    // ─── Auto-Spin Button ───
    this.autoSpinBtn = this.createSmallButton('AUTO', designWidth / 2 + 70, 18, true);
    this.container.addChild(this.autoSpinBtn);
    this.autoSpinBtn.on('pointertap', () => this.toggleAutoSpin());
  }

  // ─── Public API ───

  updateBalance(balance: number): void {
    this.currentBalance = balance;
    this.balanceText.text = `$${balance.toFixed(2)}`;

    // If balance can't cover current bet, disable spin
    if (balance < this.currentBet) {
      this.setEnabled(false);
      if (this.autoSpinActive) {
        this.deactivateAutoSpin();
      }
    } else {
      this.setEnabled(true);
    }
  }

  /**
   * Update the cumulative win tracker.
   * Positive = profit, negative = loss. Does NOT reset per spin.
   */
  updateCumulativeWin(delta: number): void {
    this.cumulativeWin += delta;
    this.renderWinText();
    this.updateTopUpVisibility();

    if (delta > 0) {
      gsap.fromTo(this.winText, { pixi: { scaleX: 1.3, scaleY: 1.3 } }, {
        pixi: { scaleX: 1, scaleY: 1 },
        duration: 0.3,
        ease: 'back.out(2)',
      });
    }
  }

  /**
   * Deduct bet from cumulative win (called when spin starts).
   */
  recordBetDeduction(): void {
    this.cumulativeWin -= this.currentBet;
    this.renderWinText();
    this.updateTopUpVisibility();
  }

  /**
   * Add win amount to cumulative win (called when payout received).
   */
  recordWinPayout(amount: number): void {
    this.cumulativeWin += amount;
    this.renderWinText();
    this.updateTopUpVisibility();

    if (amount > 0) {
      gsap.fromTo(this.winText, { pixi: { scaleX: 1.3, scaleY: 1.3 } }, {
        pixi: { scaleX: 1, scaleY: 1 },
        duration: 0.3,
        ease: 'back.out(2)',
      });
    }
  }

  getCumulativeWin(): number {
    return this.cumulativeWin;
  }

  private renderWinText(): void {
    const absVal = Math.abs(this.cumulativeWin).toFixed(2);
    if (this.cumulativeWin < 0) {
      this.winText.text = `-$${absVal}`;
      this.winText.style.fill = '#FF4444';
    } else {
      this.winText.text = `$${absVal}`;
      this.winText.style.fill = '#FFD700';
    }
  }

  setSpinning(spinning: boolean): void {
    this.isSpinning = spinning;
    this.drawSpinButtonBg(spinning);
    this.spinButtonLabel.text = spinning ? 'STOP' : 'SPIN';
    this.spinButtonLabel.style.fill = '#FFFFFF';

    if (spinning) {
      this.stopIdlePulse();
    } else {
      this.startIdlePulse();
    }
  }

  setEnabled(enabled: boolean): void {
    this.spinButton.eventMode = enabled ? 'static' : 'none';
    this.spinButton.alpha = enabled ? 1 : 0.4;
  }

  getBetAmount(): number {
    return this.currentBet;
  }

  getAutoSpinActive(): boolean {
    return this.autoSpinActive;
  }

  /** Externally deactivate auto-spin */
  deactivateAutoSpin(): void {
    if (!this.autoSpinActive) return;
    this.autoSpinActive = false;
    this.updateAutoSpinVisual();
  }

  /** Reset HUD to initial defaults */
  reset(balance: number, bet: number): void {
    this.currentBet = bet;
    this.currentBalance = balance;
    this.cumulativeWin = 0;
    this.balanceText.text = `$${balance.toFixed(2)}`;
    this.betText.text = `$${bet.toFixed(2)}`;
    this.renderWinText();
    this.updateTopUpVisibility();
    this.isSpinning = false;
    this.setSpinning(false);
    this.setEnabled(true);
    if (this.autoSpinActive) {
      this.deactivateAutoSpin();
    }
  }

  // ─── Private ───

  private onSpinClick(): void {
    if (this.isSpinning) {
      this.eventBus.emit('ui:stop-button');
    } else {
      this.eventBus.emit('ui:spin-button');
    }
    // Tap feedback
    gsap.fromTo(this.spinButton, { pixi: { scaleX: 0.9, scaleY: 0.9 } }, {
      pixi: { scaleX: 1, scaleY: 1 },
      duration: 0.15,
      ease: 'back.out(3)',
    });
  }

  private changeBet(direction: 'up' | 'down'): void {
    if (this.isSpinning) return;

    const newBet = this.getClosestBet(this.currentBet, direction, HUD.MAX_BET);
    if (newBet === this.currentBet) return;

    this.currentBet = newBet;
    this.betText.text = `$${this.currentBet.toFixed(2)}`;
    this.eventBus.emit('bet:changed', { betAmount: this.currentBet });

    if (this.currentBalance < this.currentBet) {
      this.setEnabled(false);
    } else {
      this.setEnabled(true);
    }

    gsap.fromTo(this.betText, { pixi: { scaleX: 1.2, scaleY: 1.2 } }, {
      pixi: { scaleX: 1, scaleY: 1 },
      duration: 0.2,
      ease: 'back.out(2)',
    });
  }

  private getClosestBet(current: number, direction: 'up' | 'down', maxBet?: number): number {
    const bets = HUD.BASE_BETS;
    const cap = maxBet ?? Infinity;

    if (direction === 'up') {
      for (const b of bets) {
        if (b > current && b <= cap) return b;
      }
      return current;
    } else {
      for (let i = bets.length - 1; i >= 0; i--) {
        if (bets[i]! < current) return bets[i]!;
      }
      return current;
    }
  }

  /** Transfer WIN money to BALANCE */
  private topUpBalance(): void {
    if (this.isSpinning) return;
    if (this.cumulativeWin < 0.10) return;

    const amount = this.cumulativeWin;
    this.cumulativeWin = 0;
    this.currentBalance += amount;
    this.balanceText.text = `$${this.currentBalance.toFixed(2)}`;
    this.renderWinText();
    this.updateTopUpVisibility();

    this.eventBus.emit('balance:updated', { balance: this.currentBalance });

    // Re-enable spin if needed
    if (this.currentBalance >= this.currentBet) {
      this.setEnabled(true);
    }

    // Visual feedback
    gsap.fromTo(this.balanceText, { pixi: { scaleX: 1.2, scaleY: 1.2 } }, {
      pixi: { scaleX: 1, scaleY: 1 },
      duration: 0.3,
      ease: 'back.out(2)',
    });
  }

  private updateTopUpVisibility(): void {
    this.balanceTopUpBtn.visible = this.cumulativeWin >= 0.10;
  }

  private toggleAutoSpin(): void {
    this.autoSpinActive = !this.autoSpinActive;
    this.updateAutoSpinVisual();
    this.eventBus.emit('ui:autospin-toggle', { enabled: this.autoSpinActive });

    // If activating auto-spin, immediately trigger spin
    if (this.autoSpinActive && !this.isSpinning && this.currentBalance >= this.currentBet) {
      this.eventBus.emit('ui:spin-button');
    }
  }

  private updateAutoSpinVisual(): void {
    const bg = this.autoSpinBtn.getChildAt(0) as Graphics;
    bg.clear();
    bg.beginFill(this.autoSpinActive ? 0xFFD700 : 0x0a0a1a, this.autoSpinActive ? 0.9 : 0.5);
    bg.drawRoundedRect(-25, -15, 50, 30, 8);
    bg.endFill();
    bg.lineStyle(1, 0xFFD700, this.autoSpinActive ? 0.8 : 0.3);
    bg.drawRoundedRect(-25, -15, 50, 30, 8);

    const label = this.autoSpinBtn.getChildAt(1) as Text;
    label.style.fill = this.autoSpinActive ? '#0a0a1a' : '#ffffff';
  }

  private createSmallButton(text: string, x: number, y: number, wide = false): Container {
    const btn = new Container();
    btn.position.set(x, y);
    btn.eventMode = 'static';
    btn.cursor = 'pointer';

    const w = wide ? 50 : 28;
    const bg = new Graphics();
    bg.beginFill(0x0a0a1a, 0.5);
    bg.drawRoundedRect(-w / 2, -15, w, 30, 8);
    bg.endFill();
    bg.lineStyle(1, 0xFFD700, 0.3);
    bg.drawRoundedRect(-w / 2, -15, w, 30, 8);
    btn.addChild(bg);

    const label = new Text(text, new TextStyle({
      fontFamily: 'Inter, sans-serif',
      fontSize: wide ? 10 : 16,
      fontWeight: '600',
      fill: '#ffffff',
    }));
    label.anchor.set(0.5);
    btn.addChild(label);

    return btn;
  }

  /** Green for SPIN, Red for STOP */
  private drawSpinButtonBg(spinning: boolean): void {
    this.spinButtonBg.clear();
    const radius = 34;

    if (spinning) {
      // Red STOP
      this.spinButtonBg.beginFill(0xCC2222);
      this.spinButtonBg.drawCircle(0, 0, radius);
      this.spinButtonBg.endFill();
      // Outer ring
      this.spinButtonBg.lineStyle(3, 0xFF4444, 0.5);
      this.spinButtonBg.drawCircle(0, 0, radius + 4);
    } else {
      // Green SPIN
      this.spinButtonBg.beginFill(0x2E8B2E);
      this.spinButtonBg.drawCircle(0, 0, radius);
      this.spinButtonBg.endFill();
      // Lighter inner highlight
      this.spinButtonBg.beginFill(0x3CB43C, 0.5);
      this.spinButtonBg.drawCircle(0, -4, radius - 8);
      this.spinButtonBg.endFill();
      // Outer golden ring
      this.spinButtonBg.lineStyle(3, 0xFFD700, 0.6);
      this.spinButtonBg.drawCircle(0, 0, radius + 4);
    }
  }

  private startIdlePulse(): void {
    this.stopIdlePulse();
    this.spinPulse = gsap.to(this.spinButton, {
      pixi: { scaleX: 1.06, scaleY: 1.06 },
      duration: 0.8,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
    });
  }

  private stopIdlePulse(): void {
    this.spinPulse?.kill();
    this.spinPulse = null;
    gsap.set(this.spinButton, { pixi: { scaleX: 1, scaleY: 1 } });
  }

  destroy(): void {
    this.stopIdlePulse();
    this.container.destroy({ children: true });
  }
}
