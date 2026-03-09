/**
 * GambleModal — Double-or-Nothing mini-game after a win.
 * Player guesses High or Low on a card flip to double their winnings.
 * Demonstrates multi-state sub-game logic and risk/reward mechanics.
 */

import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import gsap from 'gsap';

interface GambleResult {
  collected: boolean;
  finalAmount: number;
}

export class GambleModal {
  public container: Container;
  private backdrop: Graphics;
  private panel: Container;
  private cardDisplay: Container;
  private cardValueText: Text;
  private amountText: Text;
  private resultText: Text;
  private highBtn: Container;
  private lowBtn: Container;
  private collectBtn: Container;
  private instructionText: Text;
  private width: number;
  private height: number;
  private currentAmount = 0;
  private currentCard = 0;
  private resolveGamble: ((result: GambleResult) => void) | null = null;
  private isRevealing = false;
  private gambleCount = 0;
  private static readonly MAX_GAMBLES = 5;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.container = new Container();
    this.container.visible = false;
    this.container.zIndex = 200;

    this.backdrop = new Graphics();
    this.backdrop.beginFill(0x000000, 0.8);
    this.backdrop.drawRect(0, 0, width, height);
    this.backdrop.endFill();
    this.backdrop.eventMode = 'static';
    this.container.addChild(this.backdrop);

    this.panel = new Container();
    this.panel.position.set(width / 2, height / 2);
    this.container.addChild(this.panel);

    const panelBg = new Graphics();
    panelBg.beginFill(0x12122a, 0.95);
    panelBg.drawRoundedRect(-250, -200, 500, 400, 16);
    panelBg.endFill();
    panelBg.lineStyle(2, 0xFFD700, 0.5);
    panelBg.drawRoundedRect(-250, -200, 500, 400, 16);
    this.panel.addChild(panelBg);

    const title = new Text('GAMBLE', new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 28,
      fontWeight: '900',
      fill: '#FFD700',
      letterSpacing: 6,
    }));
    title.anchor.set(0.5);
    title.position.set(0, -165);
    this.panel.addChild(title);

    this.instructionText = new Text('Guess if the next card is\nHIGHER or LOWER', new TextStyle({
      fontFamily: 'Inter, sans-serif',
      fontSize: 14,
      fill: 'rgba(255,255,255,0.6)',
      align: 'center',
      lineHeight: 20,
    }));
    this.instructionText.anchor.set(0.5);
    this.instructionText.position.set(0, -120);
    this.panel.addChild(this.instructionText);

    this.cardDisplay = new Container();
    this.cardDisplay.position.set(0, -20);
    this.panel.addChild(this.cardDisplay);
    this.drawCard(0);

    this.cardValueText = new Text('?', new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 48,
      fontWeight: '900',
      fill: '#FFFFFF',
    }));
    this.cardValueText.anchor.set(0.5);
    this.cardValueText.position.set(0, -20);
    this.panel.addChild(this.cardValueText);

    this.amountText = new Text('$0.00', new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 24,
      fontWeight: '700',
      fill: '#FFD700',
    }));
    this.amountText.anchor.set(0.5);
    this.amountText.position.set(0, 65);
    this.panel.addChild(this.amountText);

    this.resultText = new Text('', new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 20,
      fontWeight: '700',
      fill: '#00FF88',
    }));
    this.resultText.anchor.set(0.5);
    this.resultText.position.set(0, 95);
    this.panel.addChild(this.resultText);

    this.highBtn = this.createChoiceButton('HIGH ▲', -100, 145, 0x2E8B2E);
    this.highBtn.on('pointertap', () => this.onChoice('high'));
    this.panel.addChild(this.highBtn);

    this.lowBtn = this.createChoiceButton('LOW ▼', 0, 145, 0xCC2222);
    this.lowBtn.on('pointertap', () => this.onChoice('low'));
    this.panel.addChild(this.lowBtn);

    this.collectBtn = this.createChoiceButton('COLLECT', 100, 145, 0xFFD700);
    this.collectBtn.on('pointertap', () => this.onCollect());
    this.panel.addChild(this.collectBtn);
  }

  async show(winAmount: number): Promise<GambleResult> {
    this.currentAmount = winAmount;
    this.currentCard = this.randomCard();
    this.gambleCount = 0;
    this.isRevealing = false;
    this.container.visible = true;

    this.amountText.text = `$${this.currentAmount.toFixed(2)}`;
    this.cardValueText.text = String(this.currentCard);
    this.resultText.text = '';
    this.instructionText.text = 'Guess if the next card is\nHIGHER or LOWER';
    this.setButtonsEnabled(true);
    this.drawCard(this.currentCard);

    this.backdrop.alpha = 0;
    this.panel.scale.set(0.7);
    this.panel.alpha = 0;
    gsap.to(this.backdrop, { alpha: 1, duration: 0.3 });
    gsap.to(this.panel, {
      alpha: 1,
      pixi: { scaleX: 1, scaleY: 1 },
      duration: 0.4,
      ease: 'back.out(1.5)',
    });

    return new Promise((resolve) => {
      this.resolveGamble = resolve;
    });
  }

  private async onChoice(choice: 'high' | 'low'): Promise<void> {
    if (this.isRevealing) return;
    this.isRevealing = true;
    this.setButtonsEnabled(false);

    const newCard = this.randomCard();
    const won = choice === 'high' ? newCard > this.currentCard : newCard < this.currentCard;
    const tie = newCard === this.currentCard;

    await this.revealCard(newCard);

    if (tie) {
      this.resultText.text = 'PUSH — Try again!';
      this.resultText.style.fill = '#FFD700';
      this.currentCard = newCard;
      this.isRevealing = false;
      this.setButtonsEnabled(true);
      return;
    }

    if (won) {
      this.gambleCount++;
      this.currentAmount *= 2;
      this.currentCard = newCard;
      this.amountText.text = `$${this.currentAmount.toFixed(2)}`;
      this.resultText.text = 'WIN! Double or Collect?';
      this.resultText.style.fill = '#00FF88';

      gsap.fromTo(this.amountText, { pixi: { scaleX: 1.4, scaleY: 1.4 } }, {
        pixi: { scaleX: 1, scaleY: 1 },
        duration: 0.3,
        ease: 'back.out(2)',
      });

      if (this.gambleCount >= GambleModal.MAX_GAMBLES) {
        this.resultText.text = 'MAX GAMBLES — Collecting!';
        await this.delay(1000);
        this.onCollect();
        return;
      }

      this.isRevealing = false;
      this.setButtonsEnabled(true);
    } else {
      this.resultText.text = 'LOST!';
      this.resultText.style.fill = '#FF4444';
      this.currentAmount = 0;
      this.amountText.text = '$0.00';
      this.amountText.style.fill = '#FF4444';

      gsap.to(this.panel, {
        pixi: { x: this.width / 2 + 8 },
        duration: 0.05,
        yoyo: true,
        repeat: 6,
        onComplete: () => {
          this.panel.position.x = this.width / 2;
        },
      });

      await this.delay(1500);
      this.close({ collected: false, finalAmount: 0 });
    }
  }

  private onCollect(): void {
    this.close({ collected: true, finalAmount: this.currentAmount });
  }

  private close(result: GambleResult): void {
    gsap.to(this.backdrop, { alpha: 0, duration: 0.2 });
    gsap.to(this.panel, {
      alpha: 0,
      pixi: { scaleX: 0.9, scaleY: 0.9 },
      duration: 0.2,
      onComplete: () => {
        this.container.visible = false;
        this.amountText.style.fill = '#FFD700';
        this.resolveGamble?.(result);
        this.resolveGamble = null;
      },
    });
  }

  private async revealCard(value: number): Promise<void> {
    await new Promise<void>((resolve) => {
      gsap.to(this.cardDisplay, {
        pixi: { scaleX: 0 },
        duration: 0.15,
        ease: 'power2.in',
        onComplete: () => {
          this.drawCard(value);
          this.cardValueText.text = String(value);
          gsap.to(this.cardDisplay, {
            pixi: { scaleX: 1 },
            duration: 0.15,
            ease: 'power2.out',
            onComplete: resolve,
          });
        },
      });
    });
    gsap.fromTo(this.cardValueText,
      { pixi: { scaleX: 0 } },
      { pixi: { scaleX: 1 }, duration: 0.15, ease: 'power2.out' }
    );
  }

  private drawCard(value: number): void {
    this.cardDisplay.removeChildren();
    const g = new Graphics();
    g.beginFill(0x1a1a3e);
    g.drawRoundedRect(-40, -55, 80, 110, 8);
    g.endFill();
    g.lineStyle(2, value >= 7 ? 0xFF4444 : 0x4488FF, 0.8);
    g.drawRoundedRect(-40, -55, 80, 110, 8);
    this.cardDisplay.addChild(g);
  }

  private setButtonsEnabled(enabled: boolean): void {
    const alpha = enabled ? 1 : 0.4;
    const mode = enabled ? 'static' : 'none';
    this.highBtn.alpha = alpha;
    this.highBtn.eventMode = mode as 'static' | 'none';
    this.lowBtn.alpha = alpha;
    this.lowBtn.eventMode = mode as 'static' | 'none';
    this.collectBtn.alpha = alpha;
    this.collectBtn.eventMode = mode as 'static' | 'none';
  }

  private createChoiceButton(label: string, x: number, y: number, color: number): Container {
    const btn = new Container();
    btn.position.set(x, y);
    btn.eventMode = 'static';
    btn.cursor = 'pointer';

    const bg = new Graphics();
    bg.beginFill(color, 0.8);
    bg.drawRoundedRect(-42, -18, 84, 36, 8);
    bg.endFill();
    btn.addChild(bg);

    const text = new Text(label, new TextStyle({
      fontFamily: 'Outfit, sans-serif',
      fontSize: 13,
      fontWeight: '700',
      fill: color === 0xFFD700 ? '#000000' : '#FFFFFF',
    }));
    text.anchor.set(0.5);
    btn.addChild(text);

    return btn;
  }

  private randomCard(): number {
    return Math.floor(Math.random() * 12) + 2; // 2-13 (like playing cards)
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}
