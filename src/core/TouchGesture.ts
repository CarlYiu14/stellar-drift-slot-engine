/**
 * TouchGesture — Detects swipe-down gestures for mobile SPIN interaction.
 * Provides a mobile-first input method alongside the traditional tap button.
 */

import type { EventBus } from './EventBus.ts';

interface TouchPoint {
  x: number;
  y: number;
  time: number;
}

export class TouchGesture {
  private eventBus: EventBus;
  private element: HTMLElement;
  private startPoint: TouchPoint | null = null;
  private enabled = true;

  private static readonly MIN_SWIPE_DISTANCE = 60;
  private static readonly MAX_SWIPE_TIME_MS = 400;
  private static readonly SWIPE_ANGLE_TOLERANCE = 45;

  constructor(element: HTMLElement, eventBus: EventBus) {
    this.element = element;
    this.eventBus = eventBus;
    this.onTouchStart = this.onTouchStart.bind(this);
    this.onTouchEnd = this.onTouchEnd.bind(this);
    this.element.addEventListener('touchstart', this.onTouchStart, { passive: true });
    this.element.addEventListener('touchend', this.onTouchEnd, { passive: true });
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  private onTouchStart(e: TouchEvent): void {
    if (!this.enabled || e.touches.length !== 1) return;
    const touch = e.touches[0]!;
    this.startPoint = { x: touch.clientX, y: touch.clientY, time: Date.now() };
  }

  private onTouchEnd(e: TouchEvent): void {
    if (!this.enabled || !this.startPoint || e.changedTouches.length !== 1) return;

    const touch = e.changedTouches[0]!;
    const dx = touch.clientX - this.startPoint.x;
    const dy = touch.clientY - this.startPoint.y;
    const elapsed = Date.now() - this.startPoint.time;
    const distance = Math.sqrt(dx * dx + dy * dy);

    this.startPoint = null;

    if (distance < TouchGesture.MIN_SWIPE_DISTANCE) return;
    if (elapsed > TouchGesture.MAX_SWIPE_TIME_MS) return;

    const angle = Math.atan2(dy, dx) * (180 / Math.PI);

    if (angle > 90 - TouchGesture.SWIPE_ANGLE_TOLERANCE && angle < 90 + TouchGesture.SWIPE_ANGLE_TOLERANCE) {
      this.eventBus.emit('ui:spin-button');
    }
  }

  destroy(): void {
    this.element.removeEventListener('touchstart', this.onTouchStart);
    this.element.removeEventListener('touchend', this.onTouchEnd);
  }
}
