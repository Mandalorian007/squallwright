// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { PALETTE } from '../game/palette';
import { HealthPips, plateTag, previewLoss, ROW } from './health';
import { newUnitView, type UnitView } from './model';

const unit = (id: string, hp: number, maxHp = hp, def = 'beetle'): UnitView => {
  const u = newUnitView(id);
  u.def = def;
  u.hp = hp;
  u.maxHp = maxHp;
  return u;
};

const RECT = { x: 0, y: 0, width: 800, height: 400 };

function layer(at: { px: number; py: number } = { px: 100, py: 80 }) {
  const parent = document.createElement('div');
  const hud = document.createElement('div');
  parent.append(hud);
  const h = new HealthPips(parent, (_u, out) => {
    out.px = at.px;
    out.py = at.py;
    return true;
  });
  const plates = () => [...h.host.querySelectorAll<HTMLElement>('.sw-hp')].filter((p) => !p.hidden);
  const pips = (p: HTMLElement) =>
    [...p.querySelectorAll<HTMLElement>('i')].filter((i) => !i.hidden).map((i) => i.dataset.s);
  return { parent, hud, h, plates, pips };
}

/** A preview whose result holds these units (only the fields the layer reads). */
const preview = (units: { id: string; hp: number; def: string }[]) =>
  ({ state: { battle: { units } }, events: [], summary: {} }) as never;

describe('previewLoss', () => {
  it('reads lost points and kills from the result state', () => {
    const now = [
      { id: 'a', hp: 3, def: 'wren' },
      { id: 'b', hp: 2, def: 'beetle' },
      { id: 'c', hp: 2, def: 'beetle' },
      { id: 'd', hp: 1, def: 'maelstrom' },
      { id: 'e', hp: 1, def: 'siphon' },
    ];
    const after = [
      { id: 'a', hp: 2, def: 'wren' },
      { id: 'b', hp: 2, def: 'beetle' },
      { id: 'd', hp: 6, def: 'engine' },
      { id: 'e', hp: 2, def: 'siphon' },
      { id: 'new', hp: 2, def: 'beetle' },
    ];
    const loss = previewLoss(now, after);
    expect(loss.get('a')).toEqual({ lose: 1, kill: false });
    expect(loss.has('b')).toBe(false);
    expect(loss.get('c')).toEqual({ lose: 2, kill: true });
    expect(loss.get('d')).toEqual({ lose: 1, kill: true });
    expect(loss.has('e')).toBe(false);
    expect(loss.has('new')).toBe(false);
  });
});

describe('HealthPips', () => {
  it('sits under the HUD and takes no input', () => {
    const { parent, hud, h } = layer();
    expect(parent.firstElementChild).toBe(h.host);
    expect(parent.lastElementChild).toBe(hud);
    expect(h.host.getAttribute('aria-hidden')).toBe('true');
    const css = document.getElementById('sw-health-styles')?.textContent ?? '';
    expect(css).toContain('pointer-events: none');
  });

  it('shows one pip per hit point, lost ones hollow', () => {
    const { h, plates, pips } = layer();
    h.frame([unit('w', 2, 3, 'wren'), unit('b', 2)], RECT, false);
    const [w, b] = plates();
    expect(pips(w!)).toEqual(['on', 'on', 'off']);
    expect(pips(b!)).toEqual(['on', 'on']);
    expect(w!.dataset.unit).toBe('w');
    expect(w!.dataset.hp).toBe('2');
    expect(w!.dataset.max).toBe('3');
  });

  it('marks the pips a preview removes, and a kill', () => {
    const { h, plates, pips } = layer();
    const units = [unit('w', 3, 3, 'wren'), unit('b', 2), unit('s', 3, 3, 'shellback')];
    h.frame(units, RECT, false);
    h.setPreview(
      preview([
        { id: 'w', hp: 2, def: 'wren' },
        { id: 's', hp: 3, def: 'shellback' },
      ]),
      units,
    );
    h.frame(units, RECT, false);
    const [w, b, s] = plates();
    expect(pips(w!)).toEqual(['on', 'on', 'lose']);
    expect(w!.dataset.losing).toBe('1');
    expect('kill' in w!.dataset).toBe(false);
    expect(pips(b!)).toEqual(['lose', 'lose']);
    expect('kill' in b!.dataset).toBe(true);
    expect(pips(s!)).toEqual(['on', 'on', 'on']);
    expect('lose' in s!.dataset).toBe(false);

    h.setPreview(null, units);
    h.frame(units, RECT, false);
    expect(pips(plates()[1]!)).toEqual(['on', 'on']);
    expect('kill' in plates()[1]!.dataset).toBe(false);
  });

  it('a loss the armor cut wears a shield beside its number (truth15)', () => {
    const { h } = layer();
    const units = [unit('s', 3, 3, 'shellback'), unit('b', 3)];
    h.frame(units, RECT, false);
    const p = {
      state: {
        battle: {
          units: [
            { id: 's', hp: 1, def: 'shellback' },
            { id: 'b', hp: 1, def: 'beetle' },
          ],
        },
      },
      events: [
        { type: 'damage', unit: 's', amount: 2, mods: ['armor'] },
        { type: 'damage', unit: 'b', amount: 2, mods: [] },
      ],
      summary: {},
    } as never;
    h.setPreview(p, units);
    h.frame(units, RECT, false);
    expect(h.lossOf('s')).toEqual({ lose: 2, kill: false, armor: true });
    const loss = (id: string) =>
      h.host.querySelector<HTMLElement>(`.sw-hp[data-unit="${id}"] .sw-hp__loss`)!;
    expect(loss('s').dataset.t).toBe('\u22122');
    expect('armor' in loss('s').dataset).toBe(true);
    expect('armor' in loss('b').dataset).toBe(false);
    const css = document.getElementById('sw-health-styles')?.textContent ?? '';
    expect(css).toContain('.sw-hp__loss[data-armor]::after');
  });

  it('wraps a boss past one row and says the number', () => {
    const { h, plates, pips } = layer();
    h.frame([unit('anchor', 12, 16, 'anchor')], RECT, false);
    const p = plates()[0]!;
    expect(pips(p)).toHaveLength(16);
    expect(p.style.getPropertyValue('--n')).toBe(String(ROW));
    const num = p.querySelector('b')!;
    expect(num.hidden).toBe(false);
    expect(num.textContent).toBe('12');
  });

  it('pools plates, hides the gone and the tucked, and writes nothing on a still frame', () => {
    const { h, plates } = layer();
    const a = unit('a', 2);
    const b = unit('b', 2);
    h.frame([a, b], RECT, false);
    expect(plates()).toHaveLength(2);
    const before = h.host.innerHTML;
    let writes = 0;
    const seen = new MutationObserver((m) => {
      writes += m.length;
    });
    seen.observe(h.host, { attributes: true, childList: true, subtree: true });
    h.frame([a, b], RECT, false);
    writes += seen.takeRecords().length;
    seen.disconnect();
    expect(writes).toBe(0);
    expect(h.host.innerHTML).toBe(before);

    b.gone = true;
    h.frame([a, b], RECT, false);
    expect(plates()).toHaveLength(1);
    h.frame([a, b], RECT, true);
    expect(plates()).toHaveLength(0);
    h.frame([a, b], { x: 300, y: 0, width: 100, height: 100 }, false);
    expect(plates()).toHaveLength(0);
    b.gone = false;
    h.frame([a, b], RECT, false);
    expect(plates()).toHaveLength(2);
    expect(h.host.querySelectorAll('.sw-hp')).toHaveLength(2);
  });

  it('lays plates of units on one spot side by side, never stacked (critic5)', () => {
    const { h, plates } = layer();
    h.frame([unit('w', 3, 3, 'wren'), unit('c', 2, 2, 'crab')], RECT, false);
    const at = plates().map((p) => {
      const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(p.style.transform)!;
      return { x: Number(m[1]), y: Number(m[2]) };
    });
    expect(at).toHaveLength(2);
    expect(at[0]!.y).toBe(at[1]!.y);
    expect(Math.abs(at[0]!.x - at[1]!.x)).toBeGreaterThanOrEqual(27); // half of 29 + half of 21 + 2 clear
  });
});

describe("plate tags (readable1: the loss and the name ride on the target's own plate)", () => {
  const wright = (id: string, hp = 3): UnitView => {
    const u = unit(id, hp, 3, id);
    u.side = 'wright';
    return u;
  };

  it('says only a kill; the pips say the loss (marks15: one mark per unit)', () => {
    expect(plateTag('drowned', 'd1', 2, false, false)).toEqual({ name: null, loss: null });
    expect(plateTag('drowned', 'd1', 2, true, false)).toEqual({ name: null, loss: 'kill' });
    expect(plateTag('wright', 'osric', 0, false, true)).toEqual({ name: null, loss: null });
    expect(plateTag('drowned', 'd1', 0, false, true)).toEqual({ name: null, loss: null });
  });

  it('shows a loss in the pips and a kill as a skull in place of them, on the right plate', () => {
    // Each unit's head at its own point: the beetle stands just under Osric on screen, as when
    // the critic saw Bolt's "-2" over Osric.
    const heads: Record<string, { px: number; py: number }> = {
      osric: { px: 100, py: 60 },
      d1: { px: 104, py: 90 },
      d2: { px: 220, py: 90 },
    };
    const parent = document.createElement('div');
    const h = new HealthPips(parent, (u, out) => {
      Object.assign(out, heads[u.id]);
      return true;
    });
    const units = [wright('osric'), unit('d1', 3), unit('d2', 2)];
    h.frame(units, RECT, false);
    h.setPreview(
      preview([
        { id: 'osric', hp: 3, def: 'osric' },
        { id: 'd1', hp: 1, def: 'beetle' },
      ]),
      units,
    );
    h.frame(units, RECT, false);
    const plate = (id: string) => h.host.querySelector<HTMLElement>(`.sw-hp[data-unit="${id}"]`)!;
    const tag = (id: string) => plate(id).querySelector<HTMLElement>('.sw-hp__top')!;
    const pips = (id: string, s: string) =>
      plate(id).querySelectorAll(`i[data-s="${s}"]:not([hidden])`).length;
    // No tag row anywhere: the pips and the skull are inside the plates.
    for (const id of ['osric', 'd1', 'd2']) expect(tag(id).hidden).toBe(true);
    expect(plate('d1').dataset.loss).toBe('-2');
    expect(pips('d1', 'lose')).toBe(2);
    expect(pips('d1', 'on')).toBe(1);
    expect(plate('d1').dataset.skull).toBeUndefined();
    expect(plate('d2').dataset.loss).toBe('kill');
    expect(plate('d2').dataset.skull).toBe('');

    h.setPreview(null, units);
    h.frame(units, RECT, false);
    expect(plate('d1').dataset.skull).toBeUndefined();
    expect(plate('d2').dataset.skull).toBeUndefined();
  });

  it('shows a telegraphed hit as hollow red-rimmed pips on the unit, not a badge (marks15)', () => {
    const { h } = layer();
    const units = [wright('wren', 3), wright('osric', 2)];
    h.quiet = true;
    h.frame(units, RECT, false);
    const plate = (id: string) => h.host.querySelector<HTMLElement>(`.sw-hp[data-unit="${id}"]`)!;
    // Full health and quiet: no plate.
    expect(plate('wren').hidden).toBe(true);
    h.threatDmg = new Map([
      ['wren', 1],
      ['osric', 3],
    ]);
    h.frame(units, RECT, false);
    expect(plate('wren').hidden).toBe(false);
    expect(plate('wren').dataset.risk).toBe('');
    expect(plate('wren').querySelectorAll('i[data-s="risk"]:not([hidden])')).toHaveLength(1);
    // A lethal hit: every pip hollow (the DOWN! chip at her feet says the rest).
    expect(plate('osric').querySelectorAll('i[data-s="risk"]:not([hidden])')).toHaveLength(2);
    h.threatDmg = null;
    h.frame(units, RECT, false);
    expect(plate('wren').hidden).toBe(true);
  });

  it("never names the picked wright on her plate (board13: the hero bar names her); keeps her card's colour", () => {
    const { h } = layer();
    const units = [wright('wren'), wright('osric'), wright('hesper')];
    h.picked = 'osric';
    h.frame(units, RECT, false);
    const plate = (id: string) => h.host.querySelector<HTMLElement>(`.sw-hp[data-unit="${id}"]`)!;
    const name = (id: string) => plate(id).querySelector<HTMLElement>('.sw-hp__name')!;
    for (const id of ['wren', 'osric', 'hesper'] as const) {
      expect(name(id).hidden).toBe(true);
      expect(plate(id).style.getPropertyValue('--sw-w')).toBe(PALETTE[id]);
    }
  });
});
