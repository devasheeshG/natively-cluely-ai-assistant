import { isSpokenSavedLine } from '../../intelligence/savedTranscriptOrigin';
import type { Meeting } from '../../db/DatabaseManager';
import { hasOnDeviceScreenText } from '../../context-intelligence/question/on-device-screen';
import { ChatAttachmentStore } from './chatAttachments';

export function savedMeetingQuestion(meeting: Meeting, query: string, userData: string) {
    const usage = (meeting.usage ?? []).filter(entry => !entry.synthetic);
    const privateIds = new Set(usage.filter(entry => hasOnDeviceScreenText(entry.screenContext))
        .flatMap(entry => entry.attachmentIds ?? []));
    const imagePaths = new ChatAttachmentStore(userData).resolveMeetingFiles(meeting.id, usage.map(entry => ({
        attachmentIds: entry.attachmentIds?.filter(id => !privateIds.has(id)),
    })));
    const { crossMeeting: _oldRecall, meetingMemory: _oldMemory, ...summary } =
        (meeting.detailedSummary ?? {}) as NonNullable<Meeting['detailedSummary']> & { crossMeeting?: unknown; meetingMemory?: unknown };
    const notes = meeting.detailedSummary ? summary : meeting.summary;
    const evidence = {
        title: meeting.title,
        preparation: meeting.preparation,
        transcript: (meeting.transcript ?? []).filter(isSpokenSavedLine).map(({ speaker, text }) => ({ speaker, text })),
        liveChat: usage.filter(entry => entry.question || entry.answer)
            .map(({ question, answer }) => ({ question, answer })),
        savedMeetingChat: (meeting.postCallChat ?? []).map(({ role, content }) => ({ role, content })),
    };
    // Keep reference text within the transcript scope, even if it contains markup.
    const context = JSON.stringify(evidence, null, 2).replace(/</g, '\\u003c');
    return {
        userPrompt: `${query}\n\n<recent_transcript>\n${context}\n</recent_transcript>\n<post_call_summary>\n${JSON.stringify(notes ?? '').replace(/</g, '\\u003c')}\n</post_call_summary>`,
        imagePaths,
        previews: usage.filter(entry => !entry.attachmentIds?.length && !hasOnDeviceScreenText(entry.screenContext))
            .flatMap(entry => entry.images ?? []),
    };
}
