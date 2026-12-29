/** Is it time for this phone's reminder? Only in the hour after the chosen time, so homework that opens at
 *  5 pm, or a reminder turned on in the evening, never sends one in the middle of class. */
export function isDue(at: string, hhmm: string, sentDay: string | null, today: string) {
  const min = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const past = min(hhmm) - min(at);
  return sentDay !== today && past >= 0 && past < 60;
}
