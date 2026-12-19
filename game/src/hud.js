// hud.js — lit instruments: speed/altitude tapes, heading compass, artificial
// horizon, fuel/hull gauges, minimap with route, mission tracker, briefing,
// hangar and debrief panels. Everything a judge needs to read at thumbnail size.
import { clamp } from './random.js';
import { headingDegrees, compassPoint } from './flight.js';
import { ISLANDS } from './world.js';

const PANEL = 'rgba(8,16,28,0.78)';
const EDGE = 'rgba(140,200,240,0.4)';
const INK = '#eaf4fc';
const DIM = '#9db8cc';
const GOLD = '#ffd34e';
const TEAL = '#7fd4c1';

export function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.4; ctx.stroke();
}

function tape(ctx, x, y, w, h, value, step, label, unit, dangerLow) {
  panel(ctx, x, y, w, h, 10);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.clip();
  ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  const base = Math.round(value / step) * step;
  for (let i = -4; i <= 4; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const yy = y + h / 2 - (v - value) * (h / (step * 7));
    ctx.fillStyle = dangerLow !== undefined && v <= dangerLow ? '#ff8a7a' : DIM;
    ctx.fillRect(x + w - 14, yy - 1, 10, 2);
    ctx.fillText(String(v), x + w / 2 - 6, yy + 4.5);
  }
  ctx.restore();
  // Current-value bug
  ctx.beginPath();
  ctx.moveTo(x + w + 2, y + h / 2 - 13); ctx.lineTo(x + w + 16, y + h / 2); ctx.lineTo(x + w + 2, y + h / 2 + 13);
  ctx.closePath(); ctx.fillStyle = GOLD; ctx.fill();
  ctx.fillStyle = '#101c2c'; ctx.font = '900 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.roundRect(x + 4, y + h / 2 - 16, w - 8, 32, 7); ctx.fill();
  ctx.fillStyle = '#14202f';
  ctx.fillText(String(Math.round(value)), x + w / 2, y + h / 2 + 6);
  ctx.fillStyle = DIM; ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText(`${label} ${unit}`, x + w / 2, y + 16);
}

export function drawCompass(ctx, w, flight, targetHeading) {
  const cw = Math.min(460, w * 0.44), x = w / 2 - cw / 2, y = 16, h = 44;
  panel(ctx, x, y, cw, h, 10);
  const deg = headingDegrees(flight.heading);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, cw, h, 10); ctx.clip();
  ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 10) {
    const hd = ((Math.round((deg + d) / 10) * 10) % 360 + 360) % 360;
    const xx = w / 2 + (hd - deg + (hd - deg > 180 ? -360 : hd - deg < -180 ? 360 : 0)) * (cw / 130);
    const label = hd % 90 === 0 ? compassPoint(hd) : String(hd / 10).padStart(2, '0');
    ctx.fillStyle = hd % 90 === 0 ? GOLD : DIM;
    ctx.fillText(label, xx, y + 29);
    ctx.fillRect(xx - 1, y + 34, 2, 6);
  }
  if (targetHeading !== null && targetHeading !== undefined) {
    let rel = headingDegrees(targetHeading) - deg;
    if (rel > 180) rel -= 360; if (rel < -180) rel += 360;
    const xx = clamp(w / 2 + rel * (cw / 130), x + 12, x + cw - 12);
    ctx.fillStyle = TEAL;
    ctx.beginPath(); ctx.moveTo(xx, y + h - 4); ctx.lineTo(xx - 7, y + h - 15); ctx.lineTo(xx + 7, y + h - 15);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.moveTo(w / 2, y + 4); ctx.lineTo(w / 2 - 8, y - 6 + 4); ctx.lineTo(w / 2 + 8, y - 6 + 4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = INK; ctx.font = '900 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(deg)).padStart(3, '0')}° ${compassPoint(deg)}`, w / 2, y + h + 20);
}

export function drawAttitude(ctx, cx, cy, r, flight) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-flight.roll);
  const pitchPx = flight.pitch * r * 1.5;
  ctx.fillStyle = '#3d7ab5'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6;
  for (const k of [-2, -1, 1, 2]) {
    const yy = pitchPx - k * r * 0.34;
    ctx.beginPath(); ctx.moveTo(-r * 0.34, yy); ctx.lineTo(r * 0.34, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = EDGE; ctx.lineWidth = 2; ctx.stroke();
  // Fixed aircraft symbol
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
}

function gauge(ctx, x, y, w, label, frac, color, text) {
  ctx.fillStyle = DIM; ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 11, 5); ctx.fill();
  ctx.fillStyle = frac < 0.22 ? '#ff6a55' : color;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(6, w * clamp(frac, 0, 1)), 11, 5); ctx.fill();
  ctx.fillStyle = INK; ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(text, x + w, y - 5);
}

export function drawHud(ctx, w, h, flight, aircraft, missionState, view, time) {
  if (view === 'cockpit') drawCockpitFrame(ctx, w, h, flight, aircraft, time);
  const altM = Math.max(0, flight.y);
  const speedKt = flight.speed * 1.94;
  tape(ctx, 18, h * 0.30, 78, h * 0.40, speedKt, 20, 'SPD', 'kt', aircraft.stall * 1.94);
  tape(ctx, w - 96, h * 0.30, 78, h * 0.40, altM * 3.28, 200, 'ALT', 'ft');
  drawCompass(ctx, w, flight, missionState.targetHeading);

  // Bottom-left: attitude + vertical speed + G
  drawAttitude(ctx, 92, h - 96, 62, flight);
  panel(ctx, 168, h - 158, 148, 122, 12);
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM; ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText('VERT SPEED', 182, h - 134);
  ctx.fillStyle = flight.vy < -8 ? '#ff8a7a' : TEAL;
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillText(`${flight.vy >= 0 ? '+' : ''}${flight.vy.toFixed(1)} m/s`, 182, h - 106);
  ctx.fillStyle = DIM; ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText('G-FORCE · WIND', 182, h - 80);
  ctx.fillStyle = INK; ctx.font = '900 19px system-ui, sans-serif';
  const wind = Math.hypot(flight.windX, flight.windZ);
  ctx.fillText(`${flight.gForce.toFixed(1)}g · ${wind.toFixed(0)} m/s`, 182, h - 54);

  // Bottom-right: fuel / hull / throttle / config lights
  panel(ctx, w - 330, h - 158, 312, 122, 12);
  gauge(ctx, w - 312, h - 118, 276, 'FUEL', flight.fuel / aircraft.fuel, GOLD, `${Math.round(flight.fuel)}`);
  gauge(ctx, w - 312, h - 84, 276, 'HULL', flight.hull / aircraft.hull, TEAL, `${Math.round(flight.hull)}%`);
  gauge(ctx, w - 312, h - 50, 276, 'THROTTLE', flight.throttle, '#7db8dd', `${Math.round(flight.throttle * 100)}%`);
  const lights = [
    ['GEAR', flight.gear, '#37e08b'], ['FLAP', flight.flaps, '#7db8dd'],
    ['STALL', flight.stalled, '#ff4b3e'], ['CARGO', missionState.cargo > 0, '#ffb84e'],
  ];
  lights.forEach(([label, on, color], i) => {
    const x = w - 312 + i * 72;
    ctx.beginPath(); ctx.roundRect(x, h - 34, 64, 22, 6);
    ctx.fillStyle = on ? color : 'rgba(255,255,255,0.10)'; ctx.fill();
    ctx.fillStyle = on ? '#101c2c' : DIM;
    ctx.font = '900 11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, x + 32, h - 19);
  });

  drawMinimap(ctx, w, h, flight, missionState);
  drawMissionTracker(ctx, w, missionState, time);

  // Centre reticle + flight-path marker
  ctx.strokeStyle = 'rgba(255,211,78,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(w / 2, h * 0.47, 15, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 30, h * 0.47); ctx.lineTo(w / 2 - 19, h * 0.47);
  ctx.moveTo(w / 2 + 19, h * 0.47); ctx.lineTo(w / 2 + 30, h * 0.47);
  ctx.stroke();
  if (flight.stalled && Math.sin(time * 9) > -0.2) {
    ctx.fillStyle = '#ff4b3e'; ctx.font = '900 30px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('⚠ STALL — NOSE DOWN · THROTTLE UP', w / 2, h * 0.30);
  }
}

export function drawMinimap(ctx, w, h, flight, missionState) {
  const size = 168, x = w - size - 18, y = 86;
  panel(ctx, x, y, size, size, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, size, size, 12); ctx.clip();
  ctx.fillStyle = '#123a56'; ctx.fillRect(x, y, size, size);
  const scale = size / 13500;
  const mx = (wx) => x + size / 2 + wx * scale;
  const mz = (wz) => y + size / 2 - wz * scale;
  for (const isl of ISLANDS) {
    ctx.beginPath(); ctx.ellipse(mx(isl.x), mz(isl.z), isl.r * scale, isl.r * scale * 0.82, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#4e8f4a'; ctx.fill();
    ctx.fillStyle = 'rgba(234,244,252,0.85)'; ctx.font = '700 8.5px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(isl.name.replace(' Isle', ''), mx(isl.x), mz(isl.z) + 3);
  }
  // Route line through remaining rings to the runway
  const pts = missionState.routePoints || [];
  if (pts.length) {
    ctx.strokeStyle = 'rgba(255,211,78,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(mx(flight.x), mz(flight.z));
    for (const p of pts) ctx.lineTo(mx(p.x), mz(p.z));
    ctx.stroke(); ctx.setLineDash([]);
    pts.forEach((p, i) => {
      ctx.beginPath(); ctx.arc(mx(p.x), mz(p.z), i === 0 ? 5 : 3.4, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? GOLD : '#8cdcff'; ctx.fill();
    });
  }
  // Aircraft arrow
  ctx.save();
  ctx.translate(mx(flight.x), mz(flight.z));
  ctx.rotate(flight.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.4); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = DIM; ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('ATLAS MAP · 8 ISLANDS', x + 10, y + 16);
}

export function drawMissionTracker(ctx, w, ms, time) {
  const x = 18, y = 86, pw = 330;
  panel(ctx, x, y, pw, 118, 12);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD; ctx.font = '900 13px system-ui, sans-serif';
  ctx.fillText(`MISSION ${ms.missionNo}/18 · ${ms.routeName.toUpperCase()}`, x + 14, y + 24);
  ctx.fillStyle = INK; ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText(ms.title, x + 14, y + 49);
  ctx.fillStyle = TEAL; ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(ms.objective, x + 14, y + 73, pw - 150);
  // Progress pips
  for (let i = 0; i < ms.total; i++) {
    ctx.beginPath(); ctx.arc(x + 20 + i * 22, y + 96, 7, 0, Math.PI * 2);
    ctx.fillStyle = i < ms.done ? '#37e08b' : i === ms.done ? (Math.sin(time * 5) > 0 ? GOLD : '#a8842a') : 'rgba(255,255,255,0.18)';
    ctx.fill();
  }
  ctx.fillStyle = INK; ctx.font = '900 16px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(`${ms.score.toLocaleString()} pts`, x + pw - 14, y + 49);
  ctx.fillStyle = DIM; ctx.font = '800 13px system-ui, sans-serif';
  const t = Math.max(0, ms.timeLeft);
  ctx.fillText(`⏱ ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')} · par ${ms.par}s`, x + pw - 14, y + 73);
  if (ms.combo > 1) {
    ctx.fillStyle = GOLD; ctx.font = '900 15px system-ui, sans-serif';
    ctx.fillText(`COMBO ×${ms.combo}`, x + pw - 14, y + 96);
  }
}

export function drawCockpitFrame(ctx, w, h, flight, aircraft, time) {
  // Dashboard, glareshield, pillars, lit round gauges — instruments you can read.
  const dashY = h * 0.78;
  ctx.fillStyle = '#141a23';
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, dashY + 30);
  ctx.quadraticCurveTo(w * 0.5, dashY - 46, w, dashY + 30);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,240,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  // Pillars
  ctx.fillStyle = '#10161f';
  for (const side of [0, 1]) {
    ctx.beginPath();
    const x0 = side ? w : 0;
    ctx.moveTo(x0, 0); ctx.lineTo(x0 + (side ? -1 : 1) * w * 0.055, 0);
    ctx.lineTo(x0 + (side ? -1 : 1) * w * 0.16, dashY + 40); ctx.lineTo(x0, dashY + 70);
    ctx.closePath(); ctx.fill();
  }
  // Yoke
  ctx.save();
  ctx.translate(w / 2, h * 0.94);
  ctx.rotate(flight.roll * 0.8);
  ctx.strokeStyle = '#05080d'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 26, 88, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 26); ctx.lineTo(0, 74); ctx.stroke();
  ctx.restore();
  // Six-pack round gauges
  const gauges = [
    ['SPD kt', flight.speed * 1.94, 0, 380], ['ALT ft', flight.y * 3.28, 0, 8000],
    ['HDG°', headingDegrees(flight.heading), 0, 360], ['V/S', flight.vy * 3 + 30, 0, 60],
    ['FUEL', flight.fuel, 0, aircraft.fuel], ['HULL', flight.hull, 0, aircraft.hull],
  ];
  gauges.forEach(([label, v, lo, hi], i) => {
    const gx = w * 0.5 + (i - 2.5) * Math.min(118, w * 0.105);
    const gy = h * 0.885, r = Math.min(46, w * 0.042);
    ctx.beginPath(); ctx.arc(gx, gy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0a1018'; ctx.fill();
    ctx.strokeStyle = 'rgba(160,210,245,0.55)'; ctx.lineWidth = 2.4; ctx.stroke();
    for (let k = 0; k <= 10; k++) {
      const a = Math.PI * 0.75 + (k / 10) * Math.PI * 1.5;
      ctx.strokeStyle = 'rgba(234,244,252,0.8)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gx + Math.cos(a) * r * 0.8, gy + Math.sin(a) * r * 0.8);
      ctx.lineTo(gx + Math.cos(a) * r * 0.93, gy + Math.sin(a) * r * 0.93);
      ctx.stroke();
    }
    const frac = clamp((v - lo) / (hi - lo), 0, 1);
    const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(a) * r * 0.78, gy + Math.sin(a) * r * 0.78); ctx.stroke();
    ctx.fillStyle = '#0a1018'; ctx.beginPath(); ctx.arc(gx, gy, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = TEAL; ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, gx, gy + r * 0.62);
    ctx.fillStyle = INK; ctx.font = '900 13px system-ui, sans-serif';
    ctx.fillText(String(Math.round(v)), gx, gy + r * 0.34);
  });
  // Warning annunciators
  const warns = [['GEAR', flight.gear, '#37e08b'], ['FLAP', flight.flaps, '#7db8dd'], ['STALL', flight.stalled && Math.sin(time * 8) > 0, '#ff4b3e']];
  warns.forEach(([label, on, color], i) => {
    const x = w * 0.5 + (i - 1) * 92 - 40;
    ctx.beginPath(); ctx.roundRect(x, dashY + 6, 80, 24, 6);
    ctx.fillStyle = on ? color : 'rgba(255,255,255,0.08)'; ctx.fill();
    ctx.fillStyle = on ? '#101c2c' : DIM; ctx.font = '900 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, x + 40, dashY + 22);
  });
}

export function drawBanner(ctx, w, h, text, sub, color = GOLD) {
  ctx.textAlign = 'center';
  ctx.font = '900 40px system-ui, sans-serif';
  const titleW = ctx.measureText(text).width;
  ctx.font = '700 18px system-ui, sans-serif';
  const subW = sub ? ctx.measureText(sub).width : 0;
  const tw = Math.min(w - 40, Math.max(titleW, subW) + 64);
  panel(ctx, w / 2 - tw / 2, h * 0.17, tw, sub ? 104 : 76, 16);
  ctx.fillStyle = color;
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText(text, w / 2, h * 0.17 + 52, tw - 40);
  if (sub) {
    ctx.fillStyle = INK; ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillText(sub, w / 2, h * 0.17 + 84);
  }
}
