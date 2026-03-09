/**
 * Generic Finite State Machine (FSM) with typed states and transitions.
 * Validates transition legality at runtime, provides enter/exit/update hooks.
 */

export interface StateHandlers<S extends string, C> {
  onEnter?: (context: C) => void | Promise<void>;
  onExit?: (context: C) => void | Promise<void>;
  onUpdate?: (context: C, dt: number) => void;
  transitions: readonly S[];
}

export class StateMachine<S extends string, C> {
  private currentState: S;
  private readonly states: Map<S, StateHandlers<S, C>>;
  private readonly context: C;
  private transitioning = false;

  constructor(
    initialState: S,
    states: Record<S, StateHandlers<S, C>>,
    context: C
  ) {
    this.currentState = initialState;
    this.states = new Map(Object.entries(states) as [S, StateHandlers<S, C>][]);
    this.context = context;

    // Validate all transition targets exist
    for (const [stateName, handlers] of this.states) {
      for (const target of handlers.transitions) {
        if (!this.states.has(target)) {
          throw new Error(
            `[StateMachine] State "${stateName}" has transition to unknown state "${target}"`
          );
        }
      }
    }
  }

  get state(): S {
    return this.currentState;
  }

  get isTransitioning(): boolean {
    return this.transitioning;
  }

  /**
   * Attempt a state transition. Throws if transition is not allowed.
   */
  async transition(to: S): Promise<void> {
    if (this.transitioning) {
      return;
    }

    const fromHandlers = this.states.get(this.currentState);
    if (!fromHandlers) {
      throw new Error(`[StateMachine] Current state "${this.currentState}" has no definition`);
    }

    if (!fromHandlers.transitions.includes(to)) {
      throw new Error(
        `[StateMachine] Illegal transition: "${this.currentState}" → "${to}". Allowed: [${fromHandlers.transitions.join(', ')}]`
      );
    }

    const toHandlers = this.states.get(to);
    if (!toHandlers) {
      throw new Error(`[StateMachine] Target state "${to}" has no definition`);
    }

    this.transitioning = true;
    const from = this.currentState;

    try {
      // Exit current state
      if (fromHandlers.onExit) {
        await fromHandlers.onExit(this.context);
      }

      this.currentState = to;

      // Enter new state
      if (toHandlers.onEnter) {
        await toHandlers.onEnter(this.context);
      }

      void from;
    } finally {
      this.transitioning = false;
    }
  }

  /**
   * Update the current state (called each frame).
   */
  update(dt: number): void {
    const handlers = this.states.get(this.currentState);
    if (handlers?.onUpdate) {
      handlers.onUpdate(this.context, dt);
    }
  }

  /**
   * Check if a transition is valid without performing it.
   */
  canTransition(to: S): boolean {
    const handlers = this.states.get(this.currentState);
    return handlers?.transitions.includes(to) ?? false;
  }
}
