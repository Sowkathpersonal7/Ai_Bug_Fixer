import axios from 'axios';
import type {
  BugDetails,
  AnalysisRequest,
  AnalysisResult,
  HistoryListResponse,
  AppSettings,
  SourceValidation,
  HealthCheck,
  JiraBatchResult,
  RepoLookupResult,
  FilterRepoLookupResult,
} from '../types';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 60000, // 60s default for fast calls
});

// --- Health ---
export const checkHealth = () =>
  api.get<HealthCheck>('/health').then(r => r.data);

// --- Bugs ---
export const fetchBug = (bugId: string) =>
  api.post<BugDetails>('/bugs/fetch', { bug_id: bugId }).then(r => r.data);

// --- Analysis --- (long-running: up to 15 min for GPT-4o inference)
export const runAnalysis = (request: AnalysisRequest) =>
  api.post<AnalysisResult>('/analysis/run', request, { timeout: 900000 }).then(r => r.data);

export const postJiraComment = (analysisId: string) =>
  api.post<{ success: boolean; bug_id: string }>(`/analysis/${analysisId}/post-jira-comment`).then(r => r.data);

// --- History ---
export const getHistory = (skip = 0, limit = 20, bugId?: string) =>
  api.get<HistoryListResponse>('/history/', { params: { skip, limit, bug_id: bugId } }).then(r => r.data);

export const getAnalysisDetail = (analysisId: string) =>
  api.get<AnalysisResult>(`/history/${analysisId}`).then(r => r.data);

export const deleteAnalysis = (analysisId: string) =>
  api.delete(`/history/${analysisId}`).then(r => r.data);

export const downloadReport = async (analysisId: string, bugId: string) => {
  const response = await api.get(`/history/${analysisId}/report`, { responseType: 'blob' });
  const blob = new Blob([response.data], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bug_analysis_${bugId}_${analysisId.slice(0, 8)}.txt`;
  a.click();
  URL.revokeObjectURL(url);
};

export const clearHistory = () =>
  api.delete('/history/').then(r => r.data);

export const getStats = () =>
  api.get('/history/stats/summary').then(r => r.data);

export const getChartData = () =>
  api.get<{
    analysis_trend: { date: string; count: number }[];
    status_distribution: { status: string; count: number }[];
    confidence_distribution: { bucket: string; count: number }[];
  }>('/history/stats/charts').then(r => r.data);

// --- Source ---
export const validateSource = (path: string) =>
  api.post<SourceValidation>('/source/validate', { path }).then(r => r.data);

export const testGitHubRepo = (repo_url: string, branch?: string, github_token?: string) =>
  api.post<{
    accessible: boolean;
    repo_url: string;
    branches: string[];
    branch_found: boolean;
    requested_branch?: string;
    error?: string;
  }>('/source/test-github', { repo_url, branch, github_token }).then(r => r.data);

// --- Settings ---
export const getSettings = () =>
  api.get<AppSettings>('/settings/').then(r => r.data);

export const updateSettings = (settings: Partial<AppSettings>) =>
  api.put('/settings/', settings).then(r => r.data);

// --- Jira Batch Analysis ---
export const runJiraBatchAnalysis = (filterId: string) =>
  api.post<JiraBatchResult>('/analysis/jira-batch', { filter_id: filterId }, { timeout: 1800000 }).then(r => r.data);

// --- Repo Lookup ---
export const lookupRepo = (bugId: string) =>
  api.post<RepoLookupResult>('/analysis/repo-lookup', { bug_id: bugId }, { timeout: 120000 }).then(r => r.data);

export const lookupRepoByFilter = (filterId: string) =>
  api.post<FilterRepoLookupResult>('/analysis/repo-lookup-filter', { filter_id: filterId }, { timeout: 600000 }).then(r => r.data);

export const testJiraConnection = (config?: { jira_url: string; jira_email: string; jira_api_token: string }) =>
  api.post('/settings/test-jira', config).then(r => r.data);

export const testAIConnection = () =>
  api.post('/settings/test-ai').then(r => r.data);
