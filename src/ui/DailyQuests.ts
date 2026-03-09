import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import gsap from 'gsap';

export interface Quest {
  id: string;
  title: string;
  target: number;
  progress: number;
  completed: boolean;
}

const STORAGE_PREFIX = 'stellar_quests_';
const PANEL_W = 420;
const PANEL_H = 380;

const QUESTS: Omit<Quest, 'progress' | 'completed'>[] = [
  { id: 'spin_50', title: 'Spin 50 times', target: 50 },
  { id: 'win_10', title: 'Win 10 times', target: 10 },
  { id: 'trigger_bonus', title: 'Trigger Free Spins', target: 1 },
  { id: 'win_100', title: 'Win $100 total', target: 100 },
  { id: 'gamble_win', title: 'Win a Gamble round', target: 1 },
];

function getDateKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export class DailyQuests {
  public container: Container;
  private width: number;
  private height: number;
  private backdrop: Graphics;
  private panel: Container;
  private quests: Quest[] = [];
  private questRows: { title: Text; bar: Graphics; count: Text; check: Text }[] = [];

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.container = new Container();
    this.container.visible = false;
    this.container.alpha = 0;
    this.container.zIndex = 140;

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

    const panelBg = new Graphics();
    panelBg.beginFill(0x12122a, 0.95);
    panelBg.drawRoundedRect(-PANEL_W / 2, -PANEL_H / 2, PANEL_W, PANEL_H, 16);
    panelBg.endFill();
    panelBg.lineStyle(2, 0xFFD700, 0.6);
    panelBg.drawRoundedRect(-PANEL_W / 2, -PANEL_H / 2, PANEL_W, PANEL_H, 16);
    this.panel.addChild(panelBg);

    const title = new Text('DAILY QUESTS', new TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: 20,
      fontWeight: '700',
      fill: '#FFD700',
      letterSpacing: 3,
    }));
    title.anchor.set(0.5, 0);
    title.position.set(0, -PANEL_H / 2 + 20);
    this.panel.addChild(title);

    const closeBtn = new Container();
    closeBtn.position.set(PANEL_W / 2 - 28, -PANEL_H / 2 + 22);
    closeBtn.eventMode = 'static';
    closeBtn.cursor = 'pointer';
    const closeBg = new Graphics();
    closeBg.beginFill(0x1a1a2e, 0.9);
    closeBg.drawCircle(0, 0, 14);
    closeBg.endFill();
    closeBg.lineStyle(1, 0xFFD700, 0.4);
    closeBg.drawCircle(0, 0, 14);
    closeBtn.addChild(closeBg);
    const closeLabel = new Text('✕', new TextStyle({
      fontSize: 16,
      fill: '#FFFFFF',
      fontWeight: '600',
    }));
    closeLabel.anchor.set(0.5);
    closeBtn.addChild(closeLabel);
    closeBtn.on('pointertap', () => this.hide());
    this.panel.addChild(closeBtn);

    this.loadQuests();
    this.buildQuestRows();
  }

  private loadQuests(): void {
    const key = STORAGE_PREFIX + getDateKey();
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const stored = JSON.parse(raw) as Quest[];
        if (Array.isArray(stored) && stored.length === QUESTS.length) {
          this.quests = stored;
          return;
        }
      }
    } catch {
      /* ignore */
    }
    this.quests = QUESTS.map(q => ({
      ...q,
      progress: 0,
      completed: false,
    }));
  }

  private saveQuests(): void {
    try {
      localStorage.setItem(STORAGE_PREFIX + getDateKey(), JSON.stringify(this.quests));
    } catch {
      /* ignore */
    }
  }

  private buildQuestRows(): void {
    const startY = -PANEL_H / 2 + 70;
    const rowH = 52;
    const barW = 200;
    const barH = 12;

    for (let i = 0; i < this.quests.length; i++) {
      const y = startY + i * rowH;

      const title = new Text('', new TextStyle({
        fontFamily: 'Inter, sans-serif',
        fontSize: 13,
        fill: '#FFFFFF',
      }));
      title.position.set(-PANEL_W / 2 + 24, y);
      this.panel.addChild(title);

      const barBg = new Graphics();
      barBg.position.set(-PANEL_W / 2 + 24, y + 22);
      this.panel.addChild(barBg);

      const barFill = new Graphics();
      barFill.position.set(-PANEL_W / 2 + 24, y + 22);
      this.panel.addChild(barFill);

      const count = new Text('0/0', new TextStyle({
        fontFamily: 'Orbitron, sans-serif',
        fontSize: 11,
        fill: '#FFD700',
      }));
      count.position.set(-PANEL_W / 2 + 24 + barW + 12, y + 18);
      this.panel.addChild(count);

      const check = new Text('✓', new TextStyle({
        fontFamily: 'Inter, sans-serif',
        fontSize: 18,
        fill: '#4ADE80',
        fontWeight: '700',
      }));
      check.position.set(PANEL_W / 2 - 36, y + 8);
      check.visible = false;
      this.panel.addChild(check);

      this.questRows.push({
        title,
        bar: barFill,
        count,
        check,
      });
    }
  }

  private refreshDisplay(): void {
    for (let i = 0; i < this.quests.length; i++) {
      const q = this.quests[i]!;
      const row = this.questRows[i]!;
      row.title.text = q.title;
      row.count.text = `${q.progress}/${q.target}`;
      row.check.visible = q.completed;

      const barX = -PANEL_W / 2 + 24;
      const barY = -PANEL_H / 2 + 70 + i * 52 + 22;
      const barW = 200;
      const barH = 12;
      const pct = q.target > 0 ? Math.min(1, q.progress / q.target) : 0;
      const fillW = barW * pct;

      row.bar.clear();
      if (fillW > 0) {
        row.bar.beginFill(0xFFD700, 0.9);
        row.bar.drawRoundedRect(0, 0, fillW, barH, 6);
        row.bar.endFill();
      }
    }
  }

  recordSpin(): void {
    const q = this.quests.find(x => x.id === 'spin_50');
    if (q && !q.completed) {
      q.progress++;
      if (q.progress >= q.target) q.completed = true;
      this.saveQuests();
      this.refreshDisplay();
    }
  }

  recordWin(amount: number): void {
    const win10 = this.quests.find(x => x.id === 'win_10');
    if (win10 && !win10.completed) {
      win10.progress++;
      if (win10.progress >= win10.target) win10.completed = true;
    }
    const win100 = this.quests.find(x => x.id === 'win_100');
    if (win100 && !win100.completed) {
      win100.progress += amount;
      if (win100.progress >= win100.target) {
        win100.progress = win100.target;
        win100.completed = true;
      }
    }
    this.saveQuests();
    this.refreshDisplay();
  }

  recordBonus(): void {
    const q = this.quests.find(x => x.id === 'trigger_bonus');
    if (q && !q.completed) {
      q.progress = 1;
      q.completed = true;
      this.saveQuests();
      this.refreshDisplay();
    }
  }

  recordGambleWin(): void {
    const q = this.quests.find(x => x.id === 'gamble_win');
    if (q && !q.completed) {
      q.progress = 1;
      q.completed = true;
      this.saveQuests();
      this.refreshDisplay();
    }
  }

  show(): void {
    this.loadQuests();
    this.refreshDisplay();
    this.container.visible = true;
    this.container.alpha = 0;
    this.backdrop.alpha = 0;
    this.panel.alpha = 0;
    this.panel.scale.set(0.9);

    gsap.to(this.container, { alpha: 1, duration: 0.2 });
    gsap.to(this.backdrop, { alpha: 1, duration: 0.25 });
    gsap.to(this.panel, {
      alpha: 1,
      pixi: { scaleX: 1, scaleY: 1 },
      duration: 0.3,
      ease: 'back.out(1.4)',
    });
  }

  hide(): void {
    gsap.to(this.container, { alpha: 0, duration: 0.2 });
    gsap.to(this.backdrop, { alpha: 0, duration: 0.2 });
    gsap.to(this.panel, {
      alpha: 0,
      pixi: { scaleX: 0.95, scaleY: 0.95 },
      duration: 0.2,
      onComplete: () => {
        this.container.visible = false;
      },
    });
  }

  getCompletedCount(): number {
    return this.quests.filter(q => q.completed).length;
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
