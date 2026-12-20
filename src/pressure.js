export const SHOT_CLOCK = 5;

export const SPIKES = {
  shoutRival: 6,
  shoutOwn: 3,
  phone: 4,
  rim: 10,
  airball: 25,
  violation: 12,
  make: -15,
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Pressure {
  constructor(court) {
    this.court = court;
    this.value = court.startPressure;
    this.max = this.value;
  }

  add(n) {
    this.value = clamp(this.value + n, 0, 100);
    this.max = Math.max(this.max, this.value);
  }

  update(dt, { atLine, breathing }) {
    if (!atLine) return;
    if (breathing) this.add(-13 * dt);
    else this.add(this.court.drift * dt);
  }

  /** 0..1: quant tremola tot */
  get wobble() {
    return Math.pow(this.value / 100, 1.5);
  }

  get full() {
    return this.value >= 100;
  }
}

/** Nota de l'acta. Com més baix l'error, millor. */
export function computeGrade(s) {
  if (s.fled) return 'F';
  const e = (2 - s.makes) * 28 + s.maxPressure * 0.3 + s.airballs * 14 + s.violations * 10 + Math.max(0, s.timeAtLine - 4) * 1.2;
  if (e <= 22) return 'S+';
  if (e <= 32) return 'A';
  if (e <= 48) return 'B';
  if (e <= 64) return 'C';
  if (e <= 80) return 'D';
  return 'D-';
}

export const GRADE_ORDER = ['S+', 'A', 'B', 'C', 'D', 'D-', 'F'];
