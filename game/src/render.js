// Emberwild v2 — everything the eye sees: the forest, the fires, Asha, the
// wolves, the day-night light, the weather, and the HUD. All art is drawn
// with the canvas itself: no images, no fonts over the network.
// v2: a campfire burns lower and dimmer as its fuel runs out (with a fuel bar
// above it), a wolf about to lunge crouches with flaring eyes, Asha's
// Wolf-hide Cloak shows as fur trim, and the HUD gains a cloak slot, a
// well-fed sign, and the new craft keys.
import { CONFIG, dayPhase, phaseProgress } from './config.js';
import { makeRng, range, clamp, lerp, dist, angleTo } from './random.js';
import { NODE_KINDS } from './world.js';

const FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';

export class Renderer {
  constructor(seed) {
    this.seed = seed;
    // Deterministic ground decoration: grass patches, dirt, flowers.
    const rng = makeRng(seed + 7);
    this.decor = [];
    for (let i = 0; i < 340; i++) {
      this.decor.push({
        x: range(rng, 0, CONFIG.worldWidth),
        y: range(rng, 0, CONFIG.worldHeight),
        r: range(rng, 8, 42),
        kind: rng() < 0.62 ? 'grass' : rng() < 0.5 ? 'dirt' : 'flower',
        shade: range(rng, -14, 14),
      });
    }
    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = CONFIG.viewWidth;
    this.lightCanvas.height = CONFIG.viewHeight;
  }

  // ------------------------------------------------------------ world

  drawGround(ctx, cam, time) {
    ctx.fillStyle = '#5d8a4a';
    ctx.fillRect(cam.x, cam.y, CONFIG.viewWidth, CONFIG.viewHeight);
    const x0 = cam.x - 60;
    const x1 = cam.x + CONFIG.viewWidth + 60;
    const y0 = cam.y - 60;
    const y1 = cam.y + CONFIG.viewHeight + 60;
    for (const d of this.decor) {
      if (d.x < x0 || d.x > x1 || d.y < y0 || d.y > y1) continue;
      if (d.kind === 'grass') {
        ctx.fillStyle = d.shade > 0 ? '#67994f' : '#527d40';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r, d.r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'dirt') {
        ctx.fillStyle = '#6d5a38';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r * 0.8, d.r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#e8e6a0';
        ctx.beginPath();
        ctx.arc(d.x, d.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d97b9b';
        ctx.beginPath();
        ctx.arc(d.x + 5, d.y + 3, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Grass tufts that sway.
    ctx.strokeStyle = '#4a7a38';
    ctx.lineWidth = 2;
    for (let i = 0; i < 40; i++) {
      const gx = ((i * 173) % CONFIG.worldWidth) + Math.sin(time * 0.7 + i) * 3;
      const gy = ((i * 311) % CONFIG.worldHeight) + Math.cos(time * 0.5 + i) * 2;
      if (gx < x0 || gx > x1 || gy < y0 || gy > y1) continue;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 3, gy - 9);
      ctx.moveTo(gx + 3, gy);
      ctx.lineTo(gx + 5, gy - 8);
      ctx.stroke();
    }
  }

  drawNode(ctx, node, time) {
    const kind = NODE_KINDS[node.kind];
    const hits = node.hitsLeft / node.maxHits;
    const shake = node.hitsLeft < node.maxHits ? Math.sin(time * 30) * 2 * (1 - hits) : 0;
    ctx.save();
    ctx.translate(node.x + shake, node.y);
    if (node.kind === 'tree') {
      ctx.fillStyle = '#5a3d24';
      ctx.fillRect(-5, -6, 10, 26);
      const sway = Math.sin(time * 0.8 + node.sway) * 3;
      ctx.fillStyle = '#2e6b34';
      ctx.beginPath();
      ctx.arc(sway, -22, 26, 0, Math.PI * 2);
      ctx.fill();
      if (hits > 0.66) {
        ctx.fillStyle = '#3a7d40';
        ctx.beginPath();
        ctx.arc(sway - 12, -34, 17, 0, Math.PI * 2);
        ctx.arc(sway + 13, -32, 15, 0, Math.PI * 2);
        ctx.fill();
      }
      if (hits <= 0.34) {
        ctx.strokeStyle = '#3a2a16';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(2, -12);
        ctx.moveTo(2, -6);
        ctx.lineTo(-3, -16);
        ctx.stroke();
      }
    } else if (node.kind === 'rock') {
      ctx.fillStyle = kind.color;
      ctx.beginPath();
      ctx.moveTo(-20, 8);
      ctx.lineTo(-14, -14);
      ctx.lineTo(4, -20);
      ctx.lineTo(20, -6);
      ctx.lineTo(16, 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a9adb3';
      ctx.beginPath();
      ctx.moveTo(-14, -14);
      ctx.lineTo(4, -20);
      ctx.lineTo(10, -8);
      ctx.lineTo(-6, -4);
      ctx.closePath();
      ctx.fill();
      if (hits <= 0.66) {
        ctx.strokeStyle = '#5c6066';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-6, -12);
        ctx.lineTo(6, 2);
        ctx.stroke();
      }
    } else if (node.kind === 'bush') {
      ctx.fillStyle = '#2f5230';
      ctx.beginPath();
      ctx.arc(-10, 0, 13, 0, Math.PI * 2);
      ctx.arc(10, -2, 14, 0, Math.PI * 2);
      ctx.arc(0, -10, 13, 0, Math.PI * 2);
      ctx.fill();
      const berries = Math.ceil(hits * 6);
      ctx.fillStyle = '#d93b4a';
      for (let i = 0; i < berries; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 11, -4 + Math.sin(a) * 8, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // fiber grass: tall golden blades
      ctx.strokeStyle = '#c9a83c';
      ctx.lineWidth = 2.5;
      const blades = Math.ceil(hits * 5);
      for (let i = 0; i < blades; i++) {
        const bx = -12 + i * 6;
        const bend = Math.sin(time * 1.1 + node.sway + i) * 3;
        ctx.beginPath();
        ctx.moveTo(bx, 6);
        ctx.quadraticCurveTo(bx + bend, -10, bx + bend * 1.6, -20 - (i % 3) * 4);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** A campfire: stone ring, crossed logs, layered flame, and a fuel bar.
   *  The flame shrinks and the light dims as the fuel runs low. */
  drawFire(ctx, fire, time) {
    const fuel = clamp(fire.fuel / CONFIG.fireFuelMaxSec, 0, 1);
    const flick = Math.sin(time * 11 + fire.x) * 0.5 + Math.sin(time * 23 + fire.y) * 0.5;
    // Stone ring
    ctx.fillStyle = '#7d7f85';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fire.x + Math.cos(a) * 22, fire.y + Math.sin(a) * 14, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Logs
    ctx.strokeStyle = '#4a2f1a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(fire.x - 14, fire.y + 6);
    ctx.lineTo(fire.x + 14, fire.y - 4);
    ctx.moveTo(fire.x + 14, fire.y + 6);
    ctx.lineTo(fire.x - 14, fire.y - 4);
    ctx.stroke();
    // Flame: three layered teardrops, smaller as the fuel runs out.
    const shrink = 0.45 + 0.55 * fuel;
    const flames = [
      { h: (30 + flick * 5) * shrink, w: 15 * shrink, color: '#ff6b1a' },
      { h: (21 + flick * 4) * shrink, w: 10 * shrink, color: '#ffb61a' },
      { h: (12 + flick * 3) * shrink, w: 6 * shrink, color: '#fff3b0' },
    ];
    for (const f of flames) {
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.moveTo(fire.x - f.w, fire.y - 2);
      ctx.quadraticCurveTo(fire.x - f.w * 0.7, fire.y - f.h, fire.x, fire.y - f.h - 6);
      ctx.quadraticCurveTo(fire.x + f.w * 0.7, fire.y - f.h, fire.x + f.w, fire.y - 2);
      ctx.closePath();
      ctx.fill();
    }
    // Fuel bar above the fire (thin, so it reads at a glance).
    const bw = 44;
    const bx = fire.x - bw / 2;
    const by = fire.y - 52;
    ctx.fillStyle = 'rgba(10, 14, 20, 0.7)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
    ctx.fillStyle = fuel > 0.3 ? '#ffb61a' : '#ff5a1a';
    ctx.fillRect(bx, by, bw * fuel, 5);
  }

  // ------------------------------------------------------------ actors

  drawPlayer(ctx, player, time) {
    const bob = Math.sin(player.steps * 0.09) * 2;
    const x = player.x;
    const y = player.y + bob * 0.4;
    ctx.save();
    ctx.translate(x, y);
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak (teal, hooded forager)
    ctx.fillStyle = '#2f6f6a';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.quadraticCurveTo(13, -8, 12, 8);
    ctx.lineTo(-12, 8);
    ctx.quadraticCurveTo(-13, -8, 0, -16);
    ctx.fill();
    // Wolf-hide Cloak: pale fur trim on the shoulders and hood.
    if (player.hasCloak) {
      ctx.fillStyle = '#d8c9a8';
      ctx.beginPath();
      ctx.arc(-8, -8, 4, 0, Math.PI * 2);
      ctx.arc(8, -8, 4, 0, Math.PI * 2);
      ctx.arc(0, -14, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d8c9a8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, 6);
      ctx.lineTo(-14, 10);
      ctx.moveTo(12, 6);
      ctx.lineTo(14, 10);
      ctx.stroke();
    }
    // Hood + face
    ctx.fillStyle = '#245c57';
    ctx.beginPath();
    ctx.arc(0, -13, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8b98a';
    ctx.beginPath();
    ctx.arc(Math.cos(player.facing) * 3, -13 + Math.sin(player.facing) * 3, 5.5, 0, Math.PI * 2);
    ctx.fill();
    // Axe, swinging with the attack
    const swing = player.swingAnim > 0 ? (1 - player.swingAnim) * 1.9 - 0.9 : 0.5;
    const axeAngle = player.swingAngle + swing * (player.swingAnim > 0 ? 1 : 0);
    const ax = Math.cos(axeAngle) * 20;
    const ay = Math.sin(axeAngle) * 20;
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.arc(ax, ay, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a8f96';
    ctx.beginPath();
    ctx.arc(ax + 2, ay - 2, 3, 0, Math.PI * 2);
    ctx.fill();
    // Torch flame when lit
    if (player.torchTime > 0) {
      const fl = Math.sin(time * 12) * 2;
      ctx.fillStyle = '#ffb61a';
      ctx.beginPath();
      ctx.arc(-14, -6, 5 + fl * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff6b1a';
      ctx.beginPath();
      ctx.arc(-14, -8, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawWolf(ctx, wolf, time) {
    const x = wolf.x;
    const y = wolf.y + Math.sin(time * 3 + wolf.x) * 1.5;
    const facing = wolf.state === 'lunge' || wolf.state === 'windup' ? Math.atan2(wolf.lungeVy, wolf.lungeVx) : Math.atan2(0, 1);
    ctx.save();
    ctx.translate(x, y);
    const s = wolf.alpha ? 1.35 : 1;
    // Telegraph: a wolf about to lunge crouches low, eyes flaring.
    const crouch = wolf.windingUp ? 0.82 : 1;
    ctx.scale(s, s * crouch);
    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 16, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    const body = wolf.hitFlash > 0 ? '#8a8f96' : wolf.alpha ? '#3a2f33' : '#4a4a52';
    // Tail
    ctx.strokeStyle = body;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.quadraticCurveTo(-26, -8 + Math.sin(time * 4) * 3, -24, -14);
    ctx.stroke();
    // Body
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head (faces the player)
    const hx = Math.cos(facing) * 16;
    const hy = Math.sin(facing) * 4 - 4;
    ctx.beginPath();
    ctx.arc(hx, hy, 9, 0, Math.PI * 2);
    ctx.fill();
    // Ears
    ctx.beginPath();
    ctx.moveTo(hx - 6, hy - 6);
    ctx.lineTo(hx - 3, hy - 14);
    ctx.lineTo(hx, hy - 6);
    ctx.moveTo(hx + 2, hy - 7);
    ctx.lineTo(hx + 6, hy - 14);
    ctx.lineTo(hx + 8, hy - 5);
    ctx.fill();
    // Snout
    ctx.fillStyle = '#33333a';
    ctx.beginPath();
    ctx.ellipse(hx + Math.cos(facing) * 8, hy + Math.sin(facing) * 3, 5, 3.5, facing, 0, Math.PI * 2);
    ctx.fill();
    // Glowing eyes — flaring wide and bright while winding up.
    const eyeR = wolf.windingUp ? 3.4 : 1.8;
    ctx.fillStyle = wolf.alpha ? '#ff3b1a' : wolf.windingUp ? '#ff2e1a' : '#ffb61a';
    ctx.beginPath();
    ctx.arc(hx + Math.cos(facing) * 3 - 2, hy - 3, eyeR, 0, Math.PI * 2);
    ctx.arc(hx + Math.cos(facing) * 3 + 3, hy - 3, eyeR, 0, Math.PI * 2);
    ctx.fill();
    // Alpha ember mane
    if (wolf.alpha) {
      ctx.fillStyle = '#ff6b1a';
      ctx.beginPath();
      ctx.arc(-2, -8, 4, 0, Math.PI * 2);
      ctx.arc(-8, -6, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Warning mark over a wolf about to strike.
    if (wolf.windingUp) {
      ctx.fillStyle = '#ff2e1a';
      ctx.font = `bold 20px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('!', x, y - 30);
      ctx.textAlign = 'left';
    }
  }

  // ------------------------------------------------------------ particles

  drawFloats(ctx, floats) {
    ctx.textAlign = 'center';
    ctx.font = `bold 17px ${FONT}`;
    for (const f of floats) {
      const a = 1 - f.t / f.life;
      ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
      ctx.strokeStyle = `rgba(0,0,0,${a * 0.7})`;
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x, f.y - f.t * 34);
      ctx.fillText(f.text, f.x, f.y - f.t * 34);
    }
  }

  drawEmbers(ctx, fires, time) {
    ctx.fillStyle = '#ffb61a';
    for (const f of fires) {
      for (let i = 0; i < 5; i++) {
        const t = ((time * 0.5 + i * 0.37) % 1);
        const ex = f.x + Math.sin(i * 12.3 + time) * 10 * t;
        const ey = f.y - 10 - t * 55;
        ctx.globalAlpha = 1 - t;
        ctx.beginPath();
        ctx.arc(ex, ey, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawRain(ctx, rain, cam) {
    ctx.strokeStyle = 'rgba(174, 194, 224, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const r of rain) {
      ctx.moveTo(r.x - cam.x, r.y - cam.y);
      ctx.lineTo(r.x - cam.x - 4, r.y - cam.y + 14);
    }
    ctx.stroke();
  }

  // ------------------------------------------------------------ light

  drawLighting(ctx, game) {
    const { phase, player, world, time } = game;
    const lc = this.lightCanvas;
    const lctx = lc.getContext('2d');
    lctx.clearRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
    lctx.globalCompositeOperation = 'source-over';
    let darkness = 0;
    let tint = null;
    if (phase === 'dawn') {
      darkness = 0.12;
      tint = 'rgba(255, 170, 90, 0.10)';
    } else if (phase === 'day') {
      darkness = 0;
    } else if (phase === 'dusk') {
      darkness = 0.44;
      tint = 'rgba(255, 120, 40, 0.20)';
    } else {
      darkness = 0.84;
    }
    if (darkness <= 0 && !tint) return;
    if (darkness > 0) {
      lctx.fillStyle = `rgba(8, 14, 34, ${darkness})`;
      lctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
    }
    // Punch light holes where the player and the fires are.
    // A fire running low on fuel lights a smaller circle.
    lctx.globalCompositeOperation = 'destination-out';
    const punch = (wx, wy, r) => {
      const sx = wx - game.camera.x;
      const sy = wy - game.camera.y;
      const g = lctx.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(sx, sy, r, 0, Math.PI * 2);
      lctx.fill();
    };
    punch(player.x, player.y, player.lightRadius);
    for (const f of world.fires) {
      const fuel = clamp(f.fuel / CONFIG.fireFuelMaxSec, 0, 1);
      punch(f.x, f.y, CONFIG.fireLightRadius * (0.45 + 0.55 * fuel));
    }
    ctx.drawImage(lc, 0, 0);
    if (tint) {
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
    }
    // Dawn fog
    if (phase === 'dawn') {
      const p = phaseProgress(game.timeOfDay);
      ctx.fillStyle = `rgba(220, 228, 240, ${0.22 * (1 - p)})`;
      ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
    }
    void time;
  }

  // ------------------------------------------------------------ HUD

  bar(ctx, x, y, w, h, frac, fill, label, valueText) {
    ctx.fillStyle = 'rgba(10, 14, 20, 0.72)';
    roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 6);
    ctx.fill();
    ctx.fillStyle = '#222a33';
    roundRect(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = fill;
    roundRect(ctx, x, y, Math.max(0, w * clamp(frac, 0, 1)), h, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 8, y + h / 2 + 0.5);
    if (valueText) {
      ctx.textAlign = 'right';
      ctx.fillText(valueText, x + w - 8, y + h / 2 + 0.5);
    }
    ctx.textAlign = 'left';
  }

  drawHud(ctx, game) {
    const { player, day, timeOfDay, phase, crafting, pack } = game;
    ctx.textBaseline = 'alphabetic';
    // Top-left: health + hunger
    this.bar(ctx, 18, 16, 250, 22, player.health / CONFIG.maxHealth, '#d93b4a', '♥ Health', `${Math.ceil(player.health)}`);
    const hungerFrac = player.hunger / CONFIG.maxHunger;
    const hungerColor = hungerFrac < 0.25 ? '#ff7a1a' : '#e8a13c';
    this.bar(ctx, 18, 44, 250, 22, hungerFrac, hungerColor, '🍖 Hunger', `${Math.ceil(player.hunger)}`);
    if (hungerFrac < 0.25) {
      const blink = Math.sin(game.time * 6) > 0 ? 1 : 0.35;
      ctx.globalAlpha = blink;
      ctx.fillStyle = '#ff5a1a';
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText('⚠ HUNGER LOW — eat berries (Q)', 18, 88);
      ctx.globalAlpha = 1;
    }
    // Well-fed: a full belly mends the body.
    if (player.wellFed) {
      ctx.fillStyle = '#7dd87d';
      ctx.font = `bold 14px ${FONT}`;
      ctx.fillText('✚ Well-fed — mending', 18, 88);
    }

    // Top-center: day counter + time dial
    const cx = CONFIG.viewWidth / 2;
    ctx.fillStyle = 'rgba(10, 14, 20, 0.72)';
    roundRect(ctx, cx - 110, 12, 220, 58, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 17px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`Day ${day} of 3 — ${phase}`, cx, 34);
    // Dial: an arc the sun/moon travels across the day
    const frac = timeOfDay / CONFIG.dayLength;
    const dx = cx - 80 + frac * 160;
    const dy = 58 - Math.sin(frac * Math.PI) * 14;
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, 62, 80, Math.PI, 0);
    ctx.stroke();
    if (phase === 'night') {
      ctx.fillStyle = '#e8ecf4';
      ctx.beginPath();
      ctx.arc(dx, dy, 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffd93c';
      ctx.beginPath();
      ctx.arc(dx, dy, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.textAlign = 'left';

    // Objective banner (sized to the text so long objectives never spill out)
    ctx.font = `15px ${FONT}`;
    const objW = Math.ceil(ctx.measureText(game.objective).width) + 32;
    ctx.fillStyle = 'rgba(10, 14, 20, 0.6)';
    roundRect(ctx, cx - objW / 2, 76, objW, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.textAlign = 'center';
    ctx.fillText(game.objective, cx, 94);
    ctx.textAlign = 'left';

    // Craft message
    if (crafting.messageTimer > 0) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(crafting.message, cx, 130);
      ctx.textAlign = 'left';
    }

    // Bottom: inventory bar
    const slots = [
      { label: '🪵 Wood', n: player.inv.wood },
      { label: '🪨 Stone', n: player.inv.stone },
      { label: '🌾 Fiber', n: player.inv.fiber },
      { label: '🫐 Berry', n: player.inv.berry },
      { label: '🦴 Pelt', n: player.inv.pelt },
      { label: '🔥 Torch', n: player.torchTime > 0 ? `${Math.ceil(player.torchTime)}s` : '—' },
      { label: '🩹 Bandage', n: player.bandages },
      { label: '🧥 Cloak', n: player.hasCloak ? '✓' : '—' },
    ];
    const bw = 104;
    const totalW = slots.length * bw + (slots.length - 1) * 8;
    let bx = (CONFIG.viewWidth - totalW) / 2;
    const by = CONFIG.viewHeight - 52;
    for (const s of slots) {
      ctx.fillStyle = 'rgba(10, 14, 20, 0.72)';
      roundRect(ctx, bx, by, bw, 38, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `14px ${FONT}`;
      ctx.fillText(s.label, bx + 10, by + 16);
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(String(s.n), bx + 10, by + 33);
      bx += bw + 8;
    }

    // Craft hints, bottom-right
    ctx.fillStyle = 'rgba(10, 14, 20, 0.6)';
    roundRect(ctx, CONFIG.viewWidth - 560, CONFIG.viewHeight - 96, 546, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#cfe3ff';
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('1 Torch · 2 Bandage · 3 Cook · 4 Campfire · 5 Cloak · F Feed fire · Q Eat · B Bandage', CONFIG.viewWidth - 24, CONFIG.viewHeight - 74);
    ctx.textAlign = 'left';

    // Wolf direction indicators (danger off-screen). A wolf about to strike
    // gets a bigger, brighter marker so the player sees it coming.
    for (const w of pack.alive) {
      const sx = w.x - game.camera.x;
      const sy = w.y - game.camera.y;
      if (sx > -20 && sx < CONFIG.viewWidth + 20 && sy > -20 && sy < CONFIG.viewHeight + 20) continue;
      const ix = clamp(sx, 30, CONFIG.viewWidth - 30);
      const iy = clamp(sy, 30, CONFIG.viewHeight - 30);
      const a = angleTo(ix, iy, sx, sy);
      const big = w.windingUp ? 1.7 : 1;
      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(a);
      ctx.fillStyle = w.windingUp ? '#ff2e1a' : '#ff3b1a';
      ctx.beginPath();
      ctx.moveTo(12 * big, 0);
      ctx.lineTo(-8 * big, -8 * big);
      ctx.lineTo(-8 * big, 8 * big);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Damage vignette
    if (player.hurtFlash > 0) {
      const g = ctx.createRadialGradient(
        CONFIG.viewWidth / 2, CONFIG.viewHeight / 2, CONFIG.viewHeight * 0.35,
        CONFIG.viewWidth / 2, CONFIG.viewHeight / 2, CONFIG.viewHeight * 0.75,
      );
      g.addColorStop(0, 'rgba(217, 59, 74, 0)');
      g.addColorStop(1, `rgba(217, 59, 74, ${0.55 * player.hurtFlash})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
    }

    // Night cold warning
    if (phase === 'night' && !game.nearFireNow && player.torchTime <= 0) {
      const blink = Math.sin(game.time * 5) > 0 ? 1 : 0.4;
      ctx.globalAlpha = blink;
      ctx.fillStyle = '#9fd8ff';
      ctx.font = `bold 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('❄ FREEZING — get to a campfire or light a torch', CONFIG.viewWidth / 2, 156);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }
  }

  // ------------------------------------------------------------ screens

  drawTitle(ctx, game) {
    ctx.fillStyle = 'rgba(8, 12, 22, 0.78)';
    ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb61a';
    ctx.font = `bold 72px ${FONT}`;
    ctx.fillText('EMBERWILD', CONFIG.viewWidth / 2, 210);
    ctx.fillStyle = '#ffffff';
    ctx.font = `24px ${FONT}`;
    ctx.fillText('Asha the forager is stranded after the storm.', CONFIG.viewWidth / 2, 262);
    ctx.fillText('Gather by day. Craft by firelight. Survive 3 nights.', CONFIG.viewWidth / 2, 296);
    ctx.fillStyle = '#cfe3ff';
    ctx.font = `18px ${FONT}`;
    ctx.fillText('WASD move · Click to chop, mine and fight · 1 Torch · 2 Bandage · 3 Cook · 4 Campfire · 5 Cloak · F Feed fire · Q Eat', CONFIG.viewWidth / 2, 360);
    ctx.fillText('Wolves hunt at night — campfires keep them away, and their pelts sew a cloak.', CONFIG.viewWidth / 2, 392);
    const pulse = 0.6 + Math.sin(game.time * 3) * 0.4;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffe9a8';
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText('Click to begin', CONFIG.viewWidth / 2, 470);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  drawEnd(ctx, game, won) {
    ctx.fillStyle = won ? 'rgba(20, 40, 24, 0.82)' : 'rgba(24, 10, 14, 0.82)';
    ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#ffd93c' : '#ff6b5a';
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText(won ? 'DAWN OF DAY 4' : 'THE FOREST KEEPS YOU', CONFIG.viewWidth / 2, 280);
    ctx.fillStyle = '#ffffff';
    ctx.font = `22px ${FONT}`;
    ctx.fillText(
      won ? 'Asha survived Emberwild — three nights, three dawns.' : `Asha fell on day ${game.day}. The wolves eat well tonight.`,
      CONFIG.viewWidth / 2, 330,
    );
    ctx.fillStyle = '#cfe3ff';
    ctx.font = `18px ${FONT}`;
    ctx.fillText(`Gathered: ${game.stats.gathered} · Wolves driven off: ${game.stats.wolvesSlain} · Fires built: ${game.stats.firesBuilt} · Cloaks sewn: ${game.stats.cloaksCrafted} · Fires fed: ${game.stats.firesFed}`, CONFIG.viewWidth / 2, 380);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('Press R to play again', CONFIG.viewWidth / 2, 440);
    ctx.textAlign = 'left';
  }

  // ------------------------------------------------------------ frame

  draw(ctx, game) {
    const cam = game.camera;
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    this.drawGround(ctx, cam, game.time);
    // Nodes, fires, wolves, player — sorted by y so nearer things overlap.
    const drawables = [];
    for (const n of game.world.nodes) if (!n.dead) drawables.push({ y: n.y, f: () => this.drawNode(ctx, n, game.time) });
    for (const f of game.world.fires) drawables.push({ y: f.y, f: () => this.drawFire(ctx, f, game.time) });
    for (const w of game.pack.alive) drawables.push({ y: w.y, f: () => this.drawWolf(ctx, w, game.time) });
    drawables.push({ y: game.player.y, f: () => this.drawPlayer(ctx, game.player, game.time) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.f();
    // Campfire placement ghost
    if (game.crafting.placing) {
      const gx = game.mouseWorld.x;
      const gy = game.mouseWorld.y;
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.arc(gx, gy, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 14px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('Campfire — click to build', gx, gy - 34);
      ctx.textAlign = 'left';
    }
    this.drawEmbers(ctx, game.world.fires, game.time);
    this.drawFloats(ctx, game.floats);
    ctx.restore();

    // Rain falls over the whole screen (screen space).
    if (game.raining) this.drawRain(ctx, game.rain, cam);
    this.drawLighting(ctx, game);
    if (game.state === 'playing' || game.state === 'paused') {
      this.drawHud(ctx, game);
      if (game.state === 'paused') {
        ctx.fillStyle = 'rgba(8, 12, 22, 0.6)';
        ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold 40px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('PAUSED — press P to continue', CONFIG.viewWidth / 2, CONFIG.viewHeight / 2);
        ctx.textAlign = 'left';
      }
    }
    if (game.state === 'title') this.drawTitle(ctx, game);
    if (game.state === 'won') this.drawEnd(ctx, game, true);
    if (game.state === 'lost') this.drawEnd(ctx, game, false);
  }
}

/** A rounded-rectangle path (no Path2D, for older canvas). */
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
