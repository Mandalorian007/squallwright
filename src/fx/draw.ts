/**
 * `Batch`: one instance list of unit cubes that fx refills every frame, with allocation-free
 * helpers for an axis-aligned box and a box stretched along a segment. Everything fx draws by
 * hand (sparks, arcs, puffs, films, shells, fog) goes through three of these: glow (opaque,
 * emissive: charge), soft (alpha-blended, matte) and sheen (alpha-blended, glossy: wet and ice).
 */
import type {
  Frame,
  InstanceList,
  InstanceParams,
  Material,
  Mesh,
  Renderer,
} from '@thunderclap-engine/engine/render';
import { Transform } from '@thunderclap-engine/engine/render';

export class Batch {
  readonly list: InstanceList;
  private readonly t = new Transform();
  private readonly tint = new Float32Array(4);
  private readonly params: InstanceParams;

  constructor(renderer: Renderer, mesh: Mesh, material: Material, capacity: number) {
    this.list = renderer.createInstanceList(mesh, material, capacity);
    this.list.castShadow = false;
    this.params = { tint: this.tint, emissive: 0, castShadow: false, receiveShadow: false };
  }

  get count(): number {
    return this.list.count;
  }

  get full(): boolean {
    return this.list.count >= this.list.capacity;
  }

  begin(): void {
    this.list.clear();
  }

  private put(r: number, g: number, b: number, a: number, e: number): void {
    const tint = this.tint;
    tint[0] = r;
    tint[1] = g;
    tint[2] = b;
    tint[3] = a;
    this.params.emissive = e;
    this.list.set(this.list.count, this.t, this.params);
  }

  /** An axis-aligned box centred at (x, y, z), turned `yaw` radians about y. */
  box(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    r: number,
    g: number,
    b: number,
    a: number,
    e: number,
    yaw = 0,
  ): void {
    if (this.full) return;
    const t = this.t.setPosition(x, y, z).setScale(sx, sy, sz);
    if (yaw === 0) t.setQuaternion(0, 0, 0, 1);
    else t.setAxisAngle(0, 1, 0, yaw);
    this.put(r, g, b, a, e);
  }

  /** A thin box from a to b, `thick` across. */
  seg(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    thick: number,
    r: number,
    g: number,
    b: number,
    a: number,
    e: number,
  ): void {
    if (this.full) return;
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-5) return;
    // Rotate +x onto the segment: axis = x × d = (0, -dz, dy), angle = acos(dx / len).
    const al = Math.hypot(dz, dy);
    const t = this.t.setPosition(ax + dx / 2, ay + dy / 2, az + dz / 2);
    if (al < 1e-6) {
      if (dx >= 0) t.setQuaternion(0, 0, 0, 1);
      else t.setAxisAngle(0, 1, 0, Math.PI);
    } else {
      t.setAxisAngle(0, -dz / al, dy / al, Math.acos(Math.max(-1, Math.min(1, dx / len))));
    }
    t.setScale(len + thick * 0.5, thick, thick);
    this.put(r, g, b, a, e);
  }

  draw(frame: Frame): void {
    if (this.list.count > 0) frame.list(this.list);
  }

  destroy(): void {
    this.list.destroy();
  }
}
