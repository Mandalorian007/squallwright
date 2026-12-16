import type { Frame, Material, Mesh, Transform } from '@thunderclap-engine/engine/render';
import { describe, expect, it } from 'vitest';
import { Drawer } from './draw';

/** A frame that records each mesh's quaternion and position as the engine would copy them. */
function recorder() {
  const seen: { q: number[]; p: number[] }[] = [];
  const frame = {
    mesh(_m: Mesh, _mat: Material, t: Transform) {
      const q = t.quaternion;
      const p = t.position;
      seen.push({ q: [q.x, q.y, q.z, q.w], p: [p.x, p.y, p.z] });
    },
  } as unknown as Frame;
  return { frame, seen };
}

const mesh = {} as Mesh;
const mat = {} as Material;
const white = [1, 1, 1, 1];

describe('Drawer keeps its turn between meshes', () => {
  it('turns about y, then back to unturned, then tilts, each as asked', () => {
    const d = new Drawer();
    const { frame, seen } = recorder();
    d.frame = frame;
    d.mesh(mesh, mat, 1, 2, 3, 1, 1, 1, Math.PI / 2, white);
    d.mesh(mesh, mat, 4, 5, 6, 1, 1, 1, Math.PI / 2, white);
    d.mesh(mesh, mat, 0, 0, 0, 1, 1, 1, 0, white);
    d.meshTilt(mesh, mat, 0, 0, 0, 1, 1, 1, 0, Math.PI / 2, white);
    d.mesh(mesh, mat, 0, 0, 0, 1, 1, 1, 0, white);
    const h = Math.SQRT1_2;
    const close = (a: number[], b: number[]) => {
      for (let i = 0; i < a.length; i++) expect(a[i]).toBeCloseTo(b[i]!);
    };
    close(seen[0]!.q, [0, h, 0, h]);
    close(seen[1]!.q, [0, h, 0, h]);
    expect(seen[1]!.p).toEqual([4, 5, 6]);
    close(seen[2]!.q, [0, 0, 0, 1]);
    close(seen[3]!.q, [h, 0, 0, h]);
    close(seen[4]!.q, [0, 0, 0, 1]);
  });
});
