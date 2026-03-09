/**
 * Generic Object Pool — prevents GC spikes by recycling objects.
 * Used for Sprites, Particle Emitters, Spine characters, and temporary containers.
 *
 * Key interview point: "Creating and destroying PixiJS Sprites causes garbage
 * collection spikes. I would use an Object Pool instead."
 */

export interface Poolable {
  /** Reset the object to a clean reusable state. */
  reset(): void;
  /** Full cleanup when the pool is destroyed. */
  destroy(): void;
}

export class ObjectPool<T extends Poolable> {
  private readonly pool: T[] = [];
  private readonly active = new Set<T>();
  private readonly factory: () => T;
  private readonly maxSize: number;

  constructor(factory: () => T, initialSize: number = 0, maxSize: number = 200) {
    this.factory = factory;
    this.maxSize = maxSize;

    // Pre-allocate
    for (let i = 0; i < initialSize; i++) {
      this.pool.push(this.factory());
    }
  }

  /**
   * Acquire an object from the pool. Creates a new one if pool is empty.
   */
  acquire(): T {
    let obj: T;
    if (this.pool.length > 0) {
      obj = this.pool.pop()!;
    } else {
      obj = this.factory();
    }
    obj.reset();
    this.active.add(obj);
    return obj;
  }

  /**
   * Return an object to the pool for reuse.
   */
  release(obj: T): void {
    if (!this.active.has(obj)) return;
    this.active.delete(obj);

    if (this.pool.length < this.maxSize) {
      this.pool.push(obj);
    } else {
      // Exceeds max pool size — destroy to free memory
      obj.destroy();
    }
  }

  /**
   * Release all active objects back to the pool.
   */
  releaseAll(): void {
    for (const obj of this.active) {
      if (this.pool.length < this.maxSize) {
        this.pool.push(obj);
      } else {
        obj.destroy();
      }
    }
    this.active.clear();
  }

  /**
   * Destroy the pool and all objects.
   */
  destroy(): void {
    for (const obj of this.active) obj.destroy();
    for (const obj of this.pool) obj.destroy();
    this.active.clear();
    this.pool.length = 0;
  }

  // ─── Stats (for FPS Monitor overlay) ───

  get activeCount(): number {
    return this.active.size;
  }

  get availableCount(): number {
    return this.pool.length;
  }

  get totalCount(): number {
    return this.active.size + this.pool.length;
  }
}
