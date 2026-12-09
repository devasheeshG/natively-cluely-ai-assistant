const ATTACHMENT = /^(?:phone-|selective-|formulas-)?[a-f0-9]{32}-[a-f0-9]{64}\.(png|jpg|jpeg|webp|gif)$/;

export const isChatAttachment = (value: unknown): value is string => typeof value === 'string' && ATTACHMENT.test(value);

/** Capture-only rows are visible when the image never made it into a completed turn. */
export function usageWithUnsentAttachments<T extends { type?: string; attachmentIds?: string[] }>(entries: T[]): T[] {
    const attached = new Set(entries.filter(entry => entry?.type !== 'screenshot').flatMap(entry => entry?.attachmentIds ?? []));
    return entries.filter(entry => entry?.type !== 'screenshot' || entry.attachmentIds?.some(id => !attached.has(id)));
}
