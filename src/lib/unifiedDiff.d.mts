export type DiffLine = { kind: 'add' | 'remove' | 'context' | 'header' | 'hunk'; text: string };
export function isUnifiedDiff(language: string | undefined, text: string): boolean;
export function parseUnifiedDiff(text: string): DiffLine[];
export function diffLinesHtml(text: string, highlight?: (code: string, language: string) => string): string;
export function diffFileLanguage(header: string): string | undefined;

export function pastedDiff(text: string): string | null;
