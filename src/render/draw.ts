/**
 * Immediate-mode drawing without allocation: one scratch Transform and one scratch params object,
 * reused for every `frame.mesh` call (the engine copies them at call time).
 */
import {
  type Frame,
  type InstanceParams,
  type Material,
  type Mesh,
  Transform,
} from '@thunderclap-engine/engine/render';

export type Rgba = ArrayLike<number>;

export class Drawer {
  frame: Frame | null = null;
  private readonly t = new Transform();
  private readonly tint = new Float32Array(4);
  private readonly p: InstanceParams = {
    tint: this.tint,
    emissive: 0,
    castShadow: true,
    receiveShadow: true,
  };

  /** Whether the next meshes receive the sun's shadow (off for the sea and its fog sheets). */
  set receiveShadow(on: boolean) {
    this.p.receiveShadow = on;
  }

  /**
   * Draw `mesh` at (x, y, z) scaled (sx, sy, sz), turned `rotY` radians about y, tinted `c`
   * (linear RGBA) with its alpha multiplied by `alpha`, glowing at `emissive`.
   */
  mesh(
    mesh: Mesh,
    mat: Material,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotY: number,
    c: Rgba,
    alpha = 1,
    emissive = 0,
    shadow = true,
  ): void {
    const f = this.frame;
    if (!f) return;
    this.t.setPosition(x, y, z).setScale(sx, sy, sz).setAxisAngle(0, 1, 0, rotY);
    const tint = this.tint;
    tint[0] = c[0]!;
    tint[1] = c[1]!;
    tint[2] = c[2]!;
    tint[3] = (c[3] ?? 1) * alpha;
    this.p.emissive = emissive;
    this.p.castShadow = shadow;
    f.mesh(mesh, mat, this.t, this.p);
  }

  /** As `mesh`, tilted: turned `rotY` about y then `tilt` about the turned x axis. */
  meshTilt(
    mesh: Mesh,
    mat: Material,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rotY: number,
    tilt: number,
    c: Rgba,
    alpha = 1,
    emissive = 0,
    shadow = true,
  ): void {
    const f = this.frame;
    if (!f) return;
    // q = qY(rotY) * qX(tilt)
    const cy = Math.cos(rotY / 2);
    const sy2 = Math.sin(rotY / 2);
    const cx = Math.cos(tilt / 2);
    const sx2 = Math.sin(tilt / 2);
    this.t
      .setPosition(x, y, z)
      .setScale(sx, sy, sz)
      .setQuaternion(cy * sx2, sy2 * cx, -sy2 * sx2, cy * cx);
    const tint = this.tint;
    tint[0] = c[0]!;
    tint[1] = c[1]!;
    tint[2] = c[2]!;
    tint[3] = (c[3] ?? 1) * alpha;
    this.p.emissive = emissive;
    this.p.castShadow = shadow;
    f.mesh(mesh, mat, this.t, this.p);
  }
}
