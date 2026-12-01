const SCROLL_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'
]);

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false, wx: 0, wy: 0 };
    this.wheelDelta = 0;
    this._pressed = new Set();
    this._listeners = [];

    const root = canvas.ownerDocument?.defaultView || globalThis;

    this._listen(root, 'keydown', (event) => {
      if (SCROLL_KEYS.has(event.code)) {
        event.preventDefault();
      }
      if (!this.keys.has(event.code) && !event.repeat) {
        this._pressed.add(event.code);
      }
      this.keys.add(event.code);
    });
    this._listen(root, 'keyup', (event) => {
      if (SCROLL_KEYS.has(event.code)) {
        event.preventDefault();
      }
      this.keys.delete(event.code);
    });
    this._listen(root, 'mousemove', (event) => this._updateMouse(event));
    this._listen(canvas, 'mousedown', (event) => {
      if (event.button !== 0) {
        return;
      }
      this._updateMouse(event);
      this.mouse.down = true;
      this.mouse.clicked = true;
    });
    this._listen(root, 'mouseup', (event) => {
      if (event.button === 0) {
        this._updateMouse(event);
        this.mouse.down = false;
      }
    });
    this._listen(canvas, 'wheel', (event) => {
      event.preventDefault();
      this._updateMouse(event);
      const scale = event.deltaMode === 1 ? 16
        : event.deltaMode === 2 ? canvas.height : 1;
      this.wheelDelta += event.deltaY * scale;
    }, { passive: false });
    this._listen(root, 'blur', () => this._reset());
  }

  _listen(target, type, handler, options = false) {
    target.addEventListener(type, handler, options);
    this._listeners.push({ target, type, handler, options });
  }

  _updateMouse(event) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = (event.clientX - rect.left)
      * this.canvas.width / (rect.width || 1);
    this.mouse.y = (event.clientY - rect.top)
      * this.canvas.height / (rect.height || 1);
  }

  _reset() {
    this.keys.clear();
    this._pressed.clear();
    this.mouse.down = false;
    this.mouse.clicked = false;
    this.wheelDelta = 0;
  }

  pressed(code) {
    return this._pressed.delete(code);
  }

  isDown(code) {
    return this.keys.has(code);
  }

  consumeClick() {
    const clicked = this.mouse.clicked;
    this.mouse.clicked = false;
    return clicked;
  }

  detach() {
    for (const { target, type, handler, options } of this._listeners) {
      target.removeEventListener(type, handler, options);
    }
    this._listeners.length = 0;
    this._reset();
  }
}
