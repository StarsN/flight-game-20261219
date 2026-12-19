// world.js — the atlas itself: island terrain heightfield, runways, sky rings,
// cargo pads, photo beacons, towns, lighthouse, clouds. All seeded, all offline.
import { mulberry32, hash2, clamp } from './random.js';
import { ROUTES, WORLD } from './config.js';

// Island centres (x, z, radius, peak height). Routes fly between these.
export const ISLANDS = [
  { name: 'Ember Isle',    x: 0,     z: 0,     r: 1500, peak: 210 },
  { name: 'Coral Cay',     x: 3400,  z: -2200, r: 1100, peak: 90 },
  { name: 'Gale Rock',     x: -3600, z: -2600, r: 900,  peak: 260 },
  { name: 'Lantern Isle',  x: 2600,  z: 3000,  r: 1200, peak: 150 },
  { name: 'Red Mesa',      x: -3000, z: 2800,  r: 1400, peak: 300 },
  { name: 'Port Sable',    x: 800,   z: -4200, r: 1300, peak: 120 },
  { name: 'Crown Peak',    x: -800,  z: 5200,  r: 1600, peak: 430 },
  { name: 'Mistral Atoll', x: 5200,  z: 900,   r: 1000, peak: 70 },
];

export function terrainHeight(x, z) {
  let h = -26; // sea floor
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isl.r;
    if (d < 1.35) {
      const dome = Math.max(0, 1 - d * d);
      const ridge = 0.72 + 0.28 * Math.sin(x * 0.004 + z * 0.0031) * Math.cos(z * 0.005 - x * 0.002);
      h = Math.max(h, isl.peak * dome * dome * ridge - 14);
    }
  }
  // Flatten a shelf where each runway sits so landings read as landings.
  for (const rw of RUNWAYS) {
    const dx = x - rw.x, dz = z - rw.z;
    const along = dx * Math.sin(rw.heading) + dz * Math.cos(rw.heading);
    const across = dx * Math.cos(rw.heading) - dz * Math.sin(rw.heading);
    if (Math.abs(along) < WORLD.runwayLength * 0.72 && Math.abs(across) < 190) {
      const t = clamp(1 - Math.abs(across) / 190, 0, 1);
      h = h * (1 - t * t) + rw.elev * t * t;
    }
  }
  return h;
}

export const RUNWAYS = ISLANDS.map((isl, i) => ({
  island: isl.name,
  x: isl.x + (i % 2 ? 260 : -240),
  z: isl.z + (i % 3 - 1) * 320,
  heading: (i * 0.83) % Math.PI,
  elev: 26 + (i % 4) * 9,
}));

export function buildRoute(routeIndex, seed) {
  const route = ROUTES[routeIndex];
  const rng = mulberry32(seed * 7919 + routeIndex * 104729 + 13);
  const home = ISLANDS.find((i) => i.name === route.island) || ISLANDS[0];
  const rings = [];
  let x = home.x, z = home.z, heading = rng() * Math.PI * 2;
  for (let i = 0; i < route.rings; i++) {
    heading += (rng() - 0.5) * 1.15;
    const leg = 620 + rng() * 520;
    x += Math.sin(heading) * leg;
    z += Math.cos(heading) * leg;
    const ground = Math.max(0, terrainHeight(x, z));
    rings.push({
      x, z, heading,
      y: ground + 150 + rng() * 230,
      r: WORLD.ringRadius,
      taken: false,
    });
  }
  const pads = [];
  for (let i = 0; i < 4; i++) {
    const px = home.x + (rng() - 0.5) * 1800;
    const pz = home.z + (rng() - 0.5) * 1800;
    pads.push({ x: px, z: pz, y: Math.max(2, terrainHeight(px, pz)), hit: false, name: ['Dock', 'Depot', 'Lighthouse', 'Village'][i] });
  }
  const beacons = [];
  for (let i = 0; i < 5; i++) {
    const bx = home.x + (rng() - 0.5) * 2400;
    const bz = home.z + (rng() - 0.5) * 2400;
    beacons.push({ x: bx, z: bz, y: Math.max(10, terrainHeight(bx, bz)) + 46, shot: false, name: ['Summit', 'Falls', 'Harbor', 'Spire', 'Lagoon'][i] });
  }
  const runway = RUNWAYS[ISLANDS.indexOf(home)] || RUNWAYS[0];
  return { route, home, rings, pads, beacons, runway };
}

export function buildClouds(seed, count = 90) {
  const rng = mulberry32(seed * 31 + 7);
  const clouds = [];
  for (let i = 0; i < count; i++) {
    clouds.push({
      x: (rng() - 0.5) * 13000,
      z: (rng() - 0.5) * 13000,
      y: 420 + rng() * 520,
      s: 140 + rng() * 340,
      puffs: 4 + Math.floor(rng() * 5),
      shade: rng(),
    });
  }
  return clouds;
}

export function buildTown(island, seed) {
  const rng = mulberry32(seed + island.x);
  const houses = [];
  for (let i = 0; i < 42; i++) {
    const a = rng() * Math.PI * 2, d = 180 + rng() * island.r * 0.42;
    const x = island.x + Math.cos(a) * d, z = island.z + Math.sin(a) * d;
    const y = terrainHeight(x, z);
    if (y > 4 && y < 130) houses.push({ x, z, y, w: 16 + rng() * 22, h: 12 + rng() * 30, hue: rng() });
  }
  return houses;
}

export function scatterTrees(x, z, cell) {
  // Deterministic tree test for a terrain cell — same forest every flight.
  const h = hash2(Math.floor(x / cell), Math.floor(z / cell));
  return h > 0.62 ? h : 0;
}
