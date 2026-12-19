// render.js — pseudo-3D canvas renderer: gradient sky, sun/moon/aurora, projected
// island terrain mesh, sea, runways with lit thresholds, glowing sky rings, towns,
// trees, clouds, traffic, and a detailed chase-view aircraft in frame.
import { clamp, lerp, hash2 } from './random.js';
import { terrainHeight, ISLANDS, scatterTrees } from './world.js';
import { WORLD } from './config.js';

export function makeCamera(flight, view, w, h, time) {
  const back = view === 'cockpit' ? 0 : 46;
  const up = view === 'cockpit' ? 3.4 : 13;
  return {
    x: flight.x - Math.sin(flight.heading) * back,
    y: flight.y + up,
    z: flight.z - Math.cos(flight.heading) * back,
    heading: flight.heading,
    pitch: flight.pitch,
    roll: flight.roll,
    focal: h * 1.05,
    cx: w / 2, cy: h * 0.52,
    time,
  };
}

export function project(cam, x, y, z) {
  const dx = x - cam.x, dz = z - cam.z;
  const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
  const fwd = dx * sinH + dz * cosH;
  if (fwd < 8) return null;
  const right = dx * cosH - dz * sinH;
  let sx = cam.cx + (right / fwd) * cam.focal;
  let sy = cam.cy - ((y - cam.y) / fwd) * cam.focal + cam.pitch * cam.focal * 0.72;
  // Bank the world opposite the roll so turns feel flown, not slid.
  const bank = -cam.roll * 0.5;
  const ox = sx - cam.cx, oy = sy - cam.cy;
  const cb = Math.cos(bank), sb = Math.sin(bank);
  sx = cam.cx + ox * cb - oy * sb;
  sy = cam.cy + ox * sb + oy * cb;
  return { x: sx, y: sy, fwd, scale: cam.focal / fwd };
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * f, 0, 255) | 0;
  const g = clamp(((n >> 8) & 255) * f, 0, 255) | 0;
  const b = clamp((n & 255) * f, 0, 255) | 0;
  return `rgb(${r},${g},${b})`;
}

export function drawSky(ctx, w, h, weather, weatherName, cam, time) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, weather.skyTop);
  g.addColorStop(0.52, weather.skyMid);
  g.addColorStop(0.78, weather.skyLow);
  g.addColorStop(1, weather.sea);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  if (weatherName === 'night') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 130; i++) {
      const sx = hash2(i, 77) * w, sy = hash2(i, 131) * h * 0.55;
      ctx.globalAlpha = 0.35 + hash2(i, 7) * 0.65;
      ctx.fillRect(sx, sy, hash2(i, 3) > 0.9 ? 2.4 : 1.3, 1.3);
    }
    ctx.globalAlpha = 1;
    // Aurora ribbons
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const y = h * (0.10 + band * 0.055) + Math.sin(x * 0.004 + time * 0.35 + band * 1.7) * 26;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = band === 1 ? 'rgba(127,212,193,0.34)' : 'rgba(90,200,160,0.20)';
      ctx.lineWidth = 17 - band * 4;
      ctx.stroke();
    }
  }

  // Sun / moon placed by heading so turning sweeps it across the canopy.
  const sunAz = weatherName === 'golden' ? 0.9 : weatherName === 'night' ? -0.7 : 2.4;
  let rel = sunAz - cam.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const sx = cam.cx + Math.tan(clamp(rel, -1.2, 1.2)) * cam.focal * 0.8;
  const sy = h * (weatherName === 'golden' ? 0.46 : weatherName === 'night' ? 0.20 : 0.24) + cam.pitch * h * 0.4;
  if (Math.abs(rel) < 1.35) {
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, h * 0.42);
    glow.addColorStop(0, weatherName === 'night' ? 'rgba(220,232,250,0.5)' : 'rgba(255,214,120,0.75)');
    glow.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - h * 0.42, sy - h * 0.42, h * 0.84, h * 0.84);
    ctx.beginPath();
    ctx.arc(sx, sy, weatherName === 'night' ? 26 : weatherName === 'storm' ? 20 : 34, 0, Math.PI * 2);
    ctx.fillStyle = weather.sun;
    ctx.fill();
    if (weatherName === 'night') {
      ctx.beginPath(); ctx.arc(sx + 11, sy - 6, 22, 0, Math.PI * 2);
      ctx.fillStyle = weather.skyTop; ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1;
    }
  }
}

function terrainColor(avgH, slope, vary, weather, weatherName) {
  let base;
  if (avgH < -4) base = weather.sea;
  else if (avgH < 3) base = weather.seaHi;
  else if (avgH < 14) base = '#e6d29a';           // beach
  else if (avgH < 95) base = '#4e8f4a';           // meadow
  else if (avgH < 190) base = '#3a6e42';          // forest
  else if (avgH < 300) base = '#7d7466';          // rock
  else base = '#e9edf2';                          // summit snow
  const f = weather.light * (0.82 + vary * 0.3) * clamp(1.12 - slope * 0.55, 0.55, 1.15);
  if (weatherName === 'golden' && avgH >= 3) return shade(base, f * 1.02);
  return shade(base, f);
}

export function drawTerrain(ctx, w, h, cam, flight, weather, weatherName) {
  const extent = 2300, step = 115;
  const gx = Math.round(flight.x / step) * step;
  const gz = Math.round(flight.z / step) * step;
  const quads = [];
  for (let ix = -extent; ix < extent; ix += step) {
    for (let iz = -extent; iz < extent; iz += step) {
      const x0 = gx + ix, z0 = gz + iz;
      const corners = [
        [x0, z0], [x0 + step, z0], [x0 + step, z0 + step], [x0, z0 + step],
      ].map(([x, z]) => {
        const y = Math.max(-6, terrainHeight(x, z));
        return { x, y, z, p: project(cam, x, y, z) };
      });
      if (corners.some((c) => !c.p)) continue;
      const avgH = corners.reduce((s, c) => s + c.y, 0) / 4;
      const dist = corners.reduce((s, c) => s + c.p.fwd, 0) / 4;
      if (dist > weather.fog + 900) continue;
      quads.push({ corners, avgH, dist, x0, z0 });
    }
  }
  quads.sort((a, b) => b.dist - a.dist);
  for (const q of quads) {
    const slope = Math.abs(q.corners[0].y - q.corners[2].y) / step;
    const vary = hash2(q.x0 / step, q.z0 / step);
    ctx.beginPath();
    q.corners.forEach((c, i) => (i === 0 ? ctx.moveTo(c.p.x, c.p.y) : ctx.lineTo(c.p.x, c.p.y)));
    ctx.closePath();
    ctx.fillStyle = terrainColor(q.avgH, slope, vary, weather, weatherName);
    // Fog blend toward sky-low for distance.
    const fogT = clamp((q.dist - weather.fog * 0.45) / (weather.fog * 0.75), 0, 0.88);
    ctx.fill();
    if (fogT > 0.02) {
      ctx.globalAlpha = fogT;
      ctx.fillStyle = weather.skyLow;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Wave sparkle on the sea.
    if (q.avgH < 0 && vary > 0.78 && q.dist < 1500) {
      const c = q.corners[0].p;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + 14 * c.scale * 8, c.y); ctx.stroke();
    }
    // Pine trees on forest cells.
    if (q.avgH > 26 && q.avgH < 210 && q.dist < 1250) {
      const t = scatterTrees(q.x0, q.z0, step);
      if (t) {
        const cxp = (q.corners[0].p.x + q.corners[2].p.x) / 2;
        const cyp = (q.corners[0].p.y + q.corners[2].p.y) / 2;
        const s = clamp(q.corners[0].p.scale * 15, 2, 26);
        ctx.fillStyle = shade('#24512e', weather.light);
        ctx.beginPath();
        ctx.moveTo(cxp, cyp - s * 1.9); ctx.lineTo(cxp - s * 0.55, cyp); ctx.lineTo(cxp + s * 0.55, cyp);
        ctx.closePath(); ctx.fill();
      }
    }
  }
}

export function drawRunway(ctx, cam, runway, weatherName, time) {
  const sinH = Math.sin(runway.heading), cosH = Math.cos(runway.heading);
  const L = WORLD.runwayLength / 2, W = WORLD.runwayWidth / 2;
  const pt = (along, across, lift = 0) => project(cam,
    runway.x + sinH * along + cosH * across,
    runway.elev + lift,
    runway.z + cosH * along - sinH * across);
  const corners = [pt(-L, -W), pt(L, -W), pt(L, W), pt(-L, W)];
  if (corners.some((c) => !c)) return;
  ctx.beginPath();
  corners.forEach((c, i) => (i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y)));
  ctx.closePath();
  ctx.fillStyle = '#33383f'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2; ctx.stroke();
  // Centreline dashes + threshold bars
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (let a = -L + 26; a < L - 20; a += 52) {
    const p1 = pt(a, -1.6), p2 = pt(a + 26, -1.6), p3 = pt(a + 26, 1.6), p4 = pt(a, 1.6);
    if (!p1 || !p2 || !p3 || !p4) continue;
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y); ctx.closePath(); ctx.fill();
  }
  for (const end of [-L + 12, L - 12]) {
    for (let i = -3; i <= 3; i++) {
      const p = pt(end, i * 4.4);
      if (!p) continue;
      ctx.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
    }
  }
  // Edge + approach lights, lit at dusk/night/storm — the "instruments lit" promise on the ground too.
  const lit = weatherName !== 'clear';
  for (let a = -L; a <= L; a += 42) {
    for (const side of [-W - 3, W + 3]) {
      const p = pt(a, side, 1.2);
      if (!p) continue;
      const blink = 0.65 + 0.35 * Math.sin(time * 3 + a * 0.05);
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 2.2, 1.4, 5), 0, Math.PI * 2);
      ctx.fillStyle = lit ? `rgba(255,205,90,${blink})` : 'rgba(255,240,200,0.8)';
      ctx.fill();
    }
  }
  // PAPI lights beside threshold
  for (let i = 0; i < 4; i++) {
    const p = pt(-L + 60, -W - 10 - i * 5, 1.5);
    if (!p) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 2.6, 1.6, 6), 0, Math.PI * 2);
    ctx.fillStyle = i < 2 ? '#ff5a4e' : '#f5f7fa'; ctx.fill();
  }
}

export function drawRing(ctx, cam, ring, state, time) {
  // state: 'next' | 'later' | 'taken'
  const c = project(cam, ring.x, ring.y, ring.z);
  if (!c || c.fwd > 3200) return;
  const r = ring.r * c.scale;
  if (r < 2) return;
  const pulse = state === 'next' ? 1 + Math.sin(time * 4.2) * 0.045 : 1;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(-cam.roll * 0.5);
  // Face the ring plane roughly toward its course heading.
  const squash = clamp(Math.abs(Math.cos(ring.heading - cam.heading)), 0.22, 1);
  ctx.scale(squash, 1);
  ctx.beginPath(); ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
  ctx.strokeStyle = state === 'taken' ? 'rgba(140,220,160,0.35)'
    : state === 'next' ? '#ffd34e' : 'rgba(140,220,255,0.75)';
  ctx.lineWidth = clamp(r * 0.10, 2, 13);
  ctx.shadowColor = state === 'next' ? 'rgba(255,190,60,0.9)' : 'rgba(110,200,255,0.6)';
  ctx.shadowBlur = state === 'next' ? 22 : 10;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.86 * pulse, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = clamp(r * 0.028, 1, 4);
  ctx.stroke();
  // Cardinal chevrons so the ring reads at thumbnail size.
  ctx.fillStyle = state === 'next' ? '#ffe9a8' : 'rgba(220,240,255,0.85)';
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + time * (state === 'next' ? 0.7 : 0.15);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * pulse, Math.sin(a) * r * pulse, clamp(r * 0.075, 1.6, 8), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  if (state === 'next' && c.fwd > 260) {
    ctx.fillStyle = 'rgba(10,18,30,0.72)';
    const label = `${Math.round(c.fwd)} m`;
    ctx.font = '700 15px system-ui, sans-serif';
    const tw = ctx.measureText(label).width + 16;
    ctx.beginPath(); ctx.roundRect(c.x - tw / 2, c.y - r - 34, tw, 24, 7); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'center';
    ctx.fillText(label, c.x, c.y - r - 17);
  }
}

export function drawPad(ctx, cam, pad, isNext, time) {
  const c = project(cam, pad.x, pad.y + 1, pad.z);
  if (!c || c.fwd > 2600) return;
  const r = clamp(30 * c.scale, 3, 90);
  ctx.save(); ctx.translate(c.x, c.y); ctx.scale(1, 0.42);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = pad.hit ? 'rgba(140,220,160,0.6)' : isNext ? '#ffb84e' : 'rgba(255,184,78,0.55)';
  ctx.lineWidth = clamp(r * 0.09, 2, 8);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * (0.55 + 0.1 * Math.sin(time * 3)), 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  if (isNext) {
    ctx.fillStyle = '#ffd9a0'; ctx.font = '700 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`▼ ${pad.name} pad · ${Math.round(c.fwd)} m`, c.x, c.y - r * 0.5 - 12);
  }
}

export function drawBeacon(ctx, cam, beacon, isNext, time) {
  const base = project(cam, beacon.x, beacon.y - 46, beacon.z);
  const top = project(cam, beacon.x, beacon.y + 60, beacon.z);
  if (!base || !top || base.fwd > 2800) return;
  const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
  grad.addColorStop(0, beacon.shot ? 'rgba(140,220,160,0.0)' : 'rgba(127,212,193,0.55)');
  grad.addColorStop(1, 'rgba(127,212,193,0)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = clamp(base.scale * 7, 2, 12);
  ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
  ctx.beginPath(); ctx.arc(top.x, top.y, clamp(base.scale * 5, 2, 9) * (1 + 0.25 * Math.sin(time * 4)), 0, Math.PI * 2);
  ctx.fillStyle = beacon.shot ? '#8cdc9f' : '#bff3e4'; ctx.fill();
  if (isNext) {
    ctx.fillStyle = '#d8fff4'; ctx.font = '700 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`◎ ${beacon.name} · ${Math.round(base.fwd)} m`, top.x, top.y - 16);
  }
}

export function drawTown(ctx, cam, houses, weatherName, time) {
  const sorted = houses
    .map((house) => ({ house, p: project(cam, house.x, house.y, house.z) }))
    .filter((e) => e.p && e.p.fwd < 2200)
    .sort((a, b) => b.p.fwd - a.p.fwd);
  for (const { house, p } of sorted) {
    const wpx = clamp(house.w * p.scale, 1.5, 60);
    const hpx = clamp(house.h * p.scale, 1.5, 80);
    const wall = ['#e8ddc8', '#d9c6a5', '#c8d4dc', '#e3b7a0'][Math.floor(house.hue * 4) % 4];
    ctx.fillStyle = shade(wall, weatherName === 'night' ? 0.45 : 0.92);
    ctx.fillRect(p.x - wpx / 2, p.y - hpx, wpx, hpx);
    ctx.fillStyle = shade('#8c4a38', weatherName === 'night' ? 0.5 : 0.95);
    ctx.beginPath();
    ctx.moveTo(p.x - wpx * 0.62, p.y - hpx); ctx.lineTo(p.x, p.y - hpx * 1.34); ctx.lineTo(p.x + wpx * 0.62, p.y - hpx);
    ctx.closePath(); ctx.fill();
    if (weatherName !== 'clear' && wpx > 7) {
      ctx.fillStyle = `rgba(255,205,110,${0.75 + 0.25 * Math.sin(time * 2 + house.x)})`;
      ctx.fillRect(p.x - wpx * 0.24, p.y - hpx * 0.62, Math.max(2, wpx * 0.16), Math.max(2, hpx * 0.2));
      ctx.fillRect(p.x + wpx * 0.10, p.y - hpx * 0.62, Math.max(2, wpx * 0.16), Math.max(2, hpx * 0.2));
    }
  }
}

export function drawClouds(ctx, cam, clouds, weather, weatherName, flight) {
  const items = clouds
    .map((cloud) => {
      // Wrap clouds around the aircraft so the sky never empties.
      let x = cloud.x, z = cloud.z;
      const span = 13000;
      x = flight.x + (((x - flight.x) % span) + span * 1.5) % span - span / 2;
      z = flight.z + (((z - flight.z) % span) + span * 1.5) % span - span / 2;
      return { cloud, p: project(cam, x, cloud.y, z) };
    })
    .filter((e) => e.p && e.p.fwd < 5200)
    .sort((a, b) => b.p.fwd - a.p.fwd);
  for (const { cloud, p } of items) {
    const s = clamp(cloud.s * p.scale, 4, 300);
    const alpha = clamp(1.15 - p.fwd / 5200, 0.12, 0.92);
    const base = weatherName === 'night' ? '38,52,84' : weatherName === 'storm' ? '70,82,102' : weatherName === 'golden' ? '252,205,170' : '250,252,255';
    ctx.fillStyle = `rgba(${base},${alpha})`;
    for (let i = 0; i < cloud.puffs; i++) {
      const off = (hash2(i, cloud.s | 0) - 0.5) * s * 1.5;
      const oy = (hash2(i, 99) - 0.5) * s * 0.34;
      const r = s * (0.32 + hash2(i, 55) * 0.3);
      ctx.beginPath(); ctx.ellipse(p.x + off, p.y + oy, r, r * 0.52, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (weatherName === 'golden') {
      ctx.fillStyle = `rgba(255,150,90,${alpha * 0.35})`;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + s * 0.16, s * 0.85, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

export function drawTraffic(ctx, cam, time) {
  // Two friendly aircraft circling the home island — the sky is lived in.
  for (let i = 0; i < 2; i++) {
    const isl = ISLANDS[i * 3];
    const a = time * (0.05 + i * 0.017) + i * 2.4;
    const x = isl.x + Math.cos(a) * 1500, z = isl.z + Math.sin(a) * 1500;
    const y = 520 + i * 170 + Math.sin(time * 0.6 + i) * 24;
    const p = project(cam, x, y, z);
    if (!p || p.fwd > 4200) continue;
    const s = clamp(p.scale * 30, 2, 34);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.sin(a) * 0.4);
    ctx.fillStyle = i ? '#dfe7ee' : '#f2c14e';
    ctx.beginPath();
    ctx.moveTo(s, 0); ctx.lineTo(-s * 0.7, s * 0.22); ctx.lineTo(-s * 0.45, 0); ctx.lineTo(-s * 0.7, -s * 0.22);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(-s * 0.15, -s * 0.85, s * 0.34, s * 1.7);
    ctx.restore();
    // Contrail
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = clamp(s * 0.12, 1, 3);
    ctx.beginPath(); ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - Math.cos(a) * s * 7, p.y + Math.sin(a) * s * 2.2); ctx.stroke();
  }
}

export function drawRain(ctx, w, h, flight, time) {
  ctx.strokeStyle = 'rgba(190,215,240,0.5)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < 150; i++) {
    const x = (hash2(i, 21) * w + time * 260) % w;
    const y = (hash2(i, 43) * h + time * (620 + flight.speed * 4)) % h;
    ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
}

// The hero: a big, built-looking aircraft in rear chase view — wide wing with
// roundels and nav lights, foreshortened fuselage, canopy, tall fin, tailplane.
export function drawAircraft(ctx, w, h, flight, aircraft, time, view) {
  if (view === 'cockpit') return;
  const cx = w / 2 + Math.sin(flight.roll) * w * 0.012;
  const cy = h * 0.70 - flight.pitch * h * 0.05 + Math.sin(time * 2.1) * 2.2;
  const S = Math.min(w, h) / 880;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(flight.roll * 0.72);
  ctx.scale(S, S);

  const groundGap = flight.y - Math.max(0, terrainHeight(flight.x, flight.z));
  if (groundGap < 260) {
    ctx.fillStyle = `rgba(8,20,30,${clamp(0.30 - groundGap / 1000, 0.04, 0.26)})`;
    ctx.beginPath(); ctx.ellipse(30, 190 + groundGap * 0.30, 210, 24, 0, 0, Math.PI * 2); ctx.fill();
  }

  const body = aircraft.color, trim = aircraft.trim;
  const sweep = aircraft.kind === 'jet' ? 46 : 10;

  // Main wing: slight dihedral, tapered, aileron line, trim tips, roundels.
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(0, 0, side * 340, 0);
    grad.addColorStop(0, shade(body, 1.02));
    grad.addColorStop(1, shade(body, 0.66));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 30, -16);
    ctx.lineTo(side * 338, -34 + sweep * 0.5);
    ctx.lineTo(side * 348, -14 + sweep * 0.5);
    ctx.lineTo(side * 34, 30);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,45,0.35)'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(side * 120, 8 + sweep * 0.28); ctx.lineTo(side * 322, -8 + sweep * 0.5);
    ctx.stroke();
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.moveTo(side * 282, -27 + sweep * 0.47);
    ctx.lineTo(side * 338, -34 + sweep * 0.5);
    ctx.lineTo(side * 348, -14 + sweep * 0.5);
    ctx.lineTo(side * 290, -4 + sweep * 0.47);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(side * 212, -6 + sweep * 0.36, 19, 0, Math.PI * 2);
    ctx.fillStyle = '#f4f6f8'; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 212, -6 + sweep * 0.36, 12.5, 0, Math.PI * 2);
    ctx.fillStyle = trim; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 212, -6 + sweep * 0.36, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd34e'; ctx.fill();
    const strobe = (time * 1.4 + (side > 0 ? 0.5 : 0)) % 1 < 0.08;
    ctx.beginPath(); ctx.arc(side * 346, -24 + sweep * 0.5, strobe ? 8 : 5, 0, Math.PI * 2);
    ctx.fillStyle = strobe ? '#ffffff' : side < 0 ? '#ff4b3e' : '#37e08b';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 18; ctx.fill(); ctx.shadowBlur = 0;
    if (aircraft.id === 'mule' || aircraft.kind === 'jet') {
      ctx.fillStyle = shade(trim, 0.82);
      ctx.beginPath(); ctx.ellipse(side * 158, 24 + sweep * 0.3, 36, 12, side * 0.06, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.ellipse(side * 158, 19 + sweep * 0.3, 30, 5, side * 0.06, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Tailplane (nearest the camera, low) and tall fin with livery flash.
  ctx.fillStyle = shade(body, 0.78);
  ctx.beginPath();
  ctx.moveTo(-128, 86); ctx.lineTo(128, 86); ctx.lineTo(104, 112); ctx.lineTo(-104, 112);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(-128, 86, 34, 12); ctx.fillRect(94, 86, 34, 12);
  const fin = ctx.createLinearGradient(0, -118, 0, 92);
  fin.addColorStop(0, shade(trim, 1.12)); fin.addColorStop(1, shade(trim, 0.72));
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-7, -118); ctx.quadraticCurveTo(16, -104, 15, -40);
  ctx.lineTo(18, 92); ctx.lineTo(-18, 92); ctx.lineTo(-14, -44);
  ctx.quadraticCurveTo(-16, -96, -7, -118);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f6f8';
  ctx.font = '900 20px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.save(); ctx.translate(0, -52); ctx.rotate(Math.PI / 2); ctx.fillText('SKYLANE', 0, 7); ctx.restore();
  ctx.beginPath(); ctx.arc(0, -112, 4.6, 0, Math.PI * 2);
  ctx.fillStyle = Math.sin(time * 6) > 0 ? '#ff4b3e' : '#8c2b24';
  ctx.shadowColor = '#ff4b3e'; ctx.shadowBlur = 14; ctx.fill(); ctx.shadowBlur = 0;

  // Fuselage: foreshortened, nose far (top, small), tail near (bottom, wide).
  const fus = ctx.createLinearGradient(-46, 0, 46, 0);
  fus.addColorStop(0, shade(body, 0.58));
  fus.addColorStop(0.4, shade(body, 1.14));
  fus.addColorStop(0.62, shade(body, 0.98));
  fus.addColorStop(1, shade(body, 0.52));
  ctx.fillStyle = fus;
  ctx.beginPath();
  ctx.moveTo(0, -92);
  ctx.bezierCurveTo(24, -88, 38, -52, 42, -6);
  ctx.bezierCurveTo(45, 42, 38, 84, 24, 104);
  ctx.quadraticCurveTo(0, 116, -24, 104);
  ctx.bezierCurveTo(-38, 84, -45, 42, -42, -6);
  ctx.bezierCurveTo(-38, -52, -24, -88, 0, -92);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,45,0.25)'; ctx.lineWidth = 2;
  for (const yy of [-30, 22, 66]) {
    ctx.beginPath(); ctx.moveTo(-41, yy); ctx.quadraticCurveTo(0, yy + 10, 41, yy); ctx.stroke();
  }
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.moveTo(-43, 34); ctx.quadraticCurveTo(0, 47, 43, 34); ctx.lineTo(42, 50); ctx.quadraticCurveTo(0, 63, -42, 50);
  ctx.closePath(); ctx.fill();
  // Windows row
  ctx.fillStyle = 'rgba(190,230,250,0.92)';
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.ellipse(side * (30 - i * 3), -18 + i * 22, 4.6, 6.4, side * 0.24, 0, Math.PI * 2); ctx.fill();
  }

  // Canopy with sky reflection and pilot helmet.
  const can = ctx.createLinearGradient(0, -92, 0, -30);
  can.addColorStop(0, '#cdeefb'); can.addColorStop(0.55, '#3d6f96'); can.addColorStop(1, '#1d3a54');
  ctx.fillStyle = can;
  ctx.beginPath();
  ctx.moveTo(0, -90);
  ctx.bezierCurveTo(20, -86, 27, -58, 24, -34);
  ctx.quadraticCurveTo(0, -24, -24, -34);
  ctx.bezierCurveTo(-27, -58, -20, -86, 0, -90);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.ellipse(-9, -66, 5.5, 19, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(16,26,40,0.88)';
  ctx.beginPath(); ctx.arc(0, -50, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd34e'; ctx.fillRect(-9.5, -56, 19, 4.4);

  // Prop blur at the nose, or jet exhaust at the tail.
  if (aircraft.kind === 'prop') {
    const blur = 0.15 + flight.throttle * 0.28;
    ctx.fillStyle = `rgba(30,36,46,${blur})`;
    ctx.beginPath(); ctx.ellipse(0, -94, 104, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(240,244,248,${blur + 0.16})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, -94, 104, 12, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = trim;
    ctx.beginPath(); ctx.ellipse(0, -94, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    const flame = 22 + flight.throttle * 66 + Math.sin(time * 41) * 6;
    const fg = ctx.createLinearGradient(0, 104, 0, 104 + flame);
    fg.addColorStop(0, 'rgba(190,235,255,0.95)');
    fg.addColorStop(0.4, 'rgba(90,170,255,0.62)');
    fg.addColorStop(1, 'rgba(90,170,255,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-12, 104); ctx.lineTo(0, 104 + flame); ctx.lineTo(12, 104);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#22282f';
    ctx.beginPath(); ctx.ellipse(0, 106, 15, 7.5, 0, 0, Math.PI * 2); ctx.fill();
  }

  if (flight.gear) {
    ctx.strokeStyle = '#2b323b'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 82, 26); ctx.lineTo(side * 96, 84); ctx.stroke();
      ctx.fillStyle = '#171c22';
      ctx.beginPath(); ctx.ellipse(side * 98, 94, 13, 17, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9fb2c4';
      ctx.beginPath(); ctx.arc(side * 98, 94, 5.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();

  if (Math.abs(flight.roll) > 0.55 && flight.speed > 70) {
    ctx.strokeStyle = 'rgba(255,255,255,0.38)';
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      const tx = cx + side * Math.min(w, h) * 0.40;
      const ty = cy - Math.min(w, h) * 0.02 + side * Math.sin(flight.roll) * 46;
      ctx.beginPath(); ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx - side * 26, ty + 84, tx - side * 6, ty + 176);
      ctx.stroke();
    }
  }
}
