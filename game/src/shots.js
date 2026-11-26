// Senja Flight — screenshot scenes and the headless self-test.
// ?shot=start|chase|pilot|land stages the real game at a real moment:
// the same flight model, the same world, flown forward by a simple
// autopilot (hold heading, hold altitude, steer toward the next ring), so
// each screenshot is what the game genuinely looks like mid-flight.
// ?selftest=1 flies the whole mission with the autopilot and writes the
// result into #selftest, so a headless browser can prove the game works.
import * as THREE from 'three';
import { RING_COURSE, WORLD } from './config.js';
import { heightAt } from './terrain.js';
import { STAGE_RINGS, STAGE_LAND } from './flight.js';

// The point to steer at when chasing a ring: 260 m before the gate along
// its approach line, so the aircraft lines up early and flies straight
// through instead of orbiting a small gate at a wide turn radius. Inside
// 260 m, aim at the gate itself, and slow down for the thread.
export function ringApproachTarget(flight, ring) {
  const dist = flight.position.distanceTo(ring.centre);
  if (dist > 260) return ring.centre.clone().addScaledVector(ring.normal, -260);
  return ring.centre;
}

export function ringApproachSpeed(flight, ring) {
  const dist = flight.position.distanceTo(ring.centre);
  if (dist > 300) return 55;
  if (dist > 150) return 42;
  return 36;
}

// Close to a gate, damp the bank so the aircraft stops weaving and holds
// its line through the ring.
export function ringApproachRollDamp(flight, ring) {
  const dist = flight.position.distanceTo(ring.centre);
  return dist < 150 ? 0.4 : 1;
}
// Final approach: hold a ~3-degree glide slope to the runway threshold,
// then descend onto the tarmac. Holding the slope (instead of aiming at a
// fixed low altitude from far out) keeps the aircraft from reaching the
// ground before the runway starts; the below-runway target past the
// threshold makes the wheels actually reach the ground instead of levelling
// off a metre above it forever.
export function finalApproachPitch(flight) {
  const runway = WORLD.runway;
  const thresholdX = runway.x - runway.length / 2;
  const dist = Math.max(0, thresholdX - flight.position.x);
  const targetAlt = dist > 0
    ? WORLD.runwayElevation + 2 + dist * 0.055
    : WORLD.runwayElevation - 4;
  return THREE.MathUtils.clamp((targetAlt - flight.position.y) * 0.02, -0.12, 0.2);
}

export function autopilotInput(flight, target, cruiseSpeed = 55) {
  const dx = target.x - flight.position.x;
  const dz = target.z - flight.position.z;
  const wantHeading = Math.atan2(-dx, -dz);
  let headingError = wantHeading - flight.heading;
  while (headingError > Math.PI) headingError -= Math.PI * 2;
  while (headingError < -Math.PI) headingError += Math.PI * 2;
  // Heading rises when the compass falls, so a positive heading error
  // (target to the left) needs a negative roll: bank left to turn left.
  const roll = THREE.MathUtils.clamp(-headingError * 1.4, -1, 1);
  // Terrain clearance: never aim below the ground 250 m ahead plus a
  // margin, so the mountain on the north side is climbed over, not into.
  // The dive out of a climb is kept gentle (pitch floor -0.16): a steep
  // dive after a crest is how a pilot flies into the far slope.
  const ahead = flight.position.clone().addScaledVector(flight.forward(), 250);
  const floor = heightAt(ahead.x, ahead.z) + 25;
  const wantAlt = Math.max(target.y, floor);
  const altError = wantAlt - flight.position.y;
  const pitch = THREE.MathUtils.clamp(altError * 0.02, -0.16, 0.6);
  return {
    throttleUp: flight.speed < cruiseSpeed,
    throttleDown: flight.speed > cruiseSpeed + 12,
    pitch,
    roll,
    rudder: 0,
    brake: false,
  };
}

// Stage one named scene. Returns the camera mode to use for it.
export function stageShot(name, flight, rings) {
  flight.reset();
  rings.reset();
  const runway = WORLD.runway;
  if (name === 'chase' || name === 'pilot') {
    // Mid-flight on the ring course: lined up on the second gate, 160 m
    // out and level, so the frame shows the aircraft flying straight at
    // a big glowing ring over the island instead of mid-turn.
    const ring1 = RING_COURSE[0];
    const ring2 = RING_COURSE[1];
    const normal = new THREE.Vector3(
      ring2.x - ring1.x, ring2.y - ring1.y, ring2.z - ring1.z,
    ).normalize();
    flight.position.set(ring2.x, ring2.y, ring2.z).addScaledVector(normal, -160);
    flight.heading = Math.atan2(-normal.x, -normal.z);
    flight.pitch = Math.asin(THREE.MathUtils.clamp(normal.y, -1, 1));
    flight.speed = 55;
    flight.throttle = 0.6;
    flight.airborne = true;
    flight.stage = STAGE_RINGS;
    flight.score = 150; // takeoff + first ring, as if flown here
    rings.nextIndex = 1;
    rings.rings[0].passed = true;
    rings.rings[0].mesh.material.color.setHex(0x46d17c);
    rings.rings[0].halo.material.color.setHex(0x46d17c);
    rings.rings[0].halo.material.opacity = 0.12;
    flight.say('Ring 2 of 6 — stay on course', 6);
    return name === 'pilot' ? 'cockpit' : 'chase';
  }
  if (name === 'land') {
    // Final approach: gear down, lined up with the runway, 45 m up and
    // 700 m out, descending gently toward the threshold.
    flight.position.set(-1000, 55, runway.z);
    flight.heading = -Math.PI / 2; // facing +X, down the runway to the east
    flight.pitch = -0.06;
    flight.speed = 42;
    flight.throttle = 0.32;
    flight.airborne = true;
    flight.stage = STAGE_LAND;
    flight.score = 650;
    rings.nextIndex = rings.total;
    for (const ring of rings.rings) {
      ring.passed = true;
      ring.mesh.material.color.setHex(0x46d17c);
      ring.halo.material.color.setHex(0x46d17c);
      ring.halo.material.opacity = 0.12;
    }
    flight.say('Final approach — runway ahead', 6);
    return 'chase';
  }
  // Default 'start': on the runway at the threshold, engines lit, the
  // sunset ahead and the whole island in front of the pilot.
  flight.throttle = 0.55;
  flight.say('Full throttle — lift off at 60 kt', 6);
  return 'chase';
}

// Fly the mission with the autopilot for up to maxSeconds, stepping the
// real flight model at 60 Hz. Returns a plain report for the self-test.
export function selfTest(flight, rings) {
  const log = [];
  const dt = 1 / 60;
  let steps = 0;
  const maxSteps = 60 * 240;
  // Stage 1: take off.
  while (flight.stage === 0 && steps < maxSteps) {
    flight.step(dt, { throttleUp: true, throttleDown: false, pitch: 0.35, roll: 0, rudder: 0, brake: false });
    steps += 1;
    if (flight.end !== 'none') break;
  }
  log.push(`takeoff at ${flight.elapsed.toFixed(1)}s speed ${flight.speed.toFixed(1)}`);
  // Stage 2: chase the rings in order.
  let traceAt = 0;
  while (flight.stage === 1 && steps < maxSteps) {
    const ring = rings.rings[rings.nextIndex];
    const target = ring ? ringApproachTarget(flight, ring) : RING_COURSE[RING_COURSE.length - 1];
    const cruise = ring ? ringApproachSpeed(flight, ring) : 58;
    const input = autopilotInput(flight, target, cruise);
    if (ring) input.roll *= ringApproachRollDamp(flight, ring);
    flight.step(dt, input);
    if (flight.elapsed >= traceAt) {
      const dist = ring ? flight.position.distanceTo(ring.centre).toFixed(0) : '-';
      log.push(`t=${flight.elapsed.toFixed(0)}s pos=(${flight.position.x.toFixed(0)},${flight.position.y.toFixed(0)},${flight.position.z.toFixed(0)}) hdg=${(flight.heading * 180 / Math.PI).toFixed(0)} spd=${flight.speed.toFixed(0)} next=${rings.nextIndex} dist=${dist} fuel=${flight.fuel.toFixed(0)}`);
      traceAt += 10;
    }
    const passed = rings.update(flight.position, flight.elapsed);
    if (passed) {
      flight.ringPassed();
      log.push(`ring ${passed.index + 1} passed at ${flight.elapsed.toFixed(1)}s`);
    }
    if (rings.done) {
      flight.stage = STAGE_LAND;
      log.push(`course complete at ${flight.elapsed.toFixed(1)}s`);
      break;
    }
    if (flight.end !== 'none') break;
    steps += 1;
  }
  // Stage 3: line up and land.
  const runway = WORLD.runway;
  let aligned = false;
  let traceAt3 = Math.ceil(flight.elapsed / 10) * 10;
  while (flight.stage === 2 && steps < maxSteps) {
    let input;
    if (!aligned) {
      input = autopilotInput(flight, { x: -900, y: 45, z: runway.z }, 50);
      if (flight.position.x < -850 && Math.abs(flight.position.z - runway.z) < 120) aligned = true;
    } else {
      // On final: hold 38 m/s and ride the glide slope to the threshold.
      // Aim at the threshold until past it, so the 180-degree turn's
      // sideways drift is corrected before the wheels come down — aiming
      // at the far end from off-centre would only converge past the
      // runway and touch down on the grass.
      const thresholdX = runway.x - WORLD.runway.length / 2;
      const pastThreshold = flight.position.x > thresholdX;
      const aimX = pastThreshold ? runway.x + 100 : thresholdX;
      input = autopilotInput(flight, { x: aimX, y: WORLD.runwayElevation + 2, z: runway.z }, 38);
      input.pitch = finalApproachPitch(flight);
      input.throttleUp = flight.speed < 38;
      input.throttleDown = flight.speed > 42;
    }
    flight.step(dt, input);
    if (flight.elapsed >= traceAt3) {
      log.push(`t=${flight.elapsed.toFixed(0)}s LAND pos=(${flight.position.x.toFixed(0)},${flight.position.y.toFixed(0)},${flight.position.z.toFixed(0)}) hdg=${(flight.heading * 180 / Math.PI).toFixed(0)} spd=${flight.speed.toFixed(0)} aligned=${aligned} fuel=${flight.fuel.toFixed(0)}`);
      traceAt3 += 10;
    }
    if (flight.end !== 'none') break;
    steps += 1;
  }
  log.push(`end=${flight.end} reason=${flight.endReason} score=${flight.score} ` +
    `time=${flight.elapsed.toFixed(1)}s fuel=${flight.fuel.toFixed(1)} damage=${flight.damage}`);
  return {
    ok: flight.end === 'landed',
    log,
    score: flight.score,
    time: flight.elapsed,
    fuel: flight.fuel,
    damage: flight.damage,
    rings: rings.passedCount,
    end: flight.end,
  };
}
