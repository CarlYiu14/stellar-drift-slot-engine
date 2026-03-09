/**
 * Fully typed pub/sub EventBus.
 * All game components communicate through events — zero direct coupling.
 * Uses TypeScript generics for compile-time event name → payload type checking.
 */

import type { EngineEventMap } from './Types.ts';

type EventCallback<T> = (data: T) => void;

interface Listener<T> {
  callback: EventCallback<T>;
  once: boolean;
}

export class EventBus {
  private listeners = new Map<string, Listener<any>[]>();

  /**
   * Subscribe to an event.
   */
  on<K extends keyof EngineEventMap>(
    event: K,
    callback: EventCallback<EngineEventMap[K]>
  ): () => void {
    return this.addListener(event as string, callback, false);
  }

  /**
   * Subscribe to an event, automatically unsubscribe after first fire.
   */
  once<K extends keyof EngineEventMap>(
    event: K,
    callback: EventCallback<EngineEventMap[K]>
  ): () => void {
    return this.addListener(event as string, callback, true);
  }

  /**
   * Emit an event with typed payload.
   */
  emit<K extends keyof EngineEventMap>(
    event: K,
    ...[data]: EngineEventMap[K] extends undefined ? [] : [EngineEventMap[K]]
  ): void {
    const list = this.listeners.get(event as string);
    if (!list) return;

    // Clone to avoid mutation during iteration
    const snapshot = [...list];
    for (const listener of snapshot) {
      listener.callback(data);
      if (listener.once) {
        this.removeFromList(event as string, listener);
      }
    }
  }

  /**
   * Remove all listeners for an event, or all events.
   */
  off<K extends keyof EngineEventMap>(
    event?: K,
    callback?: EventCallback<EngineEventMap[K]>
  ): void {
    if (!event) {
      this.listeners.clear();
      return;
    }
    if (!callback) {
      this.listeners.delete(event as string);
      return;
    }
    const list = this.listeners.get(event as string);
    if (list) {
      const idx = list.findIndex((l) => l.callback === callback);
      if (idx !== -1) list.splice(idx, 1);
      if (list.length === 0) this.listeners.delete(event as string);
    }
  }

  /**
   * Debug: list all registered event names.
   */
  get registeredEvents(): string[] {
    return [...this.listeners.keys()];
  }

  // ─── Private ───

  private addListener<T>(
    event: string,
    callback: EventCallback<T>,
    once: boolean
  ): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    const listener: Listener<T> = { callback, once };
    this.listeners.get(event)!.push(listener);

    // Return unsubscribe function
    return () => this.removeFromList(event, listener);
  }

  private removeFromList(event: string, listener: Listener<any>): void {
    const list = this.listeners.get(event);
    if (!list) return;
    const idx = list.indexOf(listener);
    if (idx !== -1) list.splice(idx, 1);
    if (list.length === 0) this.listeners.delete(event);
  }
}
