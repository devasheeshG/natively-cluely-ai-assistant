import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { isChatAttachment } from './chatAttachmentMetadata';
export { isChatAttachment } from './chatAttachmentMetadata';

const OWNER = /^[a-f0-9]{64}$/;

export async function materializeChatPreviews(previews: readonly string[], directory: string): Promise<string[]> {
    const files: string[] = [];
    for (const preview of previews) {
        const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(preview);
        if (!match || match[2].length > 2_000_000) continue;
        const file = path.join(directory, `${randomUUID()}.${match[1] === 'jpeg' ? 'jpg' : match[1]}`);
        await fs.promises.writeFile(file, Buffer.from(match[2], 'base64'), { flag: 'wx', mode: 0o600 });
        files.push(file);
    }
    return files;
}

export const CHAT_IMAGE_SCHEME = 'natively-chat-image';
export const chatAttachmentOwner = (meetingId: string) => createHash('sha256').update(meetingId).digest('hex');
export function chatAttachmentUrl(meetingId: string, id: string): string {
    return `${CHAT_IMAGE_SCHEME}://${chatAttachmentOwner(meetingId)}/${id}`;
}

/** The first entries represent archived originals. Legacy previews remain readable. */
export function chatAttachmentImages(
    meetingId: string, entry: { attachmentIds?: string[]; images?: string[] },
): string[] {
    return [...(entry.attachmentIds ?? []).filter(isChatAttachment).map(id => chatAttachmentUrl(meetingId, id)), ...(entry.images ?? [])];
}

export class ChatAttachmentStore {
    readonly root: string;

    constructor(private readonly userData: string) {
        this.root = path.join(userData, 'chat-screenshots');
    }

    allocate(meetingId: string, partId: string, ext: string, prefix: string): string {
        const id = `${prefix}${partId}-${createHash('sha256').update(randomUUID()).digest('hex')}.${ext}`;
        if (!isChatAttachment(id)) throw new Error('Invalid chat image filename');
        return path.join(this.ensureFolder(meetingId), id);
    }

    archive(meetingId: string, partId: string, source: string): string {
        const canonical = fs.realpathSync.native(source);
        const existingId = path.basename(canonical);
        if (this.resolve(chatAttachmentOwner(meetingId), existingId) === canonical) return existingId;
        const relative = path.relative(fs.realpathSync.native(this.userData), canonical);
        const ext = path.extname(canonical).toLowerCase();
        const id = `${partId}-${createHash('sha256').update(canonical).digest('hex')}${ext}`;
        if (!isChatAttachment(id) || !relative || relative === '..' || relative.startsWith(`..${path.sep}`)
            || path.isAbsolute(relative) || !fs.statSync(canonical).isFile()) {
            throw new Error('Screenshot is outside application storage or is not an image');
        }
        const target = path.join(this.ensureFolder(meetingId), id);
        // Same-volume hard links keep the original bytes without a second copy.
        // The queue can unlink its own name once the meeting stops.
        try {
            fs.linkSync(canonical, target);
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
                try { fs.copyFileSync(canonical, target, fs.constants.COPYFILE_EXCL); }
                catch (copyError) { if ((copyError as NodeJS.ErrnoException).code !== 'EEXIST') throw copyError; }
            }
        }
        return id;
    }

    private ensureFolder(meetingId: string): string {
        const root = path.join(fs.realpathSync.native(this.userData), 'chat-screenshots');
        const folder = path.join(root, chatAttachmentOwner(meetingId));
        fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
        if (path.relative(folder, fs.realpathSync.native(folder)) !== '') {
            throw new Error('Chat screenshot storage resolves outside its directory');
        }
        return folder;
    }

    resolve(owner: string, id: string): string | null {
        if (!OWNER.test(owner) || !isChatAttachment(id)) return null;
        try {
            const canonicalRoot = fs.realpathSync.native(this.root);
            const requested = path.join(canonicalRoot, owner, id);
            if (!fs.lstatSync(requested).isFile()) return null;
            const actual = fs.realpathSync.native(requested);
            return path.relative(requested, actual) === '' ? actual : null;
        } catch {
            return null;
        }
    }

    resolveMeetingFiles(meetingId: string, entries: readonly { attachmentIds?: string[] }[]): string[] {
        const owner = chatAttachmentOwner(meetingId);
        const ids = new Set(entries.flatMap(entry => entry.attachmentIds ?? []));
        return [...ids].map(id => this.resolve(owner, id)).filter((file): file is string => file !== null);
    }

    delete(meetingId: string): void {
        fs.rmSync(path.join(this.root, chatAttachmentOwner(meetingId)), { recursive: true, force: true });
    }

    discardPart(meetingId: string, partId: string): void {
        const directory = path.join(this.root, chatAttachmentOwner(meetingId));
        if (!fs.existsSync(directory)) return;
        for (const id of fs.readdirSync(directory)) {
            if (isChatAttachment(id) && id.replace(/^(?:phone-|selective-|formulas-)/, '').startsWith(`${partId}-`)) {
                fs.rmSync(path.join(directory, id), { force: true });
            }
        }
        if (fs.readdirSync(directory).length === 0) fs.rmdirSync(directory);
    }

    sweepOrphans(meetingIds: readonly string[]): void {
        if (!fs.existsSync(this.root)) return;
        const keep = new Set(meetingIds.map(chatAttachmentOwner));
        for (const owner of fs.readdirSync(this.root)) {
            if (OWNER.test(owner) && !keep.has(owner)) fs.rmSync(path.join(this.root, owner), { recursive: true, force: true });
        }
    }
}
