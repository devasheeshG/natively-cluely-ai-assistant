import React, { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n';
import { Check, Copy } from 'lucide-react';
import { copyText } from '../lib/copyText';
import { parseUnifiedDiff } from '../lib/unifiedDiff.mjs';

export const UnifiedDiffBlock: React.FC<{ code: string; className?: string }> = ({ code, className = '' }) => {
    const t = useT();
    const [copied, setCopied] = useState(false);
    const reset = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => () => clearTimeout(reset.current), []);
    const copy = async () => {
        try {
            await copyText(code.endsWith('\n') ? code : code + '\n');
            setCopied(true);
            clearTimeout(reset.current);
            reset.current = setTimeout(() => setCopied(false), 1400);
        } catch { /* selectable fallback */ }
    };
    return <div className={`my-2 overflow-hidden rounded-xl border border-white/10 bg-[#10151a] shadow-lg ${className}`} data-renderer="unified-diff">
        <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] px-3 py-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/45">DIFF</span>
            <button type="button" onClick={() => void copy()} className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-white/60 hover:bg-white/10 hover:text-white" aria-label={t('Copy diff')}>
                {copied ? <Check size={12} /> : <Copy size={12} />}{copied ? t('Copied') : t('Copy')}
            </button>
        </div>
        <pre className="overflow-x-auto py-2 font-mono text-[12px] leading-[1.5]"><code>
            {parseUnifiedDiff(code).map((line, index) => <span key={index} className={`inline-block min-w-full px-3 ${line.kind === 'add' ? 'bg-emerald-400/15 text-emerald-200' : line.kind === 'remove' ? 'bg-red-400/15 text-red-200' : line.kind === 'hunk' ? 'bg-sky-400/10 text-sky-200' : 'text-white/75'}`}>{line.text || ' '}</span>).flatMap((line, index) => index ? ['\n', line] : [line])}
        </code></pre>
    </div>;
};
