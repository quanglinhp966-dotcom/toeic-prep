"use client";

import { useEffect, useRef, useState } from "react";
import {
  Lock,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from "lucide-react";

interface AudioPlayerProps {
  src: string;
  locked: boolean; // true in Full Test mode
  autoPlayOnMount?: boolean;
  label?: string;
}

const SPEED_OPTIONS = [0.8, 1, 1.25] as const;

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function AudioPlayer({
  src,
  locked,
  autoPlayOnMount = false,
  label = "Audio bài nghe",
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [hasCompleted, setHasCompleted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  // Auto-play on mount in Full Test mode
  useEffect(() => {
    if (!autoPlayOnMount) return;
    const el = audioRef.current;
    if (!el) return;

    let cancelled = false;
    const playPromise = el.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          if (!cancelled) setAutoplayBlocked(false);
        })
        .catch(() => {
          if (!cancelled) setAutoplayBlocked(true);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [autoPlayOnMount]);

  function handleTogglePlay() {
    const el = audioRef.current;
    if (!el) return;

    if (locked && hasCompleted) return;

    if (el.paused) {
      el.play()
        .then(() => setAutoplayBlocked(false))
        .catch(() => setAutoplayBlocked(true));
    } else if (!locked) {
      el.pause();
    }
  }

  function handleSeek(nextTime: number) {
    if (locked) return;
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = nextTime;
    setCurrentTime(nextTime);
  }

  function handleReplay() {
    if (locked) return;
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = 0;
    setCurrentTime(0);
    el.play().catch(() => {});
  }

  function handleSpeedChange(rate: number) {
    if (locked) return;
    const el = audioRef.current;
    setPlaybackRate(rate);
    if (el) {
      el.playbackRate = rate;
    }
  }

  function handleEnded() {
    setIsPlaying(false);
    setHasCompleted(true);
  }

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 px-4 py-3 shadow-xs">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={handleEnded}
      />

      <div className="flex flex-wrap items-center gap-3">
        {/* Play/Pause Button */}
        <button
          type="button"
          onClick={handleTogglePlay}
          disabled={locked && (hasCompleted || isPlaying)}
          aria-label={isPlaying ? "Tạm dừng" : "Phát audio"}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white shadow-xs transition-colors ${
            locked && hasCompleted
              ? "cursor-not-allowed bg-slate-400"
              : "bg-blue-600 hover:bg-blue-700"
          }`}
        >
          {isPlaying ? (
            <Pause className="h-4 w-4" />
          ) : (
            <Play className="ml-0.5 h-4 w-4" />
          )}
        </button>

        {/* Info & Progress */}
        <div className="min-w-[180px] flex-1">
          <div className="mb-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-900">
              <Volume2 className="h-3.5 w-3.5 text-blue-600" />
              <span>{label}</span>
              {locked && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                  <Lock className="h-3 w-3" />
                  Nghe 1 lượt
                </span>
              )}
            </div>
            <span className="font-mono text-xs font-medium text-slate-600">
              {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
            </span>
          </div>

          {locked ? (
            <div className="h-2 w-full overflow-hidden rounded-full bg-blue-200/70">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-150"
                style={{ width: `${Math.min(100, progressPercent)}%` }}
              />
            </div>
          ) : (
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={currentTime}
              onChange={(e) => handleSeek(Number(e.target.value))}
              aria-label="Tua thời gian audio"
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-blue-200 accent-blue-600"
            />
          )}
        </div>

        {/* Practice Controls */}
        {!locked && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReplay}
              title="Nghe lại từ đầu"
              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-blue-100/60"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Nghe lại</span>
            </button>

            <div className="flex items-center rounded-lg border border-blue-200 bg-white p-0.5">
              {SPEED_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => handleSpeedChange(rate)}
                  className={`rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                    playbackRate === rate
                      ? "bg-blue-600 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Auto-play fallback & countdown status in Full Test */}
      {locked && autoplayBlocked && !isPlaying && !hasCompleted && (
        <p className="mt-2 text-xs font-medium text-amber-800">
          Trình duyệt đã chặn tự động phát. Vui lòng bấm nút{" "}
          <button
            type="button"
            onClick={handleTogglePlay}
            className="font-bold underline hover:text-amber-950"
          >
            Phát Audio
          </button>{" "}
          để bắt đầu nghe.
        </p>
      )}

      {locked && hasCompleted && (
        <p className="mt-2 text-xs font-medium text-slate-600">
          Đã phát xong audio
        </p>
      )}
    </div>
  );
}
