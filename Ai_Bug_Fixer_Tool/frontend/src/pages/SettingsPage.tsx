import { useState, useEffect } from 'react';
import { Save, TestTube2, FileCode, Info, GitBranch, CheckCircle, XCircle } from 'lucide-react';
import { getSettings, updateSettings, testJiraConnection, testAIConnection, testGitHubRepo } from '../services/api';
import type { AppSettings } from '../types/index';
import Spinner from '../components/common/Spinner';
import toast from 'react-hot-toast';

const CONFIG_BASE = 'backend/config';

export default function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form state
  const [jiraUrl, setJiraUrl] = useState('');
  const [jiraEmail, setJiraEmail] = useState('');
  const [jiraToken, setJiraToken] = useState('');
  const [aiProvider, setAiProvider] = useState('openai');
  const [openaiKey, setOpenaiKey] = useState('');
  const [openaiModel, setOpenaiModel] = useState('gpt-4o');
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState('https://api.context.flow.cnap.comcast.net/modelgw/models/openai/v1');
  const [sourceMode, setSourceMode] = useState('local');
  const [gerritUrl, setGerritUrl] = useState('');
  const [gerritUsername, setGerritUsername] = useState('');
  const [gerritPassword, setGerritPassword] = useState('');
  const [githubToken, setGithubToken] = useState('');
  const [githubOrg, setGithubOrg] = useState('');

  // GitHub test state
  const [githubTestUrl, setGithubTestUrl] = useState('');
  const [githubTestBranch, setGithubTestBranch] = useState('main');
  const [githubTesting, setGithubTesting] = useState(false);
  const [githubTestResult, setGithubTestResult] = useState<{
    accessible: boolean; branches: string[]; branch_found: boolean; error?: string;
  } | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const s = await getSettings();
        setSettings(s);
        setJiraUrl(s.jira.jira_url);
        setJiraEmail(s.jira.jira_email);
        setJiraToken(s.jira.jira_api_token);
        setAiProvider(s.ai.ai_provider);
        setOpenaiKey(s.ai.openai_api_key ?? '');
        setOpenaiModel(s.ai.openai_model);
        setOpenaiBaseUrl(s.ai.openai_base_url ?? 'https://api.context.flow.cnap.comcast.net/modelgw/models/openai/v1');
        setSourceMode(s.source.default_source_mode);
        setGerritUrl(s.source.gerrit_url ?? '');
        setGerritUsername(s.source.gerrit_username ?? '');
        setGerritPassword(s.source.gerrit_password ?? '');
        setGithubToken(s.source.github_token ?? '');
        setGithubOrg(s.source.github_org ?? '');
      } catch {
        toast.error('Failed to load settings');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateSettings({
        jira: { jira_url: jiraUrl, jira_email: jiraEmail, jira_api_token: jiraToken },
        ai: {
          ai_provider: 'openai',
          openai_api_key: openaiKey,
          openai_model: openaiModel,
          openai_base_url: openaiBaseUrl,
        },
        source: {
          default_source_mode: sourceMode,
          gerrit_url: gerritUrl,
          gerrit_username: gerritUsername,
          gerrit_password: gerritPassword,
          github_token: githubToken,
          github_org: githubOrg,
        },
      });
      toast.success('Settings saved to config files — changes persist across restarts');
    } catch {
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleTestJira = async () => {
    const result = await testJiraConnection({
      jira_url: jiraUrl,
      jira_email: jiraEmail,
      jira_api_token: jiraToken,
    });
    if (result.success) {
      toast.success(`Connected as ${result.user}`);
    } else {
      toast.error(`Jira connection failed: ${result.error}`);
    }
  };

  const handleTestAI = async () => {
    const result = await testAIConnection();
    if (result.success) {
      toast.success('AI connection successful!');
    } else {
      toast.error(`AI connection failed: ${result.error}`);
    }
  };

  const handleTestGitHub = async () => {
    if (!githubTestUrl.trim()) { toast.error('Enter a GitHub repository URL to test'); return; }
    setGithubTesting(true);
    setGithubTestResult(null);
    try {
      const token = githubToken && githubToken !== '***' ? githubToken : undefined;
      const result = await testGitHubRepo(githubTestUrl.trim(), githubTestBranch.trim() || undefined, token);
      setGithubTestResult(result);
      if (result.accessible) {
        toast.success(`Repo accessible! Found ${result.branches.length} branch(es)`);
      } else {
        toast.error(result.error || 'Repository not accessible');
      }
    } catch (err: any) {
      const msg = err?.response?.data?.detail || 'GitHub test failed';
      setGithubTestResult({ accessible: false, branches: [], branch_found: false, error: msg });
      toast.error(msg);
    } finally {
      setGithubTesting(false);
    }
  };

  if (loading) return <div className="flex justify-center py-12"><Spinner size={32} /></div>;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-3xl font-bold text-white">Settings</h1>
        <p className="text-gray-400 mt-1">Configure Jira, AI provider, and source code connections</p>
      </div>

      {/* Config file info banner */}
      <div className="flex items-start gap-3 p-4 bg-blue-500/10 border border-blue-500/30 rounded-xl">
        <Info className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
        <div className="text-sm">
          <p className="text-blue-300 font-medium">Settings persist across restarts</p>
          <p className="text-gray-400 mt-1">
            Changes are saved to separate YAML config files in <code className="text-blue-300 bg-gray-800 px-1 rounded">{CONFIG_BASE}/</code>.
            You can also edit them directly:
          </p>
          <div className="mt-2 grid grid-cols-2 gap-1">
            {[['Jira', 'jira.yaml'], ['AI', 'ai.yaml'], ['Source', 'source.yaml'], ['App', 'app.yaml']].map(([label, file]) => (
              <div key={file} className="flex items-center gap-1.5 text-xs text-gray-500">
                <FileCode className="w-3 h-3 text-gray-600" />
                <span className="text-gray-500">{label}:</span>
                <code className="text-gray-400">{CONFIG_BASE}/{file}</code>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Jira */}
      <div className="card">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-lg font-bold text-white">Jira Configuration</h2>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-600 font-mono">{CONFIG_BASE}/jira.yaml</span>
            <button onClick={handleTestJira} className="btn-secondary text-sm">
              <TestTube2 className="w-4 h-4" />
              Test Connection
            </button>
          </div>
        </div>
        <p className="text-xs text-gray-500 mb-4">
          For Comcast self-hosted Jira: leave Email empty, use a Personal Access Token.
          PATs expire — regenerate at <span className="text-gray-400">Jira → Profile → Personal Access Tokens</span>
        </p>
        <div className="space-y-4">
          <div>
            <label className="label">Jira Server URL</label>
            <input className="input" placeholder="https://ccp.sys.comcast.net" value={jiraUrl} onChange={e => setJiraUrl(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Email <span className="text-gray-600">(leave empty for PAT auth)</span></label>
              <input className="input" placeholder="Empty = PAT auth (Data Center)" value={jiraEmail} onChange={e => setJiraEmail(e.target.value)} />
            </div>
            <div>
              <label className="label">Personal Access Token</label>
              <input className="input" type="password" placeholder="PAT or Cloud API token" value={jiraToken} onChange={e => setJiraToken(e.target.value)} />
            </div>
          </div>
        </div>
      </div>

      {/* AI */}
      <div className="card">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-lg font-bold text-white">AI Module Configuration</h2>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-600 font-mono">{CONFIG_BASE}/ai.yaml</span>
            <button onClick={handleTestAI} className="btn-secondary text-sm">
              <TestTube2 className="w-4 h-4" />
              Test Connection
            </button>
          </div>
        </div>
        <p className="text-xs text-gray-500 mb-4">
          Using the Comcast LLM Gateway — GPT-4o via the approved enterprise AI endpoint.
        </p>
        <div className="space-y-4">
          <div>
            <label className="label">Gateway URL</label>
            <input className="input" value={openaiBaseUrl} onChange={e => setOpenaiBaseUrl(e.target.value)} />
          </div>
          <div>
            <label className="label">Model</label>
            <input className="input" value={openaiModel} onChange={e => setOpenaiModel(e.target.value)} />
          </div>
          <div>
            <label className="label">API Key (JWT Token)</label>
            <input className="input" type="password" placeholder="JWT token from Comcast LLM Gateway" value={openaiKey} onChange={e => setOpenaiKey(e.target.value)} />
            <p className="text-xs text-gray-600 mt-1">JWT tokens expire after ~24 hours. Update here when expired.</p>
          </div>
        </div>
      </div>

      {/* Source */}
      <div className="card">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-lg font-bold text-white">Source Code Configuration</h2>
          <span className="text-xs text-gray-600 font-mono">{CONFIG_BASE}/source.yaml</span>
        </div>
        <p className="text-xs text-gray-500 mb-4">
          Set defaults for connecting to source code repositories.
        </p>
        <div className="space-y-4">
          <div>
            <label className="label">Default Source Mode</label>
            <select className="select" value={sourceMode} onChange={e => setSourceMode(e.target.value)}>
              <option value="local">Local Path (folder on your machine)</option>
              <option value="gerrit">Gerrit (clone from Gerrit server)</option>
              <option value="github">GitHub (clone from GitHub)</option>
            </select>
          </div>
          <div>
            <label className="label">Gerrit URL</label>
            <input className="input" placeholder="https://gerrit.example.com" value={gerritUrl} onChange={e => setGerritUrl(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Gerrit Username</label>
              <input className="input" value={gerritUsername} onChange={e => setGerritUsername(e.target.value)} />
            </div>
            <div>
              <label className="label">Gerrit HTTP Password</label>
              <input className="input" type="password" value={gerritPassword} onChange={e => setGerritPassword(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">GitHub Token <span className="text-gray-600">(optional for public repos)</span></label>
              <input className="input" type="password" placeholder="ghp_... (for private repos)" value={githubToken} onChange={e => setGithubToken(e.target.value)} />
              <p className="text-xs text-gray-600 mt-1">Personal Access Token with <code className="text-gray-500">repo</code> scope. Leave empty for public repos.</p>
            </div>
            <div>
              <label className="label">GitHub Org / User</label>
              <input className="input" placeholder="your-org" value={githubOrg} onChange={e => setGithubOrg(e.target.value)} />
            </div>
          </div>

          {/* GitHub Repo Test */}
          <div className="border border-gray-700 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-green-400" />
              <span className="text-sm font-medium text-white">Test GitHub Repository Access</span>
            </div>
            <p className="text-xs text-gray-500">
              Paste any GitHub URL below and click Test to confirm the repo is reachable before running analysis.
              Uses the token above if provided.
            </p>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="label">Repository URL</label>
                <input
                  className="input"
                  placeholder="https://github.com/org/repo"
                  value={githubTestUrl}
                  onChange={e => { setGithubTestUrl(e.target.value); setGithubTestResult(null); }}
                />
              </div>
              <div>
                <label className="label">Branch</label>
                <input
                  className="input"
                  placeholder="main"
                  value={githubTestBranch}
                  onChange={e => setGithubTestBranch(e.target.value)}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleTestGitHub}
              disabled={githubTesting}
              className="btn-secondary text-sm"
            >
              {githubTesting ? <Spinner size={14} /> : <TestTube2 className="w-4 h-4" />}
              {githubTesting ? 'Testing...' : 'Test Repo Access'}
            </button>

            {githubTestResult && (
              <div className={`rounded-lg p-3 text-sm space-y-2 ${githubTestResult.accessible ? 'bg-green-500/10 border border-green-500/30' : 'bg-red-500/10 border border-red-500/30'}`}>
                <div className="flex items-center gap-2">
                  {githubTestResult.accessible
                    ? <CheckCircle className="w-4 h-4 text-green-400" />
                    : <XCircle className="w-4 h-4 text-red-400" />}
                  <span className={githubTestResult.accessible ? 'text-green-300 font-medium' : 'text-red-300 font-medium'}>
                    {githubTestResult.accessible ? 'Repository is accessible' : 'Cannot access repository'}
                  </span>
                </div>
                {githubTestResult.accessible && (
                  <>
                    <div className="text-gray-400">
                      <span className="text-gray-500">Branches found:</span>{' '}
                      <span className="text-white">{githubTestResult.branches.length}</span>
                      {githubTestResult.branches.length > 0 && (
                        <span className="text-gray-500 ml-2">({githubTestResult.branches.slice(0, 5).join(', ')}{githubTestResult.branches.length > 5 ? '...' : ''})</span>
                      )}
                    </div>
                    {githubTestBranch && (
                      <div className={`text-xs ${githubTestResult.branch_found ? 'text-green-400' : 'text-yellow-400'}`}>
                        {githubTestResult.branch_found
                          ? `✓ Branch "${githubTestBranch}" exists`
                          : `⚠ Branch "${githubTestBranch}" not found — check the branch name`}
                      </div>
                    )}
                    <div className="text-xs text-gray-500 mt-1 border-t border-gray-700 pt-2">
                      Copy this URL to use in the <strong className="text-gray-400">Analyze Bug</strong> form → Source Code Location → GitHub.
                    </div>
                  </>
                )}
                {!githubTestResult.accessible && githubTestResult.error && (
                  <p className="text-red-400 text-xs">{githubTestResult.error}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Save */}
      <button onClick={handleSave} disabled={saving} className="btn-primary w-full justify-center">
        {saving ? <Spinner size={18} /> : <Save className="w-4 h-4" />}
        Save All Settings
      </button>
    </div>
  );
}
