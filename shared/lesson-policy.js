// Shared by the controls and the server. The server checks the stored record independently.
export const modes = {
  together: 'Together',
  explain: 'Explain',
  practice: 'Practice',
  review: 'Review',
  homework: 'Homework',
  ended: 'Ended'
};

export const validMode = (mode) => typeof mode === 'string' && Object.hasOwn(modes, mode);
export const studentCanDraw = (mode) => ['practice', 'together', 'homework'].includes(mode);
export function studentCanEdit(existing, shape) {
  return (!existing || !!existing.studentWork) && shape?.type !== 'frame' && !shape?.locked;
}
