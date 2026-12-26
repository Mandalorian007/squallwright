import { describe, expect, it } from 'vitest';
import { contrast, over } from './a11y/colour';
import { CTA_FOOT, HUD } from './hud-tokens';

/**
 * hud7 (wave 7, "Stormlit"): every word the HUD draws keeps 4.5:1 or better on the storm glass it
 * sits on. The lightest glass is the button's top edge over the lightest panel, so that is the
 * worst ground for bone, soft and gold words.
 */
const BUTTON_TOP = over('rgba(50, 76, 82, 0.94)', HUD.panelHi);
const GROUNDS = {
  panelHi: HUD.panelHi,
  panel: HUD.panel,
  panelLo: HUD.panelLo,
  buttonTop: BUTTON_TOP,
};

describe('hud tokens: storm-glass contrast', () => {
  for (const [name, ground] of Object.entries(GROUNDS)) {
    it(`bone, soft and gold words read on ${name}`, () => {
      expect(contrast(HUD.text, ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(HUD.soft, ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(HUD.gold, ground)).toBeGreaterThanOrEqual(4.5);
      // The coach strip's good and bad tones.
      expect(contrast('#7fe3ad', ground)).toBeGreaterThanOrEqual(4.5);
      expect(contrast('#ff9a82', ground)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('ink reads on every stop of the cream CTA pill', () => {
    for (const stop of [HUD.goldHi, HUD.gold, CTA_FOOT]) {
      expect(contrast(HUD.ink, stop)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('bone reads on the threat chips and the hurry End turn', () => {
    expect(contrast(HUD.text, HUD.threatLo)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(HUD.text, '#c01f2a')).toBeGreaterThanOrEqual(4.5);
  });
});
