import { FileCode2, AlertCircle, Clock } from 'lucide-react';
import type { BugDetails as BugDetailsType } from '../../types';

interface BugInfoProps {
  bug: BugDetailsType;
}

export default function BugInfo({ bug }: BugInfoProps) {
  return (
    <div className="card animate-slide-in">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-red-500/20 rounded-lg flex items-center justify-center">
            <AlertCircle className="w-4 h-4 text-red-400" />
          </div>
          <div>
            <h3 className="font-semibold text-white">{bug.bug_id}</h3>
            <p className="text-sm text-gray-400">{bug.title}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="badge-warning">{bug.priority}</span>
          <span className="badge-info">{bug.status}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {bug.steps_to_reproduce && (
          <div className="bg-gray-800/50 rounded-lg p-4">
            <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Steps to Reproduce</h4>
            <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono">{bug.steps_to_reproduce}</pre>
          </div>
        )}
        {bug.actual_result && (
          <div className="bg-red-500/5 border border-red-500/10 rounded-lg p-4">
            <h4 className="text-xs font-semibold text-red-400 uppercase tracking-wider mb-2">Actual Result</h4>
            <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono">{bug.actual_result}</pre>
          </div>
        )}
        {bug.expected_result && (
          <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-lg p-4">
            <h4 className="text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-2">Expected Result</h4>
            <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono">{bug.expected_result}</pre>
          </div>
        )}
        {bug.error_logs && (
          <div className="bg-gray-800/50 rounded-lg p-4 col-span-2">
            <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Error Logs</h4>
            <pre className="text-xs text-gray-400 whitespace-pre-wrap font-mono max-h-48 overflow-y-auto">{bug.error_logs}</pre>
          </div>
        )}
      </div>

      <div className="flex items-center gap-4 mt-4 text-xs text-gray-600">
        {bug.assignee && <span>Assignee: {bug.assignee}</span>}
        {bug.reporter && <span>Reporter: {bug.reporter}</span>}
        {bug.components.length > 0 && <span>Components: {bug.components.join(', ')}</span>}
      </div>
    </div>
  );
}
