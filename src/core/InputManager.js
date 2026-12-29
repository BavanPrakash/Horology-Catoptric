/**
 * Unified pointer, wheel, and keyboard input adapter mapped into logical world space.
 */
export class InputManager {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {(clientX: number, clientY: number) => {x: number, y: number}} toWorld
   * @param {import('./EventBus.js').EventBus} eventBus
   */
  constructor(canvas, toWorld, eventBus) {
    this.canvas = canvas;
    this.toWorld = toWorld;
    this.eventBus = eventBus;
    this.pointer = { x: 0, y: 0, down: false };
    this.keysDown = new Set();

    this._onPointerDown = (e) => {
      const pos = this.toWorld(e.clientX, e.clientY);
      this.pointer.x = pos.x;
      this.pointer.y = pos.y;
      this.pointer.down = true;
      this.canvas.setPointerCapture?.(e.pointerId);
      this.eventBus.emit('input:pointerdown', { ...pos, button: e.button });
    };

    this._onPointerMove = (e) => {
      const pos = this.toWorld(e.clientX, e.clientY);
      this.pointer.x = pos.x;
      this.pointer.y = pos.y;
      this.eventBus.emit('input:pointermove', { ...pos, down: this.pointer.down });
    };

    this._onPointerUp = (e) => {
      const pos = this.toWorld(e.clientX, e.clientY);
      this.pointer.x = pos.x;
      this.pointer.y = pos.y;
      this.pointer.down = false;
      this.eventBus.emit('input:pointerup', { ...pos, button: e.button });
    };

    this._onWheel = (e) => {
      e.preventDefault();
      const pos = this.toWorld(e.clientX, e.clientY);
      this.eventBus.emit('input:wheel', { ...pos, deltaY: e.deltaY });
    };

    this._onKeyDown = (e) => {
      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        e.preventDefault();
      }
      if (!this.keysDown.has(key)) {
        this.keysDown.add(key);
        this.eventBus.emit('input:keydown', { key, shiftKey: e.shiftKey, code: e.code });
      }
    };

    this._onKeyUp = (e) => {
      const key = e.key.toLowerCase();
      this.keysDown.delete(key);
      this.eventBus.emit('input:keyup', { key, code: e.code });
    };

    this._onBlur = () => {
      this.keysDown.clear();
      this.pointer.down = false;
      this.eventBus.emit('input:clear');
    };
  }

  attach() {
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  detach() {
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
  }

  /**
   * @param {string} key
   * @returns {boolean}
   */
  isKeyDown(key) {
    return this.keysDown.has(key.toLowerCase());
  }
}
