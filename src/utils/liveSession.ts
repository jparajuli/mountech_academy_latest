/** Live classrooms open this long before their scheduled start. */
export const LIVE_SESSION_EARLY_ENTRY_MS = 5 * 60 * 1000;

export interface LiveSessionCountdown {
  isUnlocked: boolean;
  label: string;
}

/** Works out whether a live session can be joined at `now`, and the button label to show. */
export function getLiveSessionCountdown(
  session: { start_time: string; end_time: string },
  now: number = Date.now()
): LiveSessionCountdown {
  const start = new Date(session.start_time).getTime();
  const end = new Date(session.end_time).getTime();
  const unlockTime = start - LIVE_SESSION_EARLY_ENTRY_MS;

  if (now > end) {
    return { isUnlocked: false, label: 'Class Ended' };
  }
  if (now >= unlockTime) {
    return { isUnlocked: true, label: 'Enter Live Classroom' };
  }

  const totalSecs = Math.floor((unlockTime - now) / 1000);
  const days = Math.floor(totalSecs / 86400);
  const hours = Math.floor((totalSecs % 86400) / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  if (mins > 0 || hours > 0 || days > 0) parts.push(`${mins}m`);
  parts.push(`${secs}s`);

  return { isUnlocked: false, label: `Opens in ${parts.join(' ')}` };
}
