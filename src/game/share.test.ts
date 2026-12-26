// @vitest-environment happy-dom
import { beforeAll, describe, expect, it } from 'vitest';
import { GAME_URL } from './manifest';
import { gameUrl, shareCopyText, shareResult, shareSheetAvailable } from './share';

beforeAll(() => {
  // index.html's share-card tag, which the game's URL is read from.
  const meta = document.createElement('meta');
  meta.setAttribute('property', 'og:url');
  meta.content = GAME_URL;
  document.head.append(meta);
});

const data = {
  title: 'Squallwright · Daily Squall #4',
  text: 'Squallwright · Daily Squall #4\n🟩🟩',
};

describe('shareResult (pwa20)', () => {
  it('opens the share sheet on a touch device, with the game URL', async () => {
    const sent: unknown[] = [];
    const how = await shareResult(data, {
      coarse: true,
      share: async (d) => {
        sent.push(d);
      },
      copy: async () => 'copied',
    });
    expect(how).toBe('shared');
    expect(sent).toEqual([{ ...data, url: GAME_URL }]);
  });

  it('copies the text and the URL where there is no sheet, or on a desktop', async () => {
    for (const env of [
      { coarse: true, share: null },
      { coarse: false, share: async () => {} },
    ]) {
      const copied: string[] = [];
      const how = await shareResult(data, {
        ...env,
        copy: async (t) => {
          copied.push(t);
          return 'copied';
        },
      });
      expect(how).toBe('copied');
      expect(copied).toEqual([`${data.text}\n${GAME_URL}`]);
    }
  });

  it('a closed sheet is not a failure: no copy behind the player’s back', async () => {
    let copies = 0;
    const how = await shareResult(data, {
      coarse: true,
      share: async () => {
        throw Object.assign(new Error('closed'), { name: 'AbortError' });
      },
      copy: async () => {
        copies++;
        return 'copied';
      },
    });
    expect(how).toBe('cancelled');
    expect(copies).toBe(0);
  });

  it('a refused sheet falls back to the clipboard', async () => {
    const how = await shareResult(data, {
      coarse: true,
      share: async () => {
        throw Object.assign(new Error('no'), { name: 'NotAllowedError' });
      },
      copy: async () => 'fallback',
    });
    expect(how).toBe('fallback');
  });

  it('the URL is the og:url of index.html: the Pages address under the game sub-path', () => {
    expect(gameUrl()).toBe('https://mandalorian007.github.io/squallwright/');
    expect(shareCopyText({ ...data, url: 'x' }).endsWith('\nx')).toBe(true);
    expect(shareSheetAvailable({ coarse: true, share: null })).toBe(false);
  });

  it('with no og:url tag, the URL is the page address without its query', () => {
    const doc = document.implementation.createHTMLDocument('x');
    expect(gameUrl(doc)).toBe(`${location.origin}${location.pathname}`);
  });
});
