import { describe, expect, it } from 'vitest';
import { affine, jointLocal, pivotTrs, trs, trsFrom } from './affine';

describe('array-fed transforms', () => {
  it('trsFrom builds the same matrix as trs', () => {
    const args = new Float64Array([0.4, -1.2, 2.5, 0.3, -1.1, 0.7, 1.25, 0.9, 1.1]);
    const a = trs(affine(), 0.4, -1.2, 2.5, 0.3, -1.1, 0.7, 1.25, 0.9, 1.1);
    const b = trsFrom(affine(), args);
    for (let i = 0; i < a.length; i++) expect(b[i]).toBeCloseTo(a[i]!, 6);
  });

  it('jointLocal builds the same matrix as pivotTrs, at any pose offset', () => {
    const pivot = [0.1, 0.6, -0.2];
    const pose = new Float32Array(27);
    const vals = [0.05, -0.1, 0.2, 0.6, -0.4, 1.3, 1.1, 0.8, 1.2];
    for (const o of [0, 9, 18]) {
      pose.fill(0);
      pose.set(vals, o);
      const p = pose.subarray(o, o + 9);
      const a = pivotTrs(
        affine(),
        pivot[0]!,
        pivot[1]!,
        pivot[2]!,
        p[0]!,
        p[1]!,
        p[2]!,
        p[3]!,
        p[4]!,
        p[5]!,
        p[6]!,
        p[7]!,
        p[8]!,
      );
      const b = jointLocal(affine(), pivot, pose, o);
      for (let i = 0; i < a.length; i++) expect(b[i]).toBeCloseTo(a[i]!, 6);
    }
  });
});
