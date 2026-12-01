// Emberwild — keyboard and mouse state, in canvas pixels. The game reads
// this, never the DOM directly, so the autoplay bot can drive the same input.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set(); // keys pressed since last frame (edge-triggered)
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.clicked = false; // a click happened since last frame
    this.onFirstGesture = null; // called once, on the first key or click

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      this.pressed.add(k);
      this.gesture();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouseY = ((e.clientY - r.top) / r.height) * canvas.height;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.mouseDown = true;
      this.clicked = true;
      this.gesture();
    });
    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  gesture() {
    if (this.onFirstGesture) {
      const fn = this.onFirstGesture;
      this.onFirstGesture = null;
      fn();
    }
  }

  /** Held down? Accepts several aliases ('w' or 'arrowup'). */
  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  /** Pressed since the last frame (edge). */
  wasPressed(name) {
    return this.pressed.has(name);
  }

  /** Clear edge-triggered state. Called once per frame by the game loop. */
  endFrame() {
    this.pressed.clear();
    this.clicked = false;
  }
}
