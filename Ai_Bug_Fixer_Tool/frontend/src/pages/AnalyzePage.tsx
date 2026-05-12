import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import BugForm from '../components/BugAnalyzer/BugForm';
import BugInfo from '../components/BugAnalyzer/BugInfo';
import BugInsights from '../components/BugAnalyzer/BugInsights';
import RootCauseCard from '../components/BugAnalyzer/RootCauseCard';
import FixCard from '../components/BugAnalyzer/FixCard';
import AnalysisLog from '../components/BugAnalyzer/AnalysisLog';
import { runAnalysis, fetchBug, postJiraComment } from '../services/api';
import { useAsync } from '../hooks/useAsync';
import type { AnalysisRequest, AnalysisResult, BugDetails } from '../types/index';
import { Clock, FileCode, Wrench, Brain, MessageSquarePlus } from 'lucide-react';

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
  const analysisAsync = useAsync<AnalysisResult>();
  const [bugDetails, setBugDetails] = useState<BugDetails | null>(null);
  const [jiraPosting, setJiraPosting] = useState(false);
  const [jiraPosted, setJiraPosted] = useState(false);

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
      // First fetch bug details for display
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

  const result = analysisAsync.data;

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-white">Analyze Bug</h1>
        <p className="text-gray-400 mt-1">Enter a bug ID, provide logs & context for AI-powered fix suggestions</p>
      </div>

      {/* Form */}
      <BugForm onSubmit={handleSubmit} loading={analysisAsync.loading} prefill={prefill ?? undefined} />

      {/* Error */}
      {analysisAsync.error && (
        <div className="card border-red-500/30 bg-red-500/5">
          <p className="text-red-400">{analysisAsync.error}</p>
        </div>
      )}

      {/* Bug Details */}
      {bugDetails && <BugInfo bug={bugDetails} />}

      {/* Analysis Results */}
      {result && (
        <div className="space-y-6">
          {/* Summary Stats */}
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

          {/* Log Analysis & Bug Understanding */}
          <BugInsights understanding={result.bug_understanding} logAnalysis={result.log_analysis} />

          {/* Root Cause */}
          {result.root_cause && <RootCauseCard rootCause={result.root_cause} />}

          {/* Fixes */}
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

          {/* Post Jira Comment */}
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

          {/* Analysis Log */}
          <AnalysisLog logs={result.analysis_log} status={result.status} />
        </div>
      )}
    </div>
  );
}
