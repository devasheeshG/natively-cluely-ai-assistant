import { isChatAttachment } from '../services/meeting/chatAttachmentMetadata';

/*
 * ai_interactions.metadata_json, read and written in one place.
 *
 * It used to hold only a bare JSON array (a usage entry's `items`, or a
 * follow-up-questions answer array). An entry with screenshot previews needs a
 * second field, so those rows store an object: { items?, images? }. Rows without
 * previews keep the bare-array form, so everything already saved reads as before.
 */

const isPreviewUrl = (value: unknown): value is string =>
    typeof value === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(value);

/** The metadata_json to store for a usage entry, or null for none. */
export function encodeUsageMetadata(usage: { type?: string; answer?: unknown; items?: unknown; images?: unknown; attachmentIds?: unknown; source?: unknown; synthetic?: unknown; screenContext?: unknown }): string | null {
    let items: unknown[] | undefined;
    if (Array.isArray(usage.items)) items = usage.items;
    else if (usage.type === 'followup_questions' && Array.isArray(usage.answer)) items = usage.answer;
    const images = Array.isArray(usage.images) ? usage.images.filter(isPreviewUrl) : [];
    const attachmentIds = Array.isArray(usage.attachmentIds) ? usage.attachmentIds.filter(isChatAttachment) : [];
    const source = typeof usage.source === 'string' ? usage.source : undefined;
    const synthetic = usage.synthetic === true ? true : undefined;
    const screenContext = typeof usage.screenContext === 'string' ? usage.screenContext : undefined;
    if (images.length || attachmentIds.length || source || synthetic || screenContext) {
        return JSON.stringify({ items, images: images.length ? images : undefined, attachmentIds: attachmentIds.length ? attachmentIds : undefined, source, synthetic, screenContext });
    }
    return items ? JSON.stringify(items) : null;
}

/** Reads either form back. Anything unexpected yields no items and no images. */
export function decodeUsageMetadata(json: string | null | undefined): { items?: string[]; images?: string[]; attachmentIds?: string[]; source?: string; synthetic?: boolean; screenContext?: string } {
    if (!json) return {};
    let parsed: unknown;
    try { parsed = JSON.parse(json); } catch { return {}; }
    if (Array.isArray(parsed)) return { items: parsed };
    if (!parsed || typeof parsed !== 'object') return {};
    const obj = parsed as { items?: unknown; images?: unknown; attachmentIds?: unknown; source?: unknown; synthetic?: unknown; screenContext?: unknown };
    const out: { items?: string[]; images?: string[]; attachmentIds?: string[]; source?: string; synthetic?: boolean; screenContext?: string } = {};
    if (Array.isArray(obj.attachmentIds)) {
        const ids = obj.attachmentIds.filter(isChatAttachment);
        if (ids.length) out.attachmentIds = ids;
    }
    if (typeof obj.source === 'string') out.source = obj.source;
    if (obj.synthetic === true) out.synthetic = true;
    if (typeof obj.screenContext === 'string') out.screenContext = obj.screenContext;
    if (Array.isArray(obj.items)) out.items = obj.items;
    if (Array.isArray(obj.images)) {
        const images = obj.images.filter(isPreviewUrl);
        if (images.length > 0) out.images = images;
    }
    return out;
}
