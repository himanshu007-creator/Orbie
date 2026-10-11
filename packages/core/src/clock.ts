export class Clock {
  private offset = 0;
  constructor(private base: () => number = Date.now) {}
  now = () => new Date(this.base() + this.offset);
  advance = (ms: number) => {
    this.offset += ms;
  };
}
