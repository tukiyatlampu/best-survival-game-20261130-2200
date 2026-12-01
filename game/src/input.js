// EMBERVALE — keyboard + mouse input for the browser build.
// The headless test uses its own FakeInput with the same three methods
// (isDown / pressed / consumeClick), so this file only serves the live game.

export function createInput(canvas) {
  const input = {
    down: new Set(),
    once: new Set(),
    mouse: { x: 0, y: 0, down: false, clicked: false, wx: 0, wy: 0 },
    isDown(code) {
      return this.down.has(code);
    },
    pressed(code) {
      return this.once.delete(code);
    },
    consumeClick() {
      const c = this.mouse.clicked;
      this.mouse.clicked = false;
      return c;
    },
  };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) input.once.add(e.code);
    input.down.add(e.code);
  });
  window.addEventListener('keyup', (e) => input.down.delete(e.code));
  window.addEventListener('blur', () => input.down.clear());

  const track = (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = e.clientX - r.left;
    input.mouse.y = e.clientY - r.top;
  };
  canvas.addEventListener('mousemove', track);
  canvas.addEventListener('mousedown', (e) => {
    track(e);
    input.mouse.down = true;
    input.mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
  });
  return input;
}
