// Emberwild v2 — crafting: the recipes, what they cost, the campfire
// placement mode (a ghost of the fire follows the mouse until you click),
// and feeding a burning campfire with wood so it does not burn out.
// v2 adds the Wolf-hide Cloak (key 5): armour sewn from the pelts of slain
// wolves, which halves wolf bites and makes the pack hesitate.
import { CONFIG } from './config.js';

export const CRAFTS = [
  { key: '1', id: 'torch', name: 'Torch', cost: { wood: 2, fiber: 1 }, hint: 'light for 2 min' },
  { key: '2', id: 'bandage', name: 'Bandage', cost: { fiber: 2 }, hint: '+30 health' },
  { key: '3', id: 'cook', name: 'Cook berries', cost: { berry: 2 }, hint: '+40 hunger, needs fire' },
  { key: '4', id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 }, hint: 'light + warmth' },
  { key: '5', id: 'cloak', name: 'Wolf Cloak', cost: { pelt: 2 }, hint: 'half wolf damage' },
];

/** Can the inventory pay this cost? */
export function canAfford(inv, cost) {
  return Object.entries(cost).every(([item, n]) => (inv[item] ?? 0) >= n);
}

function pay(inv, cost) {
  for (const [item, n] of Object.entries(cost)) inv[item] -= n;
}

export class Crafting {
  constructor() {
    this.placing = false; // campfire placement mode is on
    this.message = ''; // one-line feedback shown in the HUD
    this.messageTimer = 0;
  }

  say(text) {
    this.message = text;
    this.messageTimer = 3;
  }

  update(dt) {
    if (this.messageTimer > 0) this.messageTimer -= dt;
  }

  /** Try to craft by key ('1'..'5'). Returns a sound name or null. */
  tryCraft(key, player, world) {
    const craft = CRAFTS.find((c) => c.key === key);
    if (!craft) return null;
    if (craft.id === 'campfire') {
      if (!canAfford(player.inv, craft.cost)) {
        this.say('Need 5 wood + 3 stone for a campfire');
        return null;
      }
      this.placing = true;
      this.say('Click the ground to place the campfire (Esc cancels)');
      return null;
    }
    if (craft.id === 'cook' && !world.nearFire(player.x, player.y, 280)) {
      this.say('Cooking needs a campfire nearby');
      return null;
    }
    if (craft.id === 'cloak' && player.hasCloak) {
      this.say('You already wear a Wolf Cloak');
      return null;
    }
    if (!canAfford(player.inv, craft.cost)) {
      const need = Object.entries(craft.cost).map(([i, n]) => `${n} ${i}`).join(' + ');
      this.say(`Need ${need} for ${craft.name.toLowerCase()}`);
      return null;
    }
    pay(player.inv, craft.cost);
    if (craft.id === 'torch') {
      player.torchTime = CONFIG.torchDurationSec;
      this.say('Torch lit — 2 minutes of light');
    } else if (craft.id === 'bandage') {
      player.bandages++;
      this.say('Bandage ready — press B to use it');
    } else if (craft.id === 'cook') {
      player.hunger = Math.min(CONFIG.maxHunger, player.hunger + CONFIG.cookedHunger);
      this.say('Cooked berries — delicious (+40 hunger)');
    } else if (craft.id === 'cloak') {
      player.hasCloak = true;
      this.say('Wolf Cloak sewn — bites hurt half as much');
      return 'cloak';
    }
    return 'craft';
  }

  /** Feed the nearest burning campfire with one wood. Returns a sound name or null. */
  feedFire(player, world) {
    const fire = world.nearestFire(player.x, player.y);
    if (!fire || !fire.lit) {
      this.say('No campfire near enough to feed');
      return null;
    }
    const d = Math.hypot(fire.x - player.x, fire.y - player.y);
    if (d > CONFIG.fireFeedRange) {
      this.say('Stand closer to the campfire to feed it');
      return null;
    }
    if ((player.inv.wood ?? 0) <= 0) {
      this.say('Need wood to feed the fire');
      return null;
    }
    if (fire.fuel >= CONFIG.fireFuelMaxSec) {
      this.say('This fire is already burning strong');
      return null;
    }
    player.inv.wood--;
    fire.fuel = Math.min(CONFIG.fireFuelMaxSec, fire.fuel + CONFIG.fireFeedWoodSec);
    this.say('Fed the fire — it burns brighter');
    return 'feed';
  }

  /** Click while placing: spend the cost and build the fire. */
  placeFire(wx, wy, player, world) {
    this.placing = false;
    const cost = CONFIG.recipes.campfire;
    if (!canAfford(player.inv, cost)) return null;
    if (!world.addFire(wx, wy)) {
      this.say('Too close to another fire');
      return null;
    }
    pay(player.inv, cost);
    this.say('Campfire built — wolves keep their distance');
    return 'fire';
  }
}
