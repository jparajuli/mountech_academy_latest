import React, { useState, useEffect } from 'react';
import { Video } from 'lucide-react';
import { LiveSession } from '../types';
import { getLiveSessionCountdown } from '../utils/liveSession';

// Join button for a live class: counts down, then unlocks 5 minutes before the start.
export function LiveSessionButton({ session, onJoinClass }: { session: LiveSession; onJoinClass: () => void }) {
  const [timeLeft, setTimeLeft] = useState<string>('');
  const [isUnlocked, setIsUnlocked] = useState(false);

  useEffect(() => {
    const checkTime = () => {
      const { isUnlocked: unlocked, label } = getLiveSessionCountdown(session);
      setIsUnlocked(unlocked);
      setTimeLeft(label);
    };

    checkTime();
    const interval = setInterval(checkTime, 1000);
    return () => clearInterval(interval);
  }, [session]);

  return (
    <div className="flex flex-col items-stretch sm:items-end">
      <button
        type="button"
        onClick={() => isUnlocked && onJoinClass()}
        disabled={!isUnlocked}
        className={`px-4 py-2 font-mono text-[11px] font-bold rounded-lg border transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 select-none shadow-3xs ${
          isUnlocked
            ? 'bg-rose-500 hover:bg-rose-600 text-white border-rose-500 animate-pulse'
            : 'bg-gray-100 hover:bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
        }`}
      >
        <Video className="w-3.5 h-3.5 shrink-0" />
        {timeLeft}
      </button>
    </div>
  );
}
