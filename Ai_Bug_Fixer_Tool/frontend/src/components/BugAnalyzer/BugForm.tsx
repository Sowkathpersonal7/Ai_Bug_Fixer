import { useState } from 'react';
import { Search, FolderOpen, GitBranch, Globe, FileText, MessageSquare, ChevronDown, ChevronUp, Lightbulb, AlertTriangle, MessageSquarePlus, CheckCircle, XCircle, Activity } from 'lucide-react';
import Spinner from '../common/Spinner';
import type { AnalysisRequest } from '../../types';

interface BugFormProps {
  onSubmit: (request: AnalysisRequest) => void;
  loading: boolean;
  prefill?: {
    bugId?: string;
    sourcePath?: string;
    sourceMode?: string;
    feedback?: string;
    suspectedFiles?: string;
    oldValue?: string;
    newValue?: string;
  };
}

export default function BugForm({ onSubmit, loading, prefill }: BugFormProps) {
  const [bugId, setBugId] = useState(prefill?.bugId || '');
  const [sourceMode, setSourceMode] = useState<'local' | 'gerrit' | 'github'>((prefill?.sourceMode as any) || 'local');
  const [sourcePath, setSourcePath] = useState(prefill?.sourcePath || '');
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('main');
  const [logUrl, setLogUrl] = useState('');
  const [logPath, setLogPath] = useState('');
  const [showContext, setShowContext] = useState(!!(prefill?.feedback || prefill?.suspectedFiles || prefill?.oldValue));

  // Basic context
  const [recentChanges, setRecentChanges] = useState('');
  const [environmentInfo, setEnvironmentInfo] = useState('');
  const [affectedPlatform, setAffectedPlatform] = useState('');
  const [reproFrequency, setReproFrequency] = useState('');
  const [workaround, setWorkaround] = useState('');

  // Precision fields — pre-filled from feedback if coming from re-analyze
  const [suspectedFiles, setSuspectedFiles] = useState(prefill?.suspectedFiles || '');
  const [oldValue, setOldValue] = useState(prefill?.oldValue || '');
  const [newValue, setNewValue] = useState(prefill?.newValue || '');
  const [fixApproach, setFixApproach] = useState(prefill?.feedback || '');
  const [testedFix, setTestedFix] = useState('');
  const [relatedTickets, setRelatedTickets] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [logSnippet, setLogSnippet] = useState('');
  const [expectedLogLine, setExpectedLogLine] = useState('');
  const [errorLogLine, setErrorLogLine] = useState('');
  const [actualLogLine, setActualLogLine] = useState('');

  const hasAnyContext = recentChanges || environmentInfo || affectedPlatform || reproFrequency ||
    workaround || suspectedFiles || oldValue || newValue || fixApproach || testedFix ||
    relatedTickets || additionalNotes;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bugId.trim()) return;

    const request: AnalysisRequest = {
      bug_id: bugId.trim(),
      source_mode: sourceMode,
      source_path: sourceMode === 'local' ? sourcePath : undefined,
      repo_url: sourceMode !== 'local' ? repoUrl : undefined,
      branch,
      log_url: logUrl.trim() || undefined,
      log_path: logPath.trim() || undefined,
    };

    if (hasAnyContext || logSnippet) {
      request.user_context = {
        recent_changes: recentChanges || undefined,
        environment_info: environmentInfo || undefined,
        affected_platform: affectedPlatform || undefined,
        reproduction_frequency: reproFrequency || undefined,
        workaround_known: workaround || undefined,
        suspected_files: suspectedFiles || undefined,
        old_value: oldValue || undefined,
        new_value: newValue || undefined,
        fix_approach: fixApproach || undefined,
        tested_fix: testedFix || undefined,
        related_tickets: relatedTickets || undefined,
        additional_notes: additionalNotes || undefined,
        log_snippet: logSnippet || undefined,
        expected_log_line: expectedLogLine || undefined,
        error_log_line: errorLogLine || undefined,
        actual_log_line: actualLogLine || undefined,
      };
    }

    onSubmit(request);
  };

  const sourceModes = [
    { value: 'local' as const, label: 'Local Path', icon: FolderOpen, desc: 'Source code on your machine' },
    { value: 'gerrit' as const, label: 'Gerrit', icon: GitBranch, desc: 'Clone from Gerrit server' },
    { value: 'github' as const, label: 'GitHub', icon: Globe, desc: 'Clone from GitHub repo' },
  ];

  return (
    <form onSubmit={handleSubmit} className="space-y-6">

      {/* Feedback banner — shown when re-analyzing after a wrong fix */}
      {prefill?.feedback && (
        <div className="flex items-start gap-3 p-4 bg-orange-500/10 border border-orange-500/30 rounded-xl">
          <MessageSquarePlus className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="text-orange-300 font-medium">Re-analyzing with your feedback</p>
            <p className="text-gray-400 mt-1 italic">"{prefill.feedback}"</p>
            <p className="text-gray-500 text-xs mt-1">This has been pre-filled in the Precision Context section below. You can edit it before submitting.</p>
          </div>
        </div>
      )}

      {/* Bug ID Input */}
      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 bg-brand-600/20 rounded-lg flex items-center justify-center">
            <Search className="w-4 h-4 text-brand-400" />
          </div>
          <div>
            <h3 className="font-semibold text-white">Bug / Ticket ID</h3>
            <p className="text-xs text-gray-500">Enter the Jira issue key</p>
          </div>
        </div>
        <input
          type="text"
          className="input text-lg"
          placeholder="e.g. PROJ-1234"
          value={bugId}
          onChange={(e) => setBugId(e.target.value)}
          disabled={loading}
        />
      </div>

      {/* Source Mode Selection */}
      <div className="card">
        <h3 className="font-semibold text-white mb-4">Source Code Location</h3>
        <div className="grid grid-cols-3 gap-3 mb-4">
          {sourceModes.map(({ value, label, icon: Icon, desc }) => (
            <button
              key={value}
              type="button"
              onClick={() => setSourceMode(value)}
              disabled={loading}
              className={`p-4 rounded-xl border-2 transition-all duration-200 text-left ${
                sourceMode === value
                  ? 'border-brand-500 bg-brand-600/10'
                  : 'border-gray-700 bg-gray-800/50 hover:border-gray-600'
              }`}
            >
              <Icon className={`w-5 h-5 mb-2 ${sourceMode === value ? 'text-brand-400' : 'text-gray-500'}`} />
              <div className={`text-sm font-medium ${sourceMode === value ? 'text-brand-300' : 'text-gray-300'}`}>
                {label}
              </div>
              <div className="text-xs text-gray-500 mt-1">{desc}</div>
            </button>
          ))}
        </div>

        {sourceMode === 'local' && (
          <div>
            <label className="label">Local Directory Path</label>
            <input
              type="text"
              className="input"
              placeholder="/path/to/your/source/code"
              value={sourcePath}
              onChange={(e) => setSourcePath(e.target.value)}
              disabled={loading}
            />
            <p className="text-xs text-gray-600 mt-1">Absolute path to the directory containing your C/C++ source files</p>
          </div>
        )}

        {sourceMode === 'gerrit' && (
          <div className="space-y-3">
            <div>
              <label className="label">Gerrit Repository URL</label>
              <input type="text" className="input" placeholder="https://gerrit.example.com/project/repo"
                value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} disabled={loading} />
            </div>
            <div>
              <label className="label">Branch</label>
              <input type="text" className="input" placeholder="master"
                value={branch} onChange={(e) => setBranch(e.target.value)} disabled={loading} />
            </div>
          </div>
        )}

        {sourceMode === 'github' && (
          <div className="space-y-3">
            <div>
              <label className="label">GitHub Repository URL</label>
              <input type="text" className="input" placeholder="https://github.com/org/repo"
                value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} disabled={loading} />
            </div>
            <div>
              <label className="label">Branch</label>
              <input type="text" className="input" placeholder="main"
                value={branch} onChange={(e) => setBranch(e.target.value)} disabled={loading} />
            </div>
          </div>
        )}
      </div>

      {/* Log File Input */}
      <div className="card">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 bg-orange-600/20 rounded-lg flex items-center justify-center">
            <FileText className="w-4 h-4 text-orange-400" />
          </div>
          <div>
            <h3 className="font-semibold text-white">Log File <span className="text-xs text-gray-500 font-normal">(optional)</span></h3>
            <p className="text-xs text-gray-500">Crash/error logs help detect the exact failing line</p>
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <label className="label">Log File URL</label>
            <input type="text" className="input" placeholder="https://logs.example.com/build/123/console.log"
              value={logUrl} onChange={(e) => setLogUrl(e.target.value)} disabled={loading} />
          </div>
          <div className="text-center text-xs text-gray-600">— or —</div>
          <div>
            <label className="label">Local Log File Path</label>
            <input type="text" className="input" placeholder="/path/to/crash.log"
              value={logPath} onChange={(e) => setLogPath(e.target.value)} disabled={loading} />
          </div>

          {/* Log Snippet */}
          <div className="pt-3 border-t border-gray-700">
            <div className="flex items-center gap-2 mb-2">
              <FileText className="w-4 h-4 text-orange-400" />
              <label className="label mb-0">
                Paste Log Snippet
                <span className="text-gray-600 font-normal ml-1">— with timestamps</span>
              </label>
            </div>
            <textarea
              className="input font-mono text-xs min-h-[120px] resize-y"
              rows={6}
              disabled={loading}
              placeholder={`Paste the exact log lines that show the error, e.g.:\n[2026-05-12 10:23:41] ERROR hotspotfd: max_client limit exceeded (current=8, max=5)\n[2026-05-12 10:23:41] WARN  hotspotfd: client association rejected [reason=4]\n[2026-05-12 10:23:42] ERROR hotspotfd: gSecondaryMaxTime=43200 exceeds allowed threshold`}
              value={logSnippet}
              onChange={(e) => setLogSnippet(e.target.value)}
            />
            <p className="text-xs text-gray-600 mt-1">
              Timestamps help the AI trace the exact execution flow and pinpoint the root cause in code.
            </p>
            {logSnippet && (
              <div className="mt-2 flex items-center gap-2">
                <span className="text-xs bg-orange-500/20 text-orange-300 px-2 py-0.5 rounded-full">
                  {logSnippet.split('\n').filter(l => l.trim()).length} log line{logSnippet.split('\n').filter(l => l.trim()).length !== 1 ? 's' : ''} added
                </span>
                <button type="button" onClick={() => setLogSnippet('')}
                  className="text-xs text-gray-500 hover:text-red-400 transition-colors">
                  clear
                </button>
              </div>
            )}
          </div>

          {/* Log Line Fields */}
          <div className="pt-3 border-t border-gray-700 space-y-4">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Log Line Analysis <span className="text-gray-600 font-normal normal-case">— optional, helps AI trace execution flow in code</span></p>

            {/* Error Log Line */}
            <div>
              <div className="flex items-center gap-2 mb-1">
                <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                <label className="label mb-0 text-red-300">Error Log Line <span className="text-gray-600 font-normal">— the exact line showing the failure</span></label>
              </div>
              <textarea
                className="input font-mono text-xs min-h-[56px] resize-y border-red-500/30 focus:border-red-500/60"
                rows={2}
                disabled={loading}
                placeholder="e.g. [2026-05-12 10:23:41] ERROR hotspotfd: max_client limit exceeded (current=8, max=5)"
                value={errorLogLine}
                onChange={(e) => setErrorLogLine(e.target.value)}
              />
              <p className="text-xs text-gray-600 mt-1">AI will search the codebase for the function/path that produces this error message.</p>
            </div>

            {/* Actual Log Line */}
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Activity className="w-4 h-4 text-yellow-400 shrink-0" />
                <label className="label mb-0 text-yellow-300">Actual Log Line <span className="text-gray-600 font-normal">— what the log currently shows</span></label>
              </div>
              <textarea
                className="input font-mono text-xs min-h-[56px] resize-y border-yellow-500/30 focus:border-yellow-500/60"
                rows={2}
                disabled={loading}
                placeholder="e.g. [2026-05-12 10:23:42] INFO  hotspotfd: gSecondaryMaxTime=43200, clientCount=8"
                value={actualLogLine}
                onChange={(e) => setActualLogLine(e.target.value)}
              />
              <p className="text-xs text-gray-600 mt-1">The current behaviour observed in the log — AI will compare this against the expected behaviour.</p>
            </div>

            {/* Expected Log Line */}
            <div>
              <div className="flex items-center gap-2 mb-1">
                <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />
                <label className="label mb-0 text-green-300">Expected Log Line <span className="text-gray-600 font-normal">— what it should say when working correctly</span></label>
              </div>
              <textarea
                className="input font-mono text-xs min-h-[56px] resize-y border-green-500/30 focus:border-green-500/60"
                rows={2}
                disabled={loading}
                placeholder="e.g. [timestamp] INFO  hotspotfd: client limit enforced at max=5, rejected clientCount=6"
                value={expectedLogLine}
                onChange={(e) => setExpectedLogLine(e.target.value)}
              />
              <p className="text-xs text-gray-600 mt-1">AI will understand the gap between actual vs expected and suggest the fix to bridge it.</p>
            </div>

            {(errorLogLine || actualLogLine || expectedLogLine) && (
              <div className="flex flex-wrap gap-2 pt-1">
                {errorLogLine && <span className="text-xs bg-red-500/20 text-red-300 px-2 py-0.5 rounded-full">✓ Error line set</span>}
                {actualLogLine && <span className="text-xs bg-yellow-500/20 text-yellow-300 px-2 py-0.5 rounded-full">✓ Actual line set</span>}
                {expectedLogLine && <span className="text-xs bg-green-500/20 text-green-300 px-2 py-0.5 rounded-full">✓ Expected line set</span>}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Additional Context — collapsible */}
      <div className="card">
        <button
          type="button"
          onClick={() => setShowContext(!showContext)}
          className="w-full flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-purple-600/20 rounded-lg flex items-center justify-center">
              <MessageSquare className="w-4 h-4 text-purple-400" />
            </div>
            <div className="text-left">
              <h3 className="font-semibold text-white flex items-center gap-2">
                Precision Context
                {hasAnyContext && <span className="text-xs bg-brand-600/30 text-brand-300 px-2 py-0.5 rounded-full">filled</span>}
                <span className="text-xs text-gray-500 font-normal">(optional — improves fix accuracy)</span>
              </h3>
              <p className="text-xs text-gray-500">Tell the AI where to look and what you already know</p>
            </div>
          </div>
          {showContext ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
        </button>

        {showContext && (
          <div className="mt-5 pt-5 border-t border-gray-700 space-y-6">

            {/* Section: Point AI at the right place */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Lightbulb className="w-4 h-4 text-yellow-400" />
                <span className="text-sm font-semibold text-yellow-300">Narrow the search — point AI at the right place</span>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="label">
                    Suspected Files / Directories
                    <span className="text-gray-600 font-normal ml-1">— biggest impact on accuracy</span>
                  </label>
                  <input type="text" className="input" disabled={loading}
                    placeholder="e.g. certmgr.c, cert_timer.h, /src/security/, rdkc_certmgr"
                    value={suspectedFiles} onChange={(e) => setSuspectedFiles(e.target.value)} />
                  <p className="text-xs text-gray-600 mt-1">Partial names are fine. AI will prioritize these files.</p>
                </div>
                <div>
                  <label className="label">Your Hypothesis / Fix Idea</label>
                  <textarea className="input min-h-[60px]" rows={2} disabled={loading}
                    placeholder="e.g. I think the renewal interval is a #define in a header file, need to change from 43200 to 3600"
                    value={fixApproach} onChange={(e) => setFixApproach(e.target.value)} />
                  <p className="text-xs text-gray-600 mt-1">AI will verify your hypothesis against the actual code.</p>
                </div>
              </div>
            </div>

            {/* Section: Value change details */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="text-sm font-semibold text-blue-300">For value / constant change bugs</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Current / Old Value</label>
                  <input type="text" className="input" disabled={loading}
                    placeholder="e.g. 43200  or  12hrs  or  old_url"
                    value={oldValue} onChange={(e) => setOldValue(e.target.value)} />
                </div>
                <div>
                  <label className="label">Target / New Value</label>
                  <input type="text" className="input" disabled={loading}
                    placeholder="e.g. 3600  or  1hr  or  new_url"
                    value={newValue} onChange={(e) => setNewValue(e.target.value)} />
                </div>
              </div>
              <p className="text-xs text-gray-600 mt-1">AI will search for the exact old value in the code and change it to the new value.</p>
            </div>

            {/* Section: What didn't work */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle className="w-4 h-4 text-red-400" />
                <span className="text-sm font-semibold text-red-300">What already failed — so AI doesn't repeat it</span>
              </div>
              <div>
                <label className="label">Fix Already Tried (that did NOT work)</label>
                <input type="text" className="input" disabled={loading}
                  placeholder="e.g. Changed CERT_RENEW_INTERVAL to 3600 in certmgr.c but issue persists"
                  value={testedFix} onChange={(e) => setTestedFix(e.target.value)} />
              </div>
            </div>

            {/* Section: Environment & reproduction */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="text-sm font-semibold text-gray-300">Environment & reproduction details</span>
              </div>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Affected Platform / Device</label>
                    <input type="text" className="input" disabled={loading}
                      placeholder="e.g. XCam3, XiOne, all RDK-C devices"
                      value={affectedPlatform} onChange={(e) => setAffectedPlatform(e.target.value)} />
                  </div>
                  <div>
                    <label className="label">Reproduction Frequency</label>
                    <select className="select" value={reproFrequency}
                      onChange={(e) => setReproFrequency(e.target.value)} disabled={loading}>
                      <option value="">Select...</option>
                      <option value="always">Always (100%)</option>
                      <option value="intermittent">Intermittent</option>
                      <option value="only on cold boot">Only on cold boot</option>
                      <option value="only on specific conditions">Only in specific conditions</option>
                      <option value="rarely">Rarely / hard to repro</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="label">Environment / Firmware Info</label>
                  <input type="text" className="input" disabled={loading}
                    placeholder="e.g. RDK-C 4.0, firmware v2.1, ARM Cortex-A7, kernel 4.14"
                    value={environmentInfo} onChange={(e) => setEnvironmentInfo(e.target.value)} />
                </div>
              </div>
            </div>

            {/* Section: Historical context */}
            <div className="space-y-3">
              <div>
                <label className="label">Recent Code / Config Changes</label>
                <textarea className="input min-h-[50px]" rows={2} disabled={loading}
                  placeholder="What was changed recently that might have caused this?"
                  value={recentChanges} onChange={(e) => setRecentChanges(e.target.value)} />
              </div>
              <div>
                <label className="label">Related Tickets / Prior Fixes</label>
                <input type="text" className="input" disabled={loading}
                  placeholder="e.g. PROJ-999 was similar, fixed by changing X in file Y"
                  value={relatedTickets} onChange={(e) => setRelatedTickets(e.target.value)} />
              </div>
              <div>
                <label className="label">Known Workaround</label>
                <input type="text" className="input" disabled={loading}
                  placeholder="Any temporary fix or workaround being used?"
                  value={workaround} onChange={(e) => setWorkaround(e.target.value)} />
              </div>
              <div>
                <label className="label">Additional Notes</label>
                <textarea className="input min-h-[50px]" rows={2} disabled={loading}
                  placeholder="Anything else that might help (occurs only on reboot, related to a specific API, etc.)"
                  value={additionalNotes} onChange={(e) => setAdditionalNotes(e.target.value)} />
              </div>
            </div>

          </div>
        )}
      </div>

      {/* Submit */}
      <button
        type="submit"
        className="btn-primary w-full justify-center text-lg py-3"
        disabled={loading || !bugId.trim() || (sourceMode === 'local' && !sourcePath.trim()) || (sourceMode !== 'local' && !repoUrl.trim())}
      >
        {loading ? (
          <>
            <Spinner size={20} />
            Analyzing Bug...
          </>
        ) : (
          <>
            <Search className="w-5 h-5" />
            Analyze & Find Fixes
          </>
        )}
      </button>
    </form>
  );
}
