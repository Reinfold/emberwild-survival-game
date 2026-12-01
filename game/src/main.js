// Emberwild v2 — the game itself: the loop, the state machine (title, playing,
// paused, won, lost), the day-night clock, and the wiring between input,
// player, world, wolves, crafting and the renderer.
// v2: F feeds a campfire with wood, 5 sews the Wolf Cloak, and a campfire
// that burns out is announced — wood is now a fuel the player must budget.
import { CONFIG, dayPhase } from './config.js';
import { makeRng, clamp, dist } from './random.js';
import { World } from './world.js';
import { Player } from './player.js';
import { WolfPack } from './wolves.js';
import { Crafting } from './crafting.js';
import { AudioEngine } from './audio.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { Stage, AutoBot } from './stage.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = new AudioEngine();
    this.input = new Input(canvas);
    this.input.onFirstGesture = () => this.audio.unlock();
    this.renderer = new Renderer(1);
    this.stage = new Stage(this);
    this.bot = new AutoBot(this);
    this.rng = makeRng(20261201);
    this.camera = { x: 0, y: 0, shakeX: 0, shakeY: 0 };
    this.shake = 0;
    this.mouseWorld = { x: 0, y: 0 };
    this.floats = [];
    this.rain = [];
    this.raining = false;
    this.resetWorld(1);
    this.state = 'title';
    this.time = 0;
    this.day = 1;
    this.timeOfDay = 40; // start mid-morning of day 1
    this.phase = 'day';
    this.lastPhase = 'day';
    this.objective = 'Gather wood, stone, fiber and berries — slay wolves for pelts';
    this.nearFireNow = false;
    this.lastBurnoutSeen = 0;
    this.stats = { gathered: 0, wolvesSlain: 0, firesBuilt: 0, cloaksCrafted: 0, firesFed: 0 };
    this.errors = [];
    window.__emberErrors = this.errors;
    window.addEventListener('error', (e) => {
      this.errors.push(String(e.message || e.error || 'error'));
      document.title = `EMBER ERROR ${this.errors.length}`;
    });
  }

  resetWorld(seed) {
    this.world = new World(seed);
    this.player = new Player(CONFIG.worldWidth / 2, CONFIG.worldHeight / 2);
    this.pack = new WolfPack(seed);
    this.crafting = new Crafting();
    this.camera.x = clamp(this.player.x - CONFIG.viewWidth / 2, 0, CONFIG.worldWidth - CONFIG.viewWidth);
    this.camera.y = clamp(this.player.y - CONFIG.viewHeight / 2, 0, CONFIG.worldHeight - CONFIG.viewHeight);
  }

  get phaseName() {
    return dayPhase(this.timeOfDay);
  }

  // ------------------------------------------------------------ actions

  /** Resolve an axe swing at world point (wx, wy): nodes and wolves in the arc. */
  trySwingAt(wx, wy) {
    const p = this.player;
    if (!p.trySwing(wx, wy)) return;
    this.audio.chop();
    let hitSomething = false;
    const node = this.world.nearestNode(wx, wy, CONFIG.axeRange + 20);
    if (node && p.inSwingArc(node.x, node.y)) {
      hitSomething = true;
      const gained = this.world.hitNode(node);
      this.addFloat(node.x, node.y - 24, gained ? `+1 ${gained}` : 'Chop!', '#ffffff');
      if (gained) {
        p.inv[gained] = (p.inv[gained] ?? 0) + 1;
        this.stats.gathered++;
        this.audio.pickup();
      }
    }
    for (const w of this.pack.alive) {
      if (p.inSwingArc(w.x, w.y)) {
        hitSomething = true;
        w.hurt(CONFIG.axeDamage);
        this.addFloat(w.x, w.y - 24, 'Hit!', '#ffd93c');
        this.audio.chop();
        if (w.dead) {
          p.inv.pelt++;
          this.stats.wolvesSlain++;
          this.addFloat(w.x, w.y - 40, '+1 Pelt', '#ffb61a');
          this.audio.wolfDie();
        }
      }
    }
    if (!hitSomething) this.audio.chop();
  }

  tryEat() {
    if (this.player.eatBerry()) {
      this.audio.eat();
      this.addFloat(this.player.x, this.player.y - 30, '+15 hunger', '#e8a13c');
    }
  }

  tryBandage() {
    if (this.player.useBandage()) {
      this.audio.eat();
      this.addFloat(this.player.x, this.player.y - 30, '+30 health', '#7dd87d');
    }
  }

  addFloat(x, y, text, color) {
    this.floats.push({ x, y, text, color, t: 0, life: 1.1 });
    if (this.floats.length > 24) this.floats.shift();
  }

  // ------------------------------------------------------------ update

  update(dt) {
    this.time += dt;
    const p = this.player;
    const phase = this.phaseName;
    this.phase = phase;

    // Day clock and phase changes.
    this.timeOfDay += dt;
    if (this.timeOfDay >= CONFIG.dayLength) {
      this.timeOfDay -= CONFIG.dayLength;
      this.day++;
      if (this.day > CONFIG.daysToSurvive) {
        this.state = 'won';
        return;
      }
      this.objective = `Day ${this.day} — gather by day, survive the night`;
    }
    if (phase !== this.lastPhase) {
      this.lastPhase = phase;
      if (phase === 'dusk') {
        this.pack.spawnNight(this.day, p);
        this.audio.nightSting();
        this.objective = 'Night falls — stay by the fire';
      } else if (phase === 'dawn') {
        this.audio.daySting();
        this.objective = `Day ${this.day} — gather by day, survive the night`;
      }
      if (phase === 'night') this.raining = this.rng() < 0.4;
      if (phase === 'day') this.raining = false;
    }

    // Input: movement, swing, crafting, feeding the fire.
    this.mouseWorld.x = this.input.mouseX + this.camera.x;
    this.mouseWorld.y = this.input.mouseY + this.camera.y;
    if (this.input.wasPressed('p')) this.state = 'paused';
    if (this.input.wasPressed('m')) this.audio.toggleMute();
    if (this.input.wasPressed('escape')) this.crafting.placing = false;
    if (this.input.wasPressed('q')) this.tryEat();
    if (this.input.wasPressed('b')) this.tryBandage();
    if (this.input.wasPressed('f')) {
      const sound = this.crafting.feedFire(p, this.world);
      if (sound === 'feed') {
        this.audio.feed();
        this.stats.firesFed++;
      }
    }
    for (const key of ['1', '2', '3', '4', '5']) {
      if (this.input.wasPressed(key)) {
        const sound = this.crafting.tryCraft(key, p, this.world);
        if (sound === 'craft') this.audio.craft();
        if (sound === 'cloak') {
          this.audio.cloak();
          this.stats.cloaksCrafted++;
        }
      }
    }
    if (this.input.clicked) {
      if (this.crafting.placing) {
        const sound = this.crafting.placeFire(this.mouseWorld.x, this.mouseWorld.y, p, this.world);
        if (sound === 'fire') {
          this.audio.fireLit();
          this.stats.firesBuilt++;
        }
      } else {
        this.trySwingAt(this.mouseWorld.x, this.mouseWorld.y);
      }
    }
    p.move(this.input, dt, CONFIG.worldWidth, CONFIG.worldHeight);

    // World, wolves, crafting, player vitals.
    this.world.update(dt);
    // A campfire that burned out is announced once.
    if (this.world.lastBurnout && this.world.lastBurnout !== this.lastBurnoutSeen) {
      this.lastBurnoutSeen = this.world.lastBurnout;
      this.audio.burnout();
      this.crafting.say('A campfire burned out — feed it wood next time');
    }
    this.nearFireNow = this.world.nearFire(p.x, p.y, CONFIG.fireWarmRadius);
    p.update(dt, phase === 'night', this.nearFireNow);
    this.crafting.update(dt);
    this.audio.update(dt, this.nearFireNow);
    this.pack.update(
      dt,
      p,
      this.world,
      phase === 'night',
      (wolf) => {
        p.hurt(wolf.damage);
        this.shake = 0.35;
        this.audio.hurt();
        this.addFloat(p.x, p.y - 30, `-${Math.round(wolf.damage * (p.hasCloak ? 1 - CONFIG.cloakDamageReduction : 1))}`, '#ff5a5a');
      },
      () => this.audio.growl(),
    );
    if (p.dead) {
      this.state = 'lost';
      return;
    }

    // Floats, rain, camera, shake.
    for (const f of this.floats) f.t += dt;
    this.floats = this.floats.filter((f) => f.t < f.life);
    if (this.raining) {
      while (this.rain.length < 90) {
        this.rain.push({
          x: this.camera.x + this.rng() * CONFIG.viewWidth,
          y: this.camera.y + this.rng() * CONFIG.viewHeight,
        });
      }
      for (const r of this.rain) {
        r.y += 520 * dt;
        r.x -= 60 * dt;
        if (r.y > this.camera.y + CONFIG.viewHeight) {
          r.y = this.camera.y - 10;
          r.x = this.camera.x + this.rng() * (CONFIG.viewWidth + 100);
        }
      }
    } else {
      this.rain = [];
    }
    const tx = clamp(p.x - CONFIG.viewWidth / 2, 0, CONFIG.worldWidth - CONFIG.viewWidth);
    const ty = clamp(p.y - CONFIG.viewHeight / 2, 0, CONFIG.worldHeight - CONFIG.viewHeight);
    this.camera.x += (tx - this.camera.x) * CONFIG.cameraLerp;
    this.camera.y += (ty - this.camera.y) * CONFIG.cameraLerp;
    if (this.shake > 0) {
      this.shake -= dt;
      this.camera.shakeX = (this.rng() - 0.5) * 10 * this.shake;
      this.camera.shakeY = (this.rng() - 0.5) * 10 * this.shake;
    } else {
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;
    }
    this.input.endFrame();
  }

  render() {
    const ctx = this.ctx;
    ctx.save();
    if (this.camera.shakeX || this.camera.shakeY) ctx.translate(this.camera.shakeX, this.camera.shakeY);
    this.renderer.draw(ctx, this);
    ctx.restore();
  }

  // ------------------------------------------------------------ loop

  frame(now) {
    const dt = clamp((now - this.lastNow) / 1000, 0, 0.05);
    this.lastNow = now;
    if (this.state === 'playing') {
      if (this.autoplay) this.bot.drive(this.input, dt);
      this.update(dt);
    } else if (this.state === 'paused') {
      if (this.input.wasPressed('p')) this.state = 'playing';
      this.input.endFrame();
    }
    this.render();
    if (this.state !== 'stopped') requestAnimationFrame((t) => this.frame(t));
  }

  start() {
    this.lastNow = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }
}

// ------------------------------------------------------------ boot

const params = new URLSearchParams(window.location.search);
const canvas = document.getElementById('game');
const game = new Game(canvas);
window.__ember = game;

const seed = parseInt(params.get('seed') || '1', 10) || 1;
const shot = params.get('shot');
if (shot) {
  // Staged screenshot: one deterministic frame, no loop.
  game.resetWorld(seed);
  game.stage.setup(parseInt(shot, 10));
  game.phase = dayPhase(game.timeOfDay);
  game.nearFireNow = game.world.nearFire(game.player.x, game.player.y, CONFIG.fireWarmRadius);
  game.camera.x = clamp(game.player.x - CONFIG.viewWidth / 2, 0, CONFIG.worldWidth - CONFIG.viewWidth);
  game.camera.y = clamp(game.player.y - CONFIG.viewHeight / 2, 0, CONFIG.worldHeight - CONFIG.viewHeight);
  game.render();
  document.title = `EMBER SHOT ${shot} OK`;
} else {
  const autoplay = params.get('autoplay') === '1';
  if (autoplay) {
    game.autoplay = true;
    game.state = 'playing';
  } else {
    canvas.addEventListener('mousedown', () => {
      if (game.state === 'title') {
        game.audio.unlock();
        game.state = 'playing';
      }
    });
    window.addEventListener('keydown', (e) => {
      if (game.state === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        game.audio.unlock();
        game.state = 'playing';
      }
      if ((game.state === 'won' || game.state === 'lost') && e.key.toLowerCase() === 'r') {
        game.resetWorld(seed);
        game.state = 'playing';
        game.day = 1;
        game.timeOfDay = 40;
        game.time = 0;
        game.stats = { gathered: 0, wolvesSlain: 0, firesBuilt: 0, cloaksCrafted: 0, firesFed: 0 };
        game.objective = 'Gather wood, stone, fiber and berries — slay wolves for pelts';
      }
    });
  }
  game.start();
  // Probe mode: after 6 seconds, report errors + state into the DOM.
  if (params.get('probe') === '1') {
    setTimeout(() => {
      const probe = document.getElementById('probe');
      const data = {
        errors: game.errors,
        state: game.state,
        day: game.day,
        health: Math.round(game.player.health),
        hunger: Math.round(game.player.hunger),
        inv: game.player.inv,
        wolves: game.pack.alive.length,
        nodes: game.world.nodes.filter((n) => !n.dead).length,
      };
      if (probe) probe.textContent = JSON.stringify(data);
      document.title = game.errors.length === 0 ? 'EMBER PROBE OK' : `EMBER PROBE ERR ${game.errors.length}`;
    }, 6000);
  }
}
