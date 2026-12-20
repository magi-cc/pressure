/**
 * Gest de tir: prem, arrossega cap avall (potència) i de costat (direcció), deixa anar.
 * Teclat: ESPAI mantingut carrega, ← → apunta, R mantingut respira.
 */
export class Input {
  constructor(target, { onShoot, onBreathe, onAnyInput, onPress }) {
    this.target = target;
    this.onShoot = onShoot;
    this.onBreathe = onBreathe;
    this.onAnyInput = onAnyInput;
    this.onPress = onPress;
    this.left = false;
    this.right = false;
    this.enabled = false;
    this.charging = false;
    this.power = 0;
    this.aim = 0;
    this.breathing = false;
    this.pointerId = null;
    this.keyCharge = false;
    this.start = { x: 0, y: 0 };

    target.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.cancel(e));
    window.addEventListener('keydown', (e) => this.key(e, true));
    window.addEventListener('keyup', (e) => this.key(e, false));
  }

  get scale() {
    return Math.min(window.innerHeight, 760) * 0.32;
  }

  down(e) {
    this.onAnyInput?.();
    if (!this.enabled || this.breathing || this.charging) return;
    this.pointerId = e.pointerId;
    this.start.x = e.clientX;
    this.start.y = e.clientY;
    this.charging = true;
    this.power = 0;
    this.aim = 0;
    this.onPress?.();
    e.preventDefault();
  }

  move(e) {
    if (!this.charging || e.pointerId !== this.pointerId) return;
    const dy = e.clientY - this.start.y;
    const dx = e.clientX - this.start.x;
    this.power = Math.max(0, Math.min(1, dy / this.scale));
    const wide = Math.min(window.innerWidth, 900) * 0.35;
    this.aim = Math.max(-1, Math.min(1, dx / wide));
  }

  up(e) {
    if (!this.charging || e.pointerId !== this.pointerId) return;
    this.release();
  }

  cancel(e) {
    if (e.pointerId === this.pointerId) {
      this.charging = false;
      this.pointerId = null;
    }
  }

  release() {
    const p = this.power;
    this.charging = false;
    this.pointerId = null;
    this.keyCharge = false;
    if (this.enabled && p > 0.15) this.onShoot(p, this.aim);
    this.power = 0;
  }

  setBreathing(on) {
    if (on && (!this.enabled || this.charging)) return;
    if (this.breathing === on) return;
    this.breathing = on;
    this.onBreathe?.(on);
  }

  key(e, down) {
    if (e.repeat) return;
    const game = e.code === 'Space' || e.code === 'KeyR' || e.code === 'ArrowLeft' || e.code === 'ArrowRight';
    if (!game) return;
    if (down) this.onAnyInput?.();
    if (e.code === 'Space') {
      e.preventDefault();
      if (down && this.enabled && !this.charging && !this.breathing) {
        this.keyCharge = true;
        this.charging = true;
        this.power = 0;
        this.onPress?.();
      } else if (!down && this.keyCharge) this.release();
    } else if (e.code === 'KeyR') {
      this.setBreathing(down);
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      if (e.code === 'ArrowLeft') this.left = down;
      else this.right = down;
    }
  }

  /** Per al teclat: la potència puja mentre es manté ESPAI. */
  update(dt) {
    if (this.keyCharge && this.charging) {
      this.power = Math.min(1, this.power + dt * 0.55);
      const arrow = (this.right ? 1 : 0) - (this.left ? 1 : 0);
      if (arrow) this.aim = Math.max(-1, Math.min(1, this.aim + arrow * dt * 0.8));
    }
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) {
      this.charging = false;
      this.keyCharge = false;
      this.pointerId = null;
      this.power = 0;
      if (this.breathing) this.setBreathing(false);
    }
  }
}
