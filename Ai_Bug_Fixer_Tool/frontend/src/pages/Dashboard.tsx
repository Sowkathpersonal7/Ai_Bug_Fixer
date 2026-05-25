import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bug, Clock, FileCode, TrendingUp, ArrowRight, Wrench, CheckCircle, XCircle, BarChart3, GitBranch } from 'lucide-react';
import { checkHealth, getHistory, getStats, getChartData } from '../services/api';
import type { HealthCheck, HistoryEntry } from '../types';
import StatusBadge from '../components/common/StatusBadge';
import Spinner from '../components/common/Spinner';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
  BarChart, Bar,
} from 'recharts';

interface Stats {
  total_analyses: number;
  completed: number;
  failed: number;
  total_fixes: number;
  avg_duration: number;
  avg_confidence: number;
  total_files_analyzed: number;
}

interface ChartData {
  analysis_trend: { date: string; count: number }[];
  status_distribution: { status: string; count: number }[];
  confidence_distribution: { bucket: string; count: number }[];
}

const STATUS_COLORS: Record<string, string> = {
  completed: '#34d399',
  failed: '#f87171',
  pending: '#fbbf24',
  analyzing: '#60a5fa',
};

const CONFIDENCE_COLORS = ['#f87171', '#fbbf24', '#60a5fa', '#34d399'];

export default function Dashboard() {
  const navigate = useNavigate();
  const [health, setHealth] = useState<HealthCheck | null>(null);
  const [recentAnalyses, setRecentAnalyses] = useState<HistoryEntry[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [chartData, setChartData] = useState<ChartData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [h, hist, s, cd] = await Promise.all([
          checkHealth().catch(() => null),
          getHistory(0, 5).catch(() => ({ total: 0, items: [] })),
          getStats().catch(() => null),
          getChartData().catch(() => null),
        ]);
        setHealth(h);
        setRecentAnalyses(hist.items);
        setStats(s);
        setChartData(cd);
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

      {/* Charts */}
      {(() => {
        const trendData = (chartData?.analysis_trend ?? []).map(d => ({
          ...d,
          label: new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        }));
        const statusData = chartData?.status_distribution ?? [];
        const confidenceData = [...(chartData?.confidence_distribution ?? [])];
        const bucketOrder = ['0-25%', '25-50%', '50-75%', '75-100%'];
        confidenceData.sort((a, b) => bucketOrder.indexOf(a.bucket) - bucketOrder.indexOf(b.bucket));
        const hasData = trendData.length > 0 || statusData.length > 0 || confidenceData.length > 0;

        if (!hasData) return null;

        return (
          <div>
            <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">Analytics</h2>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Analysis Trend */}
              <div className="card lg:col-span-1">
                <h3 className="text-sm font-semibold text-white mb-4">Analysis Trend (30 days)</h3>
                {trendData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={180}>
                    <AreaChart data={trendData}>
                      <defs>
                        <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#6366f1" stopOpacity={0.3} />
                          <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#6b7280' }} axisLine={false} tickLine={false} width={24} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px', fontSize: 12 }}
                        labelStyle={{ color: '#9ca3af' }}
                        itemStyle={{ color: '#a5b4fc' }}
                      />
                      <Area type="monotone" dataKey="count" stroke="#6366f1" fill="url(#trendGrad)" strokeWidth={2} name="Analyses" />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-gray-600 text-sm text-center py-12">No data yet</p>
                )}
              </div>

              {/* Success Rate Donut */}
              <div className="card lg:col-span-1">
                <h3 className="text-sm font-semibold text-white mb-4">Success Rate</h3>
                {statusData.length > 0 ? (
                  <div className="flex items-center gap-4">
                    <ResponsiveContainer width="50%" height={180}>
                      <PieChart>
                        <Pie
                          data={statusData}
                          dataKey="count"
                          nameKey="status"
                          cx="50%"
                          cy="50%"
                          innerRadius={45}
                          outerRadius={70}
                          paddingAngle={3}
                          strokeWidth={0}
                        >
                          {statusData.map((entry) => (
                            <Cell key={entry.status} fill={STATUS_COLORS[entry.status] || '#6b7280'} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px', fontSize: 12 }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="space-y-2">
                      {statusData.map((entry) => (
                        <div key={entry.status} className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: STATUS_COLORS[entry.status] || '#6b7280' }} />
                          <span className="text-xs text-gray-400 capitalize">{entry.status}</span>
                          <span className="text-xs font-semibold text-white">{entry.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-gray-600 text-sm text-center py-12">No data yet</p>
                )}
              </div>

              {/* Confidence Distribution */}
              <div className="card lg:col-span-1">
                <h3 className="text-sm font-semibold text-white mb-4">Fix Confidence</h3>
                {confidenceData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={180}>
                    <BarChart data={confidenceData}>
                      <XAxis dataKey="bucket" tick={{ fontSize: 10, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#6b7280' }} axisLine={false} tickLine={false} width={24} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px', fontSize: 12 }}
                        labelStyle={{ color: '#9ca3af' }}
                      />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]} name="Analyses">
                        {confidenceData.map((_, i) => (
                          <Cell key={i} fill={CONFIDENCE_COLORS[i] || '#6366f1'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-gray-600 text-sm text-center py-12">No data yet</p>
                )}
              </div>
            </div>
          </div>
        );
      })()}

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

      {/* Repo Lookup */}
      <div className="card bg-gradient-to-r from-cyan-600/10 via-blue-600/10 to-cyan-600/5 border-cyan-500/30">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white mb-2">Repo Lookup</h2>
            <p className="text-gray-400">
              Enter a Jira ticket ID or filter ID to find the mapped GitHub repository using AI classification.
            </p>
          </div>
          <button
            onClick={() => navigate('/repo-lookup')}
            className="flex items-center gap-2 px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold rounded-xl transition-colors"
          >
            <GitBranch className="w-4 h-4" />
            Lookup Repo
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
