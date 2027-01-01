import { StaticObbCollider } from './physics';

/**
 * Zero-allocation 2D cell-binned Spatial Hash Grid for static OBB colliders
 * (building walls, bridge piers, poles, gates). Cuts collision and camera ray-pullback
 * lookups from O(N_world) to O(1) local cells.
 */
export class SpatialObbGrid {
  private readonly cellSize: number;
  private readonly cells = new Map<number, StaticObbCollider[]>();
  private readonly seenStamp = new Map<StaticObbCollider, number>();
  private queryTick = 1;
  private readonly resultScratch: StaticObbCollider[] = [];

  constructor(cellSize = 26) {
    this.cellSize = cellSize;
  }

  private hashCell(cx: number, cz: number): number {
    // Supports coordinates well beyond [-2500, 2500] cleanly without string allocation
    return ((cx + 4096) << 14) ^ (cz + 4096);
  }

  public clear(): void {
    this.cells.clear();
    this.seenStamp.clear();
    this.queryTick = 1;
  }

  public insert(obb: StaticObbCollider): void {
    const r = Math.hypot(obb.hw, obb.hl) + 0.5;
    const minCx = Math.floor((obb.x - r) / this.cellSize);
    const maxCx = Math.floor((obb.x + r) / this.cellSize);
    const minCz = Math.floor((obb.z - r) / this.cellSize);
    const maxCz = Math.floor((obb.z + r) / this.cellSize);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = this.hashCell(cx, cz);
        let bucket = this.cells.get(key);
        if (!bucket) {
          bucket = [];
          this.cells.set(key, bucket);
        }
        bucket.push(obb);
      }
    }
  }

  public insertAll(obbs: StaticObbCollider[]): void {
    this.clear();
    for (let i = 0; i < obbs.length; i++) {
      this.insert(obbs[i]);
    }
  }

  /**
   * Returns a deduplicated list of nearby StaticObbColliders within `radius` of `(x, z)`.
   * Note: Reuses internal scratch array across calls; consume immediately before next `queryRadius`.
   */
  public queryRadius(x: number, z: number, radius: number): readonly StaticObbCollider[] {
    const out = this.resultScratch;
    out.length = 0;
    const stamp = ++this.queryTick;
    const minCx = Math.floor((x - radius) / this.cellSize);
    const maxCx = Math.floor((x + radius) / this.cellSize);
    const minCz = Math.floor((z - radius) / this.cellSize);
    const maxCz = Math.floor((z + radius) / this.cellSize);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.cells.get(this.hashCell(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const obb = bucket[i];
          if (this.seenStamp.get(obb) === stamp) continue;
          this.seenStamp.set(obb, stamp);
          out.push(obb);
        }
      }
    }
    return out;
  }
}
