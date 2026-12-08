import React from 'react';
import { MAX_MEETING_PREPARATION_CHARS } from '../../lib/meetingPreparation';
import { useT } from '../../i18n';

interface Props {
    value: string;
    onChange: (value: string) => void;
    onSave?: () => void;
    dirty?: boolean;
    busy?: boolean;
    error?: boolean;
}

export default function MeetingPreparationEditor({ value, onChange, onSave, dirty, busy, error }: Props) {
    const t = useT();
    return (
        <details className="rounded-xl border border-border-subtle bg-bg-card mb-6">
            <summary className="cursor-pointer select-none px-4 py-3 text-[13px] font-medium text-text-primary">
                {t('Pre-call context')}
                {value.trim() && <span className="ml-2 text-xs font-normal text-text-tertiary">{t(dirty ? 'Unsaved' : 'Context added')}</span>}
            </summary>
            <div className="px-4 pb-4 space-y-2">
                <textarea
                    aria-label={t('Pre-call context')}
                    placeholder={t('Paste the agenda, background, or notes you want the AI to use during the call.')}
                    value={value}
                    onChange={event => onChange(event.target.value)}
                    maxLength={MAX_MEETING_PREPARATION_CHARS}
                    rows={7}
                    disabled={busy}
                    className="block w-full resize-y rounded-lg border border-border-subtle bg-bg-input p-3 text-sm leading-relaxed text-text-primary placeholder:text-text-tertiary"
                />
                {onSave && (
                    <div className="flex items-center justify-between gap-3">
                        <span role="status" className="text-xs text-text-secondary">
                            {error ? t('Could not save context. Try again.') : t('Used when you resume this session.')}
                        </span>
                        <button type="button" onClick={onSave} disabled={!dirty || busy}
                            className="rounded-lg border border-border-subtle px-3 py-1.5 text-xs font-semibold text-text-primary disabled:opacity-40">
                            {t(busy ? 'Saving…' : 'Save context')}
                        </button>
                    </div>
                )}
            </div>
        </details>
    );
}
