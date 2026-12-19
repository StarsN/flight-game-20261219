// missions.js — sortie logic: objective queues (rings → cargo → photo → landing),
// combo scoring, par-time medals, crate ballistics, beacon framing checks.
import { MISSIONS, ROUTES } from './config.js';
import { buildRoute } from './world.js';

export function startMission(missionIndex, seed = 20261219) {
  const mission = MISSIONS[missionIndex % MISSIONS.length];
  const routeIndex = mission.route;
  const built = buildRoute(routeIndex, seed + missionIndex * 17);
  const objectives = [];
  if (mission.goal === 'rings' || mission.goal === 'mixed') {
    built.rings.forEach((ring, i) => objectives.push({ kind: 'ring', ring, label: `Ring ${i + 1}/${built.rings.length}` }));
  }
  if (mission.goal === 'cargo' || mission.goal === 'mixed') {
    const n = mission.goal === 'mixed' ? 2 : 4;
    built.pads.slice(0, n).forEach((pad, i) => objectives.push({ kind: 'cargo', pad, label: `Cargo ${i + 1}/${n} → ${pad.name}` }));
  }
  if (mission.goal === 'photo' || mission.goal === 'mixed') {
    const n = mission.goal === 'mixed' ? 2 : 5;
    built.beacons.slice(0, n).forEach((beacon, i) => objectives.push({ kind: 'photo', beacon, label: `Photo ${i + 1}/${n} · ${beacon.name}` }));
  }
  objectives.push({ kind: 'landing', runway: built.runway, label: `Land at ${built.runway.island}` });
  return {
    missionIndex, mission, routeIndex,
    route: ROUTES[routeIndex],
    ...built,
    objectives,
    current: 0,
    score: 0, combo: 0, bestCombo: 0,
    cargo: 6, crates: [],
    elapsed: 0, finished: false, medal: null,
    banner: null, bannerUntil: 0,
  };
}

export function currentObjective(ms) {
  return ms.objectives[ms.current] || null;
}

export function objectivePoint(ms) {
  const obj = currentObjective(ms);
  if (!obj) return null;
  if (obj.kind === 'ring') return obj.ring;
  if (obj.kind === 'cargo') return obj.pad;
  if (obj.kind === 'photo') return obj.beacon;
  return obj.runway;
}

export function routePointsAhead(ms) {
  return ms.objectives.slice(ms.current).map((obj) =>
    obj.kind === 'ring' ? obj.ring : obj.kind === 'cargo' ? obj.pad : obj.kind === 'photo' ? obj.beacon : obj.runway);
}

function complete(ms, points, banner, sub, events, type) {
  ms.combo += 1;
  ms.bestCombo = Math.max(ms.bestCombo, ms.combo);
  const gained = points * Math.max(1, ms.combo);
  ms.score += gained;
  ms.banner = { text: banner, sub: `${sub} · +${gained} pts${ms.combo > 1 ? ` · combo ×${ms.combo}` : ''}` };
  ms.current += 1;
  events.push({ type, combo: ms.combo, gained });
  if (ms.current >= ms.objectives.length) finishMission(ms, events);
}

export function finishMission(ms, events) {
  ms.finished = true;
  const par = ms.route.par;
  const timeBonus = Math.max(0, Math.round((par * 1.6 - ms.elapsed) * 12));
  ms.score += timeBonus;
  ms.medal = ms.elapsed <= par ? 'GOLD' : ms.elapsed <= par * 1.45 ? 'SILVER' : 'BRONZE';
  ms.banner = { text: `🏅 ${ms.medal} — MISSION COMPLETE`, sub: `${ms.mission.title} · ${ms.score.toLocaleString()} pts · time bonus +${timeBonus}` };
  events.push({ type: 'finished', medal: ms.medal });
}

export function dropCrate(ms, flight) {
  if (ms.cargo <= 0) return false;
  ms.cargo -= 1;
  ms.crates.push({
    x: flight.x, y: flight.y - 3, z: flight.z,
    vx: Math.sin(flight.heading) * flight.speed * 0.92,
    vz: Math.cos(flight.heading) * flight.speed * 0.92,
    vy: flight.vy * 0.5, landed: false, chute: 0,
  });
  return true;
}

export function stepMission(ms, flight, dt, time, terrainAt) {
  const events = [];
  if (ms.finished) return events;
  ms.elapsed += dt;
  const obj = currentObjective(ms);
  if (!obj) return events;

  // Falling crates with parachutes.
  for (const crate of ms.crates) {
    if (crate.landed) continue;
    crate.chute = Math.min(1, crate.chute + dt * 1.6);
    crate.vy = Math.max(crate.vy - 22 * dt, -11 * crate.chute - 2);
    crate.vx *= 1 - dt * 0.55 * crate.chute;
    crate.vz *= 1 - dt * 0.55 * crate.chute;
    crate.x += crate.vx * dt; crate.z += crate.vz * dt; crate.y += crate.vy * dt;
    const ground = Math.max(0, terrainAt(crate.x, crate.z));
    if (crate.y <= ground + 1.5) {
      crate.y = ground + 1.5; crate.landed = true;
      if (obj.kind === 'cargo') {
        const d = Math.hypot(crate.x - obj.pad.x, crate.z - obj.pad.z);
        if (d < 46) {
          obj.pad.hit = true;
          complete(ms, d < 16 ? 520 : 380, d < 16 ? '🎯 BULLSEYE DROP' : '📦 CARGO DELIVERED',
            `${obj.pad.name} pad · ${Math.round(d)} m from centre`, events, 'cargo');
        } else {
          ms.combo = 0;
          ms.banner = { text: '📦 CRATE MISSED', sub: `${Math.round(d)} m from the pad — lead the drop, slow down` };
          events.push({ type: 'cargoMiss', distance: d });
          if (ms.cargo <= 0) ms.cargo = 3; // airdrop resupply keeps the sortie alive
        }
      }
    }
  }

  if (obj.kind === 'ring') {
    const ring = obj.ring;
    const d = Math.hypot(flight.x - ring.x, flight.y - ring.y, flight.z - ring.z);
    if (d < ring.r * 0.98) {
      ring.taken = true;
      const centred = d < ring.r * 0.38;
      complete(ms, centred ? 460 : 320, centred ? '◎ DEAD CENTRE' : '◎ RING THREADED',
        obj.label, events, 'ring');
    }
  }
  return events;
}

export function tryPhoto(ms, flight) {
  const obj = currentObjective(ms);
  if (!obj || obj.kind !== 'photo') return { ok: false, reason: 'No photo objective active' };
  const b = obj.beacon;
  const dx = b.x - flight.x, dz = b.z - flight.z;
  const dist = Math.hypot(dx, dz, b.y - flight.y);
  const bearing = Math.atan2(dx, dz);
  let rel = bearing - flight.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (dist < 620 && Math.abs(rel) < 0.42) {
    b.shot = true;
    const events = [];
    complete(ms, dist < 300 ? 480 : 340, '📸 BEACON FRAMED', `${b.name} · ${Math.round(dist)} m`, events, 'photo');
    return { ok: true, events };
  }
  return { ok: false, reason: dist >= 620 ? `Too far — ${Math.round(dist)} m (need < 620)` : 'Beacon not in frame — point the nose at the light' };
}

export function tryLandingComplete(ms, grade) {
  const obj = currentObjective(ms);
  if (!obj || obj.kind !== 'landing' || grade.points <= 0) return [];
  const events = [];
  complete(ms, grade.points, `🛬 ${grade.label}`, `Runway ${obj.runway.island}`, events, 'landing');
  return events;
}

export function medalFor(elapsed, par) {
  return elapsed <= par ? 'GOLD' : elapsed <= par * 1.45 ? 'SILVER' : 'BRONZE';
}
