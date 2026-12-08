/**
 * A resumed meeting's chat (2026-11-03, Evin): when Resume continues a saved
 * meeting, the overlay shows that meeting's earlier answers again, so the chat
 * carries on from where it stopped instead of starting empty.
 *
 * Main sends the entries with the start's `session-reset`
 * (electron/services/meeting/meetingResume.ts resumedChatFrom: all saved entries,
 * oldest first, with attached images). This turns them into overlay messages: what was
 * typed shows as the user's question; a button or hotkey answer (What to
 * answer, Recap, a custom button) shows its name as a label, as it did live.
 *
 * Pure; the same on macOS and Windows.
 */

/** Typed by the user (the chat box or the live search), not a button. */
function wasTyped(entry) {
  return (entry.type === 'chat' && (!entry.source || entry.source === 'manual_chat')) || entry.type === 'rag_live';
}

/**
 * Overlay messages for the earlier answers: a question (or label) and its
 * answer per entry. Ids start with "resumed-" so they never meet a live id.
 */
export function resumedChatMessages(entries, transcript = []) {
  const out = [];
  (Array.isArray(entries) ? entries : []).forEach((entry, i) => {
    if (!entry) return;
    const timestamp = Number(entry.timestamp) || 0;
    const question = typeof entry.question === 'string' ? entry.question.trim() : '';
    if (question || entry.images?.length) {
      out.push({
        id: `resumed-${i}-q`,
        role: 'user',
        text: question,
        timestamp,
        ...(wasTyped(entry) ? {} : { isQuickActionLabel: true }),
        ...(entry.hasImages ? { hasScreenshot: true } : {}),
        ...(Array.isArray(entry.images) && entry.images.length ? { screenshotPreviews: entry.images } : {}),
      });
    }
    if (typeof entry.answer === 'string' && entry.answer.trim()) out.push({ id: `resumed-${i}-a`, role: 'system', text: entry.answer, timestamp });
  });
  (Array.isArray(transcript) ? transcript : []).forEach((segment, index) => {
    if (!segment || typeof segment.text !== 'string' || !segment.text.trim()) return;
    if (segment.speaker !== 'interviewer' && segment.speaker !== 'user') return;
    if (segment.origin && segment.origin !== 'stt') return;
    const isMe = segment.speaker === 'user';
    out.push({
      id: `resumed-transcript-${index}`,
      role: isMe ? 'user' : 'interviewer',
      text: isMe ? `[Me] ${segment.text.trim()}` : segment.text.trim(),
      timestamp: Number(segment.timestamp) || 0,
      isTranscript: true,
    });
  });
  return out.sort((a, b) => a.timestamp - b.timestamp).map(({ timestamp: _timestamp, ...message }) => message);
}

/**
 * The typed turns as Direct Assist history (up to the main-process history
 * budget), so a typed follow-up after a resume can refer to older prompts too.
 */
export function resumedDirectHistory(entries) {
  if (!Array.isArray(entries)) return [];
  const turns = [];
  for (const entry of entries) {
    if (!entry || entry.synthetic || !wasTyped(entry)) continue;
    const question = typeof entry.question === 'string' ? entry.question.trim() : '';
    const answer = typeof entry.answer === 'string' ? entry.answer.trim() : '';
    if (!question || !answer) continue;
    turns.push(
      { role: 'user', content: question, ...(Array.isArray(entry.imagePaths) && entry.imagePaths.length ? { imagePaths: entry.imagePaths } : {}) },
      { role: 'assistant', content: answer },
    );
  }
  return turns.slice(-64);
}
