/**
 * Render spike entry. `?mode=3d` (default) is the orthographic diorama; `?mode=2d` the
 * createTileLayer iso painter. `?shot` hides the mode label, `?still` freezes the clock,
 * `?see` holds see-through on.
 */
const params = new URLSearchParams(location.search);
const mode = params.get('mode') === '2d' ? '2d' : '3d';
const root = document.getElementById('app')!;
const label = document.getElementById('mode')!;
if (params.has('shot')) document.body.classList.add('shot');
label.innerHTML =
  mode === '3d'
    ? '3D ortho diorama · <a href="?mode=2d">2D painter</a> · hold to see through'
    : '2D iso painter · <a href="?mode=3d">3D diorama</a>';

const start = mode === '3d' ? import('./diorama3d').then((m) => m.startDiorama(root)) : import('./painter2d').then((m) => m.startPainter(root));
start.catch((e: unknown) => {
  console.error(e);
  const w = window as unknown as { __spike?: { error: string | null } };
  w.__spike = { ...(w.__spike ?? {}), error: String(e) } as { error: string | null };
});
