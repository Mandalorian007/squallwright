/**
 * The caption lane: the one readout / help line (an action's result, the end-turn forecast, or
 * help), its tap, the form-factor reads (`portrait`, `landscape`, `rects`) and `renderReadout`.
 */

import { h } from '@thunderclap-engine/engine/ui';
import { t } from '../../content/copy';
import { bonusLive } from '../../rules/bonus';
import { isDoomLine } from '../hint';
import { landscapeForecastFits, landscapeRects } from '../layout';
import type { Readout } from '../readout';
import { bonusLine, keepNumbers } from '../words';
import type { HudCore } from './core';
import { attr, flag, show, text } from './dom';

export function mountReadout(hud: HudCore): void {
  hud.readMode = readMode;
  hud.renderReadout = renderReadout;

  // ---- Readout / help line ----
  const readLead = h('span', { class: 'sw-read__lead' });
  // fix23a (panel23 P5): the "Next ›" pill's word comes from the copy table (the CSS reads it).
  const readBody = h('span', { class: 'sw-read__body', 'data-next': t('words.go.next') });
  // depth24: the calm opening turn names the battle's bonus goal after its help line.
  const readBonus = h('span', { class: 'sw-read__bonus', 'data-testid': 'bonus-intro' });
  readBonus.hidden = true;
  // One line box (lead and body inline), so a long line wraps to two inside the band (D-025).
  const readLine = h('span', { class: 'sw-read__line' }, readLead, readBody, readBonus);
  hud.readout = h('div', { class: 'sw-hud sw-read', 'aria-live': 'polite' }, readLine);
  let readKey = '';
  /** fix30a: the line's fit was judged on a laid-out line (it is judged again until it was). */
  let fitSeen = false;
  let fitBonus = '';
  // The line is laid out (or resized, or its font arrives) after the render that filled it.
  if (typeof ResizeObserver !== 'undefined')
    new ResizeObserver(() => fitLine(fitBonus)).observe(hud.readout);
  hud.helpMore = false;
  // The help line is tappable (D-023: a tutorial note goes on tap). Only while it shows help.
  const helpTap = () => {
    if (hud.ctlNote) {
      hud.ctlNote = null;
      hud.render();
    } else if (readMode() === 'help') hud.emitExtra({ kind: 'helpTap' });
  };
  hud.readout.addEventListener('click', helpTap);
  hud.readout.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      helpTap();
    }
  });

  hud.portrait = (): boolean => hud.layout.formFactor === 'phone-portrait';
  hud.landscape = (): boolean => hud.layout.formFactor === 'phone-landscape';
  /** Phone landscape: every widget's rect (layout.ts), for the floats that sit among them. */
  hud.rects = () => {
    const st = hud.layout.state;
    return landscapeRects(st.width, st.height, st.safeArea);
  };
  /** No room for the forecast by End turn (portrait, a very short landscape): the line has it. */
  hud.fcInLine = (): boolean =>
    hud.portrait() ||
    (hud.landscape() && !landscapeForecastFits(hud.layout.state.height, hud.layout.state.safeArea));

  /**
   * What the one readout line carries (D-014: at most one message on screen). A turn banner or
   * busy playback hides the help line; in portrait, where End turn has no room for the forecast
   * under it, the line falls back to the forecast.
   */
  function readMode(): 'action' | 'forecast' | 'help' | 'none' {
    // A refusal (a switched-off control, a tap that did nothing) is the answer to the last tap.
    if (hud.ctlNote && !hud.busy) return 'help';
    if (hud.action) return 'action';
    if (hud.forecast && (hud.armed || hud.endHover)) return 'forecast';
    const quiet = !hud.busy && hud.bannerLeft <= 0;
    // A result panel is the one message while it is up (truth6: "Tap a wright to act" showed
    // under the end-of-battle panel).
    if ((hud.help || hud.idleNudge) && quiet && hud.panel === null) return 'help';
    if (hud.forecast && quiet && hud.fcInLine()) return 'forecast';
    return 'none';
  }

  function renderReadout(): void {
    // hud13 (audit #5): one message at a time. While the banner is up the help line under it
    // goes blank, so no two sets of words ever stack.
    flag(hud.readout, 'under', hud.banner.hasAttribute('data-on'));
    let lead = '';
    let parts: Readout['parts'] = [];
    let isHelp = false;
    const mode = readMode();
    if (mode === 'action' && hud.action) {
      lead = hud.action.lead ?? '';
      parts = hud.action.parts;
    } else if (mode === 'forecast' && hud.forecast) {
      lead = hud.forecast.lead ?? '';
      parts = hud.forecast.parts;
    } else if (mode === 'help') {
      const line = hud.ctlNote ?? hud.help ?? hud.idleNudge?.text;
      if (line) {
        // hint9: a help line warning of a hero lost reads threat red.
        parts = [{ text: line, tone: isDoomLine(line) ? 'bad' : 'plain' }];
        isHelp = true;
      }
    }
    flag(hud.readout, 'more', isHelp && hud.helpMore && !hud.ctlNote);
    const b = hud.battle();
    // fix25a (panel23c #3): once the goal is met or missed the line stops naming it.
    const intro =
      isHelp &&
      !hud.ctlNote &&
      !hud.bonusOff &&
      b?.calm &&
      b.phase === 'player' &&
      bonusLive(b) &&
      b.bonus
        ? t('battle.bonus.intro', { goal: bonusLine(b.bonus) })
        : '';
    // Only when the whole line still fits its two (landscape: three) lines: after a long help
    // line it would be clamped away unseen and spill the band. The HUD chip names it anyway.
    const base = lead.length + parts.reduce((n, p) => n + p.text.length + 3, 0);
    // fix25a (panel23c #6): phone landscape's 44 px card held the intro as a third line and cut
    // the first; the pill beside the turn box names the goal there instead.
    const bonus = intro && !hud.landscape() && base + intro.length + 1 <= 100 ? intro : '';
    const key = `${lead}|${isHelp}|${!!b?.calm}|${bonus}|${parts.map((p) => `${p.tone}:${p.text}`).join('|')}`;
    if (key === readKey) {
      if (!fitSeen) fitLine(bonus);
      return;
    }
    readKey = key;
    text(readLead, lead);
    show(readLead, lead !== '');
    readBody.replaceChildren();
    parts.forEach((p, i) => {
      if (i > 0) readBody.append(h('span', { class: 'sw-read__sep' }, ' · '));
      readBody.append(
        h('span', { class: 'sw-read__part', 'data-tone': p.tone }, keepNumbers(p.text)),
      );
    });
    text(readBonus, bonus);
    readBonus.hidden = bonus === '';
    flag(hud.readout, 'empty', parts.length === 0);
    // hud13: the portrait caption lane holds two lines; a long tutorial line sets a size smaller
    // rather than clip (truth6 at 390: "Red badges show where…" ran to a third line). The lane is 48 px: two lines and the Next badge fit at 14.5px.
    const chars =
      lead.length +
      (bonus ? bonus.length + 1 : 0) +
      parts.reduce((n, p) => n + p.text.length + 3, 0) +
      (isHelp && hud.helpMore && !hud.ctlNote ? 8 : 0);
    attr(hud.readout, 'data-long', chars > 100 ? '2' : chars > 84 ? '1' : null);
    flag(hud.readout, 'help', isHelp);
    // fix25a (panel23c #6): the calm opening turn's line is marked, and the whole line is the
    // readout's name (landscape keeps it to its help line alone: the pill names the goal there).
    flag(hud.readout, 'calm', isHelp && !!b?.calm);
    const whole = [lead, parts.map((p) => p.text).join(' · '), bonus].filter(Boolean).join(' ');
    attr(hud.readout, 'aria-label', whole || null);
    attr(hud.readout, 'role', isHelp ? 'button' : null);
    attr(hud.readout, 'tabindex', isHelp ? '0' : null);
    fitLine(bonus);
  }

  // fix30a (panel23f-b #2: at Larger text "Bonus ★: Push a Drowned into …" was cut): the count
  // in renderReadout is a guess; the real test is the clamp. A bonus goal that would be cut goes,
  // whole (the ★ pill by the turn count names it; the aria label still says it). Then, at Larger
  // text the 15 px floor outranks the long-line sizes, and The Sluice's board note ("Outlined:
  // white ice stops chains…" and its Next badge) still ran to a third line: a line still cut steps
  // the floor down, once and then twice (carnival.ts), rather than lose words.
  function fitLine(bonus: string): void {
    fitBonus = bonus;
    if (readLine.clientHeight === 0) {
      fitSeen = false;
      return;
    }
    fitSeen = true;
    // gap33a: a phone on its side clamps at three lines, which the 44 px card cannot hold at
    // Larger text: there the card cutting its line counts too (Spanish, 667x375).
    const cut = () =>
      readLine.scrollHeight > readLine.clientHeight + 1 ||
      (hud.landscape() && hud.readout.scrollHeight > hud.readout.clientHeight + 1);
    attr(hud.readout, 'data-fit', null);
    readBonus.hidden = bonus === '';
    if (bonus && cut()) readBonus.hidden = true;
    if (cut()) attr(hud.readout, 'data-fit', '1');
    if (cut()) attr(hud.readout, 'data-fit', '2');
  }
}
