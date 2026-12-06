export interface ResumedChatEntry {
  type: string;
  timestamp: number;
  question: string;
  answer: string;
  source?: string;
  synthetic?: boolean;
  hasImages?: boolean;
  images?: string[];
  screenContext?: string;
}

export function resumedChatMessages(entries: unknown, transcript?: unknown): Array<{
  id: string;
  role: 'user' | 'system' | 'interviewer';
  text: string;
  isQuickActionLabel?: boolean;
  hasScreenshot?: boolean;
  screenshotPreviews?: string[];
  isTranscript?: boolean;
}>;

export function resumedDirectHistory(entries: unknown): Array<{ role: 'user' | 'assistant'; content: string; imagePaths?: string[] }>;
