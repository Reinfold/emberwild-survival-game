// Emberwild v2 — the forest itself: seeded resource nodes (trees, rocks, berry
// bushes, fiber grass), the campfires the player builds, and regrowth.
// v2: a campfire is a living thing — it burns for a while, then dies unless
// the player feeds it wood. A fire running low burns dimmer and lower.
import { CONFIG } from './config.js';
import { makeRng, range, clamp, dist } from './random.js';

export const NODE_KINDS = {
  tree: { resource: 'wood', label: 'Wood', color: '#2e6b34', hits: 3 },
  rock: { resource: 'stone', label: 'Stone', color: '#8a8f96', hits: 3 },
  bush: { resource: 'berry', label: 'Berry', color: '#7a3b8f', hits: 3 },
  grass: { resource: 'fiber', label: 'Fiber', color: '#b8a13c', hits: 3 },
};

export class World {
  constructor(seed) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.nodes = [];
    this.fires = []; // {x, y, lit, fuel}
    this.time = 0;
    this.generate();
  }

  generate() {
    const place = (kind, count, minGap) => {
      let tries = 0;
      let made = 0;
      while (made < count && tries < count * 40) {
        tries++;
        const x = range(this.rng, 90, CONFIG.worldWidth - 90);
        const y = range(this.rng, 90, CONFIG.worldHeight - 90);
        // Keep the spawn clearing open and nodes apart.
        if (dist(x, y, CONFIG.worldWidth / 2, CONFIG.worldHeight / 2) < 150) continue;
        if (this.nodes.some((n) => dist(n.x, n.y, x, y) < minGap)) continue;
        this.nodes.push({
          kind,
          x,
          y,
          hitsLeft: NODE_KINDS[kind].hits,
          maxHits: NODE_KINDS[kind].hits,
          sway: this.rng() * Math.PI * 2,
          respawnAt: 0,
          dead: false,
        });
        made++;
      }
    };
    place('tree', CONFIG.treeCount, 110);
    place('rock', CONFIG.rockCount, 120);
    place('bush', CONFIG.bushCount, 100);
    place('grass', CONFIG.grassCount, 80);
  }

  /** The nearest living node within `range` of (x, y), or null. */
  nearestNode(x, y, rangePx) {
    let best = null;
    let bestD = rangePx;
    for (const n of this.nodes) {
      if (n.dead) continue;
      const d = dist(x, y, n.x, n.y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  /** Hit a node once. Returns the resource gained, or null. */
  hitNode(node) {
    node.hitsLeft--;
    if (node.hitsLeft <= 0) {
      node.dead = true;
      node.respawnAt = this.time + CONFIG.nodeRespawnSec;
      return NODE_KINDS[node.kind].resource;
    }
    return null;
  }

  /** Add a campfire, freshly fed. Returns false when the spot is too close to a node. */
  addFire(x, y) {
    x = clamp(x, 60, CONFIG.worldWidth - 60);
    y = clamp(y, 60, CONFIG.worldHeight - 60);
    if (this.fires.some((f) => dist(f.x, f.y, x, y) < 120)) return false;
    this.fires.push({ x, y, lit: true, fuel: CONFIG.fireFuelMaxSec });
    return true;
  }

  /** Is (x, y) within `radius` of any lit campfire? */
  nearFire(x, y, radius) {
    return this.fires.some((f) => f.lit && dist(f.x, f.y, x, y) < radius);
  }

  nearestFire(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const f of this.fires) {
      const d = dist(f.x, f.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  /** 0..1: how much burn is left in a fire (1 = freshly fed). */
  fireFuelFrac(fire) {
    return Math.max(0, Math.min(1, fire.fuel / CONFIG.fireFuelMaxSec));
  }

  update(dt) {
    this.time += dt;
    // Dead nodes regrow at a new spot after their timer.
    for (const n of this.nodes) {
      if (n.dead && this.time >= n.respawnAt) {
        n.x = range(this.rng, 90, CONFIG.worldWidth - 90);
        n.y = range(this.rng, 90, CONFIG.worldHeight - 90);
        n.hitsLeft = n.maxHits;
        n.dead = false;
      }
    }
    // Campfires burn down; a spent fire goes dark and is gone.
    for (const f of this.fires) {
      if (f.lit) f.fuel -= dt;
    }
    const before = this.fires.length;
    this.fires = this.fires.filter((f) => f.fuel > 0);
    if (this.fires.length < before) this.lastBurnout = this.time;
  }
}
