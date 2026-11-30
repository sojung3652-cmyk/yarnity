// Web: the opening at / is over (or never played). The 3D book is made ready only then (components/Book/Book.tsx): its
// making held the screen 0.4-1.4s right as the opening started, and the effect's beginning was never seen (Kim, 11/30).
let over = false;
const subs = new Set<() => void>();
export const openingOver = {
  set() { if (!over) { over = true; subs.forEach(f => f()); } },
  get: () => over,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};
