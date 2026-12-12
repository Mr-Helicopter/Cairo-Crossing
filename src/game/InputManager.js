import { SWIPE_THRESHOLD_PX } from './constants.js';

const KEY_TO_DIR = {
  ArrowUp: 'forward',
  KeyW: 'forward',
  ArrowDown: 'back',
  KeyS: 'back',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

/**
 * Classifies a touch delta into a grid hop direction.
 * Taps (< threshold) move forward; swipes map to left/right/back/forward.
 */
export function classifyTouchGesture(dx, dy, threshold = SWIPE_THRESHOLD_PX) {
  if (Math.hypot(dx, dy) < threshold) {
    return 'forward';
  }
  if (Math.abs(dx) > Math.abs(dy)) {
    return dx > 0 ? 'right' : 'left';
  }
  return dy > 0 ? 'back' : 'forward';
}

export function isEditableTarget(target) {
  if (!target) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    Boolean(target.isContentEditable)
  );
}

export class InputManager {
  constructor(element) {
    this.element = element;
    this.queue = [];
    this.maxQueueLength = 2;
    this.activeTouch = null;

    this._onKeyDown = (e) => {
      if (isEditableTarget(e.target)) return;
      if (e.repeat) return;
      const dir = KEY_TO_DIR[e.code];
      if (!dir) return;
      e.preventDefault();
      this.enqueue(dir);
    };

    this._onTouchStart = (e) => {
      if (this.activeTouch !== null || e.changedTouches.length === 0) return;
      const t = e.changedTouches[0];
      this.activeTouch = {
        id: t.identifier,
        x: t.clientX,
        y: t.clientY,
      };
    };

    this._onTouchEnd = (e) => {
      if (!this.activeTouch) return;
      for (let i = 0; i < e.changedTouches.length; i += 1) {
        const t = e.changedTouches[i];
        if (t.identifier === this.activeTouch.id) {
          const dx = t.clientX - this.activeTouch.x;
          const dy = t.clientY - this.activeTouch.y;
          this.activeTouch = null;
          this.enqueue(classifyTouchGesture(dx, dy));
          break;
        }
      }
    };

    this._onTouchCancel = () => {
      this.activeTouch = null;
    };

    window.addEventListener('keydown', this._onKeyDown);
    if (this.element) {
      this.element.addEventListener('touchstart', this._onTouchStart, { passive: true });
      this.element.addEventListener('touchend', this._onTouchEnd, { passive: true });
      this.element.addEventListener('touchcancel', this._onTouchCancel, { passive: true });
    }
  }

  enqueue(dir) {
    if (this.queue.length < this.maxQueueLength) {
      this.queue.push(dir);
    }
  }

  dequeue() {
    return this.queue.shift() ?? null;
  }

  clear() {
    this.queue.length = 0;
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    if (this.element) {
      this.element.removeEventListener('touchstart', this._onTouchStart);
      this.element.removeEventListener('touchend', this._onTouchEnd);
      this.element.removeEventListener('touchcancel', this._onTouchCancel);
    }
  }
}
