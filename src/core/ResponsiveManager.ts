/**
 * ResponsiveManager — handles canvas resize, aspect ratio, and UI repositioning.
 * Uses ResizeObserver with debouncing. Handles portrait vs landscape and devicePixelRatio.
 */

import type { Application } from 'pixi.js';
import type { EventBus } from './EventBus.ts';

export interface GameLayout {
  width: number;
  height: number;
  scale: number;
  reelAreaX: number;
  reelAreaY: number;
  reelAreaWidth: number;
  reelAreaHeight: number;
  hudY: number;
  isPortrait: boolean;
}

const DESIGN_WIDTH = 1280;
const DESIGN_HEIGHT = 720;

export class ResponsiveManager {
  private app: Application;
  private eventBus: EventBus;
  private container: HTMLElement;
  private resizeObserver: ResizeObserver | null = null;
  private debounceTimer: number = 0;
  public layout: GameLayout;

  constructor(app: Application, eventBus: EventBus, container: HTMLElement) {
    this.app = app;
    this.eventBus = eventBus;
    this.container = container;
    this.layout = this.calculateLayout();
    this.setup();
  }

  private setup(): void {
    this.resizeObserver = new ResizeObserver(() => {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = window.setTimeout(() => this.handleResize(), 100);
    });
    this.resizeObserver.observe(this.container);

    // Also listen for orientation changes on mobile
    window.addEventListener('orientationchange', () => {
      setTimeout(() => this.handleResize(), 200);
    });

    // Initial resize
    this.handleResize();
  }

  private handleResize(): void {
    const parentWidth = this.container.clientWidth || window.innerWidth;
    const parentHeight = this.container.clientHeight || window.innerHeight;

    // Resize the PixiJS renderer
    this.app.renderer.resize(parentWidth, parentHeight);

    // Recalculate layout
    this.layout = this.calculateLayout();

    // Scale the game stage
    const scale = this.layout.scale;
    this.app.stage.scale.set(scale);
    this.app.stage.position.set(
      (parentWidth - DESIGN_WIDTH * scale) / 2,
      (parentHeight - DESIGN_HEIGHT * scale) / 2
    );

    this.eventBus.emit('resize', {
      width: parentWidth,
      height: parentHeight,
      scale,
    });
  }

  private calculateLayout(): GameLayout {
    const parentWidth = this.container.clientWidth || window.innerWidth;
    const parentHeight = this.container.clientHeight || window.innerHeight;
    const isPortrait = parentHeight > parentWidth;

    const scaleX = parentWidth / DESIGN_WIDTH;
    const scaleY = parentHeight / DESIGN_HEIGHT;
    const scale = Math.min(scaleX, scaleY);

    // Reel area centered in the design space
    const reelAreaWidth = 680;
    const reelAreaHeight = 420;
    const reelAreaX = (DESIGN_WIDTH - reelAreaWidth) / 2;
    const reelAreaY = 60;
    const hudY = DESIGN_HEIGHT - 115;

    return {
      width: parentWidth,
      height: parentHeight,
      scale,
      reelAreaX,
      reelAreaY,
      reelAreaWidth,
      reelAreaHeight,
      hudY,
      isPortrait,
    };
  }

  public getDesignSize(): { width: number; height: number } {
    return { width: DESIGN_WIDTH, height: DESIGN_HEIGHT };
  }

  public destroy(): void {
    this.resizeObserver?.disconnect();
    clearTimeout(this.debounceTimer);
  }
}
