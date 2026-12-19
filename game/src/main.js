// main.js — SKYLANE ATLAS game loop: attract-mode briefing over live flight,
// hangar (6 aircraft), 18 missions over 12 routes, chase/cockpit cameras,
// autopilot demo, deterministic ?shot= scenes for screenshots.
import { AIRCRAFT, MISSIONS, ROUTES, WEATHERS } from './config.js';
import { buildClouds, buildTown, ISLANDS, terrainHeight, RUNWAYS } from './world.js';
import { newFlight, stepFlight, gradeTouchdown } from './flight.js';
import { startMission, currentObjective, objectivePoint, routePointsAhead, stepMission, dropCrate, tryPhoto, tryLandingComplete } from './missions.js';
import { makeCamera, drawSky, drawTerrain, drawRunway, drawRing, drawPad, drawBeacon, drawTown, drawClouds, drawTraffic, drawRain, drawAircraft, project } from './render.js';
import { drawHud, drawBanner, panel } from './hud.js';
import { Input, CONTROL_LINES } from './input.js';
import { FlightAudio } from './audio.js';
import { clamp, wrapAngle } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 20261219);

let W = 1280, H = 800, dpr = 1;
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
}
window.addEventListener('resize', resize);
resize();

const audio = new FlightAudio();
const clouds = buildClouds(seed);
const towns = ISLANDS.map((isl) => buildTown(isl, seed));

let aircraftIndex = 2; // Viper jet for the cover frame
let missionIndex = 8;  // Sunset Grand Tour
let ms = startMission(missionIndex, seed);
let flight = spawnFlight();
let view = 'chase';
let mode = 'briefing'; // briefing | flying | hangar | paused | debrief
let time = 0;
let bannerUntil = 0;
let toast = null, toastUntil = 0;
let shake = 0;
let stallHornAt = 0;
let totalScore = 0;
let medals = {};

function aircraft() { return AIRCRAFT[aircraftIndex]; }
function weatherName() { return ms.route.weather; }
function weather() { return WEATHERS[weatherName()]; }

function spawnFlight() {
  const obj = objectivePoint(ms);
  const ring = ms.rings[0];
  const target = ring || obj;
  const heading = target ? target.heading ?? Math.atan2(target.x - ms.home.x, target.z - ms.home.z) : 0.6;
  const back = 520;
  return newFlight(aircraft(), {
    x: (target ? target.x : ms.home.x) - Math.sin(heading) * back,
    y: target ? Math.max(190, target.y - 26) : 320,
    z: (target ? target.z : ms.home.z) - Math.cos(heading) * back,
    heading, speed: 74,
  });
}

function resetMission(nextMission, nextAircraft) {
  if (nextMission !== undefined) missionIndex = ((nextMission % MISSIONS.length) + MISSIONS.length) % MISSIONS.length;
  if (nextAircraft !== undefined) aircraftIndex = nextAircraft;
  ms = startMission(missionIndex, seed);
  flight = spawnFlight();
  bannerUntil = 0; toast = null;
}

function showToast(text) { toast = text; toastUntil = time + 3.4; }

function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'ring') audio.ring(ev.combo);
    if (ev.type === 'cargo') audio.cargo();
    if (ev.type === 'photo') audio.photo();
    if (ev.type === 'finished') {
      audio.fanfare();
      totalScore += ms.score;
      medals[missionIndex] = ms.medal;
      mode = 'debrief';
    }
  }
  if (events.length && ms.banner) bannerUntil = time + 3.2;
}

const input = new Input(canvas, (action) => {
  audio.ensure();
  if (action === 'confirm' || action === 'pointer') {
    if (mode === 'briefing') { mode = 'flying'; showToast('You have the controls — follow the gold ring'); }
    else if (mode === 'debrief') { resetMission(missionIndex + 1); mode = 'briefing'; }
    else if (mode === 'hangar') mode = 'briefing';
  }
  if (action === 'gear') { flight.gear = !flight.gear; showToast(flight.gear ? 'Gear down — three greens' : 'Gear up'); }
  if (action === 'flaps') { flight.flaps = !flight.flaps; showToast(flight.flaps ? 'Flaps down — more lift, more drag' : 'Flaps up'); }
  if (action === 'camera') { view = view === 'chase' ? 'cockpit' : 'chase'; showToast(view === 'cockpit' ? 'Cockpit view — instruments lit' : 'Chase view'); }
  if (action === 'mute') showToast(audio.toggleMute() ? 'Sound off' : 'Sound on');
  if (action === 'pause' && (mode === 'flying' || mode === 'paused')) mode = mode === 'paused' ? 'flying' : 'paused';
  if (action === 'hangar') mode = mode === 'hangar' ? 'briefing' : 'hangar';
  if (action === 'menu') mode = 'briefing';
  if (action === 'restart') { resetMission(); mode = 'flying'; }
  if (action === 'nextMission') { resetMission(missionIndex + 1); mode = 'briefing'; }
  if (action.startsWith('aircraft')) {
    const i = Number(action.slice(8));
    if (mode === 'hangar' || mode === 'briefing') { resetMission(undefined, i); mode = 'hangar'; }
  }
  if (action === 'cargo' && mode === 'flying') {
    if (dropCrate(ms, flight)) showToast(`Crate away — ${ms.cargo} left. Watch the chute`);
    else showToast('No crates left');
  }
  if (action === 'photo' && mode === 'flying') {
    const res = tryPhoto(ms, flight);
    if (res.ok) handleEvents(res.events);
    else { audio.photo(); showToast(res.reason); }
  }
});

// Autopilot: flies the attract demo and the screenshot scenes honestly through
// the same flight model the player uses.
function autopilotAxes() {
  const target = objectivePoint(ms);
  if (!target) return { pitch: 0, roll: 0, throttleDelta: 0, brake: false };
  const dx = target.x - flight.x, dz = target.z - flight.z;
  const desired = Math.atan2(dx, dz);
  const err = wrapAngle(desired - flight.heading);
  const targetY = target.y !== undefined && currentObjective(ms)?.kind === 'ring' ? target.y : Math.max(240, (target.y || 0) + 170);
  const altErr = targetY - flight.y;
  return {
    pitch: clamp(altErr / 190, -0.75, 0.85),
    roll: clamp(err * 1.5, -1, 1),
    throttleDelta: flight.speed < 96 ? 0.7 : flight.speed > 132 ? -0.7 : 0,
    brake: false,
  };
}

function step(dt) {
  time += dt;
  const axes = mode === 'flying' ? input.axes(W, H) : autopilotAxes();
  if (mode !== 'paused' && mode !== 'debrief') {
    const events = stepFlight(flight, aircraft(), axes, weather(), dt, time);
    for (const ev of events) {
      if (ev.type === 'touchdown') {
        const rw = ms.runway;
        const along = Math.abs(wrapAngle(flight.heading - rw.heading)) < 0.5 || Math.abs(wrapAngle(flight.heading - rw.heading - Math.PI)) < 0.5;
        const nearRunway = Math.hypot(flight.x - rw.x, flight.z - rw.z) < 460;
        const grade = gradeTouchdown(ev.sink, ev.speed, ev.gear, along && nearRunway);
        flight.hull = Math.max(0, flight.hull - grade.damage);
        shake = grade.damage > 10 ? 14 : 5;
        audio.touchdown(grade.damage === 0);
        ms.banner = { text: `🛬 ${grade.label}`, sub: `Sink ${ev.sink.toFixed(1)} m/s · ${Math.round(ev.speed * 1.94)} kt${grade.damage ? ` · hull -${grade.damage}` : ''}` };
        bannerUntil = time + 3.4;
        if (mode === 'flying') handleEvents(tryLandingComplete(ms, grade));
        if (flight.hull <= 0) { showToast('Hull gone — resetting the sortie'); resetMission(); }
      }
      if (ev.type === 'splash' && ev.speed > 30) {
        flight.hull = Math.max(0, flight.hull - 18);
        ms.banner = { text: '🌊 DITCHED IN THE SEA', sub: 'Climb away or reset with R' };
        bannerUntil = time + 3.4;
      }
    }
    if (mode === 'flying' || mode === 'briefing') {
      handleEvents(stepMission(ms, flight, dt, time, terrainHeight));
      // In briefing the autopilot may thread rings; keep the demo from finishing.
      if (mode === 'briefing' && ms.current > 2) resetMission();
    }
    if (flight.stalled && time > stallHornAt) { audio.stallHorn(); stallHornAt = time + 1.1; }
    if (flight.fuel <= 0 && flight.throttle > 0) showToast('Fuel empty — glide to the runway');
  }
  audio.update(flight, aircraft());
  shake = Math.max(0, shake - dt * 30);
}

function drawWorld() {
  const cam = makeCamera(flight, view, W, H, time);
  if (shake > 0) { cam.cx += (Math.random() - 0.5) * shake; cam.cy += (Math.random() - 0.5) * shake; }
  drawSky(ctx, W, H, weather(), weatherName(), cam, time);
  drawTerrain(ctx, W, H, cam, flight, weather(), weatherName());
  for (const rw of RUNWAYS) drawRunway(ctx, cam, rw, weatherName(), time);
  towns.forEach((houses) => drawTown(ctx, cam, houses, weatherName(), time));
  const obj = currentObjective(ms);
  ms.pads.forEach((pad) => drawPad(ctx, cam, pad, obj?.kind === 'cargo' && obj.pad === pad, time));
  ms.beacons.forEach((b) => drawBeacon(ctx, cam, b, obj?.kind === 'photo' && obj.beacon === b, time));
  // Crates under parachutes
  for (const crate of ms.crates) {
    const p = project(cam, crate.x, crate.y, crate.z);
    if (!p) continue;
    const s = clamp(p.scale * 9, 2, 26);
    ctx.fillStyle = '#c98a4b'; ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    if (!crate.landed && crate.chute > 0.2) {
      ctx.fillStyle = 'rgba(247,243,232,0.95)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y - s * 1.7, s * 1.5, s * 0.62, 0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(40,50,65,0.7)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(p.x - s * 1.4, p.y - s * 1.7); ctx.lineTo(p.x, p.y - s / 2);
      ctx.moveTo(p.x + s * 1.4, p.y - s * 1.7); ctx.lineTo(p.x, p.y - s / 2); ctx.stroke();
    }
  }
  drawTraffic(ctx, cam, time);
  // Rings far-to-near so the gold one pops last.
  const ringStates = ms.rings.map((ring) => ({
    ring,
    state: ring.taken ? 'taken' : obj?.kind === 'ring' && obj.ring === ring ? 'next' : 'later',
    d: Math.hypot(ring.x - flight.x, ring.z - flight.z),
  })).sort((a, b) => b.d - a.d);
  for (const { ring, state } of ringStates) drawRing(ctx, cam, ring, state, time);
  drawClouds(ctx, cam, clouds, weather(), weatherName(), flight);
  drawAircraft(ctx, W, H, flight, aircraft(), time, view);
  if (weather().rain) drawRain(ctx, W, H, flight, time);
  return cam;
}

function missionHudState() {
  const obj = currentObjective(ms);
  const target = objectivePoint(ms);
  return {
    missionNo: missionIndex + 1,
    routeName: ms.route.name,
    title: ms.mission.title,
    objective: obj ? `▸ ${obj.label}${target ? ` · ${Math.round(Math.hypot(target.x - flight.x, target.z - flight.z))} m` : ''}` : 'Sortie complete',
    done: ms.current, total: ms.objectives.length,
    score: ms.score, combo: ms.combo, cargo: ms.cargo,
    timeLeft: ms.route.par * 1.6 - ms.elapsed, par: ms.route.par,
    targetHeading: target ? Math.atan2(target.x - flight.x, target.z - flight.z) : null,
    routePoints: routePointsAhead(ms),
  };
}

function drawBriefing() {
  // Right-hand briefing card over the live attract flight — never a menu screen.
  const pw = Math.min(520, W * 0.46), x = W - pw - 24, y = H * 0.30;
  panel(ctx, x, y, pw, 356, 18);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd34e'; ctx.font = '900 15px system-ui, sans-serif';
  ctx.fillText('SKYLANE ATLAS', x + 24, y + 36);
  ctx.fillStyle = '#eaf4fc'; ctx.font = '900 31px system-ui, sans-serif';
  ctx.fillText('12 Routes · 6 Aircraft', x + 24, y + 74);
  ctx.fillText('18 Missions · 40 Rings', x + 24, y + 110);
  ctx.fillStyle = '#9db8cc'; ctx.font = '600 16.5px system-ui, sans-serif';
  const lines = [
    `Now flying: ${ms.mission.title} — ${ms.route.name}`,
    ms.mission.brief,
    `Aircraft: ${aircraft().name} · ${aircraft().blurb}`,
    'Rings, cargo drops, photo beacons, greased landings —',
    'fuel, hull, stall and storm gusts turn sorties into decisions.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, x + 24, y + 146 + i * 27));
  ctx.fillStyle = '#7fd4c1'; ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText('▶  ENTER / CLICK — TAKE THE CONTROLS', x + 24, y + 146 + lines.length * 27 + 12);
  ctx.fillStyle = '#9db8cc'; ctx.font = '700 14.5px system-ui, sans-serif';
  ctx.fillText('H hangar · Tab next mission · C cockpit · autopilot is flying the demo', x + 24, y + 146 + lines.length * 27 + 42);
}

function drawHangar() {
  const pw = Math.min(880, W * 0.86), ph = Math.min(620, H * 0.86);
  const x = (W - pw) / 2, y = (H - ph) / 2;
  ctx.fillStyle = 'rgba(5,10,18,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, x, y, pw, ph, 20);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd34e'; ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillText('HANGAR — PRESS 1–6 TO CHOOSE · ENTER TO FLY', x + 28, y + 42);
  ctx.fillStyle = '#eaf4fc'; ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText('6 Aircraft · 12 Routes · 18 Missions', x + 28, y + 84);
  AIRCRAFT.forEach((ac, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const cw = (pw - 72) / 3, ch = 196;
    const cx = x + 28 + col * (cw + 8), cy = y + 108 + row * (ch + 12);
    ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 14);
    ctx.fillStyle = i === aircraftIndex ? 'rgba(255,211,78,0.16)' : 'rgba(255,255,255,0.06)'; ctx.fill();
    ctx.strokeStyle = i === aircraftIndex ? '#ffd34e' : 'rgba(140,200,240,0.35)';
    ctx.lineWidth = i === aircraftIndex ? 3 : 1.4; ctx.stroke();
    // Mini aircraft silhouette in its livery
    ctx.save(); ctx.translate(cx + cw / 2, cy + 52); ctx.scale(0.62, 0.62);
    ctx.fillStyle = ac.color;
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(13, 30); ctx.lineTo(92, 52); ctx.lineTo(96, 66); ctx.lineTo(14, 48);
    ctx.lineTo(10, 78); ctx.lineTo(-10, 78); ctx.lineTo(-14, 48); ctx.lineTo(-96, 66); ctx.lineTo(-92, 52); ctx.lineTo(-13, 30);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = ac.trim; ctx.fillRect(-96, 58, 192, 8);
    ctx.fillStyle = '#3d6f96'; ctx.beginPath(); ctx.ellipse(0, -22, 11, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#eaf4fc'; ctx.font = '900 17px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`${i + 1} · ${ac.name}`, cx + cw / 2, cy + 118);
    ctx.fillStyle = '#9db8cc'; ctx.font = '600 12.5px system-ui, sans-serif';
    ctx.fillText(ac.blurb, cx + cw / 2, cy + 138);
    const stats = [['SPD', ac.topSpeed / 200], ['TURN', ac.turn / 1.6], ['FUEL', ac.fuel / 190], ['HULL', ac.hull / 170]];
    stats.forEach(([label, frac], s) => {
      const sx = cx + 16 + s * ((cw - 32) / 4);
      ctx.fillStyle = '#9db8cc'; ctx.font = '800 10px system-ui, sans-serif';
      ctx.fillText(label, sx + (cw - 32) / 8, cy + 158);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.roundRect(sx + 3, cy + 164, (cw - 32) / 4 - 6, 8, 4); ctx.fill();
      ctx.fillStyle = '#7fd4c1';
      ctx.beginPath(); ctx.roundRect(sx + 3, cy + 164, ((cw - 32) / 4 - 6) * clamp(frac, 0, 1), 8, 4); ctx.fill();
    });
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#9db8cc'; ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(`Routes: ${ROUTES.map((r) => r.name).join(' · ')}`, x + 28, y + ph - 22, pw - 56);
}

function drawDebrief() {
  const pw = Math.min(620, W * 0.8), x = (W - pw) / 2, y = H * 0.24;
  panel(ctx, x, y, pw, 330, 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd34e'; ctx.font = '900 42px system-ui, sans-serif';
  ctx.fillText(`🏅 ${ms.medal} MEDAL`, W / 2, y + 66);
  ctx.fillStyle = '#eaf4fc'; ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillText(ms.mission.title, W / 2, y + 108);
  ctx.fillStyle = '#9db8cc'; ctx.font = '700 18px system-ui, sans-serif';
  const rows = [
    `Score ${ms.score.toLocaleString()} pts · best combo ×${ms.bestCombo}`,
    `Time ${ms.elapsed.toFixed(1)}s vs par ${ms.route.par}s · distance ${(flight.distance / 1000).toFixed(1)} km`,
    `Fuel left ${Math.round(flight.fuel)} · hull ${Math.round(flight.hull)}% · atlas total ${totalScore.toLocaleString()} pts`,
    `Medals: ${Object.keys(medals).length}/18 missions`,
  ];
  rows.forEach((row, i) => ctx.fillText(row, W / 2, y + 152 + i * 34));
  ctx.fillStyle = '#7fd4c1'; ctx.font = '900 20px system-ui, sans-serif';
  ctx.fillText('ENTER — NEXT MISSION', W / 2, y + 152 + rows.length * 34 + 16);
}

function drawControlsFooter() {
  if (mode !== 'briefing' && mode !== 'hangar') return;
  const y = H - 26;
  ctx.fillStyle = 'rgba(8,16,28,0.72)';
  ctx.fillRect(0, y - 22, W, 48);
  ctx.fillStyle = '#cfe2f2'; ctx.font = '700 14.5px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(CONTROL_LINES.join('    ·    '), W / 2, y + 6, W - 40);
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawWorld();
  drawHud(ctx, W, H, flight, aircraft(), missionHudState(), view, time);
  if (ms.banner && time < bannerUntil) drawBanner(ctx, W, H, ms.banner.text, ms.banner.sub);
  if (toast && time < toastUntil) {
    ctx.font = '800 17px system-ui, sans-serif'; ctx.textAlign = 'center';
    const tw = ctx.measureText(toast).width + 44;
    panel(ctx, W / 2 - tw / 2, H - 206, tw, 40, 11);
    ctx.fillStyle = '#eaf4fc'; ctx.fillText(toast, W / 2, H - 180);
  }
  if (mode === 'briefing') drawBriefing();
  if (mode === 'hangar') drawHangar();
  if (mode === 'debrief') drawDebrief();
  if (mode === 'paused') drawBanner(ctx, W, H, '⏸ PAUSED', 'P to resume · R restart · H hangar');
  drawControlsFooter();
  statusEl.textContent = `${ms.mission.title}: ${currentObjective(ms)?.label || 'complete'}, altitude ${Math.round(flight.y)} metres, speed ${Math.round(flight.speed * 1.94)} knots`;
}

// ---- Deterministic screenshot scenes (?shot=cover|cockpit|storm|landing) ----
function setupShot(name) {
  mode = 'flying';
  if (name === 'cover') {
    resetMission(8, 2); // Sunset Grand Tour, Viper jet, golden hour
    // Pick the ring with the most island beneath it for the cover frame.
    let ringIndex = 3, bestGround = -1e9;
    ms.rings.forEach((r, i) => { const g = terrainHeight(r.x, r.z); if (g > bestGround) { bestGround = g; ringIndex = i; } });
    ms.current = ringIndex; ms.rings.slice(0, ringIndex).forEach((r) => { r.taken = true; });
    ms.score = 2840; ms.combo = 3; ms.elapsed = 47;
    const ring = ms.rings[ringIndex];
    flight = newFlight(aircraft(), {
      x: ring.x - Math.sin(ring.heading) * 235, y: ring.y - 20,
      z: ring.z - Math.cos(ring.heading) * 235, heading: ring.heading + 0.10, speed: 118,
    });
    flight.throttle = 0.86; flight.roll = 0.34; flight.pitch = 0.05; flight.fuel = 96; flight.hull = 92;
    ms.banner = { text: '◎ DEAD CENTRE', sub: 'Ring threaded · +1380 pts · combo ×3' };
    bannerUntil = 999;
  } else if (name === 'cockpit') {
    resetMission(15, 5); // Lantern Night Landing, Night Owl
    view = 'cockpit';
    const rw = ms.runway;
    flight = newFlight(aircraft(), {
      x: rw.x - Math.sin(rw.heading) * 780, y: rw.elev + 150,
      z: rw.z - Math.cos(rw.heading) * 780, heading: rw.heading, speed: 56,
    });
    flight.throttle = 0.42; flight.gear = true; flight.flaps = true; flight.pitch = -0.07;
    ms.elapsed = 62; ms.score = 1200;
  } else if (name === 'storm') {
    resetMission(2, 1); // Stormwall Slalom, Albatross
    ms.current = 2; ms.rings.slice(0, 2).forEach((r) => { r.taken = true; });
    ms.score = 1120; ms.combo = 2; ms.elapsed = 38;
    const ring = ms.rings[2];
    flight = newFlight(aircraft(), {
      x: ring.x - Math.sin(ring.heading) * 250, y: ring.y + 4,
      z: ring.z - Math.cos(ring.heading) * 250, heading: ring.heading + 0.09, speed: 88,
    });
    flight.throttle = 0.78; flight.roll = -0.42; flight.windX = 9; flight.windZ = 5;
  } else if (name === 'landing') {
    resetMission(1, 0); // Coral Cay Touchdown, Kestrel prop
    const rw = ms.runway;
    flight = newFlight(aircraft(), {
      x: rw.x - Math.sin(rw.heading) * 680, y: rw.elev + 118,
      z: rw.z - Math.cos(rw.heading) * 680, heading: rw.heading - 0.12, speed: 49,
    });
    flight.throttle = 0.34; flight.gear = true; flight.flaps = true; flight.pitch = -0.05;
    ms.elapsed = 55; ms.score = 640;
    ms.banner = { text: '🛬 FINAL APPROACH', sub: 'Gear down · flaps down · sink 2.1 m/s · PAPI two red two white' };
    bannerUntil = 999;
  }
  time = 12.5;
}

if (shot) {
  setupShot(shot);
  // Keep repainting the frozen scene so headless screenshot tools capture a
  // composited frame; the flight state itself never advances.
  const paint = () => { draw(); requestAnimationFrame(paint); };
  requestAnimationFrame(paint);
  window.__shotReady = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    step(dt);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
