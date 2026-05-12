import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { History as HistoryIcon, Trash2, Bug, Eye, Download, FolderOpen } from 'lucide-react';
import { getHistory, deleteAnalysis, clearHistory, downloadReport } from '../services/api';
import type { HistoryEntry } from '../types/index';
import StatusBadge from '../components/common/StatusBadge';
import ConfidenceBadge from '../components/common/ConfidenceBadge';
import EmptyState from '../components/common/EmptyState';
import Spinner from '../components/common/Spinner';
import toast from 'react-hot-toast';

export default function HistoryPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<HistoryEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const pageSize = 15;

  const loadHistory = async () => {
    setLoading(true);
    try {
      const data = await getHistory(page * pageSize, pageSize);
      setItems(data.items);
      setTotal(data.total);
    } catch {
      toast.error('Failed to load history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadHistory(); }, [page]);

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('Delete this analysis?')) return;
    try {
      await deleteAnalysis(id);
      toast.success('Deleted');
      loadHistory();
    } catch {
      toast.error('Failed to delete');
    }
  };

  const handleDownload = async (id: string, bugId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await downloadReport(id, bugId);
      toast.success('Report downloaded');
    } catch {
      toast.error('Failed to download');
    }
  };

  const handleClearAll = async () => {
    if (!confirm('Clear ALL analysis history? This cannot be undone.')) return;
    try {
      await clearHistory();
      toast.success('History cleared');
      setItems([]);
      setTotal(0);
    } catch {
      toast.error('Failed to clear history');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Analysis History</h1>
          <p className="text-gray-400 mt-1">Review past bug analyses and their results</p>
        </div>
        {items.length > 0 && (
          <button onClick={handleClearAll} className="btn-danger">
            <Trash2 className="w-4 h-4" />
            Clear All
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner size={32} />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon className="w-8 h-8 text-gray-600" />}
          title="No Analysis History"
          description="Run your first bug analysis to see results here."
          action={
            <button onClick={() => navigate('/analyze')} className="btn-primary">
              Analyze a Bug
            </button>
          }
        />
      ) : (
        <>
          <div className="space-y-3">
            {items.map((entry) => (
              <div
                key={entry.id}
                onClick={() => navigate(`/history/${entry.id}`)}
                className="card-hover cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-gray-800 rounded-xl flex items-center justify-center">
                      <Bug className="w-6 h-6 text-gray-400" />
                    </div>
                    <div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-white text-lg">{entry.bug_id}</span>
                        <StatusBadge status={entry.status} />
                      </div>
                      <p className="text-sm text-gray-400 mt-0.5">{entry.bug_title ?? 'Untitled'}</p>
                      {entry.root_cause_summary && (
                        <p className="text-xs text-gray-500 mt-1 max-w-xl truncate">
                          Root cause: {entry.root_cause_summary}
                        </p>
                      )}
                      {entry.source_path && (
                        <div className="flex items-center gap-1 mt-1">
                          <FolderOpen className="w-3 h-3 text-gray-600" />
                          <p className="text-xs text-gray-600 font-mono max-w-md truncate" title={entry.source_path}>
                            {entry.source_path}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right text-sm">
                      <div className="flex items-center gap-2">
                        {entry.best_fix_confidence && (
                          <ConfidenceBadge confidence={entry.best_fix_confidence} />
                        )}
                        <span className="text-gray-500">{entry.fixes_count} fixes</span>
                      </div>
                      <p className="text-xs text-gray-600 mt-1">
                        {entry.files_analyzed} files • {entry.duration_seconds?.toFixed(1)}s
                      </p>
                      <p className="text-xs text-gray-600">
                        {new Date(entry.created_at).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={(e) => handleDownload(entry.id, entry.bug_id, e)}
                        className="p-2 hover:bg-gray-800 rounded-lg transition-colors"
                        title="Download Report"
                      >
                        <Download className="w-4 h-4 text-gray-500 hover:text-blue-400" />
                      </button>
                      <button
                        onClick={() => navigate(`/history/${entry.id}`)}
                        className="p-2 hover:bg-gray-800 rounded-lg transition-colors"
                        title="View Details"
                      >
                        <Eye className="w-4 h-4 text-gray-500 hover:text-white" />
                      </button>
                      <button
                        onClick={(e) => handleDelete(entry.id, e)}
                        className="p-2 hover:bg-red-500/10 rounded-lg transition-colors"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4 text-gray-500 hover:text-red-400" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {total > pageSize && (
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => setPage(p => Math.max(0, p - 1))}
                disabled={page === 0}
                className="btn-secondary"
              >
                Previous
              </button>
              <span className="text-sm text-gray-500">
                Page {page + 1} of {Math.ceil(total / pageSize)}
              </span>
              <button
                onClick={() => setPage(p => p + 1)}
                disabled={(page + 1) * pageSize >= total}
                className="btn-secondary"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
