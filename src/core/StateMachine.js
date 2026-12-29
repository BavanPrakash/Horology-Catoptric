/**
 * Simple finite state machine with optional transition guardrails and listeners.
 */
export class StateMachine {
  /**
   * @param {string} initialState
   * @param {Record<string, string[]>} [transitions]
   */
  constructor(initialState, transitions = {}) {
    this.current = initialState;
    this.transitions = transitions;
    /** @type {Set<(next: string, prev: string) => void>} */
    this.listeners = new Set();
  }

  /**
   * @param {string} nextState
   * @returns {boolean}
   */
  canTransition(nextState) {
    const allowed = this.transitions[this.current];
    if (!allowed) return true;
    return allowed.includes(nextState);
  }

  /**
   * @param {string} nextState
   * @returns {boolean}
   */
  transition(nextState) {
    if (nextState === this.current) return false;
    if (!this.canTransition(nextState)) return false;
    const prev = this.current;
    this.current = nextState;
    for (const listener of this.listeners) {
      listener(nextState, prev);
    }
    return true;
  }

  /**
   * @param {(next: string, prev: string) => void} listener
   * @returns {() => void}
   */
  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
