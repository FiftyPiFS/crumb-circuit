// Picks a drawing resolution the device can keep up with. No rendering in here, so it also runs under Node for testing.
const SLOW = 0.024, // seconds a frame
  WINDOW = 45, // frames averaged before each decision
  SETTLE = 10; // frames ignored after a change
export class Quality {
  // levels: how many resolutions there are. 0 is the sharpest.
  constructor(levels) {
    Object.assign(this, { levels, level: 0, from: null, capped: 0, good: 0, wait: 40, raised: false });
    this.settle();
  }
  settle() {
    this.skip = SETTLE;
    this.n = this.sum = 0;
  }
  set(level) {
    this.level = level;
    this.settle();
    return true;
  }
  // Call once a frame. Returns true when the level has changed.
  frame(dt) {
    if (!(dt > 0 && dt < 0.2) || this.skip-- > 0) return false;
    this.sum += dt;
    if (++this.n < WINDOW) return false;
    const mean = this.sum / this.n,
      last = this.levels - 1;
    this.n = this.sum = 0;
    if (mean <= SLOW) {
      this.from = null;
      this.raised = false;
      if (this.level && ++this.good >= this.wait) {
        // it has been smooth for a while, so see if a sharper picture is affordable again
        this.good = 0;
        this.raised = true;
        return this.set(this.level - 1);
      }
      return false;
    }
    this.good = 0;
    if (this.raised) {
      this.raised = false;
      this.wait *= 4;
    }
    if (!this.from) {
      // lowering the resolution didn't help at this speed before, so don't try again unless things get worse
      if (this.level === last || mean < this.capped * 1.25) return false;
      this.from = { level: this.level, mean };
    }
    if (this.level < last) return this.set(this.level + 1);
    const { level, mean: before } = this.from;
    this.from = null;
    if (mean < before * 0.9) return false;
    // no faster even at the lowest: the browser is holding the frame rate down, so go back to the sharper picture
    this.capped = before;
    return this.set(level);
  }
}
