// Senja Flight — keyboard and mouse input.
// Arrow keys fly the plane (Up climbs, Down descends, Left/Right bank),
// W/S work the throttle, Q/E the rudder, C swaps the camera, P pauses,
// R restarts, M mutes, Enter starts. Holding the mouse button and dragging
// steers with the pointer as an alternative to the keys.
export class Input {
  constructor() {
    this.keys = new Set();
    this.mouseDown = false;
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.pressed = new Set();
    this._onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onMouseDown = (e) => {
      if (e.button === 0) this.mouseDown = true;
    };
    this._onMouseUp = () => {
      this.mouseDown = false;
      this.mouseDX = 0;
      this.mouseDY = 0;
    };
    this._onMouseMove = (e) => {
      if (!this.mouseDown) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    };
    this._onBlur = () => {
      this.keys.clear();
      this.mouseDown = false;
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('blur', this._onBlur);
  }

  // Edge-triggered keys, consumed once per frame by the game loop.
  wasPressed(code) {
    if (this.pressed.has(code)) {
      this.pressed.delete(code);
      return true;
    }
    return false;
  }

  endFrame() {
    this.pressed.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
  }

  // Continuous flight controls, each in -1..1.
  read() {
    const k = this.keys;
    const throttleUp = k.has('KeyW') || k.has('ShiftLeft') || k.has('ShiftRight');
    const throttleDown = k.has('KeyS') || k.has('ControlLeft') || k.has('ControlRight');
    let pitch = 0;
    let roll = 0;
    if (k.has('ArrowUp')) pitch += 1;
    if (k.has('ArrowDown')) pitch -= 1;
    if (k.has('ArrowLeft')) roll -= 1;
    if (k.has('ArrowRight')) roll += 1;
    if (this.mouseDown) {
      roll += Math.max(-1, Math.min(1, this.mouseDX / 60));
      pitch -= Math.max(-1, Math.min(1, this.mouseDY / 60));
    }
    let rudder = 0;
    if (k.has('KeyQ')) rudder -= 1;
    if (k.has('KeyE')) rudder += 1;
    return {
      throttleUp,
      throttleDown,
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      rudder,
      brake: k.has('KeyB') || k.has('Space'),
    };
  }
}
