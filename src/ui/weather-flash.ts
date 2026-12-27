/**
 * The weather changes mid-battle (refine3 #7): the weather chip pulses gold for a beat and a
 * ribbon names the new weather ("Now: Wind"), so a swap is never silent. The chip itself is the
 * HUD's (`.sw-alm`); this module only marks it and owns the pulse.
 *
 *   weatherChanged(prev, next)       a real change: both known, different kinds
 *   flashWeatherChip(doc)            pulse the chip (a static ring under reduced motion)
 *   weatherRibbonText('gust')        "Now: Wind"
 */
import { hasCopy, t, tx } from '../content/copy';
import { WEATHER, WEATHER_KINDS } from '../content/registry';
import type { WeatherKind } from '../rules/types';

/** The player-facing names (text.json `weather.*.name`; code ids stay). */
const NAME: Readonly<Record<WeatherKind, string>> = Object.fromEntries(
  WEATHER_KINDS.map((k) => [
    k,
    hasCopy(`weather.${k}.name`) ? tx(`weather.${k}.name`) : WEATHER[k].label,
  ]),
) as Record<WeatherKind, string>;

/** True when the weather on the chip turned into another kind (not the battle's first card). */
export function weatherChanged(
  prev: WeatherKind | null | undefined,
  next: WeatherKind | null | undefined,
): boolean {
  return !!prev && !!next && prev !== next;
}

/** The ribbon's words for the new weather. */
export function weatherRibbonText(kind: WeatherKind): string {
  return t('hud.weather.now', { name: NAME[kind] ?? kind });
}

/** How long the chip keeps its mark, ms. */
export const FLASH_MS = 1600;

const CSS = `
.sw-alm[data-swap] { animation: sw-alm-swap 0.53s ease-in-out 3; position: relative; z-index: 2;
  outline: 3px solid var(--sc-gold); outline-offset: 2px; }
@keyframes sw-alm-swap {
  0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(243, 227, 189, 0.9); }
  45% { transform: scale(1.08); box-shadow: 0 0 0 10px rgba(243, 227, 189, 0); }
  100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(243, 227, 189, 0); } }
@media (prefers-reduced-motion: reduce) { .sw-alm[data-swap] { animation: none; } }
`;

function ensureStyle(doc: Document): void {
  if (doc.getElementById('sw-alm-swap-style')) return;
  const st = doc.createElement('style');
  st.id = 'sw-alm-swap-style';
  st.textContent = CSS;
  doc.head.append(st);
}

const timers = new WeakMap<Element, ReturnType<typeof setTimeout>>();

/** Pulse the weather chip; returns the chip, or null when there is none on the page. */
export function flashWeatherChip(doc: Document): HTMLElement | null {
  const chip = doc.querySelector<HTMLElement>('.sw-alm');
  if (!chip) return null;
  ensureStyle(doc);
  const old = timers.get(chip);
  if (old !== undefined) clearTimeout(old);
  // Restart the pulse when a second change lands while the first still plays.
  chip.removeAttribute('data-swap');
  void chip.offsetWidth;
  chip.setAttribute('data-swap', '');
  timers.set(
    chip,
    setTimeout(() => {
      chip.removeAttribute('data-swap');
      timers.delete(chip);
    }, FLASH_MS),
  );
  return chip;
}
