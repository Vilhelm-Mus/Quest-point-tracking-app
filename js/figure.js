// Line drawing of the body: one shape per muscle, for the left half; the right half is its mirror image.
import { MUSCLES } from './model.js';

const ARM = 'M90 76c3 4 7 6 8.5 4 2.5 10 2.5 18 .5 23-4 0-5-5-6-9-1-6-2-12-3-18z';
const FORE = 'M95.5 108c2.5-3 6.5-3 8 0 3.5 10 2.5 22 1.5 33h-4c-2-11-5-23-5.5-33z';
const SHO = 'M84 51c9 0 14 7 14 17 0 5-2 9-3 10-4-4-8-10-11-16-1-4-1-8 0-11z';
const CALF = 'M71.5 222c3.5-3 8.5-3 11.5 0 4 12 2 26-2 42h-8c-2-16-2.5-28-1.5-42z';
export const FRONT = {
  chest: 'M66 56c6-3 13-3 16 1 2 7 5 13 5 17-3 8-14 10-21 6z', shoulder: SHO, biceps: ARM, forearm: FORE,
  abs: 'M66 85c6 1 13 0 17-3 1 10-2 20-3.5 30 .5 10-.5 20-13.5 33z', quad: 'M67 152c5-6 13-12 19-14 3 20 0 50-4 69-4 4-8 4-10.5 0C71 188 69 170 67 152z', calf: CALF
};
export const BACK = {
  upback: 'M66 42c5 3 12 7 16 9 2 9 5 17 5 24-1 13-5 21-21 31z', shoulder: SHO, triceps: ARM, forearm: FORE,
  lowback: 'M66 109c8-4 14-9 16.5-13-.5 8-2 14-1.5 18 1 6 2 9 3 12-6-2-13 0-18 4z', glute: 'M66 133c5-6 15-6 19.5-3 3.5 10 3.5 20 .5 27-7 5-15 3-20-3z', ham: 'M67.5 160c5.5 4 12.5 4 19 0 .5 18-1.5 34-4.5 47-4 4-8 4-10.5 0-.5-15-2.5-31-4-47z', calf: CALF
};
const HIT = {
  chest: [44, 54, 42, 30], upback: [44, 44, 42, 60], shoulder: [82, 49, 18, 28], biceps: [88, 78, 18, 28], triceps: [88, 78, 18, 28],
  forearm: [92, 107, 18, 38], abs: [46, 85, 38, 58], lowback: [46, 105, 38, 25], glute: [42, 131, 46, 28], quad: [42, 148, 46, 60], ham: [42, 160, 46, 48], calf: [42, 216, 46, 50]
};

// look(id) gives { fill, line, lw }; scale turns drawing units into px
export const figure = (map, front, scale, look, pick) => ({
  front, aria: (front ? 'Front' : 'Back') + ' of the body',
  parts: Object.keys(map).map((id) => ({ d: map[id], ...look(id) })).sort((a, b) => a.lw - b.lw),
  hits: Object.keys(map).flatMap((id) => (HIT[id][0] >= 80 ? [[id, 0], [id, 1]] : [[id, 0]])).map(([id, flip]) => {
    const [x, y, w, h] = HIT[id];
    const px = (n) => Math.round(n * scale * 10) / 10 + 'px';
    return { label: MUSCLES[id], left: px(flip ? 130 - x - w : x), top: px(y), w: px(w), h: px(h), pick: () => pick(id) };
  })
});
