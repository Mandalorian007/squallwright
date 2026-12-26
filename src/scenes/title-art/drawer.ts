/**
 * The board's Drawer, with the turn kept between meshes. Every way the engine sets a turn
 * (`setAxisAngle`, `setQuaternion`, `setMatrix`) normalises with `Math.hypot`, which allocates on
 * each call: about 3 KB a frame on the title (perf2). So this drawer turns its transform only when
 * the turn changes (most meshes here are unturned), and a mesh with a fixed turn of its own (a
 * cloud) brings a transform turned once at build. Drop it once the engine normalises with
 * `Math.sqrt` (an upstream ask in docs/archive/workstreams/perf2.md).
 */
import {
  type InstanceParams,
  type Material,
  type Mesh,
  Transform,
} from '@thunderclap-engine/engine/render';
import { Drawer, type Rgba } from '../../render/draw';

export class TitleDrawer extends Drawer {
  private readonly own = new Transform();
  private readonly tint4 = new Float32Array(4);
  private readonly params: InstanceParams = {
    tint: this.tint4,
    emissive: 0,
    castShadow: true,
    receiveShadow: true,
  };
  /** The turn `own` holds now (a new Transform is unturned). */
  private rotY = 0;
  private tilt = 0;

  override set receiveShadow(on: boolean) {
    this.params.receiveShadow = on;
  }

  /** The light-layer mask of the next meshes (the base Drawer's own params never reach here). */
  override set layers(mask: number) {
    this.params.layers = mask;
  }

  /** A transform turned `rotY` about y, for a mesh that never turns (see `meshTurned`). */
  static turned(rotY: number): Transform {
    return new Transform().setQuaternion(0, Math.sin(rotY / 2), 0, Math.cos(rotY / 2));
  }

  override mesh(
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
    if (!this.frame) return;
    this.turn(rotY, 0);
    this.own.setPosition(x, y, z).setScale(sx, sy, sz);
    this.emit(mesh, mat, this.own, c, alpha, emissive, shadow);
  }

  override meshTilt(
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
    if (!this.frame) return;
    this.turn(rotY, tilt);
    this.own.setPosition(x, y, z).setScale(sx, sy, sz);
    this.emit(mesh, mat, this.own, c, alpha, emissive, shadow);
  }

  /**
   * Draw `mesh` through `t` as it stands: the caller keeps one Transform per fixed part (a cloud,
   * a curtain, a rise block) with its turn and scale set once, and moves it only when it moves.
   * Only object and small-integer arguments cross this call, so it boxes no numbers (perf3: the
   * clouds' 13-argument `meshTurned` boxed about 1.4 KB a frame of doubles).
   */
  meshAt(t: Transform, mesh: Mesh, mat: Material, c: Rgba, alpha: number, shadow: boolean): void {
    if (!this.frame) return;
    this.emit(mesh, mat, t, c, alpha, 0, shadow);
  }

  private turn(rotY: number, tilt: number): void {
    if (rotY === this.rotY && tilt === this.tilt) return;
    this.rotY = rotY;
    this.tilt = tilt;
    // q = qY(rotY) * qX(tilt), as Drawer.meshTilt.
    const cy = Math.cos(rotY / 2);
    const sy = Math.sin(rotY / 2);
    const cx = Math.cos(tilt / 2);
    const sx = Math.sin(tilt / 2);
    this.own.setQuaternion(cy * sx, sy * cx, -sy * sx, cy * cx);
  }

  private emit(
    mesh: Mesh,
    mat: Material,
    t: Transform,
    c: Rgba,
    alpha: number,
    emissive: number,
    shadow: boolean,
  ): void {
    const tint = this.tint4;
    tint[0] = c[0]!;
    tint[1] = c[1]!;
    tint[2] = c[2]!;
    tint[3] = (c[3] ?? 1) * alpha;
    this.params.emissive = emissive;
    this.params.castShadow = shadow;
    this.frame!.mesh(mesh, mat, t, this.params);
  }
}
