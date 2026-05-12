import { useState } from 'react';
import { Wrench, ChevronDown, ChevronUp, Copy, Check } from 'lucide-react';
import ConfidenceBadge from '../common/ConfidenceBadge';
import RiskBadge from '../common/RiskBadge';
import type { CodeFix } from '../../types';

interface FixCardProps {
  fix: CodeFix;
  index: number;
}

export default function FixCard({ fix, index }: FixCardProps) {
  const [expanded, setExpanded] = useState(index === 0);
  const [copiedOriginal, setCopiedOriginal] = useState(false);
  const [copiedFixed, setCopiedFixed] = useState(false);

  const copyToClipboard = (text: string, setCopied: (v: boolean) => void) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : '🥉';
  const borderColor = index === 0
    ? 'border-brand-500/40 hover:border-brand-500/60'
    : index === 1
    ? 'border-yellow-500/30 hover:border-yellow-500/50'
    : 'border-gray-600/30 hover:border-gray-500/50';

  return (
    <div className={`card animate-slide-in transition-all duration-200 ${borderColor}`}>
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between"
      >
        <div className="flex items-center gap-3">
          <span className="text-2xl">{medal}</span>
          <div className="w-8 h-8 bg-brand-600/20 rounded-lg flex items-center justify-center">
            <Wrench className="w-4 h-4 text-brand-400" />
          </div>
          <div className="text-left">
            <h4 className="font-semibold text-white">
              Fix #{fix.fix_id}: {fix.title}
            </h4>
            <p className="text-sm text-gray-400">{fix.description}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <ConfidenceBadge confidence={fix.confidence} />
          <RiskBadge level={fix.risk_level} />
          {expanded ? (
            <ChevronUp className="w-5 h-5 text-gray-500" />
          ) : (
            <ChevronDown className="w-5 h-5 text-gray-500" />
          )}
        </div>
      </button>

      {/* Expanded Content */}
      {expanded && (
        <div className="mt-6 space-y-4 border-t border-gray-800 pt-4">
          {/* File */}
          <div className="text-sm text-gray-400">
            File: <span className="text-brand-400 font-mono">{fix.file_path}</span>
          </div>

          {/* Explanation */}
          <div className="bg-gray-800/60 rounded-lg p-4">
            <h5 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Explanation</h5>
            <p className="text-sm text-gray-300 leading-relaxed">{fix.explanation}</p>
          </div>

          {/* Code Diff */}
          <div className="grid grid-cols-2 gap-4">
            {/* Original */}
            <div className="relative">
              <div className="flex items-center justify-between mb-2">
                <h5 className="text-xs font-semibold text-red-400 uppercase tracking-wider">Original (Buggy)</h5>
                <button
                  onClick={() => copyToClipboard(fix.original_code, setCopiedOriginal)}
                  className="text-gray-500 hover:text-gray-300 transition-colors"
                >
                  {copiedOriginal ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <pre className="bg-red-500/5 border border-red-500/20 rounded-lg p-4 text-sm text-gray-300 font-mono overflow-x-auto whitespace-pre-wrap">
                {fix.original_code}
              </pre>
            </div>

            {/* Fixed */}
            <div className="relative">
              <div className="flex items-center justify-between mb-2">
                <h5 className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Fixed Code</h5>
                <button
                  onClick={() => copyToClipboard(fix.fixed_code, setCopiedFixed)}
                  className="text-gray-500 hover:text-gray-300 transition-colors"
                >
                  {copiedFixed ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <pre className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-4 text-sm text-gray-300 font-mono overflow-x-auto whitespace-pre-wrap">
                {fix.fixed_code}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
