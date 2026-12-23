// Calendar-day arithmetic. Days are local "YYYY-MM-DD" keys, compared through UTC so that
// daylight-saving changes can never make a day look 23 or 25 hours long.

const pad = (n) => String(n).padStart(2, '0');

export const dayKey = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const ordinal = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
};

/** Consecutive days ending today, or yesterday while today is still open. */
export function countStreak(days, today) {
  const done = [...new Set(days)].map(ordinal).sort((a, b) => b - a);
  if (!done.length || ordinal(today) - done[0] > 1) return 0;
  let count = 1;
  while (done[count] === done[0] - count) count += 1;
  return count;
}

export const describeStreak = (count) =>
  `${count} consecutive ${count === 1 ? 'day' : 'days'}`;
