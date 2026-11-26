// Senja Flight — the flight model.
// Arcade physics with real trade-offs: throttle feeds speed, speed feeds
// lift, bank feeds the turn, fuel feeds every decision. Three mission
// stages (take off, fly the rings, land) plus damage and crash rules that
// make a hard touchdown read as what it was.
import * as THREE from 'three';
import { PLANE, SCORE, WORLD } from './config.js';
import { heightAt } from './terrain.js';

export const STAGE_TAKEOFF = 0;
export const STAGE_RINGS = 1;
export const STAGE_LAND = 2;
export const STAGE_DONE = 3;

export const END_NONE = 'none';
export const END_LANDED = 'landed';
export const END_CRASHED = 'crashed';

const RUNWAY_HALF_LENGTH = WORLD.runway.length / 2;
const RUNWAY_HALF_WIDTH = WORLD.runway.width / 2;

export function runwayContains(x, z) {
  return Math.abs(x - WORLD.runway.x) < RUNWAY_HALF_LENGTH
    && Math.abs(z - WORLD.runway.z) < RUNWAY_HALF_WIDTH;
}

export class Flight {
  constructor() {
    this.reset();
  }

  reset() {
    this.position = new THREE.Vector3(-260, WORLD.runwayElevation + PLANE.gearHeight, WORLD.runway.z);
    this.heading = -Math.PI / 2; // facing +X, down the runway to the east
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;
    this.throttle = 0;
    this.fuel = PLANE.fuelStart;
    this.damage = 0;
    this.airborne = false;
    this.liftoffGrace = 0; // seconds after lift-off with no ground contact
    this.verticalSpeed = 0;
    this.stage = STAGE_TAKEOFF;
    this.score = 0;
    this.elapsed = 0;
    this.end = END_NONE;
    this.endReason = '';
    this.message = '';
    this.messageUntil = 0;
    this.stalled = false;
    this.lowFuelWarned = false;
  }

  // Forward unit vector from heading/pitch (roll does not change it).
  forward() {
    const cp = Math.cos(this.pitch);
    return new THREE.Vector3(
      -Math.sin(this.heading) * cp,
      Math.sin(this.pitch),
      -Math.cos(this.heading) * cp,
    );
  }

  compassDegrees() {
    const f = this.forward();
    // 0 = facing -Z (north), 90 = +X (east), 180 = +Z (south), 270 = -X (west).
    const deg = (Math.atan2(f.x, -f.z) * 180) / Math.PI;
    return (deg + 360) % 360;
  }

  say(text, seconds = 2.5) {
    this.message = text;
    this.messageUntil = this.elapsed + seconds;
  }

  // One simulation step. input: { throttleUp, throttleDown, pitch, roll,
  // rudder, brake } with pitch/roll in -1..1. Returns events for sound/HUD.
  step(dt, input) {
    if (this.end !== END_NONE) return { events: [] };
    const events = [];
    this.elapsed += dt;

    // Throttle: W/S, eased toward its target, dead with no fuel.
    if (input.throttleUp) this.throttle = Math.min(1, this.throttle + dt * 0.7);
    if (input.throttleDown) this.throttle = Math.max(0, this.throttle - dt * 0.9);
    if (this.fuel <= 0) this.throttle = 0;
    this.fuel = Math.max(0, this.fuel - (PLANE.fuelIdle + this.throttle * PLANE.fuelDrain) * dt);
    if (this.fuel < 20 && !this.lowFuelWarned) {
      this.lowFuelWarned = true;
      this.say('LOW FUEL — head for the runway', 4);
      events.push('lowfuel');
    }

    // Speed: throttle pulls toward its top speed, drag pulls back.
    const targetSpeed = this.throttle * PLANE.maxSpeed;
    this.speed += (targetSpeed - this.speed) * PLANE.accel * dt;
    this.speed -= this.speed * PLANE.drag * dt;
    if (input.brake) this.speed = Math.max(0, this.speed - 30 * dt);
    this.speed = Math.max(0, this.speed);

    // Attitude: pitch and roll ease toward the pilot's input, with
    // authority that fades below flying speed so the plane feels heavy.
    // On the runway the elevator still answers (0.6), so the pilot can
    // pull back and rotate; in the air authority fades near the stall.
    const authority = Math.min(1, this.speed / PLANE.stallSpeed);
    const targetPitch = THREE.MathUtils.clamp(
      input.pitch * PLANE.maxPitchUp, PLANE.maxPitchDown, PLANE.maxPitchUp,
    ) * (this.airborne ? authority : 0.6);
    const targetRoll = THREE.MathUtils.clamp(input.roll, -1, 1) * PLANE.maxBank * authority;
    this.pitch += (targetPitch - this.pitch) * Math.min(1, PLANE.pitchRate * dt * 2.2);
    this.roll += (targetRoll - this.roll) * Math.min(1, PLANE.rollRate * dt * 2.2);
    // Banked turn: the heading follows the bank, faster when fast.
    // Heading falls as the compass rises, so a right bank turns right.
    this.heading -= this.roll * PLANE.turnFactor * (0.4 + this.speed / PLANE.maxSpeed) * dt;
    this.heading -= input.rudder * PLANE.rudderRate * dt;

    // Lift-off: past rotate speed with the nose up, the wing takes over.
    const groundY = heightAt(this.position.x, this.position.z) + PLANE.gearHeight;
    if (this.liftoffGrace > 0) this.liftoffGrace -= dt;
    if (!this.airborne) {
      this.position.y = groundY;
      // Rolling off the island into the sea ends the flight.
      if (groundY < WORLD.oceanLevel + 0.4) {
        this.crash('Rolled into the sea', events);
        return { events };
      }
      if (this.speed > PLANE.rotateSpeed && this.pitch > 0.06) {
        this.airborne = true;
        this.liftoffGrace = 0.6;
        events.push('liftoff');
        if (this.stage === STAGE_TAKEOFF) {
          this.stage = STAGE_RINGS;
          this.score += SCORE.takeoff;
          this.say('AIRBORNE! Now fly the rings', 3);
          events.push('takeoff');
        }
      }
    }

    // Motion along the forward vector, plus stall sink when airborne.
    this.stalled = this.airborne && this.speed < PLANE.stallSpeed;
    const fwd = this.forward();
    this.verticalSpeed = this.airborne ? this.speed * Math.sin(this.pitch) : 0;
    if (this.stalled) this.verticalSpeed -= PLANE.sinkRate * (1 - this.speed / PLANE.stallSpeed);
    this.position.addScaledVector(fwd, this.speed * dt);
    this.position.y += this.verticalSpeed * dt * (this.airborne ? 1 : 0);
    // Gentle descent when the nose is level and slow, so a glide reads.
    if (this.airborne && this.speed < PLANE.stallSpeed * 1.4 && this.pitch < 0.05) {
      this.position.y -= 1.5 * dt;
    }

    // Ground and water contact (skipped briefly after lift-off, while the
    // wing is still climbing away from the runway's rising ground).
    const newGroundY = heightAt(this.position.x, this.position.z) + PLANE.gearHeight;
    const overWater = heightAt(this.position.x, this.position.z) < 0.5;
    if (this.airborne && this.liftoffGrace <= 0 && this.position.y <= newGroundY) {
      this.touchdown(events, overWater);
    }
    if (this.position.y < WORLD.oceanLevel + 0.4 && overWater && this.end === END_NONE) {
      this.crash('Ditched in the sea', events);
    }
    // Soft ceiling so the pilot cannot climb out of the world.
    if (this.position.y > 420) {
      this.position.y = 420;
      this.pitch = Math.min(this.pitch, 0);
    }
    return { events };
  }

  touchdown(events, overWater) {
    const groundY = heightAt(this.position.x, this.position.z) + PLANE.gearHeight;
    this.position.y = groundY;
    const vs = this.verticalSpeed;
    const onRunway = runwayContains(this.position.x, this.position.z);
    const aligned = Math.abs(this.roll) < 0.35 && Math.abs(this.pitch) < 0.2;
    if (overWater) {
      this.crash('Ditched in the sea', events);
      return;
    }
    // A fast skim over a rising hill while climbing is a bounce, not a
    // crash: only a real descent into the ground at speed can kill you.
    if (vs < -8 || (this.speed > 62 && vs < -1) || (Math.abs(this.roll) > 0.6 && vs < -1)) {
      this.crash(vs < -8 ? 'Hard impact — too fast down' : 'Lost control on touchdown', events);
      return;
    }
    // A survivable touchdown: roll out on the ground.
    this.airborne = false;
    this.pitch = 0;
    this.roll *= 0.4;
    events.push('touchdown');
    if (vs < -4.5) {
      this.damage += 25;
      this.say('Rough landing — airframe damaged', 3);
      events.push('damage');
    }
    if (this.damage >= 100) {
      this.crash('Airframe gave out', events);
      return;
    }
    if (onRunway && aligned && this.stage === STAGE_LAND && this.speed < 45) {
      this.finishLanding(events);
    } else if (onRunway && this.stage === STAGE_LAND) {
      this.say('Too fast to stop — go around or brake!', 3);
    } else if (!onRunway && this.speed > 12) {
      // Hitting rough ground at flying speed is a crash, not a landing.
      // Slow enough and it is a survivable bush landing, at a cost.
      if (this.speed > 35) {
        this.crash('Crashed into the ground', events);
        return;
      }
      this.damage += 40;
      events.push('damage');
      if (this.damage >= 100) this.crash('Ran off into rough ground', events);
      else this.say('Rough ground! Get back to the runway', 3);
    }
  }

  finishLanding(events) {
    this.end = END_LANDED;
    this.stage = STAGE_DONE;
    const fuelBonus = Math.round(this.fuel * SCORE.fuelBonusPerPercent);
    const timeBonus = Math.max(0, Math.round(SCORE.timeBonusMax - this.elapsed)) * SCORE.timeBonusPerSecond;
    this.score += SCORE.landing + fuelBonus + timeBonus;
    this.endReason = `Landed safely — fuel bonus +${fuelBonus}, time bonus +${timeBonus}`;
    events.push('landed');
  }

  crash(reason, events) {
    this.end = END_CRASHED;
    this.endReason = reason;
    this.damage = 100;
    events.push('crash');
  }

  // Ring passed: score it, and move to the landing stage when the course
  // is complete.
  ringPassed() {
    this.score += SCORE.ring;
    if (this.stage === STAGE_RINGS) {
      // The stage flips once the course reports done (checked by main).
    }
  }

  stageName() {
    if (this.stage === STAGE_TAKEOFF) return 'TAKE OFF';
    if (this.stage === STAGE_RINGS) return 'FLY THE RINGS';
    if (this.stage === STAGE_LAND) return 'LAND ON THE RUNWAY';
    return 'MISSION COMPLETE';
  }
}
