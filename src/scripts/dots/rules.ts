export function shapeFromScroll(
  scroll: number,
  view: number,
  sectionTops: number[],
  restTop: number
): number {
  let shape = 0;
  for (const top of sectionTops.slice(1)) {
    shape += Math.min(1, Math.max(0, (scroll - (top - view)) / (view - restTop)));
  }
  return shape;
}

const WINDOW = 90;
const LATE_MS = 22;
const PAUSE_MS = 100;
const FEWEST = 0.45;

export function createPace(count: number) {
  let dots = count;
  let seen = 0;
  let late = 0;
  return {
    dots: () => dots,
    frame(ms: number): void {
      if (ms > PAUSE_MS) return;
      seen++;
      if (ms > LATE_MS) late++;
      if (seen < WINDOW) return;
      if (late > WINDOW / 2) dots = Math.max(Math.ceil(count * FEWEST), Math.floor(dots * 0.8));
      seen = late = 0;
    },
  };
}
