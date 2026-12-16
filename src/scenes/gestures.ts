/**
 * Board gestures (D-012, design "phone rules"): tap, hold to see through, drag to pan, pinch to
 * zoom, mouse hover and wheel. A gesture is never mistaken for a tap: a pointer that travels
 * more than SLOP px is a drag, one held past HOLD_MS is a hold, and once two fingers are down
 * nothing is a tap until every finger is up.
 *
 * `Gestures` is pure (times and points come in; callbacks go out) so it is unit-tested;
 * `bindGestures` feeds it from DOM pointer events on the canvas.
 */

export const SLOP = 10;
export const HOLD_MS = 350;

export type PointerKind = 'mouse' | 'touch' | 'pen';

export interface GestureHandlers {
  tap(px: number, py: number, kind: PointerKind): void;
  /** Mouse only, no button down: what is under the cursor (null when it leaves). */
  hover(p: { px: number; py: number } | null): void;
  holdStart(px: number, py: number): void;
  holdEnd(): void;
  pan(dx: number, dy: number): void;
  zoom(px: number, py: number, factor: number): void;
}

interface Track {
  x0: number;
  y0: number;
  x: number;
  y: number;
  t0: number;
  kind: PointerKind;
}

export class Gestures {
  private readonly down = new Map<number, Track>();
  private mode: 'idle' | 'press' | 'drag' | 'hold' | 'pinch' = 'idle';
  private pinch: { d: number; mx: number; my: number } | null = null;

  constructor(private readonly h: GestureHandlers) {}

  /** True while a finger is down in a drag, hold or pinch (the scene keeps its hover off). */
  get active(): boolean {
    return this.mode !== 'idle';
  }

  pointerDown(id: number, x: number, y: number, kind: PointerKind, t: number): void {
    this.down.set(id, { x0: x, y0: y, x, y, t0: t, kind });
    if (this.down.size === 1) {
      this.mode = 'press';
      return;
    }
    // A second finger: whatever the first was doing becomes a pinch.
    if (this.mode === 'hold') this.h.holdEnd();
    this.mode = 'pinch';
    this.pinch = this.pinchOf();
  }

  pointerMove(id: number, x: number, y: number, kind: PointerKind, t: number): void {
    const p = this.down.get(id);
    if (!p) {
      if (kind === 'mouse' && this.down.size === 0) this.h.hover({ px: x, py: y });
      return;
    }
    const dx = x - p.x;
    const dy = y - p.y;
    p.x = x;
    p.y = y;
    this.tick(t);
    if (this.mode === 'press' && Math.hypot(x - p.x0, y - p.y0) > SLOP) {
      this.mode = 'drag';
      // The slop is part of the drag: the board follows the finger from where it went down.
      this.h.pan(x - p.x0, y - p.y0);
      return;
    }
    if (this.mode === 'drag') this.h.pan(dx, dy);
    else if (this.mode === 'pinch') {
      const now = this.pinchOf();
      const was = this.pinch;
      if (now && was) {
        if (was.d > 0 && now.d > 0) this.h.zoom(now.mx, now.my, now.d / was.d);
        this.h.pan(now.mx - was.mx, now.my - was.my);
      }
      this.pinch = now;
    }
  }

  pointerUp(id: number, x: number, y: number, t: number): void {
    const p = this.down.get(id);
    if (!p) return;
    this.down.delete(id);
    this.tick(t);
    if (this.mode === 'press' && Math.hypot(x - p.x0, y - p.y0) <= SLOP) {
      this.mode = 'idle';
      this.h.tap(x, y, p.kind);
      return;
    }
    if (this.mode === 'hold') this.h.holdEnd();
    if (this.down.size === 0) {
      this.mode = 'idle';
      this.pinch = null;
    } else if (this.mode === 'pinch' && this.down.size === 1) {
      // One finger left after a pinch: it may drag on, but it never becomes a tap.
      this.mode = 'drag';
      this.pinch = null;
    }
  }

  pointerCancel(id: number): void {
    if (!this.down.delete(id)) return;
    if (this.mode === 'hold') this.h.holdEnd();
    if (this.down.size === 0) this.mode = 'idle';
    this.pinch = null;
  }

  /** Mouse left the canvas. */
  leave(): void {
    if (this.down.size === 0) this.h.hover(null);
  }

  wheel(x: number, y: number, deltaY: number): void {
    this.h.zoom(x, y, Math.exp(-deltaY * 0.0015));
  }

  /** Time passes (called every frame, and on every pointer event): a still press becomes a hold. */
  tick(t: number): void {
    if (this.mode !== 'press') return;
    const p = this.down.values().next().value as Track | undefined;
    if (p && t - p.t0 >= HOLD_MS && Math.hypot(p.x - p.x0, p.y - p.y0) <= SLOP) {
      this.mode = 'hold';
      this.h.holdStart(p.x, p.y);
    }
  }

  reset(): void {
    if (this.mode === 'hold') this.h.holdEnd();
    this.down.clear();
    this.mode = 'idle';
    this.pinch = null;
  }

  private pinchOf() {
    const [a, b] = [...this.down.values()];
    if (!a || !b) return null;
    return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  }
}

/** Feed `g` from pointer and wheel events on `el`; points are CSS px relative to `el`. */
export function bindGestures(el: HTMLElement, g: Gestures, now: () => number): () => void {
  const at = (e: PointerEvent | WheelEvent) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const kindOf = (e: PointerEvent): PointerKind =>
    e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse';
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = at(e);
    try {
      el.setPointerCapture?.(e.pointerId);
    } catch {
      // The pointer is already gone (lifted before the handler ran): nothing to capture.
    }
    g.pointerDown(e.pointerId, p.x, p.y, kindOf(e), now());
  };
  const onMove = (e: PointerEvent) => {
    const p = at(e);
    g.pointerMove(e.pointerId, p.x, p.y, kindOf(e), now());
  };
  const onUp = (e: PointerEvent) => {
    const p = at(e);
    g.pointerUp(e.pointerId, p.x, p.y, now());
  };
  const onCancel = (e: PointerEvent) => g.pointerCancel(e.pointerId);
  const onLeave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') g.leave();
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = at(e);
    g.wheel(p.x, p.y, e.deltaY);
  };
  const onMenu = (e: Event) => e.preventDefault();
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onCancel);
  el.addEventListener('pointerleave', onLeave);
  el.addEventListener('wheel', onWheel, { passive: false });
  el.addEventListener('contextmenu', onMenu);
  return () => {
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerup', onUp);
    el.removeEventListener('pointercancel', onCancel);
    el.removeEventListener('pointerleave', onLeave);
    el.removeEventListener('wheel', onWheel);
    el.removeEventListener('contextmenu', onMenu);
    g.reset();
  };
}
