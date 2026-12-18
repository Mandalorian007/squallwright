/**
 * Board badges as crisp DOM tags over the canvas (D-032, lane help): the shapes and numbers that
 * must read at a glance and without colour.
 *
 *  - **Threat diamonds**: a Drowned attack tile gets a diamond with the damage it will deal
 *    ("2"), or "!" for a hit with no number (a flood on a house). The tile itself is hatched in
 *    the 3D overlay (overlays.ts), so shape, pattern and number carry it, not the hue.
 *  - **Outcome badges** on a preview: "Kills", "Saves house", "Hits house!", "Hurts Osric",
 *    each an icon and a word, placed by the target.
 *
 * Positions come from a projection the render layer gives each frame (canvas CSS px); the layer
 * sits in the HUD's layout layer like the health plates (health.ts), under the HUD's panels.
 */

export type BadgeKind = 'threat' | 'kill' | 'save' | 'hit' | 'hurt';

export interface BoardBadge {
  kind: BadgeKind;
  x: number;
  y: number;
  /** Threat: the damage (0 shows "!"). Kill: how many on this tile (shown when > 1). */
  n?: number;
  /** Outcome text ("Kills", "Saves house"...). */
  text?: string;
  /** Height above the tile top to anchor at, world units. */
  lift?: number;
}

export type Project = (x: number, y: number, height: number) => { px: number; py: number };

const CSS = `
.sw-bdg-layer { position: absolute; inset: 0; overflow: hidden; pointer-events: none; contain: strict; z-index: 1; }
.sw-bdg { position: absolute; left: 0; top: 0; will-change: transform; display: flex; align-items: center;
  justify-content: center; font: 800 15px/1 system-ui, -apple-system, "Segoe UI", sans-serif; white-space: nowrap; }
.sw-bdg[hidden] { display: none; }
.sw-bdg--threat { width: 26px; height: 26px; }
.sw-bdg--threat::before { content: ''; position: absolute; inset: 3px; transform: rotate(45deg); border-radius: 4px;
  background: repeating-linear-gradient(45deg, #ff6a3d 0 4px, #c8361a 4px 7px); border: 2.5px solid #1a0d14;
  box-shadow: 0 2px 0 #1a0d14; }
.sw-bdg--threat span { position: relative; color: #fff; font-size: 15px; text-shadow: 0 1px 0 #1a0d14, 0 0 3px #1a0d14; }
.sw-bdg--out { gap: 4px; padding: 5px 9px 5px 6px; border-radius: 14px; border: 3px solid #0f1830;
  box-shadow: 0 3px 0 #0f1830; font-size: 14px; letter-spacing: 0.01em; animation: sw-bdg-pop 0.22s ease-out; }
.sw-bdg--out i { font-style: normal; display: inline-flex; width: 20px; height: 20px; border-radius: 50%;
  align-items: center; justify-content: center; font-size: 13px; background: #0f1830; color: #fff; }
.sw-bdg--kill { background: #ffcf33; color: #2a1a00; }
.sw-bdg--save { background: #38d39f; color: #04281b; }
.sw-bdg--hit { background: #ff4d4d; color: #fff; }
.sw-bdg--hit i { background: #fff; color: #c41d1d; }
.sw-bdg--hurt { background: #fff1d6; color: #5a1f00; border-style: dashed; }
@keyframes sw-bdg-pop { from { transform: var(--t) scale(0.6); opacity: 0; } to { transform: var(--t) scale(1); opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .sw-bdg--out { animation: none; } }
`;

/** The icon each outcome badge leads with: shape, not colour, says what it is. */
const ICON: Record<Exclude<BadgeKind, 'threat'>, string> = {
  kill: '✕',
  save: '✓',
  hit: '!',
  hurt: '−',
};

export class BoardBadges {
  private readonly layer: HTMLDivElement;
  private readonly style: HTMLStyleElement;
  private readonly pool: HTMLDivElement[] = [];
  /** What each pooled element shows, so the DOM is written only on change. */
  private readonly shown: string[] = [];

  constructor(host: HTMLElement) {
    const doc = host.ownerDocument;
    this.style = doc.createElement('style');
    this.style.textContent = CSS;
    doc.head.append(this.style);
    this.layer = doc.createElement('div');
    this.layer.className = 'sw-bdg-layer';
    this.layer.dataset.testid = 'board-badges';
    host.prepend(this.layer);
  }

  /** Place every badge for this frame; hide the rest. */
  frame(items: readonly BoardBadge[], project: Project, show = true): void {
    let n = 0;
    if (show) {
      for (const b of items) {
        const el = this.el(n);
        const key = `${b.kind}|${b.n ?? ''}|${b.text ?? ''}`;
        if (this.shown[n] !== key) {
          this.shown[n] = key;
          this.fill(el, b);
        }
        const p = project(b.x, b.y, b.lift ?? (b.kind === 'threat' ? 0.05 : 0.9));
        const t = `translate(${Math.round(p.px)}px, ${Math.round(p.py)}px) translate(-50%, -50%)`;
        if (el.style.transform !== t) {
          el.style.transform = t;
          el.style.setProperty('--t', t);
        }
        if (el.hidden) el.hidden = false;
        n++;
      }
    }
    for (let i = n; i < this.pool.length; i++) {
      const el = this.pool[i]!;
      if (!el.hidden) el.hidden = true;
    }
  }

  private el(i: number): HTMLDivElement {
    let el = this.pool[i];
    if (!el) {
      el = this.layer.ownerDocument.createElement('div');
      el.hidden = true;
      this.layer.append(el);
      this.pool.push(el);
      this.shown.push('');
    }
    return el;
  }

  private fill(el: HTMLDivElement, b: BoardBadge): void {
    el.replaceChildren();
    if (b.kind === 'threat') {
      el.className = 'sw-bdg sw-bdg--threat';
      el.dataset.badge = 'threat';
      const s = el.ownerDocument.createElement('span');
      s.textContent = b.n && b.n > 0 ? String(b.n) : '!';
      el.append(s);
      el.setAttribute('aria-label', b.n ? `Attack: ${b.n} damage` : 'Attack');
      return;
    }
    el.className = `sw-bdg sw-bdg--out sw-bdg--${b.kind}`;
    el.dataset.badge = b.kind;
    const i = el.ownerDocument.createElement('i');
    i.textContent = ICON[b.kind];
    el.append(i, b.text ?? '');
  }

  dispose(): void {
    this.layer.remove();
    this.style.remove();
  }
}
