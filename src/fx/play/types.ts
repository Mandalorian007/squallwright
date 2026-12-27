/**
 * Types of the fx parts: a timed cue, and the dev and test hooks (`FxDebug`).
 */
/** A timed piece of an effect: `run` fires once when the layer's clock passes `at`. */
export interface Cue {
  at: number;
  run: () => void;
}

/** Dev and test hooks on the layer (not part of C11). */
export interface FxDebug {
  /** Effect scale in use (budget.ts), and a way to force it (null = from the view). */
  scale: number;
  forceScale(k: number | null): void;
  /** Live counts, for the budget probe. */
  stats(): {
    marks: number;
    particles: number;
    arcs: number;
    glow: number;
    soft: number;
    sheen: number;
  };
  /** The sky-flash governor's onsets so far (a11y). */
  flashes(): number;
}
