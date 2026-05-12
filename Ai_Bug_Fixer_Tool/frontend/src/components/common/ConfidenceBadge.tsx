import { clsx } from 'clsx';

interface ConfidenceBadgeProps {
  confidence: number;
}

export default function ConfidenceBadge({ confidence }: ConfidenceBadgeProps) {
  const pct = Math.round(confidence * 100);
  const color =
    pct >= 80
      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
      : pct >= 50
        ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
        : 'bg-red-500/20 text-red-400 border-red-500/30';

  return (
    <span className={clsx('badge border', color)}>
      {pct}% confidence
    </span>
  );
}
