// Emberwild v2 — every tunable number for the game lives here, one place.
// v2 adds: the Wolf-hide Cloak (pelts become armour), campfire fuel (fires
// burn out unless fed with wood), pack flanking, well-fed regeneration, and
// a lunge telegraph so the player can see a strike coming.
export const CONFIG = {
  // World
  worldWidth: 2600,
  worldHeight: 1900,
  viewWidth: 1280,
  viewHeight: 720,
  // Day / night: one full day lasts 150 seconds.
  dayLength: 150,
  dawnEnd: 25, // 0-25 dawn
  dayEnd: 85, // 25-85 day
  duskEnd: 110, // 85-110 dusk
  daysToSurvive: 3, // win at dawn of day 4
  // Player
  playerSpeed: 175,
  playerRadius: 16,
  maxHealth: 100,
  maxHunger: 100,
  hungerDrainPerSec: 0.34, // ~5 minutes from full to empty
  starveDamagePerSec: 1.0,
  coldDamagePerSec: 1.5, // at night, away from fire or torch
  fireHealPerSec: 1.0, // near a campfire, while fed
  wellFedHunger: 80, // above this hunger, the body mends itself
  wellFedRegenPerSec: 0.8, // health regained while well-fed
  axeRange: 78,
  axeArc: 1.9, // radians, centred on aim
  axeCooldown: 0.42,
  axeDamage: 1,
  // Gathering: every node takes 3 hits.
  nodeHits: 3,
  nodeRespawnSec: 45,
  treeCount: 26,
  rockCount: 14,
  bushCount: 16,
  grassCount: 22,
  // Crafting recipes: what each craft costs.
  recipes: {
    campfire: { wood: 5, stone: 3 },
    torch: { wood: 2, fiber: 1 },
    bandage: { fiber: 2 },
    cook: { berry: 2 },
    cloak: { pelt: 2 },
  },
  torchDurationSec: 120,
  bandageHeal: 30,
  berryHunger: 15,
  cookedHunger: 40,
  // Wolf-hide Cloak: armour sewn from the pelts of slain wolves.
  cloakDamageReduction: 0.5, // wolf bites hurt half as much
  cloakHesitationSec: 1.4, // wolves wait this much longer before lunging
  // Fire
  fireLightRadius: 330,
  fireWarmRadius: 300,
  fireWolfKeepOut: 205,
  fireFuelMaxSec: 100, // a fresh campfire burns this long
  fireFeedWoodSec: 40, // each wood fed to a fire adds this many seconds
  fireFeedRange: 130, // how close the player must stand to feed a fire
  torchLightRadius: 265,
  baseLightRadius: 145,
  // Wolves
  wolfSpeed: 122,
  wolfLungeSpeed: 330,
  wolfCircleRadius: 135,
  wolfLungeCooldown: 2.2,
  wolfLungeWindupSec: 0.45, // telegraph: eyes flare before the strike
  wolfDamage: 12,
  alphaDamage: 18,
  wolfHealth: 2, // axe hits to kill
  alphaHealth: 4,
  wolvesPerNight: [0, 2, 3, 4], // index by day: night 1 = 2, night 2 = 3, night 3 = 3 + alpha
  // Camera
  cameraLerp: 0.12,
};

/** The phase of the day for a time-of-day in seconds (0..dayLength). */
export function dayPhase(t) {
  if (t < CONFIG.dawnEnd) return 'dawn';
  if (t < CONFIG.dayEnd) return 'day';
  if (t < CONFIG.duskEnd) return 'dusk';
  return 'night';
}

/** 0..1 progress through the current phase (for sky colour blending). */
export function phaseProgress(t) {
  const phase = dayPhase(t);
  if (phase === 'dawn') return t / CONFIG.dawnEnd;
  if (phase === 'day') return (t - CONFIG.dawnEnd) / (CONFIG.dayEnd - CONFIG.dawnEnd);
  if (phase === 'dusk') return (t - CONFIG.dayEnd) / (CONFIG.duskEnd - CONFIG.dayEnd);
  return (t - CONFIG.duskEnd) / (CONFIG.dayLength - CONFIG.duskEnd);
}
