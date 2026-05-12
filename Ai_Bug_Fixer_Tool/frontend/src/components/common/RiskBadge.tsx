import { clsx } from 'clsx';

interface RiskBadgeProps {
  level: string;
}

export default function RiskBadge({ level }: RiskBadgeProps) {
  const config: Record<string, { label: string; cls: string }> = {
    low: { label: 'Low Risk', cls: 'badge-success' },
    medium: { label: 'Medium Risk', cls: 'badge-warning' },
    high: { label: 'High Risk', cls: 'badge-danger' },
  };

  const { label, cls } = config[level] ?? config['medium'];

  return <span className={cls}>{label}</span>;
}
