import { useState } from 'react';
import toast from 'react-hot-toast';
import {
  Play, Github, Package, CheckCircle, XCircle, Loader2,
  ChevronDown, ChevronUp, Wrench, Brain, ExternalLink, Filter
} from 'lucide-react';
import { runJiraBatchAnalysis } from '../services/api';
import type { JiraBatchResult, JiraBatchItem, CodeFix } from '../types';

export default function JiraBatchPage() {
  const [filterId, setFilterId] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<JiraBatchResult | null>(null);
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  const handleStartAnalysis = async () => {
    if (!filterId.trim()) {
      toast.error('Please enter a Jira Filter ID');
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const data = await runJiraBatchAnalysis(filterId.trim());
      setResult(data);
      const completed = data.items.filter(i => i.analysis?.status === 'completed').length;
      toast.success(`Analysis complete! ${completed}/${data.total_tickets} tickets analysed.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Batch analysis failed');
    } finally {
      setLoading(false);
    }
  };

  const toggleExpand = (key: string) => {
    setExpandedItems(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-white">Jira Filter Analysis</h1>
        <p className="text-gray-400 mt-1">
          Automatically classifies tickets from Jira filter, maps each to a GitHub repo, and runs AI bug analysis.
        </p>
      </div>

      {/* Info banner */}
      <div className="card border-brand-500/30 bg-brand-600/5">
        <div className="flex items-start gap-3">
          <Filter className="w-5 h-5 text-brand-400 shrink-0 mt-0.5" />
          <div className="text-sm space-y-1">
            <p className="text-brand-300 font-medium">How it works</p>
            <ol className="text-gray-400 space-y-1 list-decimal list-inside">
              <li>Fetches all tickets from your Jira filter</li>
              <li>AI classifies each ticket into an RDK component using <span className="text-white">one_line_metadata_v2.csv</span></li>
              <li>Maps the component to a GitHub repo via <span className="text-white">Repo_metadata.csv</span></li>
              <li>Constructs GitHub URL: <span className="text-white font-mono">https://github.com/rdkcentral/&#123;repo&#125;</span></li>
              <li>Runs full AI bug analysis by cloning the repo and analysing the source code</li>
            </ol>
          </div>
        </div>
      </div>

      {/* Filter ID input + Start button */}
      <div className="flex items-end gap-4">
        <div className="flex-1 max-w-xs">
          <label className="block text-sm font-medium text-gray-300 mb-1.5">
            Jira Filter ID
          </label>
          <input
            type="text"
            value={filterId}
            onChange={e => setFilterId(e.target.value)}
            placeholder="e.g. 443047"
            disabled={loading}
            className="w-full px-4 py-3 bg-gray-800 border border-gray-600 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 disabled:opacity-50 font-mono text-lg"
            onKeyDown={e => e.key === 'Enter' && handleStartAnalysis()}
          />
        </div>
        <button
          onClick={handleStartAnalysis}
          disabled={loading || !filterId.trim()}
          className="flex items-center gap-3 px-6 py-3 bg-brand-600 hover:bg-brand-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all duration-200 text-lg"
        >
          {loading ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : (
            <Play className="w-6 h-6" />
          )}
          {loading ? 'Analysing tickets…' : 'Start Analysis'}
        </button>
      </div>

      {/* Results */}
      {result && (
        <div className="space-y-4">
          {/* Summary */}
          <div className="grid grid-cols-3 gap-4">
            <div className="card text-center">
              <p className="text-3xl font-bold text-white">{result.total_tickets}</p>
              <p className="text-xs text-gray-500 mt-1">Tickets in filter</p>
            </div>
            <div className="card text-center">
              <p className="text-3xl font-bold text-emerald-400">
                {result.items.filter(i => i.analysis?.status === 'completed').length}
              </p>
              <p className="text-xs text-gray-500 mt-1">Successfully analysed</p>
            </div>
            <div className="card text-center">
              <p className="text-3xl font-bold text-brand-400">
                {result.items.reduce((acc, i) => acc + (i.analysis?.suggested_fixes.length ?? 0), 0)}
              </p>
              <p className="text-xs text-gray-500 mt-1">Total fix suggestions</p>
            </div>
          </div>

          {/* Ticket cards */}
          {result.items.map(item => (
            <TicketCard
              key={item.issue_key}
              item={item}
              expanded={expandedItems.has(item.issue_key)}
              onToggle={() => toggleExpand(item.issue_key)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TicketCard({
  item,
  expanded,
  onToggle,
}: {
  item: JiraBatchItem;
  expanded: boolean;
  onToggle: () => void;
}) {
  const analysis = item.analysis;
  const isCompleted = analysis?.status === 'completed';
  const isFailed = analysis?.status === 'failed' || !!item.analysis_error;

  return (
    <div className="card border border-gray-700/50">
      {/* Ticket header — always visible */}
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-4 text-left"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {/* Status icon */}
          {isCompleted ? (
            <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : isFailed ? (
            <XCircle className="w-5 h-5 text-red-400 shrink-0" />
          ) : (
            <div className="w-5 h-5 rounded-full border-2 border-gray-600 shrink-0" />
          )}

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-mono font-bold text-white">{item.issue_key}</span>
              {item.assigned_component && (
                <span className="flex items-center gap-1 px-2 py-0.5 bg-purple-500/20 text-purple-300 text-xs rounded-full">
                  <Package className="w-3 h-3" />
                  {item.assigned_component}
                </span>
              )}
              {item.github_url && (
                <a
                  href={item.github_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={e => e.stopPropagation()}
                  className="flex items-center gap-1 px-2 py-0.5 bg-gray-700 hover:bg-gray-600 text-gray-300 text-xs rounded-full transition-colors"
                >
                  <Github className="w-3 h-3" />
                  {item.github_repo}
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            {analysis?.bug_summary && (
              <p className="text-xs text-gray-400 truncate mt-0.5">{analysis.bug_summary}</p>
            )}
            {item.analysis_error && (
              <p className="text-xs text-red-400 mt-0.5">{item.analysis_error}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          {isCompleted && (
            <span className="text-xs text-gray-500">
              {analysis!.suggested_fixes.length} fix{analysis!.suggested_fixes.length !== 1 ? 'es' : ''}
              {' · '}
              {analysis!.files_analyzed} files
            </span>
          )}
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-gray-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-gray-500" />
          )}
        </div>
      </button>

      {/* Expanded details */}
      {expanded && analysis && (
        <div className="mt-4 pt-4 border-t border-gray-700/50 space-y-4">
          {/* GitHub URL */}
          {item.github_url && (
            <div className="flex items-center gap-2 text-sm">
              <Github className="w-4 h-4 text-gray-400" />
              <span className="text-gray-400">Repository:</span>
              <a
                href={item.github_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-400 hover:text-brand-300 font-mono"
              >
                {item.github_url}
              </a>
            </div>
          )}

          {/* Bug understanding */}
          {analysis.bug_understanding && (
            <div className="bg-gray-800/50 rounded-lg p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-purple-300">
                <Brain className="w-4 h-4" />
                AI Understanding
              </div>
              <p className="text-sm text-gray-300">{analysis.bug_understanding.summary}</p>
              <div className="flex flex-wrap gap-2 mt-2">
                <span className="px-2 py-0.5 bg-purple-500/20 text-purple-300 text-xs rounded">
                  {analysis.bug_understanding.category}
                </span>
                <span className="px-2 py-0.5 bg-yellow-500/20 text-yellow-300 text-xs rounded">
                  {analysis.bug_understanding.severity_assessment}
                </span>
              </div>
              {analysis.bug_understanding.investigation_plan && (
                <p className="text-xs text-gray-400 mt-1">{analysis.bug_understanding.investigation_plan}</p>
              )}
            </div>
          )}

          {/* Root cause */}
          {analysis.root_cause && (
            <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-4">
              <p className="text-sm font-semibold text-red-300 mb-1">Root Cause</p>
              <p className="text-xs font-mono text-gray-400">{analysis.root_cause.file_path}</p>
              <p className="text-sm text-gray-300 mt-1">{analysis.root_cause.description}</p>
            </div>
          )}

          {/* Fixes */}
          {analysis.suggested_fixes.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-brand-300">
                <Wrench className="w-4 h-4" />
                Suggested Fixes ({analysis.suggested_fixes.length})
              </div>
              {analysis.suggested_fixes.map((fix) => (
                <FixSummary key={fix.fix_id} fix={fix} />
              ))}
            </div>
          )}

          {/* Analysis log */}
          {analysis.analysis_log.length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer text-gray-500 hover:text-gray-300">
                View analysis log ({analysis.analysis_log.length} steps)
              </summary>
              <div className="mt-2 bg-gray-900 rounded p-3 space-y-0.5 font-mono max-h-40 overflow-y-auto">
                {analysis.analysis_log.map((entry, i) => (
                  <p key={i} className="text-gray-400">{entry}</p>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

function FixSummary({ fix }: { fix: CodeFix }) {
  const [open, setOpen] = useState(false);
  const riskColor =
    fix.risk_level === 'low' ? 'text-emerald-400' :
    fix.risk_level === 'medium' ? 'text-yellow-400' : 'text-red-400';

  return (
    <div className="bg-gray-800/50 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between p-3 text-left hover:bg-gray-700/30 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-gray-500">#{fix.fix_id}</span>
          <span className="text-sm text-white">{fix.title}</span>
          <span className="text-xs text-gray-500 font-mono">{fix.file_path.split('/').pop()}</span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className={`text-xs font-medium ${riskColor}`}>{fix.risk_level} risk</span>
          <span className="text-xs text-gray-500">{Math.round(fix.confidence * 100)}%</span>
          {open ? <ChevronUp className="w-3 h-3 text-gray-500" /> : <ChevronDown className="w-3 h-3 text-gray-500" />}
        </div>
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-2 border-t border-gray-700/50 pt-3">
          <p className="text-xs text-gray-400">{fix.explanation}</p>
          <p className="text-xs text-gray-500 font-mono">{fix.file_path}</p>
          {fix.diff_preview && (
            <pre className="text-xs font-mono bg-gray-900 rounded p-2 overflow-x-auto whitespace-pre-wrap text-gray-300">
              {fix.diff_preview}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
