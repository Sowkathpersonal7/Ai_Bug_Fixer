import { useState } from 'react';
import toast from 'react-hot-toast';
import {
  Search, Github, Package, ExternalLink, Loader2, Brain, ChevronDown, ChevronUp, ListFilter,
} from 'lucide-react';
import { lookupRepo, lookupRepoByFilter } from '../services/api';
import type { RepoLookupResult, FilterRepoLookupResult } from '../types';

type LookupMode = 'ticket' | 'filter';

export default function RepoLookupPage() {
  const [mode, setMode] = useState<LookupMode>('ticket');
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [singleResult, setSingleResult] = useState<RepoLookupResult | null>(null);
  const [filterResult, setFilterResult] = useState<FilterRepoLookupResult | null>(null);
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());

  const handleLookup = async () => {
    const val = inputValue.trim();
    if (!val) {
      toast.error(mode === 'ticket' ? 'Please enter a Jira ticket ID' : 'Please enter a Jira Filter ID');
      return;
    }
    setLoading(true);
    setSingleResult(null);
    setFilterResult(null);
    setExpandedItems(new Set());
    try {
      if (mode === 'ticket') {
        const data = await lookupRepo(val);
        setSingleResult(data);
        if (data.error) {
          toast.error(data.error);
        } else if (data.github_url) {
          toast.success(`Found repo: ${data.github_repo}`);
        } else {
          toast('No GitHub repo mapping found for this ticket', { icon: '⚠️' });
        }
      } else {
        const data = await lookupRepoByFilter(val);
        setFilterResult(data);
        const mapped = data.items.filter(i => i.github_url).length;
        toast.success(`Found repos for ${mapped}/${data.total_tickets} tickets`);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Repo lookup failed');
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

  const switchMode = (newMode: LookupMode) => {
    setMode(newMode);
    setInputValue('');
    setSingleResult(null);
    setFilterResult(null);
    setExpandedItems(new Set());
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-white">Repo Lookup</h1>
        <p className="text-gray-400 mt-1">
          Find the mapped GitHub repository for Jira tickets using AI classification.
        </p>
      </div>

      {/* Mode toggle */}
      <div className="flex gap-2">
        <button
          onClick={() => switchMode('ticket')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
            mode === 'ticket'
              ? 'bg-brand-600/20 text-brand-400 border border-brand-500/30'
              : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800 border border-gray-700'
          }`}
        >
          <Search className="w-4 h-4" />
          Single Ticket
        </button>
        <button
          onClick={() => switchMode('filter')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
            mode === 'filter'
              ? 'bg-brand-600/20 text-brand-400 border border-brand-500/30'
              : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800 border border-gray-700'
          }`}
        >
          <ListFilter className="w-4 h-4" />
          Jira Filter
        </button>
      </div>

      {/* Info banner */}
      <div className="card border-brand-500/30 bg-brand-600/5">
        <div className="flex items-start gap-3">
          <Search className="w-5 h-5 text-brand-400 shrink-0 mt-0.5" />
          <div className="text-sm space-y-1">
            <p className="text-brand-300 font-medium">How it works</p>
            <ol className="text-gray-400 space-y-1 list-decimal list-inside">
              <li>{mode === 'ticket' ? 'Fetches the ticket summary and description from Jira' : 'Fetches all tickets from the Jira filter'}</li>
              <li>AI classifies {mode === 'ticket' ? 'the ticket' : 'each ticket'} into an RDK component using <span className="text-white">one_line_metadata_v2.csv</span></li>
              <li>Maps the component to a GitHub repo via <span className="text-white">Repo_metadata.csv</span></li>
              <li>Returns the GitHub URL: <span className="text-white font-mono">https://github.com/rdkcentral/&#123;repo&#125;</span></li>
            </ol>
          </div>
        </div>
      </div>

      {/* Input */}
      <div className="flex items-end gap-4">
        <div className="flex-1 max-w-md">
          <label className="block text-sm font-medium text-gray-300 mb-1.5">
            {mode === 'ticket' ? 'Jira Ticket ID' : 'Jira Filter ID'}
          </label>
          <input
            type="text"
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            placeholder={mode === 'ticket' ? 'e.g. RDKB-64230' : 'e.g. 443047'}
            disabled={loading}
            className="w-full px-4 py-3 bg-gray-800 border border-gray-600 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 disabled:opacity-50 font-mono text-lg"
            onKeyDown={e => e.key === 'Enter' && handleLookup()}
          />
        </div>
        <button
          onClick={handleLookup}
          disabled={loading || !inputValue.trim()}
          className="flex items-center gap-3 px-6 py-3 bg-brand-600 hover:bg-brand-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all duration-200 text-lg"
        >
          {loading ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : (
            <Search className="w-6 h-6" />
          )}
          {loading ? 'Looking up…' : 'Find Repo'}
        </button>
      </div>

      {/* Single ticket result */}
      {singleResult && <TicketResult result={singleResult} expanded={expandedItems.has(singleResult.issue_key)} onToggle={() => toggleExpand(singleResult.issue_key)} />}

      {/* Filter result */}
      {filterResult && (
        <div className="space-y-4">
          {/* Summary */}
          <div className="grid grid-cols-3 gap-4">
            <div className="card text-center">
              <p className="text-3xl font-bold text-white">{filterResult.total_tickets}</p>
              <p className="text-xs text-gray-500 mt-1">Total tickets</p>
            </div>
            <div className="card text-center">
              <p className="text-3xl font-bold text-emerald-400">
                {filterResult.items.filter(i => i.github_url).length}
              </p>
              <p className="text-xs text-gray-500 mt-1">Repos found</p>
            </div>
            <div className="card text-center">
              <p className="text-3xl font-bold text-yellow-400">
                {filterResult.items.filter(i => !i.github_url).length}
              </p>
              <p className="text-xs text-gray-500 mt-1">No mapping</p>
            </div>
          </div>

          {/* Ticket list */}
          {filterResult.items.map(item => (
            <TicketResult
              key={item.issue_key}
              result={item}
              expanded={expandedItems.has(item.issue_key)}
              onToggle={() => toggleExpand(item.issue_key)}
              compact
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Reusable ticket result card ─────────────────────────────────────── */

function TicketResult({
  result,
  expanded,
  onToggle,
  compact = false,
}: {
  result: RepoLookupResult;
  expanded: boolean;
  onToggle: () => void;
  compact?: boolean;
}) {
  return (
    <div className="card">
      {/* Header row — always visible */}
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-4 text-left"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {/* Status dot */}
          <div className={`w-3 h-3 rounded-full shrink-0 ${result.github_url ? 'bg-emerald-400' : 'bg-yellow-400'}`} />

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-mono font-bold text-white">{result.issue_key}</span>
              {result.assigned_component && (
                <span className="flex items-center gap-1 px-2 py-0.5 bg-purple-500/20 text-purple-300 text-xs rounded-full">
                  <Package className="w-3 h-3" />
                  {result.assigned_component}
                </span>
              )}
              {result.github_url && (
                <a
                  href={result.github_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={e => e.stopPropagation()}
                  className="flex items-center gap-1 px-2 py-0.5 bg-emerald-500/20 text-emerald-300 text-xs rounded-full hover:bg-emerald-500/30 transition-colors"
                >
                  <Github className="w-3 h-3" />
                  {result.github_repo}
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            {result.summary && (
              <p className="text-xs text-gray-400 truncate mt-0.5">{result.summary}</p>
            )}
            {result.error && (
              <p className="text-xs text-red-400 mt-0.5">{result.error}</p>
            )}
          </div>
        </div>

        {expanded ? (
          <ChevronUp className="w-4 h-4 text-gray-500 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-gray-500 shrink-0" />
        )}
      </button>

      {/* Expanded details */}
      {expanded && (
        <div className="mt-4 pt-4 border-t border-gray-700/50 space-y-3">
          {/* GitHub URL */}
          {result.github_url ? (
            <div className="p-3 bg-gray-800/50 border border-emerald-500/30 rounded-lg">
              <div className="flex items-center gap-2 mb-1">
                <Github className="w-4 h-4 text-emerald-400" />
                <span className="text-emerald-300 font-semibold text-sm">GitHub Repository</span>
              </div>
              <a
                href={result.github_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-brand-400 hover:text-brand-300 font-mono text-sm transition-colors"
              >
                {result.github_url}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          ) : (
            <div className="p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
              <p className="text-yellow-300 text-sm">
                {result.error || `No GitHub repo mapping found for component "${result.assigned_component}".`}
              </p>
            </div>
          )}

          {/* AI Predictions */}
          {result.all_predictions.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Brain className="w-4 h-4 text-purple-400" />
                <span className="text-xs font-semibold text-purple-300">
                  AI Predictions ({result.all_predictions.length})
                </span>
              </div>
              <div className="space-y-1.5">
                {[...result.all_predictions]
                  .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0))
                  .map((p, i) => (
                    <div
                      key={i}
                      className={`flex items-center justify-between p-2 rounded-lg text-sm ${
                        p.component?.toLowerCase() === result.assigned_component?.toLowerCase()
                          ? 'bg-brand-600/10 border border-brand-500/30'
                          : 'bg-gray-800/50'
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-white font-medium text-xs">{p.component}</span>
                          {p.component?.toLowerCase() === result.assigned_component?.toLowerCase() && (
                            <span className="px-1 py-0.5 bg-brand-600/30 text-brand-300 text-[10px] rounded font-medium">
                              SELECTED
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-400 truncate mt-0.5">{p.reason}</p>
                      </div>
                      <span
                        className={`text-xs font-mono font-bold shrink-0 ml-2 ${
                          (p.confidence ?? 0) >= 0.8
                            ? 'text-emerald-400'
                            : (p.confidence ?? 0) >= 0.5
                              ? 'text-yellow-400'
                              : 'text-red-400'
                        }`}
                      >
                        {((p.confidence ?? 0) * 100).toFixed(0)}%
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
