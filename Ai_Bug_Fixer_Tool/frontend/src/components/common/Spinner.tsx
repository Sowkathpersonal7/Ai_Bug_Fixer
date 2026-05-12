import { Loader2 } from 'lucide-react';

interface SpinnerProps {
  size?: number;
  className?: string;
}

export default function Spinner({ size = 20, className = '' }: SpinnerProps) {
  return <Loader2 className={`animate-spin text-brand-400 ${className}`} size={size} />;
}
