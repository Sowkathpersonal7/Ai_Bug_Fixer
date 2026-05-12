import { FileSearch, Link } from 'lucide-react';
import type { RootCause as RootCauseType } from '../../types';

interface RootCauseCardProps {
  rootCause: RootCauseType;
}

export default function RootCauseCard({ rootCause }: RootCauseCardProps) {
  return (
    <div className="card animate-slide-in border-amber-500/30 bg-gradient-to-br from-amber-500/5 to-transparent">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 bg-amber-500/20 rounded-xl flex items-center justify-center">
          <FileSearch className="w-5 h-5 text-amber-400" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-white">Root Cause Identified</h3>
          <p className="text-sm text-gray-400">
            <span className="text-amber-400 font-mono">{rootCause.file_path}</span>
            {rootCause.line_range && (
              <span className="text-gray-500"> (lines {rootCause.line_range})</span>
            )}
          </p>
        </div>
      </div>

      <div className="bg-gray-800/60 rounded-lg p-4 mb-4">
        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Description</h4>
        <p className="text-sm text-gray-200 leading-relaxed">{rootCause.description}</p>
      </div>

      <div className="bg-gray-800/60 rounded-lg p-4 mb-4">
        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Evidence</h4>
        <p className="text-sm text-gray-300 leading-relaxed font-mono">{rootCause.evidence}</p>
      </div>

      {rootCause.related_files.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Related Files</h4>
          <div className="flex flex-wrap gap-2">
            {rootCause.related_files.map((file, i) => (
              <span key={i} className="inline-flex items-center gap-1 bg-gray-800 text-gray-400 text-xs px-2.5 py-1 rounded-md font-mono">
                <Link className="w-3 h-3" />
                {file}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
