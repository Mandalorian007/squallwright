/**
 * Immediate-mode drawing without allocation: one scratch Transform and one scratch params object,
 * reused for every `frame.mesh` call (the engine copies them at call time). The scratch Transform
 * is turned only when the turn changes: every engine turn setter normalises with `Math.hypot`,
 * which allocates per call (perf2/perf3; an upstream ask), and most meshes are unturned.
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
  /** The turn `t` holds now (a new Transform is unturned). */
  private heldY = 0;
  private heldTilt = 0;

  /**
   * Multiplies the alpha and glow of the next meshes (1: as given). The preview sets it under 1
   * for marks it shows will vanish: a dying Drowned's intent, the marks a won battle cancels.
   */
  dim = 1;

  /** Whether the next meshes receive the sun's shadow (off for the sea and its fog sheets). */
  set receiveShadow(on: boolean) {
    this.p.receiveShadow = on;
  }

  /** The light-layer mask of the next meshes (default 1): a light whose layers miss it skips them. */
  set layers(mask: number) {
    this.p.layers = mask;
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
    this.turnTo(rotY, 0);
    this.t.setPosition(x, y, z).setScale(sx, sy, sz);
    const tint = this.tint;
    tint[0] = c[0]!;
    tint[1] = c[1]!;
    tint[2] = c[2]!;
    tint[3] = (c[3] ?? 1) * alpha * this.dim;
    this.p.emissive = emissive * this.dim;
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
    this.turnTo(rotY, tilt);
    this.t.setPosition(x, y, z).setScale(sx, sy, sz);
    const tint = this.tint;
    tint[0] = c[0]!;
    tint[1] = c[1]!;
    tint[2] = c[2]!;
    tint[3] = (c[3] ?? 1) * alpha * this.dim;
    this.p.emissive = emissive * this.dim;
    this.p.castShadow = shadow;
    f.mesh(mesh, mat, this.t, this.p);
  }

  /** Turn `t` by `rotY` about y then `tilt` about the turned x axis, unless it already is. */
  private turnTo(rotY: number, tilt: number): void {
    if (rotY === this.heldY && tilt === this.heldTilt) return;
    this.heldY = rotY;
    this.heldTilt = tilt;
    // q = qY(rotY) * qX(tilt)
    const cy = Math.cos(rotY / 2);
    const sy = Math.sin(rotY / 2);
    const cx = Math.cos(tilt / 2);
    const sx = Math.sin(tilt / 2);
    this.t.setQuaternion(cy * sx, sy * cx, -sy * sx, cy * cx);
  }
}
