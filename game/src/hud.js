// Senja Flight — the HUD and the screens around the game.
// A DOM overlay on top of the 3D view: speed, altitude and heading across
// the top, fuel and throttle gauges, a canvas artificial horizon, the
// mission checklist, timer and score, a message banner, and the title,
// pause and end screens. In cockpit view a lit instrument panel appears
// along the bottom, with three round gauges drawn on canvas.
import { PLANE, SCORE, RING_COURSE } from './config.js';

const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function compassLabel(deg) {
  return COMPASS_POINTS[Math.round(deg / 45) % 8];
}

export class Hud {
  constructor() {
    this.el = {};
    for (const id of [
      'speed', 'alt', 'heading', 'fuelFill', 'fuelText', 'throttleFill', 'throttleText',
      'timer', 'score', 'missionName', 'missionDetail', 'banner', 'stage',
      'title', 'pause', 'end', 'endTitle', 'endReason', 'endStats',
      'cockpitPanel', 'warn',
    ]) {
      this.el[id] = document.getElementById(id);
    }
    this.horizon = document.getElementById('horizon');
    this.horizonCtx = this.horizon.getContext('2d');
    this.gaugeSpeed = document.getElementById('gaugeSpeed');
    this.gaugeAlt = document.getElementById('gaugeAlt');
    this.gaugeHead = document.getElementById('gaugeHead');
    this.gaugeCtxs = [this.gaugeSpeed, this.gaugeAlt, this.gaugeHead]
      .map((c) => c.getContext('2d'));
    this.bannerUntil = 0;
  }

  show(screen) {
    // screen: 'title' | 'play' | 'pause' | 'end'
    this.el.title.classList.toggle('hidden', screen !== 'title');
    this.el.pause.classList.toggle('hidden', screen !== 'pause');
    this.el.end.classList.toggle('hidden', screen !== 'end');
  }

  setCockpit(on) {
    this.el.cockpitPanel.classList.toggle('hidden', !on);
  }

  banner(text, seconds = 3) {
    this.el.banner.textContent = text;
    this.el.banner.classList.remove('hidden');
    this.bannerUntil = performance.now() / 1000 + seconds;
  }

  // One round gauge: dark face, lit ticks, needle, label.
  drawGauge(ctx, value, max, label, unit) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = w / 2 - 4;
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#141a22';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffb02e';
    ctx.stroke();
    for (let i = 0; i <= 10; i += 1) {
      const a = (-225 + i * 27) * (Math.PI / 180);
      const inner = r - (i % 5 === 0 ? 12 : 7);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
      ctx.lineWidth = i % 5 === 0 ? 3 : 1;
      ctx.strokeStyle = '#e8d9b0';
      ctx.stroke();
    }
    const frac = Math.max(0, Math.min(1, value / max));
    const na = (-225 + frac * 270) * (Math.PI / 180);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(na) * (r - 14), cy + Math.sin(na) * (r - 14));
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ff5a3c';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#e8d9b0';
    ctx.fill();
    ctx.fillStyle = '#e8d9b0';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + r - 16);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#ffb02e';
    ctx.fillText(`${Math.round(value)} ${unit}`, cx, cy + 22);
  }

  drawHorizon(roll, pitch) {
    const ctx = this.horizonCtx;
    const w = this.horizon.width;
    const h = this.horizon.height;
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 62, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-roll);
    const pitchPx = THREE_PITCH_SCALE * pitch;
    ctx.fillStyle = '#2a4a7a';
    ctx.fillRect(-70, -70 + pitchPx, 140, 70);
    ctx.fillStyle = '#c47a3a';
    ctx.fillRect(-70, pitchPx, 140, 70);
    ctx.strokeStyle = '#f2f0e4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-70, pitchPx);
    ctx.lineTo(70, pitchPx);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, 62, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffb02e';
    ctx.stroke();
    // Fixed aircraft symbol in the middle.
    ctx.strokeStyle = '#f2f0e4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy);
    ctx.lineTo(cx - 6, cy);
    ctx.moveTo(cx + 6, cy);
    ctx.lineTo(cx + 22, cy);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy + 7);
    ctx.stroke();
  }

  update(flight, rings, nowSeconds, groundBelow) {
    const knots = Math.round(flight.speed * 1.944);
    this.el.speed.textContent = `${knots}`;
    this.el.alt.textContent = `${Math.max(0, Math.round(flight.position.y * 3.281))}`;
    const heading = flight.compassDegrees();
    this.el.heading.textContent = `${String(Math.round(heading)).padStart(3, '0')}° ${compassLabel(heading)}`;
    const fuelPct = Math.max(0, Math.round(flight.fuel));
    this.el.fuelFill.style.width = `${fuelPct}%`;
    this.el.fuelFill.style.background = fuelPct < 20 ? '#ff4d2e' : '#ffb02e';
    this.el.fuelText.textContent = `FUEL ${fuelPct}%`;
    this.el.throttleFill.style.width = `${Math.round(flight.throttle * 100)}%`;
    this.el.throttleText.textContent = `THR ${Math.round(flight.throttle * 100)}%`;
    const minutes = Math.floor(flight.elapsed / 60);
    const seconds = Math.floor(flight.elapsed % 60);
    this.el.timer.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    this.el.score.textContent = `${flight.score}`;
    this.el.missionName.textContent = flight.stageName();
    this.el.missionDetail.textContent = this.missionDetail(flight, rings);
    this.el.stage.textContent = flight.stage === 3 ? 'COMPLETE' : `STAGE ${flight.stage + 1} / 3`;
    // Warnings: stall, low fuel, terrain.
    let warn = '';
    if (flight.stalled && flight.airborne) warn = 'STALL — NOSE DOWN, ADD POWER';
    else if (flight.fuel < 20 && flight.fuel > 0) warn = 'LOW FUEL';
    else if (flight.airborne && flight.position.y - groundBelow < 25 && flight.verticalSpeed < -3) warn = 'PULL UP';
    this.el.warn.textContent = warn;
    this.el.warn.classList.toggle('hidden', warn === '');
    // Message banner lifetime.
    if (flight.message && nowSeconds < flight.messageUntil) {
      this.el.banner.textContent = flight.message;
      this.el.banner.classList.remove('hidden');
    } else {
      this.el.banner.classList.add('hidden');
    }
    this.drawHorizon(flight.roll, flight.pitch);
    // Cockpit gauges: airspeed in knots, altitude in feet, heading.
    this.drawGauge(this.gaugeCtxs[0], knots, 200, 'AIRSPEED', 'kt');
    this.drawGauge(this.gaugeCtxs[1], Math.max(0, flight.position.y * 3.281), 1500, 'ALT', 'ft');
    this.drawGauge(this.gaugeCtxs[2], heading, 360, 'HDG', '°');
  }

  missionDetail(flight, rings) {
    if (flight.stage === 0) return `Reach ${Math.round(PLANE.rotateSpeed * 1.944)} kt and lift off`;
    if (flight.stage === 1) return `Rings ${rings.passedCount} / ${rings.total}`;
    if (flight.stage === 2) return 'Line up with the runway and land gently';
    return `Score ${flight.score} — well flown, pilot`;
  }

  showEnd(flight, rings, landed) {
    this.el.endTitle.textContent = landed ? 'MISSION COMPLETE' : 'CRASHED';
    this.el.endTitle.style.color = landed ? '#46d17c' : '#ff4d2e';
    this.el.endReason.textContent = flight.endReason;
    const minutes = Math.floor(flight.elapsed / 60);
    const seconds = Math.floor(flight.elapsed % 60);
    this.el.endStats.innerHTML =
      `Score <b>${flight.score}</b> &nbsp;·&nbsp; Rings ${rings.passedCount} / ${rings.total} &nbsp;·&nbsp; ` +
      `Time ${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')} &nbsp;·&nbsp; ` +
      `Fuel ${Math.max(0, Math.round(flight.fuel))}% &nbsp;·&nbsp; Damage ${Math.round(flight.damage)}%`;
    this.show('end');
  }
}

const THREE_PITCH_SCALE = 40;
