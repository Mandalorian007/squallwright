/**
 * STUB (Phase A): a plain DOM HUD standing in for C11 `createUi`, until the hud lane lands. Two
 * strips (status on top, controls below), 44 px buttons, and the intents of `UiIntent`. It knows
 * the wrights' abilities by heart rather than from content. Delete once `src/ui/index.ts` is in.
 */
import type { SwCtx } from '../../game/engine';
import { PALETTE } from '../../game/palette';
import type { Pick, UiIntent, UiLayer } from '../../game/view';
import type { GameEvent, GameState, Preview, UnitId } from '../../rules/types';

const ABILITIES: Record<string, string[]> = {
  wren: ['bolt'],
  osric: ['gust', 'draft'],
  hesper: ['rime'],
};

const CSS = `
.sw-stub-ui { position:absolute; inset:0; pointer-events:none; font:600 14px/1.2 system-ui,sans-serif; color:${PALETTE.bone}; }
.sw-stub-ui__top, .sw-stub-ui__bottom { position:absolute; left:max(8px, env(safe-area-inset-left)); right:max(8px, env(safe-area-inset-right)); display:flex; gap:6px; align-items:center; }
.sw-stub-ui__top { top:max(6px, env(safe-area-inset-top)); }
.sw-stub-ui__bottom { bottom:max(6px, env(safe-area-inset-bottom)); }
.sw-stub-ui__grow { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.sw-stub-ui button { pointer-events:auto; min-width:44px; min-height:44px; padding:0 10px; border-radius:8px; border:1px solid ${PALETTE.slate}; background:${PALETTE.outline}; color:${PALETTE.bone}; font:inherit; touch-action:manipulation; }
.sw-stub-ui button[aria-pressed="true"] { border-color:${PALETTE.lamp}; color:${PALETTE.lamp}; }
.sw-stub-ui button:disabled { opacity:.4; }
.sw-stub-ui__card { position:absolute; top:56px; right:max(8px, env(safe-area-inset-right)); max-width:220px; padding:6px 8px; border-radius:8px; background:${PALETTE.outline}; border:1px solid ${PALETTE.slate}; }
.sw-stub-ui__card:empty { display:none; }
`;

export function createStubUi(ctx: SwCtx): UiLayer {
  const doc = ctx.ui.layers.hud.ownerDocument;
  if (!doc.getElementById('sw-stub-ui-style')) {
    const st = doc.createElement('style');
    st.id = 'sw-stub-ui-style';
    st.textContent = CSS;
    doc.head.append(st);
  }
  const root = doc.createElement('div');
  root.className = 'sw-stub-ui';
  root.dataset.testid = 'stub-ui';
  const top = doc.createElement('div');
  top.className = 'sw-stub-ui__top';
  const status = doc.createElement('div');
  status.className = 'sw-stub-ui__grow';
  status.dataset.testid = 'status';
  const bottom = doc.createElement('div');
  bottom.className = 'sw-stub-ui__bottom';
  const abilities = doc.createElement('div');
  abilities.style.display = 'flex';
  abilities.style.gap = '6px';
  const readout = doc.createElement('div');
  readout.className = 'sw-stub-ui__grow';
  readout.dataset.testid = 'readout';
  const card = doc.createElement('div');
  card.className = 'sw-stub-ui__card';
  card.dataset.testid = 'inspect';
  root.append(top, bottom, card);

  const fns = new Set<(i: UiIntent) => void>();
  const emit = (i: UiIntent) => {
    for (const fn of fns) fn(i);
  };
  const btn = (label: string, testid: string, intent: () => UiIntent | null) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.dataset.testid = testid;
    b.addEventListener('click', () => {
      const i = intent();
      if (i) emit(i);
    });
    return b;
  };

  let sel: { unit: UnitId | null; ability: string | null } = { unit: null, ability: null };
  let state: GameState | null = null;
  let busy = false;
  let banner = '';

  const pause = btn('Pause', 'pause', () => ({ kind: 'pause' }));
  const undo = btn('Undo', 'undo', () => (sel.unit ? { kind: 'undoMove', unit: sel.unit } : null));
  const rewind = btn('Rewind', 'rewind', () => ({ kind: 'rewind' }));
  const end = btn('End turn', 'end-turn', () => ({ kind: 'endTurn' }));
  const skip = btn('Skip', 'skip', () => ({ kind: 'skip' }));
  end.addEventListener('pointerenter', () => emit({ kind: 'hoverEndTurn', on: true }));
  end.addEventListener('pointerleave', () => emit({ kind: 'hoverEndTurn', on: false }));
  top.append(status, pause);
  bottom.append(abilities, readout, undo, rewind, end, skip);
  ctx.ui.layers.hud.append(root);

  function drawStatus() {
    const b = state?.battle;
    if (!b) {
      status.textContent = '';
      return;
    }
    const c = b.almanac.current;
    const card = c
      ? `${c.kind}${c.axis ? ` ${c.axis} ${c.bands.join(',')}` : ''}${c.dir ? ` ${c.dir}` : ''}`
      : 'no card';
    const phase = b.phase === 'deploy' ? 'Deploy' : `Turn ${b.turn}/${b.turnLimit}`;
    status.textContent = `${phase} · Glass ${b.glass}/${b.glassMax} · ${card}${banner ? ` · ${banner}` : ''}`;
  }

  function drawControls() {
    const b = state?.battle;
    abilities.replaceChildren();
    const u = sel.unit ? b?.units.find((v) => v.id === sel.unit) : undefined;
    if (u && u.side === 'wright') {
      for (const a of ABILITIES[u.id] ?? []) {
        const x = btn(a[0]!.toUpperCase() + a.slice(1), `ability-${a}`, () =>
          sel.unit ? { kind: 'chooseAbility', unit: sel.unit, ability: a } : null,
        );
        x.setAttribute('aria-pressed', String(sel.ability === a));
        x.disabled = busy || u.acted || u.frozen;
        x.addEventListener(
          'pointerenter',
          () => sel.unit && emit({ kind: 'hoverAbility', unit: sel.unit, ability: a }),
        );
        x.addEventListener(
          'pointerleave',
          () => sel.unit && emit({ kind: 'hoverAbility', unit: sel.unit, ability: null }),
        );
        abilities.append(x);
      }
    }
    const playing = b?.phase === 'player' || b?.phase === 'deploy';
    end.textContent = b?.phase === 'deploy' ? 'Begin' : 'End turn';
    end.disabled = busy || !playing;
    undo.disabled = busy || !u?.moved || !!u?.acted || b?.phase !== 'player';
    rewind.disabled = busy || b?.phase !== 'player' || (b?.rewindsLeft ?? 0) <= 0;
    rewind.textContent = `Rewind ${b?.rewindsLeft ?? 0}`;
    skip.hidden = !busy;
    end.hidden = busy;
  }

  return {
    onIntent(fn) {
      fns.add(fn);
      return () => fns.delete(fn);
    },
    setSelection(s) {
      sel = s;
      drawControls();
    },
    showPreview(p: Preview | null) {
      if (!p) {
        readout.textContent = '';
        return;
      }
      const s = p.summary;
      const parts = [
        s.kills ? `Kills ${s.kills}` : '',
        s.housesHit ? `${s.housesHit} house hit` : 'houses safe',
        s.wrightDamage ? `wrights take ${s.wrightDamage}` : '',
        s.wrightsDown ? `${s.wrightsDown} down` : '',
      ].filter(Boolean);
      readout.textContent = parts.join(' · ');
    },
    setBusy(b) {
      busy = b;
      drawControls();
    },
    inspect(target: Pick | null, st: GameState) {
      if (!target) {
        card.textContent = '';
        return;
      }
      const b = st.battle;
      if (target.kind === 'unit') {
        const u = b?.units.find((v) => v.id === target.unit);
        if (!u) {
          card.textContent = '';
          return;
        }
        const i = u.intent;
        const intent = !i
          ? 'no intent'
          : i.kind === 'melee'
            ? `hits (${u.x + i.dx},${u.y + i.dy}) for ${i.damage}`
            : 'x' in i
              ? `lobs at (${i.x},${i.y})`
              : i.kind;
        card.textContent = `${u.def} ${u.hp}/${u.maxHp}${u.frozen ? ' frozen' : ''}${u.side === 'drowned' ? ` · ${intent}` : ''}`;
      } else {
        const t = b?.tiles[target.y * b.width + target.x];
        card.textContent = t ? `(${target.x},${target.y}) ${t.kind}${t.wet ? ' wet' : ''}` : '';
      }
    },
    sync(s) {
      state = s;
      banner = '';
      drawStatus();
      drawControls();
    },
    play(events: readonly GameEvent[], s: GameState) {
      state = s;
      for (const e of events) if (e.type === 'step') banner = e.step;
      drawStatus();
      return 0;
    },
    update() {},
    dispose() {
      fns.clear();
      root.remove();
    },
  };
}
