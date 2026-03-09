/**
 * StatsPanel — Tracks and displays player session statistics.
 * Shows total spins, biggest win, win/loss streaks, hit rate, and session profit.
 */

import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import gsap from 'gsap';

export interface SessionStats {
  totalSpins: number;
  totalWagered: number;
  totalWon: number;
  biggestWin: number;
  biggestMultiplier: number;
  currentStreak: number;
  longestWinStreak: number;
  longestLoseStreak: number;
  wins: number;
  losses: number;
  bonusTriggered: number;
  gambleWins: number;
  gambleLosses: number;
}

export class StatsPanel {
  public container: Container;
  private backdrop: Graphics;
  private panel: Container;
  private statsTexts: Map<string, Text> = new Map();
  private isOpen = false;
  private stats: SessionStats;
  private width: number;
  private height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.container = new Container();
    this.container.visible = false;
    this.container.zIndex = 150;

    this.stats = this.createDefaultStats();

    this.backdrop = new Graphics();
    this.backdrop.beginFill(0x000000, 0.7);
    this.backdrop.drawRect(0, 0, width, height);
    this.backdrop.endFill();
    this.backdrop.eventMode = 'static';
    this.backdrop.on('pointertap', () => this.hide());
    this.container.addChild(this.backdrop);

    this.panel = new Container();
    this.panel.position.set(width / 2, height / 2);
    this.container.addChild(this.panel);

    const panelW = 480;
    const panelH = 450;

    const bg = new Graphics();
    bg.beginFill(0x12122a, 0.95);
    bg.drawRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);
    bg.endFill();
    bg.lineStyle(1, 0xFFD700, 0.3);
    bg.drawRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);
    this.panel.addChild(bg);

    const title = new Text('SESSION STATISTICS', new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 20,
      fontWeight: '900',
      fill: '#FFD700',
      letterSpacing: 4,
    }));
    title.anchor.set(0.5, 0);
    title.position.set(0, -panelH / 2 + 20);
    this.panel.addChild(title);

    const closeBtn = new Container();
    closeBtn.position.set(panelW / 2 - 30, -panelH / 2 + 22);
    closeBtn.eventMode = 'static';
    closeBtn.cursor = 'pointer';
    const closeBg = new Graphics();
    closeBg.beginFill(0x1a1a2e, 0.8);
    closeBg.drawCircle(0, 0, 14);
    closeBg.endFill();
    closeBtn.addChild(closeBg);
    const closeLabel = new Text('✕', new TextStyle({ fontSize: 16, fill: '#FFFFFF', fontWeight: '600' }));
    closeLabel.anchor.set(0.5);
    closeBtn.addChild(closeLabel);
    closeBtn.on('pointertap', () => this.hide());
    this.panel.addChild(closeBtn);

    this.buildStatRows(panelW, panelH);
  }

  private buildStatRows(panelW: number, panelH: number): void {
    const startY = -panelH / 2 + 60;
    const rowHeight = 30;
    const leftX = -panelW / 2 + 30;
    const rightX = panelW / 2 - 30;

    const labelStyle = new TextStyle({
      fontFamily: 'Inter, sans-serif',
      fontSize: 13,
      fill: 'rgba(255,255,255,0.6)',
    });

    const valueStyle = new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 13,
      fontWeight: '600',
      fill: '#FFFFFF',
    });

    const rows: { key: string; label: string }[] = [
      { key: 'totalSpins', label: 'Total Spins' },
      { key: 'totalWagered', label: 'Total Wagered' },
      { key: 'totalWon', label: 'Total Won' },
      { key: 'sessionProfit', label: 'Session Profit' },
      { key: 'hitRate', label: 'Hit Rate' },
      { key: 'biggestWin', label: 'Biggest Win' },
      { key: 'biggestMultiplier', label: 'Biggest Multiplier' },
      { key: 'longestWinStreak', label: 'Longest Win Streak' },
      { key: 'longestLoseStreak', label: 'Longest Loss Streak' },
      { key: 'bonusTriggered', label: 'Bonus Triggered' },
      { key: 'gambleRecord', label: 'Gamble Record' },
      { key: 'rtp', label: 'Session RTP' },
    ];

    rows.forEach((row, i) => {
      const y = startY + i * rowHeight;

      if (i > 0 && i % 4 === 0) {
        const divider = new Graphics();
        divider.beginFill(0xFFD700, 0.1);
        divider.drawRect(leftX, y - 5, panelW - 60, 1);
        divider.endFill();
        this.panel.addChild(divider);
      }

      const label = new Text(row.label, labelStyle);
      label.position.set(leftX, y);
      this.panel.addChild(label);

      const value = new Text('--', valueStyle.clone());
      value.anchor.set(1, 0);
      value.position.set(rightX, y);
      this.panel.addChild(value);

      this.statsTexts.set(row.key, value);
    });
  }

  recordSpin(betAmount: number): void {
    this.stats.totalSpins++;
    this.stats.totalWagered += betAmount;
  }

  recordWin(amount: number, betAmount: number): void {
    this.stats.totalWon += amount;
    this.stats.wins++;

    if (amount > this.stats.biggestWin) {
      this.stats.biggestWin = amount;
    }

    const multiplier = amount / betAmount;
    if (multiplier > this.stats.biggestMultiplier) {
      this.stats.biggestMultiplier = multiplier;
    }

    if (this.stats.currentStreak >= 0) {
      this.stats.currentStreak++;
    } else {
      this.stats.currentStreak = 1;
    }

    if (this.stats.currentStreak > this.stats.longestWinStreak) {
      this.stats.longestWinStreak = this.stats.currentStreak;
    }
  }

  recordLoss(): void {
    this.stats.losses++;
    if (this.stats.currentStreak <= 0) {
      this.stats.currentStreak--;
    } else {
      this.stats.currentStreak = -1;
    }
    const absStreak = Math.abs(this.stats.currentStreak);
    if (absStreak > this.stats.longestLoseStreak) {
      this.stats.longestLoseStreak = absStreak;
    }
  }

  recordBonus(): void {
    this.stats.bonusTriggered++;
  }

  recordGamble(won: boolean): void {
    if (won) this.stats.gambleWins++;
    else this.stats.gambleLosses++;
  }

  private refreshDisplay(): void {
    const s = this.stats;
    const profit = s.totalWon - s.totalWagered;
    const hitRate = s.totalSpins > 0 ? (s.wins / s.totalSpins * 100) : 0;
    const rtp = s.totalWagered > 0 ? (s.totalWon / s.totalWagered * 100) : 0;

    this.setText('totalSpins', String(s.totalSpins));
    this.setText('totalWagered', `$${s.totalWagered.toFixed(2)}`);
    this.setText('totalWon', `$${s.totalWon.toFixed(2)}`);

    const profitText = this.statsTexts.get('sessionProfit');
    if (profitText) {
      profitText.text = `${profit >= 0 ? '+' : ''}$${profit.toFixed(2)}`;
      profitText.style.fill = profit >= 0 ? '#00FF88' : '#FF4444';
    }

    this.setText('hitRate', `${hitRate.toFixed(1)}%`);
    this.setText('biggestWin', `$${s.biggestWin.toFixed(2)}`);
    this.setText('biggestMultiplier', `${s.biggestMultiplier.toFixed(1)}x`);
    this.setText('longestWinStreak', String(s.longestWinStreak));
    this.setText('longestLoseStreak', String(s.longestLoseStreak));
    this.setText('bonusTriggered', String(s.bonusTriggered));
    this.setText('gambleRecord', `${s.gambleWins}W / ${s.gambleLosses}L`);

    const rtpText = this.statsTexts.get('rtp');
    if (rtpText) {
      rtpText.text = `${rtp.toFixed(1)}%`;
      rtpText.style.fill = rtp >= 96 ? '#00FF88' : rtp >= 90 ? '#FFD700' : '#FF4444';
    }
  }

  private setText(key: string, value: string): void {
    const text = this.statsTexts.get(key);
    if (text) text.text = value;
  }

  show(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.refreshDisplay();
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

  hide(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    gsap.to(this.backdrop, { alpha: 0, duration: 0.2 });
    gsap.to(this.panel, {
      alpha: 0,
      pixi: { scaleX: 0.9, scaleY: 0.9 },
      duration: 0.2,
      onComplete: () => { this.container.visible = false; },
    });
  }

  getStats(): SessionStats {
    return { ...this.stats };
  }

  private createDefaultStats(): SessionStats {
    return {
      totalSpins: 0,
      totalWagered: 0,
      totalWon: 0,
      biggestWin: 0,
      biggestMultiplier: 0,
      currentStreak: 0,
      longestWinStreak: 0,
      longestLoseStreak: 0,
      wins: 0,
      losses: 0,
      bonusTriggered: 0,
      gambleWins: 0,
      gambleLosses: 0,
    };
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
