export interface BugDetails {
  bug_id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  assignee?: string;
  reporter?: string;
  steps_to_reproduce?: string;
  actual_result?: string;
  expected_result?: string;
  error_logs?: string;
  components: string[];
  labels: string[];
  created?: string;
  updated?: string;
  raw_data?: Record<string, unknown>;
}

export interface CodeFix {
  fix_id: number;
  title: string;
  description: string;
  confidence: number;
  file_path: string;
  original_code: string;
  fixed_code: string;
  explanation: string;
  risk_level: string;
  diff_preview?: string;
}

export interface RootCause {
  file_path: string;
  line_range?: string;
  description: string;
  evidence: string;
  related_files: string[];
}

export type AnalysisStatus = 'pending' | 'analyzing' | 'understanding' | 'awaiting_input' | 'fixing' | 'completed' | 'failed';

export interface LogErrorEntry {
  line_number: number;
  line: string;
  context: string;
}

export interface LogAnalysis {
  source: string;
  filename: string;
  total_lines: number;
  error_count: number;
  error_types: Record<string, number>;
  top_errors: LogErrorEntry[];
  file_references: Array<{ file: string; line: number; context: string }>;
}

export interface BugUnderstanding {
  summary: string;
  category: string;
  severity_assessment: string;
  suspected_components: string[];
  key_error_signatures: string[];
  questions_for_user: string[];
  investigation_plan: string;
}

export interface UserContext {
  recent_changes?: string;
  environment_info?: string;
  workaround_known?: string;
  additional_notes?: string;
  confirmed_components?: string[];
  // Precision fields
  suspected_files?: string;
  old_value?: string;
  new_value?: string;
  fix_approach?: string;
  related_tickets?: string;
  affected_platform?: string;
  reproduction_frequency?: string;
  tested_fix?: string;
  log_snippet?: string;        // raw log lines with timestamps pasted by user
  expected_log_line?: string;  // what the log should say when working correctly
  error_log_line?: string;     // the exact line showing the failure
  actual_log_line?: string;    // what the log currently shows
}

export interface AnalysisResult {
  analysis_id: string;
  bug_id: string;
  status: AnalysisStatus;
  bug_summary?: string;
  source_mode?: string;
  source_path?: string;
  log_analysis?: LogAnalysis;
  bug_understanding?: BugUnderstanding;
  root_cause?: RootCause;
  suggested_fixes: CodeFix[];
  analysis_log: string[];
  files_analyzed: number;
  timestamp: string;
  duration_seconds?: number;
  error_message?: string;
}

export interface AnalysisRequest {
  bug_id: string;
  source_mode: 'local' | 'gerrit' | 'github';
  source_path?: string;
  repo_url?: string;
  branch?: string;
  log_url?: string;
  log_path?: string;
  user_context?: UserContext;
}

export interface HistoryEntry {
  id: string;
  bug_id: string;
  bug_title?: string;
  status: string;
  source_mode?: string;
  source_path?: string;
  root_cause_summary?: string;
  fixes_count: number;
  best_fix_confidence?: number;
  files_analyzed: number;
  duration_seconds?: number;
  created_at: string;
}

export interface HistoryListResponse {
  total: number;
  items: HistoryEntry[];
}

export interface JiraBatchItem {
  issue_key: string;
  assigned_component?: string;
  github_repo?: string;
  github_url?: string;
  analysis?: AnalysisResult;
  analysis_error?: string;
}

export interface JiraBatchResult {
  filter_id: string;
  total_tickets: number;
  items: JiraBatchItem[];
}

export interface RepoLookupResult {
  issue_key: string;
  summary?: string;
  assigned_component?: string;
  github_repo?: string;
  github_url?: string;
  all_predictions: Array<{ component: string; reason: string; confidence: number }>;
  error?: string;
}

export interface FilterRepoLookupResult {
  filter_id: string;
  total_tickets: number;
  items: RepoLookupResult[];
}

export interface JiraConfig {
  jira_url: string;
  jira_email: string;
  jira_api_token: string;
}

export interface AIConfig {
  ai_provider: string;
  openai_api_key?: string;
  openai_model: string;
  openai_base_url?: string;
}

export interface SourceConfig {
  default_source_mode: string;
  gerrit_url?: string;
  gerrit_username?: string;
  gerrit_password?: string;
  github_token?: string;
  github_org?: string;
}

export interface AppSettings {
  jira: JiraConfig;
  ai: AIConfig;
  source: SourceConfig;
}

export interface SourceValidation {
  valid: boolean;
  error?: string;
  total_files?: number;
  source_files?: number;
  config_files?: number;
}

export interface HealthCheck {
  status: string;
  version: string;
  ai_provider: string;
  jira_configured: boolean;
}
