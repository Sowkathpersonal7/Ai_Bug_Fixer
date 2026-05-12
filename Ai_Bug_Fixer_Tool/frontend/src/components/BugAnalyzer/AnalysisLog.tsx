import { Terminal, CheckCircle, XCircle, Loader2 } from 'lucide-react';

interface AnalysisLogProps {
  logs: string[];
  status: string;
}

export default function AnalysisLog({ logs, status }: AnalysisLogProps) {
  const getIcon = (log: string) => {
    if (log.startsWith('FAILED')) return <XCircle className="w-3 h-3 text-red-400 shrink-0" />;
    if (log.includes('completed') || log.includes('found') || log.includes('Generated'))
      return <CheckCircle className="w-3 h-3 text-emerald-400 shrink-0" />;
    return <div className="w-3 h-3 bg-gray-600 rounded-full shrink-0" />;
  };

  return (
    <div className="card">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-8 h-8 bg-gray-700 rounded-lg flex items-center justify-center">
          <Terminal className="w-4 h-4 text-gray-400" />
        </div>
        <div>
          <h3 className="font-semibold text-white">Analysis Log</h3>
          <p className="text-xs text-gray-500">Step-by-step progress</p>
        </div>
        {status === 'analyzing' && (
          <Loader2 className="w-4 h-4 text-brand-400 animate-spin ml-auto" />
        )}
      </div>

      <div className="space-y-2">
        {logs.map((log, i) => (
          <div key={i} className="flex items-start gap-2 text-sm">
            <div className="mt-1">{getIcon(log)}</div>
            <span className="text-gray-400 font-mono text-xs">{log}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
