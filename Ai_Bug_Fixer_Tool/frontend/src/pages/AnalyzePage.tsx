import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import BugForm from '../components/BugAnalyzer/BugForm';
import BugInfo from '../components/BugAnalyzer/BugInfo';
import BugInsights from '../components/BugAnalyzer/BugInsights';
import RootCauseCard from '../components/BugAnalyzer/RootCauseCard';
import FixCard from '../components/BugAnalyzer/FixCard';
import AnalysisLog from '../components/BugAnalyzer/AnalysisLog';
import { runAnalysis, fetchBug, postJiraComment, runJiraBatchAnalysis } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import type { AnalysisRequest, AnalysisResult, BugDetails, JiraBatchResult, JiraBatchItem, CodeFix } from '../types/index';
import {
  Clock, FileCode, Wrench, Brain, MessageSquarePlus, Bug, ListFilter,
  Play, Github, Package, CheckCircle, XCircle, Loader2,
  ChevronDown, ChevronUp, ExternalLink, Filter,
} from 'lucide-react';

type AnalyzeMode = 'single' | 'filter';

export default function AnalyzePage() {
  const location = useLocation();
  const prefill = location.state as {
    bugId?: string;
    sourcePath?: string;
    sourceMode?: string;
    feedback?: string;
    suspectedFiles?: string;
    oldValue?: string;
    newValue?: string;
  } | null;

  const [mode, setMode] = useState<AnalyzeMode>('single');

  // --- Single bug state ---
  const analysisAsync = useAsync<AnalysisResult>();
  const [bugDetails, setBugDetails] = useState<BugDetails | null>(null);
  const [jiraPosting, setJiraPosting] = useState(false);
  const [jiraPosted, setJiraPosted] = useState(false);

  // --- Filter state ---
  const [filterId, setFilterId] = useState('');
  const [filterLoading, setFilterLoading] = useState(false);
  const [filterResult, setFilterResult] = useState<JiraBatchResult | null>(null);
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  // --- Single bug handlers ---
  const handlePostJiraComment = async (analysisId: string, bugId: string) => {
    setJiraPosting(true);
    try {
      await postJiraComment(analysisId);
      setJiraPosted(true);
      toast.success(`Comment posted to ${bugId}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to post Jira comment');
    } finally {
      setJiraPosting(false);
    }
  };

  const handleSubmit = async (request: AnalysisRequest) => {
    setBugDetails(null);
    analysisAsync.reset();
    setJiraPosted(false);

    try {
      const bug = await fetchBug(request.bug_id);
      setBugDetails(bug);
    } catch {
      // Continue anyway - bug details display is optional
    }

    try {
      const result = await analysisAsync.execute(() => runAnalysis(request));
      if (result?.status === 'completed') {
        toast.success(`Analysis complete! Found ${result.suggested_fixes.length} fix suggestions.`);
      } else if (result?.status === 'failed') {
        toast.error(result.error_message || 'Analysis failed');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Analysis failed');
    }
  };

  // --- Filter handlers ---
  const handleStartBatchAnalysis = async () => {
    if (!filterId.trim()) {
      toast.error('Please enter a Jira Filter ID');
      return;
    }
    setFilterLoading(true);
    setFilterResult(null);
    try {
      const data = await runJiraBatchAnalysis(filterId.trim());
      setFilterResult(data);
      const completed = data.items.filter(i => i.analysis?.status === 'completed').length;
      toast.success(`Analysis complete! ${completed}/${data.total_tickets} tickets analysed.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Batch analysis failed');
    } finally {
      setFilterLoading(false);
    }
  };

  const toggleExpand = (key: string) => {
    setExpandedItems(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  const result = analysisAsync.data;

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-white">Analyze Bug</h1>
        <p className="text-gray-400 mt-1">
          {mode === 'single'
            ? 'Enter a bug ID, provide logs & context for AI-powered fix suggestions'
            : 'Analyse all tickets from a Jira filter with AI-powered classification and fix suggestions'}
        </p>
      </div>

      {/* Mode Toggle */}
      <div className="flex gap-2">
        <button
          onClick={() => setMode('single')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-all duration-200 ${
            mode === 'single'
              ? 'bg-brand-600 text-white'
              : 'bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700'
          }`}
        >
          <Bug className="w-4 h-4" />
          Single Ticket
        </button>
        <button
          onClick={() => setMode('filter')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-all duration-200 ${
            mode === 'filter'
              ? 'bg-brand-600 text-white'
              : 'bg-gray-800 text-gray-400 hover:text-white hover:bg-gray-700'
          }`}
        >
          <ListFilter className="w-4 h-4" />
          Jira Filter
        </button>
      </div>

      {/* ========== SINGLE TICKET MODE ========== */}
      {mode === 'single' && (
        <>
          <BugForm onSubmit={handleSubmit} loading={analysisAsync.loading} prefill={prefill ?? undefined} />

          {analysisAsync.error && (
            <div className="card border-red-500/30 bg-red-500/5">
              <p className="text-red-400">{analysisAsync.error}</p>
            </div>
          )}

          {bugDetails && <BugInfo bug={bugDetails} />}

          {result && (
            <div className="space-y-6">
              <div className="grid grid-cols-4 gap-4">
                <div className="card flex items-center gap-3">
                  <Clock className="w-5 h-5 text-brand-400" />
                  <div>
                    <p className="text-xs text-gray-500">Duration</p>
                    <p className="font-semibold text-white">{result.duration_seconds?.toFixed(1)}s</p>
                  </div>
                </div>
                <div className="card flex items-center gap-3">
                  <FileCode className="w-5 h-5 text-brand-400" />
                  <div>
                    <p className="text-xs text-gray-500">Files Analyzed</p>
                    <p className="font-semibold text-white">{result.files_analyzed}</p>
                  </div>
                </div>
                <div className="card flex items-center gap-3">
                  <Brain className="w-5 h-5 text-purple-400" />
                  <div>
                    <p className="text-xs text-gray-500">Bug Category</p>
                    <p className="font-semibold text-white capitalize">{result.bug_understanding?.category?.replace('_', ' ') || '—'}</p>
                  </div>
                </div>
                <div className="card flex items-center gap-3">
                  <Wrench className="w-5 h-5 text-brand-400" />
                  <div>
                    <p className="text-xs text-gray-500">Fix Suggestions</p>
                    <p className="font-semibold text-white">{result.suggested_fixes.length}</p>
                  </div>
                </div>
              </div>

              <BugInsights understanding={result.bug_understanding} logAnalysis={result.log_analysis} />
              {result.root_cause && <RootCauseCard rootCause={result.root_cause} />}

              {result.suggested_fixes.length > 0 && (
                <div>
                  <h2 className="text-xl font-bold text-white mb-4">Suggested Fixes</h2>
                  <div className="space-y-4">
                    {result.suggested_fixes.map((fix, i) => (
                      <FixCard key={fix.fix_id} fix={fix} index={i} />
                    ))}
                  </div>
                </div>
              )}

              {result.status === 'completed' && (
                <div className="flex justify-end">
                  <button
                    onClick={() => handlePostJiraComment(result.analysis_id, result.bug_id)}
                    disabled={jiraPosting || jiraPosted}
                    className={`btn-secondary flex items-center gap-2 ${
                      jiraPosted ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                  >
                    <MessageSquarePlus className="w-4 h-4" />
                    {jiraPosting ? 'Posting...' : jiraPosted ? 'Comment Posted ✓' : `Post to ${result.bug_id}`}
                  </button>
                </div>
              )}

              <AnalysisLog logs={result.analysis_log} status={result.status} />
            </div>
          )}
        </>
      )}

      {/* ========== JIRA FILTER MODE ========== */}
      {mode === 'filter' && (
        <>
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
                disabled={filterLoading}
                className="w-full px-4 py-3 bg-gray-800 border border-gray-600 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 disabled:opacity-50 font-mono text-lg"
                onKeyDown={e => e.key === 'Enter' && handleStartBatchAnalysis()}
              />
            </div>
            <button
              onClick={handleStartBatchAnalysis}
              disabled={filterLoading || !filterId.trim()}
              className="flex items-center gap-3 px-6 py-3 bg-brand-600 hover:bg-brand-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all duration-200 text-lg"
            >
              {filterLoading ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <Play className="w-6 h-6" />
              )}
              {filterLoading ? 'Analysing tickets…' : 'Start Analysis'}
            </button>
          </div>

          {/* Filter Results */}
          {filterResult && (
            <div className="space-y-4">
              {/* Summary */}
              <div className="grid grid-cols-3 gap-4">
                <div className="card text-center">
                  <p className="text-3xl font-bold text-white">{filterResult.total_tickets}</p>
                  <p className="text-xs text-gray-500 mt-1">Tickets in filter</p>
                </div>
                <div className="card text-center">
                  <p className="text-3xl font-bold text-emerald-400">
                    {filterResult.items.filter(i => i.analysis?.status === 'completed').length}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">Successfully analysed</p>
                </div>
                <div className="card text-center">
                  <p className="text-3xl font-bold text-brand-400">
                    {filterResult.items.reduce((acc, i) => acc + (i.analysis?.suggested_fixes.length ?? 0), 0)}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">Total fix suggestions</p>
                </div>
              </div>

              {/* Ticket cards */}
              {filterResult.items.map(item => (
                <BatchTicketCard
                  key={item.issue_key}
                  item={item}
                  expanded={expandedItems.has(item.issue_key)}
                  onToggle={() => toggleExpand(item.issue_key)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ========== Batch ticket card (for filter mode) ========== */

function BatchTicketCard({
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
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-4 text-left"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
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

      {expanded && analysis && (
        <div className="mt-4 pt-4 border-t border-gray-700/50 space-y-4">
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

          {analysis.root_cause && (
            <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-4">
              <p className="text-sm font-semibold text-red-300 mb-1">Root Cause</p>
              <p className="text-xs font-mono text-gray-400">{analysis.root_cause.file_path}</p>
              <p className="text-sm text-gray-300 mt-1">{analysis.root_cause.description}</p>
            </div>
          )}

          {analysis.suggested_fixes.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-brand-300">
                <Wrench className="w-4 h-4" />
                Suggested Fixes ({analysis.suggested_fixes.length})
              </div>
              {analysis.suggested_fixes.map((fix) => (
                <BatchFixSummary key={fix.fix_id} fix={fix} />
              ))}
            </div>
          )}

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

function BatchFixSummary({ fix }: { fix: CodeFix }) {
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
