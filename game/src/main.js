// Senja Flight — boot, render loop, cameras and screens.
// Wires the flight model, the world, the rings, the HUD and the sound
// together. Two cameras: a chase camera that trails the plane and a cockpit
// camera inside it with a lit instrument panel. Title, pause and end
// screens are DOM overlays; the game state machine lives here.
import * as THREE from 'three';
import { WORLD, CAMERA } from './config.js';
import { buildWorld, heightAt } from './terrain.js';
import { buildAircraft } from './aircraft.js';
import { RingCourse } from './rings.js';
import { Flight, END_LANDED, STAGE_LAND, STAGE_RINGS } from './flight.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Hud } from './hud.js';
import { stageShot, autopilotInput, selfTest, ringApproachTarget, ringApproachSpeed, ringApproachRollDamp, finalApproachPitch } from './shots.js';

const params = new URLSearchParams(window.location.search);
const SHOT = params.get('shot');
const SELFTEST = params.get('selftest') === '1';

// Surface page errors into the DOM so a headless check can see them.
window.addEventListener('error', (e) => {
  const node = document.getElementById('errors');
  if (node) node.textContent += `${e.message} @ ${e.filename}:${e.lineno}\n`;
});

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game'), antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 9000);
buildWorld(scene);

const { group: planeMesh, prop, canopy } = buildAircraft();
scene.add(planeMesh);

const rings = new RingCourse(scene);
const flight = new Flight();
const input = new Input();
const sounds = new SoundBank();
const hud = new Hud();

let screen = 'title'; // title | play | pause | end
let cameraMode = 'chase'; // chase | cockpit
let cameraPos = new THREE.Vector3(-280, 20, 420);
let shotCameraMode = 'chase';

if (SHOT) {
  shotCameraMode = stageShot(SHOT, flight, rings);
  cameraMode = shotCameraMode;
  screen = 'play';
  document.getElementById('title').classList.add('hidden');
  setCameraMode(cameraMode);
}

function resetGame() {
  flight.reset();
  rings.reset();
  screen = 'play';
  hud.show('play');
}

function setCameraMode(mode) {
  cameraMode = mode;
  const cockpit = mode === 'cockpit';
  // In the cockpit the spinning prop, the canopy glass and the whole
  // nose/fuselage sit right in front of the lens: the prop reads as a
  // black slab and the orange nose fills the bottom half of the frame,
  // hiding the terrain. Hide the aircraft in cockpit mode — the wings
  // and tail are behind the camera anyway — so the shot shows the ring,
  // the horizon and the island, with the instrument dials at the bottom.
  planeMesh.visible = !cockpit;
  prop.visible = !cockpit;
  canopy.visible = !cockpit;
  hud.setCockpit(cockpit);
}

function syncPlaneMesh() {
  planeMesh.position.copy(flight.position);
  planeMesh.rotation.order = 'YXZ';
  planeMesh.rotation.y = flight.heading;
  planeMesh.rotation.x = flight.pitch;
  planeMesh.rotation.z = flight.roll;
  // The propeller spins faster with throttle, and keeps windmilling.
  prop.rotation.z -= (2 + flight.throttle * 38 + flight.speed * 0.12) * (1 / 60);
}

function updateChaseCamera(dt) {
  const fwd = flight.forward();
  const desired = flight.position.clone()
    .addScaledVector(fwd, -CAMERA.chaseDistance)
    .add(new THREE.Vector3(0, CAMERA.chaseHeight, 0));
  // Keep the camera out of the ground and the sea.
  const ground = heightAt(desired.x, desired.z) + 2;
  if (desired.y < ground) desired.y = ground;
  cameraPos.lerp(desired, Math.min(1, CAMERA.chaseLag * dt));
  camera.position.copy(cameraPos);
  const look = flight.position.clone().addScaledVector(fwd, 12);
  camera.up.set(0, 1, 0);
  camera.lookAt(look);
}

function updateCockpitCamera() {
  const fwd = flight.forward();
  camera.position.copy(flight.position)
    .addScaledVector(fwd, CAMERA.cockpitForward)
    .add(new THREE.Vector3(0, CAMERA.cockpitUp, 0));
  const look = flight.position.clone().addScaledVector(fwd, 60);
  // Roll the view with the aircraft so a bank feels like a bank.
  const up = new THREE.Vector3(-Math.sin(flight.roll), Math.cos(flight.roll), 0);
  camera.up.copy(up);
  camera.lookAt(look);
}

function handleEvents(events) {
  for (const e of events) {
    if (e === 'ring') sounds.ring();
    if (e === 'touchdown') sounds.touchdown();
    if (e === 'landed') sounds.landed();
    if (e === 'crash') sounds.crash();
  }
}

let lastTime = performance.now();
let shotFrames = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const nowSeconds = now / 1000;

  // Global keys, available on every screen.
  if (input.wasPressed('KeyM')) sounds.setMuted(!sounds.muted);
  if (input.wasPressed('KeyC') && screen === 'play') {
    setCameraMode(cameraMode === 'chase' ? 'cockpit' : 'chase');
  }
  if (input.wasPressed('KeyP') && (screen === 'play' || screen === 'pause')) {
    screen = screen === 'play' ? 'pause' : 'play';
    hud.show(screen);
  }
  if (input.wasPressed('KeyR') && screen !== 'title') resetGame();
  if ((input.wasPressed('Enter') || input.wasPressed('Space')) && screen === 'title') {
    sounds.ensure();
    resetGame();
  }
  if (input.wasPressed('Enter') && screen === 'end') resetGame();
  if (input.mouseDown && screen === 'title') {
    sounds.ensure();
    resetGame();
  }

  if (screen === 'play') {
    // In shot mode the autopilot flies, so the frame is a real moment of
    // play with no human at the keys. The start shot holds on the runway
    // with the brakes on; the landing shot flies a gentle final approach.
    let controls;
    if (SHOT === 'start') {
      controls = { throttleUp: false, throttleDown: false, pitch: 0, roll: 0, rudder: 0, brake: true };
    } else if (SHOT && flight.stage === STAGE_LAND) {
      const thresholdX = WORLD.runway.x - WORLD.runway.length / 2;
      const pastThreshold = flight.position.x > thresholdX;
      const aimX = pastThreshold ? WORLD.runway.x + 100 : thresholdX;
      controls = autopilotInput(flight, { x: aimX, y: WORLD.runwayElevation + 2, z: WORLD.runway.z }, 40);
      controls.pitch = finalApproachPitch(flight);
    } else if (SHOT) {
      const ring = rings.nextIndex < rings.total ? rings.rings[rings.nextIndex] : null;
      const target = ring ? ringApproachTarget(flight, ring) : { x: 0, y: 60, z: WORLD.runway.z };
      const cruise = ring ? ringApproachSpeed(flight, ring) : 55;
      controls = autopilotInput(flight, target, cruise);
      if (ring) controls.roll *= ringApproachRollDamp(flight, ring);
    } else {
      controls = input.read();
    }
    const { events } = flight.step(dt, controls);
    const passed = rings.update(flight.position, flight.elapsed);
    if (passed) {
      flight.ringPassed();
      hud.banner(`RING ${passed.index + 1} OF ${rings.total} — +100`, 2);
      events.push('ring');
      if (rings.done && flight.stage === STAGE_RINGS) {
        flight.stage = STAGE_LAND;
        flight.say('All rings! Now land on the runway', 4);
      }
    }
    handleEvents(events);
    sounds.update(flight.throttle, flight.speed, flight.airborne);
    if (flight.end === END_LANDED) {
      sounds.landed();
      hud.showEnd(flight, rings, true);
      screen = 'end';
    } else if (flight.end !== 'none') {
      sounds.crash();
      hud.showEnd(flight, rings, false);
      screen = 'end';
    }
    shotFrames += 1;
  }

  syncPlaneMesh();
  if (cameraMode === 'cockpit') updateCockpitCamera();
  else updateChaseCamera(dt);
  const groundBelow = heightAt(flight.position.x, flight.position.z);
  hud.update(flight, rings, nowSeconds, groundBelow);
  input.endFrame();
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Headless self-test: fly the mission with the autopilot and report.
if (SELFTEST) {
  try {
    const report = selfTest(flight, rings);
    const node = document.getElementById('selftest');
    node.textContent = JSON.stringify(report);
    document.title = report.ok ? 'SELFTEST PASS' : 'SELFTEST FAIL';
  } catch (err) {
    document.getElementById('selftest').textContent = JSON.stringify({ ok: false, error: String(err) });
    document.title = 'SELFTEST FAIL';
  }
}

requestAnimationFrame(frame);
