export const newer = (a, b) => !b || a.clock > b.clock || (a.clock === b.clock && a.actor > b.actor);
