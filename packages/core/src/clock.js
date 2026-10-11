export class Clock {
  base;
  offset = 0;
  constructor(base = Date.now) {
    this.base = base;
  }
  now = () => new Date(this.base() + this.offset);
  advance = (ms) => {
    this.offset += ms;
  };
}
