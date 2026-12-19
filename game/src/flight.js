// flight.js — arcade-but-honest flight model: throttle, pitch, roll, stall,
// gusts, fuel burn, gear/flap drag, ground roll, touchdown grading, damage.
import { clamp, wrapAngle } from './random.js';
import { terrainHeight } from './world.js';

export function newFlight(aircraft, start) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading, pitch: 0, roll: 0,
    speed: start.speed ?? 58, throttle: 0.62,
    vy: 0, fuel: aircraft.fuel, hull: aircraft.hull,
    gear: false, flaps: false, onGround: false,
    stalled: false, gForce: 1, windX: 0, windZ: 0,
    distance: 0, airTime: 0,
  };
}

// controls: { pitch:-1..1, roll:-1..1, throttleDelta, brake }
export function stepFlight(f, ac, controls, weather, dt, time) {
  const authority = clamp(f.speed / 70, 0.25, 1.25); // controls answer at every speed, softer when slow
  f.roll += (controls.roll * 1.05 * ac.turn * authority - f.roll * 2.6) * dt * 2.2;
  f.roll = clamp(f.roll, -1.25, 1.25);
  const pitchTarget = controls.pitch * 0.52 * authority;
  f.pitch += (pitchTarget - f.pitch) * Math.min(1, dt * 2.4);

  f.throttle = clamp(f.throttle + controls.throttleDelta * dt * 0.55, 0, 1);
  const drag = 0.16 + (f.gear ? 0.10 : 0) + (f.flaps ? 0.13 : 0) + Math.abs(f.roll) * 0.05;
  const thrust = f.throttle * ac.accel * (f.fuel > 0 ? 1 : 0);
  f.speed += (thrust - drag * f.speed - Math.sin(f.pitch) * 21 - (controls.brake ? 26 : 0)) * dt;
  f.speed = clamp(f.speed, 0, ac.topSpeed * 1.18);

  f.stalled = f.speed < ac.stall && !f.onGround;
  const lift = clamp((f.speed - ac.stall * 0.55) / (ac.stall * 1.4), 0, 1.15) * (f.flaps ? 1.18 : 1);
  const turnRate = Math.sin(f.roll) * 0.62 * ac.turn * authority;
  f.heading = wrapAngle(f.heading + turnRate * dt);

  // Gusting crosswind, stronger in storm weather.
  const gust = weather.wind * (0.6 + 0.4 * Math.sin(time * 0.7) * Math.sin(time * 1.93 + 2));
  f.windX = Math.sin(time * 0.05 + 1.2) * gust;
  f.windZ = Math.cos(time * 0.04) * gust * 0.8;

  const vx = Math.sin(f.heading) * Math.cos(f.pitch) * f.speed + f.windX;
  const vz = Math.cos(f.heading) * Math.cos(f.pitch) * f.speed + f.windZ;
  f.vy = Math.sin(f.pitch) * f.speed * ac.climb * lift - (f.stalled ? 15 : 0) - (lift < 0.55 ? (0.55 - lift) * 26 : 0);
  if (f.onGround) f.vy = Math.max(0, f.vy);

  f.x += vx * dt; f.z += vz * dt; f.y += f.vy * dt;
  f.distance += f.speed * dt;
  f.airTime += dt;
  f.gForce = 1 + Math.abs(Math.sin(f.roll)) * (f.speed / 90) + Math.max(0, controls.pitch) * 0.7;
  f.fuel = Math.max(0, f.fuel - dt * (0.22 + f.throttle * 0.85) * (ac.kind === 'jet' ? 1.35 : 1));

  const ground = Math.max(0, terrainHeight(f.x, f.z));
  const events = [];
  if (f.y <= ground + 2.2) {
    const sink = -f.vy;
    if (!f.onGround && f.airTime > 2) {
      events.push({ type: 'touchdown', sink, speed: f.speed, gear: f.gear, ground });
    }
    f.y = ground + 2.2;
    f.onGround = true;
    f.pitch = Math.max(f.pitch, -0.02);
    f.roll *= 0.8;
    if (f.throttle < 0.25) f.speed = Math.max(0, f.speed - 14 * dt);
    if (f.speed > ac.stall * 1.25 && controls.pitch > 0.25 && f.gear) { f.onGround = false; f.y += 3; }
  } else if (f.y > ground + 7) {
    f.onGround = false;
  }
  if (f.y < 2.2 && ground <= 0) { // ditched in the sea
    events.push({ type: 'splash', speed: f.speed });
    f.y = 2.2; f.onGround = true;
  }
  f.y = Math.min(f.y, 2400);
  return events;
}

export function gradeTouchdown(sink, speed, gear, runwayAligned) {
  if (!gear) return { label: 'BELLY LANDING', damage: 34, points: 0 };
  if (sink > 9 || speed > 95) return { label: 'HARD ARRIVAL', damage: 26, points: 40 };
  if (sink <= 2.2 && runwayAligned) return { label: 'GREASED IT', damage: 0, points: 600 };
  if (sink <= 4.5) return { label: runwayAligned ? 'SMOOTH TOUCHDOWN' : 'FIELD LANDING', damage: 2, points: runwayAligned ? 420 : 200 };
  return { label: 'FIRM TOUCHDOWN', damage: 9, points: 180 };
}

export function headingDegrees(heading) {
  const deg = ((heading * 180) / Math.PI) % 360;
  return (deg + 360) % 360;
}
export function compassPoint(deg) {
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
}
