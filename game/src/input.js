// input.js — keyboard + mouse + touch controls, mapped to flight axes.
// W/S throttle · ↑/↓ pitch · A/D or ←/→ roll · mouse steers when held/dragged.

export class Input {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.mouseX = 0; this.mouseY = 0; this.mouseActive = false;
    this.onAction = onAction;
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      const actions = {
        KeyG: 'gear', KeyF: 'photo', KeyB: 'cargo', KeyC: 'camera',
        KeyM: 'mute', KeyP: 'pause', Enter: 'confirm', Space: 'confirm',
        KeyH: 'hangar', KeyR: 'restart', Escape: 'menu', Tab: 'nextMission',
        Digit1: 'aircraft0', Digit2: 'aircraft1', Digit3: 'aircraft2',
        Digit4: 'aircraft3', Digit5: 'aircraft4', Digit6: 'aircraft5',
      };
      // Flaps share F with photo in the briefing; V toggles flaps, F shoots.
      if (e.code === 'KeyV') this.onAction('flaps');
      else if (actions[e.code]) this.onAction(actions[e.code]);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    canvas.addEventListener('pointerdown', (e) => {
      this.mouseActive = true;
      this.mouseX = e.clientX; this.mouseY = e.clientY;
      this.onAction('pointer', e);
    });
    canvas.addEventListener('pointermove', (e) => { this.mouseX = e.clientX; this.mouseY = e.clientY; });
    window.addEventListener('pointerup', () => { this.mouseActive = false; });
  }

  axes(w, h) {
    const k = this.keys;
    let pitch = (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0);
    let roll = (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0);
    let throttleDelta = (k.has('KeyW') || k.has('ShiftLeft') ? 1 : 0) - (k.has('KeyS') || k.has('ControlLeft') ? 1 : 0);
    if (this.mouseActive) {
      roll += ((this.mouseX / w) * 2 - 1) * 1.15;
      pitch += (0.5 - this.mouseY / h) * 1.5;
    }
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    return {
      pitch: clamp(pitch),
      roll: clamp(roll),
      throttleDelta,
      brake: k.has('KeyX'),
    };
  }
}

export const CONTROL_LINES = [
  'W / S — throttle up / down        ↑ / ↓ — climb / descend',
  'A D or ← → — bank left / right    Mouse drag — steer',
  'G — landing gear    V — flaps    X — air brake',
  'B — drop cargo crate    F — photograph beacon',
  'C — chase / cockpit camera    1–6 — choose aircraft (hangar)',
  'H — hangar    Tab — next mission    P — pause    M — mute',
];
