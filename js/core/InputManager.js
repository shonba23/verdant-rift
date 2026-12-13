import { PHYSICS, DEFAULT_KEYBINDS, STORAGE_KEYS, RIFT_COLOR } from './Constants.js';

const KEY_DISPLAY_MAP = Object.freeze({
  Space: 'Space',
  ShiftLeft: 'L-Shift',
  ShiftRight: 'R-Shift',
  ControlLeft: 'L-Ctrl',
  ControlRight: 'R-Ctrl',
  AltLeft: 'L-Alt',
  AltRight: 'R-Alt',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Tab: 'Tab',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
});

/**
 * Verdant Rift v6.3.0 — Unified Keyboard, Mouse, Gamepad & Hidden Trailer Capture Input.
 * - Remappable keybinds persisted to localStorage with automatic conflict swapping.
 * - Silent developer-only trailer toggles: F8 (Clean HUD), F9 (Gimbal Pan), F10 (0.5x Slow-Mo).
 */
export class InputManager {
  constructor(domElement) {
    this.domElement = domElement;
    this.binds = this._loadKeybinds();
    this.keysDown = new Set();

    this.activeDevice = 'keyboard';
    this.gamepadConnected = false;

    this._mouseRawX = 0;
    this._mouseRawY = 0;
    this._wheelSteps = 0;

    this.moveForward = 0;
    this.moveStrafe = 0;
    this.lookYawDelta = 0;
    this.lookPitchDelta = 0;
    this.swayDeltaX = 0;
    this.swayDeltaY = 0;
    this.rotateAxis = 0;
    this.rotateWheelStep = 0;

    this.jumpPressed = false;
    this.interactPressed = false;
    this.riftPrimaryPressed = false;
    this.riftSecondaryPressed = false;
    this.dismissPressed = false;
    this.pausePressed = false;

    // Hidden Trailer Capture Mode edge triggers (zero UI footprint)
    this.cleanHudPressed = false;
    this.gimbalPressed = false;
    this.slowMoPressed = false;

    this._queuedJump = false;
    this._queuedInteract = false;
    this._queuedRiftPrimary = false;
    this._queuedRiftSecondary = false;
    this._queuedDismiss = false;
    this._queuedCleanHud = false;
    this._queuedGimbal = false;
    this._queuedSlowMo = false;

    this.holdResetProgress = 0;
    this.resetTriggered = false;
    this._resetLockedUntilRelease = false;

    this._capturingAction = null;
    this._captureCallback = null;

    this._prevPadButtons = new Uint8Array(18);
    this._padResetHeld = false;

    this.onKeybindsChanged = null;

    this._bindEvents();
  }

  static formatKeyCode(code) {
    if (!code) return '---';
    if (KEY_DISPLAY_MAP[code]) return KEY_DISPLAY_MAP[code];
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
    return code;
  }

  _loadKeybinds() {
    const merged = { ...DEFAULT_KEYBINDS };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.KEYBINDS);
      if (!raw) return merged;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        for (const action of Object.keys(DEFAULT_KEYBINDS)) {
          if (typeof parsed[action] === 'string' && parsed[action].length > 0) {
            merged[action] = parsed[action];
          }
        }
      }
    } catch (_) {
      // Fall back safely to defaults
    }
    return merged;
  }

  _saveKeybinds() {
    try {
      localStorage.setItem(STORAGE_KEYS.KEYBINDS, JSON.stringify(this.binds));
    } catch (_) {
      // Ignore storage quota errors
    }
    if (typeof this.onKeybindsChanged === 'function') {
      this.onKeybindsChanged(this.binds);
    }
  }

  getKeybinds() {
    return { ...this.binds };
  }

  getBindCode(action) {
    return this.binds[action] || DEFAULT_KEYBINDS[action] || '';
  }

  getBindLabel(action) {
    return InputManager.formatKeyCode(this.getBindCode(action));
  }

  rebind(action, newCode) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_KEYBINDS, action)) return false;
    if (!newCode || newCode === 'Escape') return false;

    const prevCode = this.binds[action];
    if (prevCode === newCode) return true;

    for (const [otherAction, otherCode] of Object.entries(this.binds)) {
      if (otherAction !== action && otherCode === newCode) {
        this.binds[otherAction] = prevCode;
        break;
      }
    }

    this.binds[action] = newCode;
    this._saveKeybinds();
    return true;
  }

  resetKeybinds() {
    this.binds = { ...DEFAULT_KEYBINDS };
    this._saveKeybinds();
  }

  beginKeyCapture(action, onComplete) {
    this._capturingAction = action;
    this._captureCallback = onComplete;
  }

  cancelKeyCapture() {
    this._capturingAction = null;
    this._captureCallback = null;
  }

  clearTransient() {
    this.keysDown.clear();
    this._mouseRawX = 0;
    this._mouseRawY = 0;
    this._wheelSteps = 0;
    this._queuedJump = false;
    this._queuedInteract = false;
    this._queuedRiftPrimary = false;
    this._queuedRiftSecondary = false;
    this._queuedDismiss = false;
    this._queuedCleanHud = false;
    this._queuedGimbal = false;
    this._queuedSlowMo = false;
    this.moveForward = 0;
    this.moveStrafe = 0;
    this.lookYawDelta = 0;
    this.lookPitchDelta = 0;
    this.swayDeltaX = 0;
    this.swayDeltaY = 0;
    this.rotateAxis = 0;
    this.rotateWheelStep = 0;
    this.jumpPressed = false;
    this.interactPressed = false;
    this.riftPrimaryPressed = false;
    this.riftSecondaryPressed = false;
    this.dismissPressed = false;
    this.pausePressed = false;
    this.cleanHudPressed = false;
    this.gimbalPressed = false;
    this.slowMoPressed = false;
    this.holdResetProgress = 0;
    this.resetTriggered = false;
    this._resetLockedUntilRelease = false;
    this._padResetHeld = false;
  }

  _isActionDown(action) {
    const code = this.binds[action];
    return Boolean(code && this.keysDown.has(code));
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (this._capturingAction) {
        e.preventDefault();
        e.stopPropagation();
        const action = this._capturingAction;
        const cb = this._captureCallback;
        this._capturingAction = null;
        this._captureCallback = null;

        if (e.code === 'Escape') {
          if (cb) cb(false, null);
          return;
        }
        const ok = this.rebind(action, e.code);
        if (cb) cb(ok, e.code);
        return;
      }

      // Silent Developer Trailer Capture Shortcuts (work seamlessly in gameplay or showcase staging)
      if (e.code === 'F8' || e.code === 'F9' || e.code === 'F10') {
        e.preventDefault();
        if (!e.repeat) {
          if (e.code === 'F8') this._queuedCleanHud = true;
          else if (e.code === 'F9') this._queuedGimbal = true;
          else if (e.code === 'F10') this._queuedSlowMo = true;
        }
        return;
      }

      if (document.pointerLockElement !== this.domElement) return;
      this.activeDevice = 'keyboard';

      const isRepeat = e.repeat || this.keysDown.has(e.code);
      this.keysDown.add(e.code);

      if (!isRepeat) {
        if (e.code === this.binds.jump) this._queuedJump = true;
        if (e.code === this.binds.interact) this._queuedInteract = true;
        if (e.code === this.binds.riftPrimary || e.code === 'Digit1') this._queuedRiftPrimary = true;
        if (e.code === this.binds.riftSecondary || e.code === 'Digit2') this._queuedRiftSecondary = true;
        if (e.code === this.binds.dismissOracle) this._queuedDismiss = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });

    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== this.domElement) return;
      this.activeDevice = 'keyboard';
      const mx = Math.max(-220, Math.min(220, e.movementX));
      const my = Math.max(-220, Math.min(220, e.movementY));
      this._mouseRawX += mx;
      this._mouseRawY += my;
    });

    window.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== this.domElement) return;
      this.activeDevice = 'keyboard';
      if (e.button === 0) this._queuedRiftPrimary = true;
      else if (e.button === 2) this._queuedRiftSecondary = true;
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (document.pointerLockElement !== this.domElement) return;
        if (Math.abs(e.deltaY) > 1) {
          this._wheelSteps += e.deltaY > 0 ? 1 : -1;
        }
      },
      { passive: true }
    );

    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => this.clearTransient());

    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== this.domElement) {
        this.clearTransient();
      }
    });

    window.addEventListener('gamepadconnected', () => {
      this.gamepadConnected = true;
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.gamepadConnected = this._findActiveGamepad() !== null;
    });
  }

  _findActiveGamepad() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return null;
    }
    const pads = navigator.getGamepads();
    if (!pads) return null;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected) return pads[i];
    }
    return null;
  }

  _applyCircularDeadzone(x, y, deadzone, outPair) {
    const mag = Math.hypot(x, y);
    if (mag <= deadzone) {
      outPair[0] = 0;
      outPair[1] = 0;
      return;
    }
    const norm = Math.min(1, (mag - deadzone) / (1 - deadzone));
    const curved = norm * (0.45 + 0.55 * norm);
    outPair[0] = (x / mag) * curved;
    outPair[1] = (y / mag) * curved;
  }

  poll(dt, isPlaying, sensitivity = 1.0) {
    this.jumpPressed = false;
    this.interactPressed = false;
    this.riftPrimaryPressed = false;
    this.riftSecondaryPressed = false;
    this.dismissPressed = false;
    this.pausePressed = false;
    this.resetTriggered = false;
    this.cleanHudPressed = false;
    this.gimbalPressed = false;
    this.slowMoPressed = false;

    if (this._queuedCleanHud) { this.cleanHudPressed = true; this._queuedCleanHud = false; }
    if (this._queuedGimbal) { this.gimbalPressed = true; this._queuedGimbal = false; }
    if (this._queuedSlowMo) { this.slowMoPressed = true; this._queuedSlowMo = false; }

    this.moveForward = 0;
    this.moveStrafe = 0;
    this.lookYawDelta = 0;
    this.lookPitchDelta = 0;
    this.swayDeltaX = 0;
    this.swayDeltaY = 0;
    this.rotateAxis = 0;
    this.rotateWheelStep = 0;

    const pad = this._findActiveGamepad();
    this.gamepadConnected = Boolean(pad);
    let padResetHeld = false;

    if (pad) {
      const btns = pad.buttons;
      const isDown = (idx) => {
        const b = btns[idx];
        return Boolean(b && (b.pressed || b.value > 0.35));
      };
      const justPressed = (idx) => isDown(idx) && this._prevPadButtons[idx] === 0;

      if (justPressed(9)) {
        this.pausePressed = true;
        this.activeDevice = 'gamepad';
      }

      if (isPlaying) {
        const stickL = [0, 0];
        const stickR = [0, 0];
        this._applyCircularDeadzone(pad.axes[0] || 0, pad.axes[1] || 0, 0.16, stickL);
        this._applyCircularDeadzone(pad.axes[2] || 0, pad.axes[3] || 0, 0.14, stickR);

        if (stickL[0] !== 0 || stickL[1] !== 0) {
          this.activeDevice = 'gamepad';
          this.moveStrafe += stickL[0];
          this.moveForward -= stickL[1];
        }

        if (stickR[0] !== 0 || stickR[1] !== 0) {
          this.activeDevice = 'gamepad';
          const padLookSpeed = 2.65 * sensitivity;
          this.lookYawDelta -= stickR[0] * padLookSpeed * dt;
          this.lookPitchDelta -= stickR[1] * padLookSpeed * 0.85 * dt;
          this.swayDeltaX += stickR[0] * 0.045;
          this.swayDeltaY += stickR[1] * 0.045;
        }

        if (justPressed(0)) { this.jumpPressed = true; this.activeDevice = 'gamepad'; }
        if (justPressed(2)) { this.interactPressed = true; this.activeDevice = 'gamepad'; }
        if (justPressed(1)) { this.dismissPressed = true; this.activeDevice = 'gamepad'; }
        if (justPressed(6)) { this.riftPrimaryPressed = true; this.activeDevice = 'gamepad'; }
        if (justPressed(7)) { this.riftSecondaryPressed = true; this.activeDevice = 'gamepad'; }

        if (isDown(4)) { this.rotateAxis += 1; this.activeDevice = 'gamepad'; }
        if (isDown(5)) { this.rotateAxis -= 1; this.activeDevice = 'gamepad'; }
        padResetHeld = isDown(3);
      }

      const len = Math.min(btns.length, this._prevPadButtons.length);
      for (let i = 0; i < len; i++) {
        this._prevPadButtons[i] = isDown(i) ? 1 : 0;
      }
    }

    if (!isPlaying) {
      this._mouseRawX = 0;
      this._mouseRawY = 0;
      this._wheelSteps = 0;
      this.holdResetProgress = 0;
      this._resetLockedUntilRelease = false;
      return;
    }

    if (this._isActionDown('moveForward') || this.keysDown.has('ArrowUp')) this.moveForward += 1;
    if (this._isActionDown('moveBackward') || this.keysDown.has('ArrowDown')) this.moveForward -= 1;
    if (this._isActionDown('moveRight') || this.keysDown.has('ArrowRight')) this.moveStrafe += 1;
    if (this._isActionDown('moveLeft') || this.keysDown.has('ArrowLeft')) this.moveStrafe -= 1;

    this.moveForward = Math.max(-1, Math.min(1, this.moveForward));
    this.moveStrafe = Math.max(-1, Math.min(1, this.moveStrafe));

    if (this._isActionDown('rotateLeft')) this.rotateAxis += 1;
    if (this._isActionDown('rotateRight')) this.rotateAxis -= 1;
    this.rotateAxis = Math.max(-1, Math.min(1, this.rotateAxis));
    this.rotateWheelStep = this._wheelSteps;
    this._wheelSteps = 0;

    if (this._mouseRawX !== 0 || this._mouseRawY !== 0) {
      const mouseScale = 0.0021 * sensitivity;
      this.lookYawDelta -= this._mouseRawX * mouseScale;
      this.lookPitchDelta -= this._mouseRawY * mouseScale;
      this.swayDeltaX += this._mouseRawX * 0.0008;
      this.swayDeltaY += this._mouseRawY * 0.0008;
      this._mouseRawX = 0;
      this._mouseRawY = 0;
    }

    if (this._queuedJump) { this.jumpPressed = true; this._queuedJump = false; }
    if (this._queuedInteract) { this.interactPressed = true; this._queuedInteract = false; }
    if (this._queuedRiftPrimary) { this.riftPrimaryPressed = true; this._queuedRiftPrimary = false; }
    if (this._queuedRiftSecondary) { this.riftSecondaryPressed = true; this._queuedRiftSecondary = false; }
    if (this._queuedDismiss) { this.dismissPressed = true; this._queuedDismiss = false; }

    const resetHeld = this._isActionDown('resetHold') || padResetHeld;
    if (resetHeld) {
      if (!this._resetLockedUntilRelease) {
        this.holdResetProgress = Math.min(1, this.holdResetProgress + dt / PHYSICS.HOLD_RESET_DURATION);
        if (this.holdResetProgress >= 1) {
          this.resetTriggered = true;
          this._resetLockedUntilRelease = true;
          this.holdResetProgress = 0;
        }
      }
    } else {
      this._resetLockedUntilRelease = false;
      if (this.holdResetProgress > 0) {
        this.holdResetProgress = Math.max(0, this.holdResetProgress - dt * 4.5);
      }
    }
  }

  getTriggeredRiftColor() {
    if (this.riftPrimaryPressed) return RIFT_COLOR.PRIMARY;
    if (this.riftSecondaryPressed) return RIFT_COLOR.SECONDARY;
    return null;
  }
}