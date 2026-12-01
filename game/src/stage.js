// Emberwild v2 — screenshot staging and the autoplay test bot.
//
// ?shot=N (with ?seed=) builds one fixed, deterministic scene and renders a
// single frame: the four screenshots the entry hands in are real renders of
// the game's own code, staged, never edited.
//   1-cover: dusk, lit campfire, Asha in her Wolf Cloak beside it, two wolves at the firelight edge
//   2-day:   day, chopping a tree, "+1 Wood" floating, berry bush nearby
//   3-night: night, fire glow in the dark (fuel running low), wolves circling, low hunger
//   4-craft: campfire placement ghost + craft hints, torch in hand, cloak sewn, wolf far off
// ?autoplay=1 drives the game with a simple bot (walk to the nearest node,
// swing, craft when it can, feed the fire, sew a cloak) so a headless run can
// prove the game plays with zero JS errors.
import { CONFIG, dayPhase } from './config.js';
import { Wolf } from './wolves.js';

export class Stage {
  constructor(game) {
    this.game = game;
  }

  /** Place a wolf at an exact spot, in a given state. */
  placeWolf(x, y, alpha, state, angle) {
    const w = new Wolf(x, y, alpha);
    w.state = state || 'circle';
    w.angle = angle || 0;
    w.stateTimer = 99;
    w.lungeCooldown = 99;
    this.game.pack.wolves.push(w);
    return w;
  }

  /** Build one of the four staged scenes. Returns the banner text for it. */
  setup(shot) {
    const g = this.game;
    const W = CONFIG.worldWidth;
    const H = CONFIG.worldHeight;
    const cx = W / 2;
    const cy = H / 2;
    // A fresh, deterministic world for every shot.
    g.resetWorld(1);
    g.state = 'playing';
    g.raining = false;
    g.floats = [];
    const p = g.player;
    p.inv = { wood: 8, stone: 5, fiber: 6, berry: 4, pelt: 1 };
    p.bandages = 1;

    if (shot === 1) {
      // COVER — dusk at the campfire, Asha in her Wolf Cloak.
      g.day = 1;
      g.timeOfDay = 96; // dusk
      g.world.addFire(cx + 40, cy + 30);
      p.x = cx - 30;
      p.y = cy + 60;
      p.health = 82;
      p.hunger = 64;
      p.inv.wood = 3;
      p.inv.pelt = 2;
      p.hasCloak = true;
      p.torchTime = 0;
      this.placeWolf(cx + 260, cy - 60, false, 'circle', 0.4);
      this.placeWolf(cx + 300, cy + 120, false, 'windup', 2.4);
      g.objective = 'Night falls — stay by the fire';
      g.floats.push({ x: cx + 40, y: cy - 10, text: '+1 Wood', t: 0.4, life: 1.2 });
      return 'cover';
    }

    if (shot === 2) {
      // DAY — chopping a tree.
      g.day = 1;
      g.timeOfDay = 55; // midday
      p.x = cx - 40;
      p.y = cy + 10;
      p.health = 100;
      p.hunger = 88;
      p.swingAnim = 0.7;
      p.swingAngle = 0.3;
      p.facing = 0.3;
      // A tree right in front of the axe, half-chopped, and a berry bush.
      const tree = g.world.nodes.find((n) => n.kind === 'tree' && !n.dead);
      if (tree) {
        tree.x = cx + 30;
        tree.y = cy - 10;
        tree.hitsLeft = 1;
      }
      const bush = g.world.nodes.find((n) => n.kind === 'bush' && !n.dead);
      if (bush) {
        bush.x = cx + 150;
        bush.y = cy + 90;
      }
      g.objective = 'Gather wood, stone, fiber and berries — slay wolves for pelts';
      g.floats.push({ x: cx + 30, y: cy - 50, text: '+1 Wood', t: 0.3, life: 1.2 });
      return 'day';
    }

    if (shot === 3) {
      // NIGHT — fire glow in the dark, fuel running low, wolves circling, hunger low.
      g.day = 2;
      g.timeOfDay = 128; // deep night
      const fire = g.world.addFire(cx, cy + 20);
      if (fire) {
        const f = g.world.fires[g.world.fires.length - 1];
        f.fuel = 22; // low fuel: the flame burns small, the light is tight
      }
      p.x = cx - 20;
      p.y = cy + 60;
      p.health = 61;
      p.hunger = 18;
      p.torchTime = 0;
      this.placeWolf(cx + 190, cy - 90, false, 'circle', 0.9);
      this.placeWolf(cx - 210, cy - 40, false, 'windup', 2.8);
      this.placeWolf(cx + 240, cy + 130, true, 'circle', 4.4);
      g.raining = true;
      for (let i = 0; i < 70; i++) {
        g.rain.push({ x: cx - 640 + ((i * 173) % 1280), y: cy - 360 + ((i * 311) % 720) });
      }
      g.objective = 'Night 2 — hold the fire until dawn';
      return 'night';
    }

    // 4 — CRAFT: campfire placement ghost + torch in hand, cloak sewn.
    g.day = 2;
    g.timeOfDay = 92; // dusk
    p.x = cx - 60;
    p.y = cy + 40;
    p.health = 74;
    p.hunger = 52;
    p.torchTime = 96;
    p.inv.wood = 7;
    p.inv.stone = 4;
    p.inv.pelt = 0;
    p.hasCloak = true;
    g.crafting.placing = true;
    g.mouseWorld = { x: cx + 120, y: cy + 60 };
    this.placeWolf(cx + 320, cy - 100, false, 'approach', 0);
    g.crafting.say('Wolf Cloak sewn — bites hurt half as much');
    g.objective = 'Build a campfire before dark';
    return 'craft';
  }
}

/** A simple bot that plays the game: walk to the nearest node, swing at it,
 * craft a torch when it can, eat when hungry, feed the fire, sew a cloak.
 * Used by ?autoplay=1. */
export class AutoBot {
  constructor(game) {
    this.game = game;
    this.target = null;
    this.thinkTimer = 0;
  }

  drive(input, dt) {
    const g = this.game;
    const p = g.player;
    if (!p.alive || g.state !== 'playing') return;
    this.thinkTimer -= dt;
    if (this.thinkTimer > 0) return;
    this.thinkTimer = 0.25;

    // Eat when hungry, use a bandage when hurt.
    if (p.hunger < 35 && p.inv.berry > 0) g.tryEat();
    if (p.health < 50 && p.bandages > 0) g.tryBandage();
    // Craft a bandage when hurt and fiber allows; a torch when the torch is out.
    if (p.health < 75 && p.inv.fiber >= 2 && p.bandages === 0) g.crafting.tryCraft('2', p, g.world);
    if (p.torchTime <= 0 && g.crafting.tryCraft('1', p, g.world) === 'craft') g.audio.craft();
    // Sew the Wolf Cloak as soon as two pelts are in hand.
    if (!p.hasCloak && (p.inv.pelt ?? 0) >= 2) {
      if (g.crafting.tryCraft('5', p, g.world) === 'cloak') {
        g.audio.cloak();
        g.stats.cloaksCrafted++;
      }
    }
    // Feed a campfire that is running low, when standing near it with wood.
    const fire = g.world.nearestFire(p.x, p.y);
    if (fire && fire.lit && fire.fuel < 40 && (p.inv.wood ?? 0) > 0) {
      const d = Math.hypot(fire.x - p.x, fire.y - p.y);
      if (d < CONFIG.fireFeedRange) {
        if (g.crafting.feedFire(p, g.world) === 'feed') g.audio.feed();
      }
    }
    // Campfire at dusk when it can afford one and none is near: click to place it.
    if (g.crafting.placing) {
      input.mouseX = p.x + 50 - g.camera.x;
      input.mouseY = p.y + 40 - g.camera.y;
      input.clicked = true;
      return;
    }
    if (g.phase === 'dusk' && !g.world.nearFire(p.x, p.y, 400)) {
      g.crafting.tryCraft('4', p, g.world);
    }
    // Fight back: swing at the nearest wolf in reach instead of gathering.
    const wolf = g.pack.alive
      .map((w) => ({ w, d: Math.hypot(w.x - p.x, w.y - p.y) }))
      .sort((a, b) => a.d - b.d)[0];
    if (wolf && wolf.d < 150) {
      g.trySwingAt(wolf.w.x, wolf.w.y);
      return;
    }

    // Pick the nearest living node.
    const node = g.world.nearestNode(p.x, p.y, 10000);
    if (!node) return;
    this.target = node;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    // Steer with the same keys the player uses.
    const keys = input.keys;
    keys.clear();
    if (d > 55) {
      if (node.x > p.x + 6) keys.add('d');
      if (node.x < p.x - 6) keys.add('a');
      if (node.y > p.y + 6) keys.add('s');
      if (node.y < p.y - 6) keys.add('w');
    } else {
      // In range: swing at it.
      g.trySwingAt(node.x, node.y);
    }
  }
}
