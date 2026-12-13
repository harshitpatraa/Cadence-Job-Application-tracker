import { SCORE_STYLES } from '../lib/constants';

const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function ScoreRing({ score, label, size = 160 }) {
  const style = SCORE_STYLES[label] ?? SCORE_STYLES.Poor;
  const offset = CIRCUMFERENCE * (1 - Math.min(Math.max(score, 0), 100) / 100);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 128 128" width={size} height={size} role="img" aria-label={`Score ${score} out of 100, ${label}`} className="-rotate-90">
        <circle cx="64" cy="64" r={RADIUS} fill="none" strokeWidth="10" className="stroke-surface-highest" />
        <circle
          cx="64"
          cy="64"
          r={RADIUS}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
          className={`${style.ring} transition-[stroke-dashoffset] duration-surface ease-surface`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
        <span className="font-mono text-headline-lg tabular-nums text-ink">{score}</span>
        <span className="text-label-md text-ink-variant">out of 100</span>
      </div>
    </div>
  );
}
