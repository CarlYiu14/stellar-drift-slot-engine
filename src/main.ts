/**
 * Application entry point.
 * Creates the PixiJS Application, shows a loading progress screen,
 * then hands off to GameController for the full game lifecycle.
 */

import { Application } from 'pixi.js';
import { GameController } from './game/GameController.ts';

async function boot(): Promise<void> {
  const container = document.getElementById('game-container');
  if (!container) throw new Error('Missing #game-container element');

  const loaderBar = document.getElementById('loader-bar-fill') as HTMLElement | null;
  const loaderText = document.getElementById('loader-text') as HTMLElement | null;

  const setProgress = (pct: number, msg: string) => {
    if (loaderBar) loaderBar.style.width = `${pct}%`;
    if (loaderText) loaderText.textContent = msg;
  };

  setProgress(20, 'Creating renderer…');

  const app = new Application({
    resizeTo: container,
    backgroundColor: 0x080818,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio, 2),
    autoDensity: true,
  });

  container.appendChild(app.view as HTMLCanvasElement);

  setProgress(50, 'Loading assets…');
  await delay(300);

  setProgress(80, 'Initializing game engine…');
  await delay(200);

  new GameController(app, container);

  setProgress(100, 'Ready!');
  await delay(400);

  const loadingScreen = document.getElementById('loading-screen');
  if (loadingScreen) {
    loadingScreen.classList.add('hidden');
    setTimeout(() => loadingScreen.remove(), 600);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

boot().catch((err: unknown) => {
  const loaderText = document.getElementById('loader-text');
  if (loaderText) {
    loaderText.textContent = 'Failed to initialize. Please refresh the page.';
    loaderText.style.color = '#FF4444';
  }

  const msg = err instanceof Error ? err.message : String(err);
  const errorDiv = document.createElement('div');
  errorDiv.style.cssText = 'color:#FF6666;font-size:12px;margin-top:12px;font-family:monospace;max-width:80vw;text-align:center;';
  errorDiv.textContent = msg;
  document.getElementById('loading-screen')?.appendChild(errorDiv);
});
