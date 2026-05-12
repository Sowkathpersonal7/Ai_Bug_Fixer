import { Brain, AlertTriangle, FileSearch, HelpCircle, ListChecks } from 'lucide-react';
import type { BugUnderstanding, LogAnalysis } from '../../types';

interface Props {
  understanding?: BugUnderstanding;
  logAnalysis?: LogAnalysis;
}

export default function BugInsights({ understanding, logAnalysis }: Props) {
  if (!understanding && !logAnalysis) return null;

  return (
    <div className="space-y-4">
      {/* Log Analysis */}
      {logAnalysis && logAnalysis.error_count > 0 && (
        <div className="card border-orange-500/20">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 bg-orange-600/20 rounded-lg flex items-center justify-center">
              <FileSearch className="w-4 h-4 text-orange-400" />
            </div>
            <div>
              <h3 className="font-semibold text-white">Log Analysis</h3>
              <p className="text-xs text-gray-500">{logAnalysis.filename} • {logAnalysis.total_lines.toLocaleString()} lines</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-3">
            <div className="bg-gray-800/50 rounded-lg p-3">
              <p className="text-xs text-gray-500">Errors Found</p>
              <p className="text-lg font-bold text-red-400">{logAnalysis.error_count}</p>
            </div>
            <div className="bg-gray-800/50 rounded-lg p-3">
              <p className="text-xs text-gray-500">File References</p>
              <p className="text-lg font-bold text-orange-400">{logAnalysis.file_references.length}</p>
            </div>
          </div>

          {Object.keys(logAnalysis.error_types).length > 0 && (
            <div className="mb-3">
              <p className="text-xs text-gray-500 mb-2">Error Types:</p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(logAnalysis.error_types).map(([type, count]) => (
                  <span key={type} className="px-2 py-1 bg-red-500/10 border border-red-500/20 rounded text-xs text-red-300">
                    {type} ({count})
                  </span>
                ))}
              </div>
            </div>
          )}

          {logAnalysis.top_errors.length > 0 && (
            <div>
              <p className="text-xs text-gray-500 mb-2">Key Error Lines:</p>
              <div className="bg-gray-900 rounded-lg p-3 max-h-40 overflow-y-auto">
                {logAnalysis.top_errors.slice(0, 5).map((err, i) => (
                  <div key={i} className="text-xs font-mono text-red-300 mb-1">
                    <span className="text-gray-600">L{err.line_number}:</span> {err.line}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bug Understanding */}
      {understanding && (
        <div className="card border-purple-500/20">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 bg-purple-600/20 rounded-lg flex items-center justify-center">
              <Brain className="w-4 h-4 text-purple-400" />
            </div>
            <div>
              <h3 className="font-semibold text-white">AI Bug Understanding</h3>
              <p className="text-xs text-gray-500">How AI interprets this issue before generating fixes</p>
            </div>
          </div>

          {/* Summary */}
          <div className="bg-gray-800/50 rounded-lg p-3 mb-3">
            <p className="text-sm text-gray-200">{understanding.summary}</p>
          </div>

          {/* Category & Severity */}
          <div className="grid grid-cols-2 gap-3 mb-3">
            <div className="bg-gray-800/50 rounded-lg p-3">
              <p className="text-xs text-gray-500">Category</p>
              <p className="text-sm font-medium text-purple-300 capitalize">{understanding.category.replace('_', ' ')}</p>
            </div>
            <div className="bg-gray-800/50 rounded-lg p-3">
              <p className="text-xs text-gray-500">Severity</p>
              <p className="text-sm font-medium text-yellow-300">{understanding.severity_assessment}</p>
            </div>
          </div>

          {/* Suspected Components */}
          {understanding.suspected_components.length > 0 && (
            <div className="mb-3">
              <p className="text-xs text-gray-500 mb-2 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Suspected Components
              </p>
              <div className="flex flex-wrap gap-2">
                {understanding.suspected_components.map((comp, i) => (
                  <span key={i} className="px-2 py-1 bg-purple-500/10 border border-purple-500/20 rounded text-xs text-purple-300">
                    {comp}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Key Error Signatures */}
          {understanding.key_error_signatures.length > 0 && (
            <div className="mb-3">
              <p className="text-xs text-gray-500 mb-2">Key Error Signatures:</p>
              <div className="bg-gray-900 rounded-lg p-3">
                {understanding.key_error_signatures.map((sig, i) => (
                  <div key={i} className="text-xs font-mono text-orange-300 mb-1">• {sig}</div>
                ))}
              </div>
            </div>
          )}

          {/* Investigation Plan */}
          {understanding.investigation_plan && (
            <div className="mb-3">
              <p className="text-xs text-gray-500 mb-2 flex items-center gap-1">
                <ListChecks className="w-3 h-3" /> Investigation Plan
              </p>
              <div className="bg-gray-800/50 rounded-lg p-3">
                <p className="text-xs text-gray-300 whitespace-pre-wrap">{understanding.investigation_plan}</p>
              </div>
            </div>
          )}

          {/* Questions for User */}
          {understanding.questions_for_user.length > 0 && (
            <div className="border-t border-gray-700 pt-3">
              <p className="text-xs text-gray-500 mb-2 flex items-center gap-1">
                <HelpCircle className="w-3 h-3" /> AI suggests these optional questions for better analysis:
              </p>
              <div className="space-y-2">
                {understanding.questions_for_user.map((q, i) => (
                  <div key={i} className="flex items-start gap-2 bg-blue-500/5 border border-blue-500/20 rounded-lg p-2">
                    <span className="text-blue-400 text-xs font-bold mt-0.5">Q{i + 1}.</span>
                    <span className="text-xs text-blue-200">{q}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-gray-600 mt-2 italic">
                💡 You can re-run with "Additional Context" filled in to get more accurate fixes
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
