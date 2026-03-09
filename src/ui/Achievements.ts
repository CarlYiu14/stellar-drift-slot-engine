/**
 * Achievements — Honor badges earned by hitting milestones.
 * Persists to localStorage. Demonstrates complex state management
 * and reward-driven UI patterns.
 */

import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import gsap from 'gsap';

interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  target: number;
  progress: number;
  unlocked: boolean;
}

const STORAGE_KEY = 'stellar_achievements';

const ACHIEVEMENT_DEFS: Omit<Achievement, 'progress' | 'unlocked'>[] = [
  { id: 'spin_100', title: 'Frequent Flyer', description: 'Complete 100 spins', icon: '🚀', target: 100 },
  { id: 'spin_500', title: 'Orbit Master', description: 'Complete 500 spins', icon: '🌍', target: 500 },
  { id: 'win_50', title: 'Lucky Star', description: 'Win 50 times', icon: '⭐', target: 50 },
  { id: 'big_win_5', title: 'Supernova', description: 'Get 5 Big Wins', icon: '💥', target: 5 },
  { id: 'bonus_3', title: 'Warp Drive', description: 'Trigger 3 Free Spin rounds', icon: '🌀', target: 3 },
  { id: 'gamble_win_3', title: 'Daredevil', description: 'Win gamble 3 times', icon: '🎲', target: 3 },
  { id: 'balance_5000', title: 'Space Tycoon', description: 'Reach $5,000 balance', icon: '💰', target: 5000 },
  { id: 'level_5', title: 'Commander', description: 'Reach Energy Level 5', icon: '🎖️', target: 5 },
];

export class Achievements {
  public container: Container;
  private achievements: Achievement[];
  private backdrop: Graphics;
  private panel: Container;
  private toastContainer: Container;

  private dw: number;
  private dh: number;

  constructor(dw: number, dh: number) {
    this.dw = dw;
    this.dh = dh;
    this.container = new Container();
    this.container.zIndex = 5000;
    this.achievements = this.loadFromStorage();

    this.backdrop = new Graphics();
    this.backdrop.beginFill(0x000000, 0.6);
    this.backdrop.drawRect(0, 0, dw, dh);
    this.backdrop.endFill();
    this.backdrop.eventMode = 'static';
    this.backdrop.on('pointertap', () => this.hide());
    this.container.addChild(this.backdrop);

    this.panel = new Container();
    this.container.addChild(this.panel);

    this.toastContainer = new Container();
    this.toastContainer.zIndex = 9999;

    this.container.visible = false;
  }

  getToastContainer(): Container {
    return this.toastContainer;
  }

  private loadFromStorage(): Achievement[] {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Record<string, { progress: number; unlocked: boolean }>;
      return ACHIEVEMENT_DEFS.map(def => ({
        ...def,
        progress: saved[def.id]?.progress ?? 0,
        unlocked: saved[def.id]?.unlocked ?? false,
      }));
    } catch {
      return ACHIEVEMENT_DEFS.map(def => ({ ...def, progress: 0, unlocked: false }));
    }
  }

  private saveToStorage(): void {
    try {
      const data: Record<string, { progress: number; unlocked: boolean }> = {};
      for (const a of this.achievements) {
        data[a.id] = { progress: a.progress, unlocked: a.unlocked };
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch { /* ignore */ }
  }

  private updateAchievement(id: string, value: number): void {
    const a = this.achievements.find(x => x.id === id);
    if (!a || a.unlocked) return;
    a.progress = Math.max(a.progress, value);
    if (a.progress >= a.target && !a.unlocked) {
      a.unlocked = true;
      this.showToast(a);
    }
    this.saveToStorage();
  }

  private incrementAchievement(id: string, amount = 1): void {
    const a = this.achievements.find(x => x.id === id);
    if (!a || a.unlocked) return;
    a.progress += amount;
    if (a.progress >= a.target) {
      a.unlocked = true;
      this.showToast(a);
    }
    this.saveToStorage();
  }

  recordSpin(): void { this.incrementAchievement('spin_100'); this.incrementAchievement('spin_500'); }
  recordWin(): void { this.incrementAchievement('win_50'); }
  recordBigWin(): void { this.incrementAchievement('big_win_5'); }
  recordBonus(): void { this.incrementAchievement('bonus_3'); }
  recordGambleWin(): void { this.incrementAchievement('gamble_win_3'); }
  recordBalance(balance: number): void { this.updateAchievement('balance_5000', balance); }
  recordLevel(level: number): void { this.updateAchievement('level_5', level); }

  private showToast(a: Achievement): void {
    const toast = new Graphics();
    toast.beginFill(0x1a1a3a, 0.95);
    toast.drawRoundedRect(0, 0, 280, 50, 8);
    toast.endFill();
    toast.lineStyle(1, 0xFFD700, 0.6);
    toast.drawRoundedRect(0, 0, 280, 50, 8);

    const icon = new Text(a.icon, new TextStyle({ fontSize: 22 }));
    icon.position.set(10, 12);
    toast.addChild(icon);

    const title = new Text(`${a.title} Unlocked!`, new TextStyle({
      fontFamily: 'Outfit, sans-serif', fontSize: 13, fontWeight: '700', fill: '#FFD700',
    }));
    title.position.set(42, 6);
    toast.addChild(title);

    const desc = new Text(a.description, new TextStyle({
      fontFamily: 'Outfit, sans-serif', fontSize: 10, fill: '#AAAACC',
    }));
    desc.position.set(42, 26);
    toast.addChild(desc);

    toast.position.set(this.dw / 2 - 140, -60);
    this.toastContainer.addChild(toast);

    gsap.fromTo(toast.position, { y: -60 }, { y: 10, duration: 0.4, ease: 'back.out(2)' });
    gsap.to(toast, { alpha: 0, delay: 3, duration: 0.5, onComplete: () => {
      this.toastContainer.removeChild(toast);
      toast.destroy({ children: true });
    }});
  }

  show(): void {
    this.refreshPanel();
    this.container.visible = true;
    this.container.alpha = 0;
    gsap.to(this.container, { alpha: 1, duration: 0.2, ease: 'power2.out' });
  }

  hide(): void {
    gsap.to(this.container, { alpha: 0, duration: 0.2, onComplete: () => { this.container.visible = false; } });
  }

  private refreshPanel(): void {
    while (this.panel.children.length > 0) this.panel.removeChildAt(0);

    const pw = 380;
    const ph = 420;
    const px = (this.dw - pw) / 2;
    const py = (this.dh - ph) / 2;

    const bg = new Graphics();
    bg.beginFill(0x0d0d2a, 0.95);
    bg.drawRoundedRect(px, py, pw, ph, 14);
    bg.endFill();
    bg.lineStyle(2, 0xFFD700, 0.4);
    bg.drawRoundedRect(px, py, pw, ph, 14);
    this.panel.addChild(bg);

    const title = new Text('ACHIEVEMENTS', new TextStyle({
      fontFamily: 'Orbitron, sans-serif', fontSize: 16, fontWeight: '700',
      fill: '#FFD700', letterSpacing: 3,
    }));
    title.anchor.set(0.5, 0);
    title.position.set(this.dw / 2, py + 14);
    this.panel.addChild(title);

    const unlocked = this.achievements.filter(a => a.unlocked).length;
    const total = this.achievements.length;
    const counter = new Text(`${unlocked}/${total}`, new TextStyle({
      fontFamily: 'Outfit, sans-serif', fontSize: 12, fill: '#88AAFF',
    }));
    counter.position.set(px + pw - 50, py + 16);
    this.panel.addChild(counter);

    this.achievements.forEach((a, i) => {
      const row = new Graphics();
      const rowY = py + 46 + i * 44;
      row.beginFill(a.unlocked ? 0x223344 : 0x111122, 0.6);
      row.drawRoundedRect(px + 12, rowY, pw - 24, 38, 6);
      row.endFill();
      this.panel.addChild(row);

      const icon = new Text(a.icon, new TextStyle({ fontSize: 18 }));
      icon.position.set(px + 22, rowY + 8);
      this.panel.addChild(icon);

      const name = new Text(a.title, new TextStyle({
        fontFamily: 'Outfit, sans-serif', fontSize: 12, fontWeight: '600',
        fill: a.unlocked ? '#FFD700' : '#666688',
      }));
      name.position.set(px + 48, rowY + 4);
      this.panel.addChild(name);

      const desc = new Text(a.description, new TextStyle({
        fontFamily: 'Outfit, sans-serif', fontSize: 9, fill: '#8888AA',
      }));
      desc.position.set(px + 48, rowY + 20);
      this.panel.addChild(desc);

      const pct = Math.min(a.progress / a.target, 1);
      const barWidth = 80;
      const barBg = new Graphics();
      barBg.beginFill(0x333355, 0.6);
      barBg.drawRoundedRect(px + pw - 108, rowY + 12, barWidth, 10, 3);
      barBg.endFill();
      this.panel.addChild(barBg);

      if (pct > 0) {
        const barFill = new Graphics();
        barFill.beginFill(a.unlocked ? 0xFFD700 : 0x4488FF);
        barFill.drawRoundedRect(px + pw - 108, rowY + 12, barWidth * pct, 10, 3);
        barFill.endFill();
        this.panel.addChild(barFill);
      }

      if (a.unlocked) {
        const check = new Text('✓', new TextStyle({ fontSize: 11, fill: '#00FF88' }));
        check.position.set(px + pw - 22, rowY + 10);
        this.panel.addChild(check);
      }
    });
  }

  destroy(): void {
    this.container.destroy({ children: true });
    this.toastContainer.destroy({ children: true });
  }
}
