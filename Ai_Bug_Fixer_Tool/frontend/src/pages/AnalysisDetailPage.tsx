import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Download, Copy, FolderOpen, RefreshCw, Clock, FileCode, MessageSquarePlus, ChevronDown, ChevronUp, SendHorizonal } from 'lucide-react';
import { getAnalysisDetail, downloadReport, postJiraComment } from '../services/api';
import type { AnalysisResult } from '../types/index';
import RootCauseCard from '../components/BugAnalyzer/RootCauseCard';
import FixCard from '../components/BugAnalyzer/FixCard';
import AnalysisLog from '../components/BugAnalyzer/AnalysisLog';
import StatusBadge from '../components/common/StatusBadge';
import Spinner from '../components/common/Spinner';
import toast from 'react-hot-toast';

export default function AnalysisDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      try {
        const data = await getAnalysisDetail(id);
        setResult(data);
      } catch {
        setError('Analysis not found');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  const handleDownload = async () => {
    if (!result || !id) return;
    try {
      await downloadReport(id, result.bug_id);
      toast.success('Report downloaded');
    } catch {
      toast.error('Failed to download report');
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied to clipboard');
  };

  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackFiles, setFeedbackFiles] = useState('');
  const [feedbackOldVal, setFeedbackOldVal] = useState('');
  const [feedbackNewVal, setFeedbackNewVal] = useState('');
  const [jiraPosting, setJiraPosting] = useState(false);
  const [jiraPosted, setJiraPosted] = useState(false);

  const handlePostJiraComment = async () => {
    if (!result || !id) return;
    setJiraPosting(true);
    try {
      await postJiraComment(id);
      setJiraPosted(true);
      toast.success(`Comment posted to ${result.bug_id}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to post Jira comment');
    } finally {
      setJiraPosting(false);
    }
  };

  const handleReAnalyze = (feedback?: string, suspectedFiles?: string, oldVal?: string, newVal?: string) => {
    if (!result) return;
    navigate('/analyze', {
      state: {
        bugId: result.bug_id,
        sourcePath: result.source_path,
        sourceMode: result.source_mode,
        feedback,
        suspectedFiles,
        oldValue: oldVal,
        newValue: newVal,
      },
    });
  };

  const handleFeedbackSubmit = () => {
    if (!feedbackText.trim() && !feedbackFiles.trim() && !feedbackOldVal.trim()) {
      return;
    }
    handleReAnalyze(
      feedbackText.trim() || undefined,
      feedbackFiles.trim() || undefined,
      feedbackOldVal.trim() || undefined,
      feedbackNewVal.trim() || undefined,
    );
  };

  if (loading) return <div className="flex justify-center py-12"><Spinner size={32} /></div>;
  if (error || !result) return <div className="card text-red-400">{error || 'Not found'}</div>;

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button onClick={() => navigate('/history')} className="btn-secondary">
          <ArrowLeft className="w-4 h-4" />
          Back to History
        </button>
        <div className="flex items-center gap-2">
          <button onClick={handleDownload} className="btn-secondary" title="Download Report">
            <Download className="w-4 h-4" />
            Download Report
          </button>
          <button onClick={handleCopyLink} className="btn-secondary" title="Copy Link">
            <Copy className="w-4 h-4" />
            Copy Link
          </button>
          <button
            onClick={handlePostJiraComment}
            disabled={jiraPosting || jiraPosted || result.status !== 'completed'}
            className={`btn-secondary ${
              jiraPosted ? 'opacity-50 cursor-not-allowed' : ''
            }`}
            title="Post analysis as Jira comment"
          >
            <MessageSquarePlus className="w-4 h-4" />
            {jiraPosting ? 'Posting...' : jiraPosted ? 'Posted ✓' : `Post to ${result.bug_id}`}
          </button>
          <button onClick={() => handleReAnalyze()} className="btn-secondary" title="Re-analyze with same settings">
            <RefreshCw className="w-4 h-4" />
            Re-Analyze
          </button>
          <button onClick={() => setShowFeedback(v => !v)} className="btn-primary">
            <MessageSquarePlus className="w-4 h-4" />
            Fix was wrong — retry with feedback
          </button>
        </div>
      </div>

      {/* Bug Header */}
      <div className="card">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold text-white">{result.bug_id}</h1>
              <StatusBadge status={result.status} />
            </div>
            <p className="text-gray-400 mt-1">{result.bug_summary}</p>
          </div>
        </div>
        {/* Meta info */}
        <div className="flex items-center gap-6 mt-4 pt-4 border-t border-gray-800">
          {result.source_path && (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <FolderOpen className="w-4 h-4" />
              <span className="font-mono text-xs max-w-md truncate" title={result.source_path}>
                {result.source_path}
              </span>
            </div>
          )}
          {result.duration_seconds && (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Clock className="w-4 h-4" />
              <span>{result.duration_seconds.toFixed(1)}s</span>
            </div>
          )}
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <FileCode className="w-4 h-4" />
            <span>{result.files_analyzed} files analyzed</span>
          </div>
          <span className="text-xs text-gray-600">{new Date(result.timestamp).toLocaleString()}</span>
        </div>
      </div>

      {/* Bug Understanding */}
      {result.bug_understanding && (
        <div className="card">
          <h2 className="text-lg font-bold text-white mb-3">Bug Understanding</h2>
          <p className="text-gray-300 text-sm">{result.bug_understanding.summary}</p>
          <div className="flex items-center gap-3 mt-3">
            <span className="px-2 py-0.5 bg-blue-500/20 text-blue-400 text-xs rounded-full">
              {result.bug_understanding.category}
            </span>
            {result.bug_understanding.suspected_components.map((c) => (
              <span key={c} className="px-2 py-0.5 bg-gray-700 text-gray-300 text-xs rounded-full">
                {c}
              </span>
            ))}
          </div>
          {result.bug_understanding.investigation_plan && (
            <div className="mt-3 p-3 bg-gray-800/50 rounded-lg">
              <p className="text-xs text-gray-500 mb-1">Investigation Plan</p>
              <p className="text-sm text-gray-400 whitespace-pre-wrap">{result.bug_understanding.investigation_plan}</p>
            </div>
          )}
        </div>
      )}

      {/* Feedback panel — shown when user clicks "Fix was wrong" */}
      {showFeedback && (
        <div className="card border border-orange-500/40 bg-orange-500/5">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 bg-orange-600/20 rounded-lg flex items-center justify-center">
              <MessageSquarePlus className="w-4 h-4 text-orange-400" />
            </div>
            <div>
              <h3 className="font-semibold text-white">The fix was wrong — tell AI what it missed</h3>
              <p className="text-xs text-gray-500">This goes directly into the next analysis as high-priority context</p>
            </div>
            <button onClick={() => setShowFeedback(false)} className="ml-auto text-gray-600 hover:text-gray-400">
              <ChevronUp className="w-5 h-5" />
            </button>
          </div>
          <div className="space-y-4">
            <div>
              <label className="label">
                What was wrong with the fix?
                <span className="text-orange-400 ml-1 font-normal text-xs">most important</span>
              </label>
              <textarea
                className="input min-h-[80px]"
                rows={3}
                placeholder={`e.g. "The AI changed the wrong file. The actual timer is in rdkc_certmgr.c line 42, not certmgr_utils.c"
"The fix changed the logic but the issue is just a constant value"
"This is a config file change, not a source code change"`}
                value={feedbackText}
                onChange={e => setFeedbackText(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Correct file(s) to look in</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. rdkc_certmgr.c, timer_config.h"
                  value={feedbackFiles}
                  onChange={e => setFeedbackFiles(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label">Old value</label>
                  <input type="text" className="input" placeholder="e.g. 43200"
                    value={feedbackOldVal} onChange={e => setFeedbackOldVal(e.target.value)} />
                </div>
                <div>
                  <label className="label">New value</label>
                  <input type="text" className="input" placeholder="e.g. 3600"
                    value={feedbackNewVal} onChange={e => setFeedbackNewVal(e.target.value)} />
                </div>
              </div>
            </div>
            <button
              onClick={handleFeedbackSubmit}
              disabled={!feedbackText.trim() && !feedbackFiles.trim() && !feedbackOldVal.trim()}
              className="btn-primary w-full justify-center"
            >
              <SendHorizonal className="w-4 h-4" />
              Re-analyze with this feedback
            </button>
          </div>
        </div>
      )}

      {result.root_cause && <RootCauseCard rootCause={result.root_cause} />}

      {result.suggested_fixes.length > 0 && (
        <div>
          <h2 className="text-xl font-bold text-white mb-4">
            Suggested Fixes ({result.suggested_fixes.length})
          </h2>
          <div className="space-y-4">
            {result.suggested_fixes.map((fix, i) => (
              <FixCard key={fix.fix_id} fix={fix} index={i} />
            ))}
          </div>
        </div>
      )}

      <AnalysisLog logs={result.analysis_log} status={result.status} />
    </div>
  );
}
