export declare class Clock {
  private base;
  private offset;
  constructor(base?: () => number);
  now: () => Date;
  advance: (ms: number) => void;
}
