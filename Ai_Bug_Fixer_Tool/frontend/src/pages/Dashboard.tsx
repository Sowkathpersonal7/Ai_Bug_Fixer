import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bug, Clock, FileCode, TrendingUp, ArrowRight, Wrench, CheckCircle, XCircle, BarChart3 } from 'lucide-react';
import { checkHealth, getHistory, getStats } from '../services/api';
import type { HealthCheck, HistoryEntry } from '../types';
import StatusBadge from '../components/common/StatusBadge';
import Spinner from '../components/common/Spinner';

interface Stats {
  total_analyses: number;
  completed: number;
  failed: number;
  total_fixes: number;
  avg_duration: number;
  avg_confidence: number;
  total_files_analyzed: number;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [health, setHealth] = useState<HealthCheck | null>(null);
  const [recentAnalyses, setRecentAnalyses] = useState<HistoryEntry[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [h, hist, s] = await Promise.all([
          checkHealth().catch(() => null),
          getHistory(0, 5).catch(() => ({ total: 0, items: [] })),
          getStats().catch(() => null),
        ]);
        setHealth(h);
        setRecentAnalyses(hist.items);
        setStats(s);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Spinner size={32} />
      </div>
    );
  }

  const statCards = [
    {
      label: 'Total Analyses',
      value: stats?.total_analyses?.toString() ?? '0',
      icon: BarChart3,
      color: 'text-brand-400',
      bg: 'bg-brand-500/10',
    },
    {
      label: 'Completed',
      value: stats?.completed?.toString() ?? '0',
      icon: CheckCircle,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
    {
      label: 'Total Fixes Suggested',
      value: stats?.total_fixes?.toString() ?? '0',
      icon: Wrench,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10',
    },
    {
      label: 'Avg Confidence',
      value: stats?.avg_confidence ? `${(stats.avg_confidence * 100).toFixed(0)}%` : 'N/A',
      icon: TrendingUp,
      color: 'text-purple-400',
      bg: 'bg-purple-500/10',
    },
    {
      label: 'Files Analyzed',
      value: stats?.total_files_analyzed?.toString() ?? '0',
      icon: FileCode,
      color: 'text-cyan-400',
      bg: 'bg-cyan-500/10',
    },
    {
      label: 'Avg Duration',
      value: stats?.avg_duration ? `${stats.avg_duration}s` : 'N/A',
      icon: Clock,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10',
    },
  ];

  const systemCards = [
    {
      label: 'AI Provider',
      value: health?.ai_provider === 'openai' ? 'Comcast LLM Gateway (GPT-4o)' : health?.ai_provider ?? 'Not set',
      icon: TrendingUp,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
    {
      label: 'Jira Connected',
      value: health?.jira_configured ? 'Connected' : 'Not configured',
      icon: Bug,
      color: health?.jira_configured ? 'text-emerald-400' : 'text-amber-400',
      bg: health?.jira_configured ? 'bg-emerald-500/10' : 'bg-amber-500/10',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-white">Dashboard</h1>
        <p className="text-gray-400 mt-1">AI-powered bug analysis for C/C++ embedded projects</p>
      </div>

      {/* Analysis Stats */}
      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">Analysis Stats</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {statCards.map(({ label, value, icon: Icon, color, bg }) => (
            <div key={label} className="card">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 ${bg} rounded-xl flex items-center justify-center shrink-0`}>
                  <Icon className={`w-5 h-5 ${color}`} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-gray-500 truncate">{label}</p>
                  <p className={`font-bold text-lg ${color}`}>{value}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* System Status */}
      <div>
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">System Status</h2>
        <div className="grid grid-cols-2 gap-3">
          {systemCards.map(({ label, value, icon: Icon, color, bg }) => (
            <div key={label} className="card">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 ${bg} rounded-xl flex items-center justify-center`}>
                  <Icon className={`w-5 h-5 ${color}`} />
                </div>
                <div>
                  <p className="text-xs text-gray-500">{label}</p>
                  <p className={`font-semibold ${color}`}>{value}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Start */}
      <div className="card bg-gradient-to-r from-brand-600/10 via-purple-600/10 to-brand-600/5 border-brand-500/30">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white mb-2">Analyze a Bug</h2>
            <p className="text-gray-400">
              Enter a Jira bug ID, point to your source code, and let AI find the root cause with fix suggestions.
            </p>
          </div>
          <button
            onClick={() => navigate('/analyze')}
            className="btn-primary"
          >
            Start Analysis
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Recent Activity */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-white">Recent Analyses</h2>
          {recentAnalyses.length > 0 && (
            <button onClick={() => navigate('/history')} className="text-sm text-brand-400 hover:text-brand-300">
              View All →
            </button>
          )}
        </div>
        {recentAnalyses.length === 0 ? (
          <div className="card text-center py-12">
            <p className="text-gray-500">No analyses yet. Start by analyzing a bug!</p>
          </div>
        ) : (
          <div className="space-y-3">
            {recentAnalyses.map((entry) => (
              <div
                key={entry.id}
                onClick={() => navigate(`/history/${entry.id}`)}
                className="card-hover cursor-pointer flex items-center justify-between"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-gray-800 rounded-lg flex items-center justify-center">
                    <Bug className="w-5 h-5 text-gray-400" />
                  </div>
                  <div>
                    <p className="font-medium text-white">{entry.bug_id}</p>
                    <p className="text-sm text-gray-500">{entry.bug_title ?? 'Untitled'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <StatusBadge status={entry.status} />
                  <span className="text-xs text-gray-600">
                    {entry.fixes_count} fixes • {entry.files_analyzed} files
                  </span>
                  <span className="text-xs text-gray-600">
                    {new Date(entry.created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
