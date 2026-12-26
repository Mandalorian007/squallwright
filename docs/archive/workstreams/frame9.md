# frame9: the portrait crop never cuts what matters; the done check on its own hero

- **Corners clipped in portrait (critic8 P1).** Frame8 sized the crop from the board alone: the two
  side tips ran off with their centres 12 px in, whatever stood there. Houses sit on a tip on
  the-light, weir, still-pool, floodmeadow (left) and sea-wall, mill-dam (right), so half a house
  was off screen; when the important set was wider than the screen, `frameUnits` fell back to
  lower levels and dropped the houses.
  - `render/index.ts`: a per-battle **keep span**: the view-x range of every house, chasm, deploy
    tile (deploy phase), unhidden spawn mark, unit cell and intent tile. It only grows within a
    battle (no breathing zoom). `frameUnits` first pans the whole keep set on screen (`KEEP_PX`
    in) when it fits. When the span grows mid-battle the zoom eases out, and the action is framed
    again once it lands.
  - `render/camera.ts`: `setKeep`/`keepSpanPx`. The crop's tile is the smallest of frame8's
    (corner centres 12 px in, cap 56) and one that fits the kept span whole beside either corner
    centre. Maps with nothing on a tip keep frame8's size exactly: 52.3 px at 390, 48.0 at 360.
    Maps with a house on a tip: 49.9 at 390, 45.9 at 360. `shift` takes half a px of slack (an
    exactly-fitting span fell back to anchoring).
  - Landscape is unchanged (64.1 at 844×390, `cropKeep` off).
  - **Sky.** When the board's width binds, the only way to grow the board into the empty sky is
    to crop more, which is what P1 forbids. Raising the pitch flattens the units, and lowering it
    shrinks the board. Some sky over the board stays on purpose.
- **Done check on the wrong hero (critic8 P2).** `render/overlays.ts`: the ✓ was pinned to the
  tile's left corner, which in iso view lies under the model of the wright standing to the left.
  It now rides the wright's live (float) position on the near side of her own feet (`DONE_NEAR`
  0.3 toward the camera), so it follows her as she walks. `badgeProject` reads the tile of the
  rounded position.
- Tests: `camera.test.ts` (keep span whole at 390/360; a lopsided span pans on whole with both
  corner centres on screen; eased growth), `overlays.test.ts` (done check rides its own wright),
  board5 e2e `frame9 tips` (the-light and sea-wall at 390 and 360: every house and deploy tile
  whole). board5/tap4 floors are unchanged on purpose (seed 7 has nothing on a tip).
