// Emberwild v2 — Asha, the stranded forager: movement, the axe swing, health
// and hunger, and the inventory she carries.
// v2: a Wolf-hide Cloak (sewn from pelts) halves the bites she takes, and a
// well-fed belly mends her — above 80 hunger her health slowly returns.
import { CONFIG } from './config.js';
import { clamp, dist, angleTo, angleDiff } from './random.js';

export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facing = -Math.PI / 2; // starts facing up
    this.health = CONFIG.maxHealth;
    this.hunger = CONFIG.maxHunger;
    this.inv = { wood: 0, stone: 0, fiber: 0, berry: 0, pelt: 0 };
    this.torchTime = 0; // seconds of torch light left
    this.bandages = 0;
    this.hasCloak = false; // a Wolf-hide Cloak, sewn from 2 pelts
    this.swingTimer = 0; // cooldown left on the axe
    this.swingAngle = 0; // direction of the current swing
    this.swingAnim = 0; // 0..1 progress of the swing animation
    this.hurtFlash = 0;
    this.dead = false;
    this.steps = 0; // distance walked, for the walk-bob animation
  }

  get alive() {
    return !this.dead;
  }

  get lightRadius() {
    if (this.torchTime > 0) return CONFIG.torchLightRadius;
    return CONFIG.baseLightRadius;
  }

  /** A full belly mends the body. */
  get wellFed() {
    return this.hunger > CONFIG.wellFedHunger && this.health < CONFIG.maxHealth;
  }

  /** Move with WASD / arrows. `aimX, aimY` are the world coordinates of the mouse. */
  move(input, dt, worldW, worldH) {
    let mx = 0;
    let my = 0;
    if (input.down('w', 'arrowup')) my -= 1;
    if (input.down('s', 'arrowdown')) my += 1;
    if (input.down('a', 'arrowleft')) mx -= 1;
    if (input.down('d', 'arrowright')) mx += 1;
    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
      this.x = clamp(this.x + mx * CONFIG.playerSpeed * dt, 30, worldW - 30);
      this.y = clamp(this.y + my * CONFIG.playerSpeed * dt, 30, worldH - 30);
      this.steps += CONFIG.playerSpeed * dt;
      this.facing = Math.atan2(my, mx);
    }
  }

  /** Start an axe swing toward (wx, wy) in world coordinates. */
  trySwing(wx, wy) {
    if (this.swingTimer > 0 || this.dead) return false;
    this.swingTimer = CONFIG.axeCooldown;
    this.swingAnim = 1;
    this.swingAngle = angleTo(this.x, this.y, wx, wy);
    this.facing = this.swingAngle;
    return true;
  }

  /** Is a point inside the current swing's arc? */
  inSwingArc(wx, wy) {
    if (this.swingAnim <= 0) return false;
    const d = dist(this.x, this.y, wx, wy);
    if (d > CONFIG.axeRange + 14) return false;
    const a = angleTo(this.x, this.y, wx, wy);
    return Math.abs(angleDiff(this.swingAngle, a)) < CONFIG.axeArc / 2;
  }

  eatBerry() {
    if (this.inv.berry <= 0 || this.hunger >= CONFIG.maxHunger || this.dead) return false;
    this.inv.berry--;
    this.hunger = clamp(this.hunger + CONFIG.berryHunger, 0, CONFIG.maxHunger);
    return true;
  }

  useBandage() {
    if (this.bandages <= 0 || this.health >= CONFIG.maxHealth || this.dead) return false;
    this.bandages--;
    this.health = clamp(this.health + CONFIG.bandageHeal, 0, CONFIG.maxHealth);
    return true;
  }

  /** A bite lands. The Wolf Cloak, when worn, takes half of it. */
  hurt(amount) {
    if (this.dead) return;
    if (this.hasCloak) amount *= 1 - CONFIG.cloakDamageReduction;
    this.health -= amount;
    this.hurtFlash = 1;
    if (this.health <= 0) {
      this.health = 0;
      this.dead = true;
    }
  }

  /** Hunger, cold, healing and the well-fed mend, once per frame. */
  update(dt, isNight, nearFire) {
    if (this.dead) return;
    this.swingTimer = Math.max(0, this.swingTimer - dt);
    this.swingAnim = Math.max(0, this.swingAnim - dt / 0.28);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.2);
    if (this.torchTime > 0) this.torchTime = Math.max(0, this.torchTime - dt);

    this.hunger = Math.max(0, this.hunger - CONFIG.hungerDrainPerSec * dt);
    if (this.hunger <= 0) this.hurt(CONFIG.starveDamagePerSec * dt);
    if (isNight && !nearFire && this.torchTime <= 0) {
      this.hurt(CONFIG.coldDamagePerSec * dt);
    } else if (nearFire && this.hunger > 0 && this.health < CONFIG.maxHealth) {
      this.health = Math.min(CONFIG.maxHealth, this.health + CONFIG.fireHealPerSec * dt);
    }
    // Well-fed: a full belly slowly mends the body, day or night.
    if (this.wellFed) {
      this.health = Math.min(CONFIG.maxHealth, this.health + CONFIG.wellFedRegenPerSec * dt);
    }
  }
}
