// Emberwild v2 — the ash-wolves: they prowl at dusk and night, circle the
// player, lunge, and keep clear of campfire light. The alpha of night 3 is
// bigger, tougher and hits harder.
// v2: a wolf telegraphs its strike — it crouches, eyes flaring, a heartbeat
// before it lunges, so a quick player can dodge. A player in a Wolf-hide
// Cloak smells wrong to the pack, so they hesitate longer before striking.
// And the pack hunts together: when one wolf lunges, another slides around
// to the far side to cut the escape.
import { CONFIG } from './config.js';
import { makeRng, range, clamp, dist, angleTo, angleDiff } from './random.js';

export class Wolf {
  constructor(x, y, alpha) {
    this.x = x;
    this.y = y;
    this.alpha = !!alpha;
    this.health = this.alpha ? CONFIG.alphaHealth : CONFIG.wolfHealth;
    this.speed = this.alpha ? CONFIG.wolfSpeed * 1.1 : CONFIG.wolfSpeed;
    this.state = 'approach'; // approach | circle | windup | lunge | retreat | flee
    this.stateTimer = 0;
    this.angle = 0; // circling angle around the player
    this.lungeCooldown = 1.5 + Math.random() * 1.5;
    this.lungeVx = 0;
    this.lungeVy = 0;
    this.hitFlash = 0;
    this.dead = false;
    this.hasHit = false; // this lunge already connected
  }

  get radius() {
    return this.alpha ? 22 : 16;
  }

  get damage() {
    return this.alpha ? CONFIG.alphaDamage : CONFIG.wolfDamage;
  }

  /** True while the wolf is crouched, eyes flaring, about to strike. */
  get windingUp() {
    return this.state === 'windup';
  }

  hurt(amount) {
    this.health -= amount;
    this.hitFlash = 1;
    if (this.health <= 0) this.dead = true;
  }
}

export class WolfPack {
  constructor(seed) {
    this.rng = makeRng(seed ^ 0x9e3779b9);
    this.wolves = [];
    this.spawnedNight = 0; // the last night wolves were spawned for
    this.growlTimer = 0;
  }

  get alive() {
    return this.wolves.filter((w) => !w.dead);
  }

  /** Spawn the night's wolves at the map edges, away from the player. */
  spawnNight(day, player) {
    if (this.spawnedNight === day) return;
    this.spawnedNight = day;
    const count = CONFIG.wolvesPerNight[Math.min(day, 3)] ?? 0;
    for (let i = 0; i < count; i++) {
      const edge = Math.floor(this.rng() * 4);
      let x;
      let y;
      if (edge === 0) {
        x = range(this.rng, 60, CONFIG.worldWidth - 60);
        y = 60;
      } else if (edge === 1) {
        x = range(this.rng, 60, CONFIG.worldWidth - 60);
        y = CONFIG.worldHeight - 60;
      } else if (edge === 2) {
        x = 60;
        y = range(this.rng, 60, CONFIG.worldHeight - 60);
      } else {
        x = CONFIG.worldWidth - 60;
        y = range(this.rng, 60, CONFIG.worldHeight - 60);
      }
      if (dist(x, y, player.x, player.y) < 500) {
        x = clamp(CONFIG.worldWidth - x, 60, CONFIG.worldWidth - 60);
        y = clamp(CONFIG.worldHeight - y, 60, CONFIG.worldHeight - 60);
      }
      const alpha = day >= 3 && i === count - 1;
      this.wolves.push(new Wolf(x, y, alpha));
    }
  }

  /** When one wolf commits to a lunge, a packmate slides to the far side. */
  flank(lunger, player) {
    const mates = this.alive.filter((w) => w !== lunger && w.state === 'circle');
    if (mates.length === 0) return;
    const mate = mates[Math.floor(this.rng() * mates.length)];
    // Take the opposite side of the player from the lunger.
    mate.angle = angleTo(player.x, player.y, lunger.x, lunger.y) + Math.PI;
    mate.stateTimer = Math.max(mate.stateTimer, 1.2);
  }

  /** One wolf's behaviour. Returns 'hit' when a lunge connects. */
  updateWolf(w, dt, player, world) {
    w.hitFlash = Math.max(0, w.hitFlash - dt * 4);
    w.stateTimer -= dt;
    w.lungeCooldown -= dt;
    const d = dist(w.x, w.y, player.x, player.y);
    const fireNear = world.nearFire(w.x, w.y, CONFIG.fireWolfKeepOut);

    if (fireNear && w.state !== 'flee') {
      w.state = 'flee';
      w.stateTimer = 1.2;
    }

    if (w.state === 'flee') {
      const a = angleTo(player.x, player.y, w.x, w.y);
      w.x += Math.cos(a) * w.speed * 1.3 * dt;
      w.y += Math.sin(a) * w.speed * 1.3 * dt;
      if (w.stateTimer <= 0) w.state = 'approach';
      return null;
    }

    if (w.state === 'approach') {
      const a = angleTo(w.x, w.y, player.x, player.y);
      w.x += Math.cos(a) * w.speed * dt;
      w.y += Math.sin(a) * w.speed * dt;
      if (d < CONFIG.wolfCircleRadius + 40) {
        w.state = 'circle';
        w.angle = angleTo(player.x, player.y, w.x, w.y);
        w.stateTimer = 1.5 + this.rng() * 1.5;
      }
      return null;
    }

    if (w.state === 'circle') {
      w.angle += dt * 0.9 * (this.rng() > 0.5 ? 1 : -1) * 0.5 + dt * 0.45;
      const tx = player.x + Math.cos(w.angle) * CONFIG.wolfCircleRadius;
      const ty = player.y + Math.sin(w.angle) * CONFIG.wolfCircleRadius;
      w.x += (tx - w.x) * Math.min(1, dt * 3);
      w.y += (ty - w.y) * Math.min(1, dt * 3);
      // The cloak smells wrong: the pack waits longer before striking.
      const hesitate = player.hasCloak ? CONFIG.cloakHesitationSec : 0;
      if (w.lungeCooldown <= 0 && w.stateTimer <= 0) {
        w.state = 'windup';
        w.stateTimer = CONFIG.wolfLungeWindupSec + hesitate;
      }
      return null;
    }

    if (w.state === 'windup') {
      // Crouched, eyes flaring — the strike is coming. Hold still, then go.
      if (w.stateTimer <= 0) {
        w.state = 'lunge';
        w.hasHit = false;
        const a = angleTo(w.x, w.y, player.x, player.y);
        w.lungeVx = Math.cos(a) * CONFIG.wolfLungeSpeed;
        w.lungeVy = Math.sin(a) * CONFIG.wolfLungeSpeed;
        w.stateTimer = 0.55;
        this.flank(w, player);
      }
      return null;
    }

    if (w.state === 'lunge') {
      w.x += w.lungeVx * dt;
      w.y += w.lungeVy * dt;
      if (!w.hasHit && dist(w.x, w.y, player.x, player.y) < w.radius + CONFIG.playerRadius + 4) {
        w.hasHit = true;
        return 'hit';
      }
      if (w.stateTimer <= 0) {
        w.state = 'retreat';
        w.stateTimer = 0.9;
        w.lungeCooldown = CONFIG.wolfLungeCooldown + this.rng();
      }
      return null;
    }

    // retreat: back off, then circle again
    const a = angleTo(player.x, player.y, w.x, w.y);
    w.x += Math.cos(a) * w.speed * 0.9 * dt;
    w.y += Math.sin(a) * w.speed * 0.9 * dt;
    if (w.stateTimer <= 0) {
      w.state = 'circle';
      w.angle = angleTo(player.x, player.y, w.x, w.y);
      w.stateTimer = 1 + this.rng();
    }
    return null;
  }

  update(dt, player, world, isNight, onHit, onGrowl) {
    this.growlTimer -= dt;
    const pack = this.alive;
    if (pack.length > 0 && this.growlTimer <= 0) {
      this.growlTimer = 6 + this.rng() * 8;
      onGrowl();
    }
    for (const w of pack) {
      const result = this.updateWolf(w, dt, player, world);
      if (result === 'hit') onHit(w);
      w.x = clamp(w.x, 20, CONFIG.worldWidth - 20);
      w.y = clamp(w.y, 20, CONFIG.worldHeight - 20);
    }
    this.wolves = this.wolves.filter((w) => !w.dead);
  }
}
