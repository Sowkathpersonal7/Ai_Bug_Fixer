import { clsx } from 'clsx';

interface StatusBadgeProps {
  status: string;
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  const config: Record<string, string> = {
    completed: 'badge-success',
    analyzing: 'badge-info',
    pending: 'badge-neutral',
    failed: 'badge-danger',
  };

  return (
    <span className={config[status] ?? 'badge-neutral'}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}
