import {
  AlertCircle, BookmarkCheck, Brain, Check, Copy, Download, FolderOpen, Gauge, History, Image as ImageIcon,
  ImageDown, Loader2, MessagesSquare, RefreshCw, Repeat2, Route, Save, ScrollText, ShieldAlert,
  SlidersHorizontal, Tags, Trash2, Wand2, Wifi, WifiOff, Workflow,
  // Reply, UserCheck — icons of the two commented-out switches below (conversationMemoryV2, profileTreeV2)
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../i18n';
import { Disclosure } from '../ui/AccordionSection';
import { ProviderPerformanceSettings } from './ProviderPerformanceSettings';
import { SkillsSettings } from './SkillsSettings';
import { LiquidGlassBadge } from '../../ui-components/LiquidGlassBadge';
import { LiquidGlassButton } from '../../ui-components/LiquidGlassButton';
import {
  Collapse, Presence, SETTINGS_BTN, SETTINGS_BTN_BASE, SETTINGS_BTN_NEUTRAL, SETTINGS_CARD, SETTINGS_FIELD_LABEL, SETTINGS_INPUT,
  SettingsDisclosureButton, SettingsMotionReady, SettingsNotice, SettingsRow, SettingsSectionHeading,
  SettingsSwitch, useMotionReadyAfter, useSettingsTones, useSettledFlag,
} from './SettingsRow';
import { copyText } from '../../lib/copyText';

// Label + one-line description + CATEGORY for each USER-FACING Intelligence OS flag.
// Keyed by flag key.
//
// THIS MAP IS AN ALLOWLIST, not a decoration (changed 2026-08-05). A registry flag with no
// entry here is NOT rendered at all. It previously fell back to the raw key + the 'dev'
// tier, which surfaced every internal rollout/shadow/kernel flag as an unexplained
// camelCase switch. Only add an entry when the flag (a) has a real production call site,
// and (b) is something a user can meaningfully decide.
//
// `group` is the Settings category the switch is listed under (2026-09-25 redesign — the
// pane used to be one heading per setting, with a "Smart features" master switch over the
// two meeting-notes flags and every other switch hidden in a "Customize" disclosure). Now
// every switch is visible under one of four categories, each rendered explicitly below:
//   • 'memory'   → what Natively remembers across chats and meetings (with Hindsight)
//   • 'notes'    → how meeting notes are written and live answers are checked
//   • 'provider' → handed to <ProviderPerformanceSettings> and listed above its read-out
//   • 'dev'      → user-meaningful diagnostics only, inside the Developer options
//                  disclosure. Shadow/observe-only experiments do NOT belong here — a
//                  switch whose best outcome is "no effect" is noise; leave those to their
//                  NATIVELY_* env vars.
// The Hindsight long-term-memory flags are NOT in this map — they live in the Hindsight
// row's own setup (privacy + external server), not the flag list.
//
// Rows render in THIS map's key order within a category, not the registry's.
//
// Descriptions corrected 2026-08-05 (settings-surface audit): each states what the toggle
// ADDS on top of what already ships unconditionally, rather than describing the whole
// subsystem. Since 2026-09-25 every Settings description line is at most 75 characters
// (spaces included), at the owner's request — say what the switch adds, in one short line.
type FlagGroup = 'memory' | 'notes' | 'provider' | 'dev';
const FLAG_META: Record<string, { label: string; desc: string; group: FlagGroup }> = {
  // ── Memory ───────────────────────────────────────────────────────────────────────────
  meetingMemoryV2: { label: 'Capture key points', desc: 'Saves each meeting’s decisions and open items for the next meeting.', group: 'memory' },
  globalSearchV2: { label: 'Search past meetings', desc: 'Search all your saved meetings by keyword and jump to the moment.', group: 'memory' },
  chatHistoryMultiTurn: { label: 'Chat history', desc: 'Chat remembers earlier turns and screenshots. Off keeps the last one.', group: 'memory' },
  // conversationMemoryV2 ("Conversation follow-ups") and profileTreeV2 ("Extra
  // candidate-voice check", under Notes & answers) are COMMENTED OUT, not deleted
  // (2026-09-25, owner's request): every read of both sits after Context Intelligence
  // V3's early return in the answer path, so on the default path neither switch did
  // anything. The registry entries and their reads on the V3-off fallback path are
  // untouched (changing them would change the answer engine); they stay settable via
  // NATIVELY_* env vars. To restore a switch, uncomment its line here, its FLAG_ICON
  // line, and its icon in the lucide-react import — ideally alongside a V3-path read.
  // conversationMemoryV2: { label: 'Conversation follow-ups', desc: 'Typed chat also understands follow-ups like “make that shorter”.', group: 'memory' },
  // ── Notes & answers ──────────────────────────────────────────────────────────────────
  // meetingSummaryV3 removed (2026-08-25): V3 notes are now the unconditional default with
  // no user-facing toggle — see electron/intelligence/intelligenceFlags.ts's
  // `settingIgnored` on that flag's spec. Do not re-add an entry here without also
  // removing `settingIgnored` from the registry (otherwise the toggle would render but
  // silently do nothing).
  meetingModeAutoDetect: { label: 'Auto-detect meeting type', desc: 'Detects the meeting type and picks the best notes template for it.', group: 'notes' },
  // followUpDraftV2 removed (2026-08-25): the LLM-written follow-up draft is now the
  // unconditional default with no user-facing toggle — see
  // electron/intelligence/intelligenceFlags.ts's `settingIgnored` on that flag's spec. Do
  // not re-add an entry here without also removing `settingIgnored` from the registry
  // (otherwise the toggle would render but silently do nothing).
  speakerLabelsV1: { label: 'Speaker labels', desc: 'Uses the names you give speakers in your notes and action items.', group: 'notes' },
  // profileTreeV2: { label: 'Extra candidate-voice check', desc: 'One more pass to catch answers that slip out of your first-person voice.', group: 'notes' }, // commented out — see conversationMemoryV2 above
  answerDiversityGuard: { label: 'Repetition guard', desc: 'Rewords a live answer’s opening when it repeats an earlier one.', group: 'notes' },
  // System-design diagram artifacts (2026-10-01). One switch for both halves — the
  // diagram contract in the answer prompt and the Mermaid renderer — so there is no
  // "renderer on, generator off" state. Call sites: electron/llm/diagramPromptSignals.ts
  // (every prompt path) and src/lib/diagram/diagramRuntime.ts (every surface that draws).
  systemDesignDiagrams: { label: 'Diagrams and charts', desc: 'Draws diagrams and charts in answers when they help. Off shows them as code.', group: 'notes' },
  // inMeetingSearchV2 / lectureIntelligenceV2 / diagramIntelligence removed (2026-09-25),
  // together with the "Try it" section that was their ONLY caller in the app: those three
  // flags gate nothing but the search-in-meeting / generate-lecture-notes /
  // generate-diagram IPCs, which no other surface invokes. With the section gone their
  // switches would do nothing — the "no effect" case this map's header rules out. The IPC
  // handlers and the registry entries are untouched; re-add these entries only alongside
  // a real surface that calls them.
  // ── Provider performance (2026-09-08) ────────────────────────────────────────────────
  // Only the three a user can meaningfully DECIDE appear here. The rest of the set
  // (providerPerformanceProfile, adaptiveStreamIdle, adaptiveTtft,
  // adaptiveConnectTimeout) are deliberately absent: they are bounded so that ON is
  // safer than or equal to today's behaviour, so a switch whose best outcome is
  // "no visible change" would be noise — exactly what this map's header rules out.
  adaptiveImageQuality: { label: 'Shrink screenshots when the provider is slow', desc: 'Sends smaller screenshots to slow providers. Coding stays sharp.', group: 'provider' },
  calibration: { label: 'Measure provider speed directly', desc: 'Lets “Run calibration” send small test requests. Uses your API key.', group: 'provider' },
  capabilityProbe: { label: 'Check image support directly', desc: 'Calibration sends one tiny image to check support. Uses your key.', group: 'provider' },
  // ── Developer options: the ONE diagnostic a user or support agent may legitimately flip ─
  // Everything else that used to live here (contextRouterV2 / liveTranscriptBrain /
  // promptAssemblerV2 / intelligenceOsEnabled / durableMemoryWindow) was removed
  // 2026-08-05: they are shadow-only, reserved, or no longer gate anything, so their best
  // case for a user was "no effect" and their worst case was a misleading promise. They
  // remain flippable via their NATIVELY_* env vars for internal testing.
  trace: { label: 'Diagnostics trace', desc: 'Logs how each answer was routed, without transcript text. For support.', group: 'dev' },
};

const FLAG_ICON: Record<string, LucideIcon> = {
  meetingModeAutoDetect: Wand2,
  speakerLabelsV1: Tags,
  calibration: Gauge,
  capabilityProbe: ImageIcon,
  adaptiveImageQuality: ImageDown,
  meetingMemoryV2: BookmarkCheck,
  chatHistoryMultiTurn: MessagesSquare,
  // conversationMemoryV2: Reply,   // switch commented out (see FLAG_META)
  // profileTreeV2: UserCheck,      // switch commented out (see FLAG_META)
  answerDiversityGuard: Repeat2,
  systemDesignDiagrams: Workflow,
  globalSearchV2: History,
  trace: Route,
};

interface FlagRow { key: string; enabled: boolean; setting: string; env: string; default: boolean }

// One feature row, in General's row shape. Shared by the core, advanced and
// developer groups.
const FlagRowView: React.FC<{ row: FlagRow; onToggle: (row: FlagRow) => void }> = ({ row, onToggle }) => {
  const t = useT();
  const meta = FLAG_META[row.key];
  const Icon = FLAG_ICON[row.key] ?? SlidersHorizontal;
  const label = t(meta?.label || row.key);
  return (
    <SettingsRow
      icon={<Icon size={20} />}
      title={label}
      description={meta?.desc ? t(meta.desc) : undefined}
      control={<SettingsSwitch checked={row.enabled} onChange={() => onToggle(row)} label={label} />}
    />
  );
};
const CopyBlock: React.FC<{ text: string; label?: string }> = ({ text, label }) => {
  const t = useT();
  const tones = useSettingsTones();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // Awaited: writeText REJECTS rather than throws when the write is refused, so the
  // old sync try/catch let the rejection escape unhandled and still said "Copied"
  // (caught 2026-09-25 in the Intelligence harness, where clipboard access is denied).
  const handleCopy = useCallback(async () => {
    try {
      await copyText(text);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard unavailable — the text is selectable anyway */ }
  }, [text]);
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <code
        className="flex-1 min-w-0 truncate rounded-lg border border-border-subtle bg-bg-input px-3 py-2 font-mono text-xs text-text-primary"
        title={text}
      >
        {label ? <span className="mr-1.5 text-text-secondary">{label}</span> : null}
        {text}
      </code>
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label={`${t('Copy')} ${text}`}
        className={`${SETTINGS_BTN_BASE} min-w-[92px] ${copied ? tones.ok : SETTINGS_BTN_NEUTRAL}`}
      >
        <Presence kind="icon" id={copied ? 'check' : 'copy'}>
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </Presence>
        <Presence kind="text" id={copied ? 'copied' : 'copy'}>
          {copied ? t('Copied') : t('Copy')}
        </Presence>
      </button>
    </div>
  );
};

// ── Context Intelligence debug logging (Developer options) ──────────────────
// Records AI routing/retrieval/evidence/answers to a local JSONL file for
// debugging. Level precedence is env var > this setting (owned by
// debug-config.ts in the main process); when the env var is set, the selector
// shows the effective value and disables itself.
type CtxDebugLevel = 'off' | 'standard' | 'verbose';
const CTX_LEVELS: readonly CtxDebugLevel[] = ['off', 'standard', 'verbose'];

const ContextDebugSection: React.FC = () => {
  const t = useT();
  const tones = useSettingsTones();
  const [cfg, setCfg] = useState<{
    level: CtxDebugLevel; levelSource: 'environment' | 'setting' | 'default';
    contentInclusion: boolean; storedLevel?: CtxDebugLevel;
    logDirectory?: string | null; currentFile?: string | null;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const busyShown = useSettledFlag(busy);
  // Clearing is confirmed inline, not with <ConfirmDialog>: that portals to <body>
  // at z-50, and Settings sits inside GenieModal at z-index 300, so the dialog
  // opened BEHIND Settings (verified live 2026-09-25: open, but elementFromPoint at
  // its centre hit Settings) while its overlay still took the input. Same fix as Companion.
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const refresh = useCallback(async () => {
    try { setCfg(await window.electronAPI.getContextDebugConfig() as never); } catch { /* panel is best-effort */ }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  // Optimistic: the pill starts moving on the click, not after the IPC round
  // trip; the refresh reconciles. Re-entry is guarded here rather than by
  // disabling the buttons, which would flash all three at 50% for one frame.
  const setLevel = useCallback(async (level: CtxDebugLevel) => {
    if (busy) return;
    setBusy(true);
    setCfg((prev) => (prev ? { ...prev, level } : prev));
    try { await window.electronAPI.setContextDebugLevel(level); await refresh(); }
    finally { setBusy(false); }
  }, [busy, refresh]);

  const clearLogs = useCallback(async () => {
    setBusy(true);
    try { await window.electronAPI.clearContextDebugLogs(); await refresh(); }
    finally { setBusy(false); setConfirmClear(false); }
  }, [refresh]);

  if (!cfg) return null;
  const envForced = cfg.levelSource === 'environment';
  const levelIndex = Math.max(0, CTX_LEVELS.indexOf(cfg.level));

  // A segmented control in the row's control slot, where General puts its pickers.
  // transitions.dev "tabs sliding": one pill under equal-width cells, moved by a
  // transform (250ms smooth-out, symmetric), while only the label colours cross-fade.
  const levelPicker = (
    <div
      role="group"
      aria-label={t('Context Debug Logging')}
      className={`relative grid grid-cols-3 rounded-lg border border-border-subtle bg-bg-input p-0.5 ${envForced ? 'opacity-50' : ''}`}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0.5 left-0.5 rounded-md border border-border-subtle bg-bg-component shadow-sm transition-transform duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ width: 'calc((100% - 4px) / 3)', transform: `translateX(${levelIndex * 100}%)` }}
      />
      {CTX_LEVELS.map((lvl) => (
        <button
          key={lvl}
          type="button"
          disabled={envForced}
          onClick={() => void setLevel(lvl)}
          aria-pressed={cfg.level === lvl}
          className={`relative z-10 rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors duration-150 ease-out ${
            cfg.level === lvl ? 'text-text-primary' : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          {t(lvl)}
        </button>
      ))}
    </div>
  );

  const logPath = cfg.currentFile ?? cfg.logDirectory ?? '';

  return (
    <SettingsRow
      icon={<ScrollText size={20} />}
      title={t('Context Debug Logging')}
      description={t('Local logs. Verbose adds document text.')}
      control={levelPicker}
    >
      {/* Both notices fold in and out like the log path below, rather than
          shoving the rows under them (Verbose turns the second one on). */}
      <Collapse open={!!envForced}>
        <SettingsNotice tone={tones.warn} icon={<ShieldAlert size={14} />}>
          {t('Set by NATIVELY_CONTEXT_DEBUG — the environment variable overrides this setting.')}
        </SettingsNotice>
      </Collapse>

      <Collapse open={!!cfg.contentInclusion}>
        <SettingsNotice tone={tones.warn} icon={<ShieldAlert size={14} />}>
          {t('Full local evidence logging is enabled (development build). Logs may contain sensitive personal data.')}
        </SettingsNotice>
      </Collapse>

      {/* The log path grows in when logging is switched on and folds away with Off. */}
      <Collapse open={cfg.level !== 'off' && !!logPath}>
        <div className="pb-3 -mt-1.5">
          <CopyBlock text={logPath} label={t('Log:')} />
        </div>
      </Collapse>

      {/* The action buttons and the confirm step are one slot that changes identity. */}
      <div className="pb-3">
        <Presence kind="control" id={confirmClear ? 'confirm' : 'actions'} block>
          {confirmClear ? (
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label={t('Clear context debug logs?')}
              onKeyDown={(e) => {
                // Stop here so Settings' window-level Escape does not close the panel too.
                if (e.key === 'Escape' && !busy) {
                  e.stopPropagation();
                  setConfirmClear(false);
                }
              }}
            >
              <p className="w-full text-xs text-text-secondary">
                {t('Deletes every context-debug JSONL file on this device. This cannot be undone.')}
              </p>
              {/* autoFocus, not a ref + effect: the confirm mounts only after the
                  outgoing buttons' exit, so an effect keyed on the state would run
                  before this button exists. Cancel is the safe default. */}
              <button autoFocus type="button" className={SETTINGS_BTN} onClick={() => setConfirmClear(false)} disabled={busy}>
                {t('Cancel')}
              </button>
              <button
                type="button"
                className={`${SETTINGS_BTN_BASE} hover:bg-red-500/15 ${tones.danger}`}
                onClick={() => void clearLogs()}
                disabled={busy}
              >
                <Presence kind="icon" id={busyShown ? 'busy' : 'idle'}>
                  {busyShown ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                </Presence>
                {t('Clear logs')}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={SETTINGS_BTN}
                aria-label={t('Open Debug Log Folder')}
                onClick={() => { void window.electronAPI.openContextDebugFolder(); }}
              >
                <FolderOpen size={14} />
                {t('Open folder')}
              </button>
              <button
                type="button"
                className={SETTINGS_BTN}
                aria-label={t('Export Context Debug Session')}
                onClick={async () => {
                  const r = await window.electronAPI.exportContextDebugSession();
                  setNotice(r.ok ? t('Revealed current session log.') : (r.error ?? t('Export failed.')));
                  clearTimeout(noticeTimer.current);
                  noticeTimer.current = setTimeout(() => setNotice(null), 3000);
                }}
              >
                <Download size={14} />
                {t('Export session')}
              </button>
              <button
                type="button"
                className={SETTINGS_BTN}
                aria-label={t('Clear Context Debug Logs')}
                onClick={() => setConfirmClear(true)}
              >
                <Trash2 size={14} />
                {t('Clear logs')}
              </button>
              <span className="text-xs text-text-secondary" role="status">
                <Presence kind="text" id={notice}>{notice}</Presence>
              </span>
            </div>
          )}
        </Presence>
      </div>
    </SettingsRow>
  );
};

/** `autoAnswer`: Settings' Auto Answer rows (on-device model + transcript sharing),
 *  built by SettingsOverlay, which owns their state and consent dialog. Null when
 *  Auto Answer is absent or not open to this user. `autoAnswerFocus` bumps when
 *  the first Auto Answer turn-on opens this tab; the section is scrolled into view once and `onAutoAnswerFocused` resets the request. */
export const IntelligenceSettings: React.FC<{ autoAnswer?: React.ReactNode; autoAnswerFocus?: number; onAutoAnswerFocused?: () => void }> = ({ autoAnswer, autoAnswerFocus = 0, onAutoAnswerFocused }) => {
  const t = useT();
  const autoAnswerRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    // Waits for the section too: after "Share and turn on" the access state arrives a beat
    // after the tab opens. The request is consumed once, so later visits open at the top.
    if (!autoAnswerFocus || !autoAnswerRef.current) return;
    // After the tab's entrance has laid the page out.
    const id = setTimeout(() => {
      autoAnswerRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      onAutoAnswerFocused?.();
    }, 120);
    return () => clearTimeout(id);
  }, [autoAnswerFocus, autoAnswer != null]); // eslint-disable-line react-hooks/exhaustive-deps
  const tones = useSettingsTones();
  const [flags, setFlags] = useState<FlagRow[]>([]);
  const [showDev, setShowDev] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const motionReady = useMotionReadyAfter(loaded);
  const refresh = useCallback(async () => {
    try {
      const rows = await window.electronAPI.getIntelligenceFlags?.();
      if (Array.isArray(rows)) setFlags(rows);
    } catch { /* Settings remain usable if flags are unavailable. */ }
    finally { setLoaded(true); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const onToggleFlag = useCallback(async (row: FlagRow) => {
    // Optimistic flip; reconcile from the round-trip.
    setFlags((prev) => prev.map((r) => (r.key === row.key ? { ...r, enabled: !r.enabled } : r)));
    try {
      const res = await window.electronAPI.setIntelligenceFlag?.(row.key, !row.enabled);
      if (res && typeof res.enabled === 'boolean') {
        setFlags((prev) => prev.map((r) => (r.key === row.key ? { ...r, enabled: res.enabled! } : r)));
      }
    } catch { await refresh(); }
  }, [refresh]);

  // Bucket the flag rows by category, in FLAG_META's key order (not the registry's).
  // Hindsight flags are skipped — they're owned by the Hindsight row's setup.
  const byGroup = useMemo(() => {
    const groups: Record<FlagGroup, FlagRow[]> = { memory: [], notes: [], provider: [], dev: [] };
    const byKey = new Map(flags.map((r) => [r.key, r]));
    for (const [key, meta] of Object.entries(FLAG_META)) {
      // NOT RENDERED unless explicitly classified in FLAG_META (2026-08-05 audit). A
      // registry flag missing from the map used to fall back to `'dev'`, which dumped
      // every unclassified flag into "Developer options" as a bare camelCase key — 41 of
      // them, including load-bearing default-ON safety gates (docGroundedStrictIsolation,
      // contextOsEnabled, promptSystemV2). Iterating FLAG_META rather than the registry
      // payload keeps that true by construction; internal flags stay settable via their
      // NATIVELY_* env vars. A FLAG_META key the registry doesn't report is skipped.
      const row = byKey.get(key);
      if (row) groups[meta.group].push(row);
    }
    return groups;
  }, [flags]);

  const flagRows = (group: FlagGroup) =>
    byGroup[group].map((row) => <FlagRowView key={row.key} row={row} onToggle={onToggleFlag} />);

  return (
    // data-settings-stagger: the sections below settle in sequence on tab entrance
    // (rules in src/index.css). Safe here — every direct child is a plain <section>,
    // and the file's own motion (Presence / Collapse from SettingsRow, silent until
    // SettingsMotionReady) is interaction-only and lives deeper in the tree.
    //
    // Laid out as every other Settings tab is: each category is a section heading
    // over plain rows, with no card around them. Skills, Notes & answers, Memory,
    // Provider performance; only diagnostics sit behind a disclosure, at the foot,
    // as General's ADVANCED does.
    //
    // Built from General's parts, as Companion is: Audio's section heading, General's row
    // (40px tile, 14px bold title, 12px description, control), General's secondary
    // button and ADVANCED disclosure, Audio's card for anything that opens under a
    // row, and the Liquid Glass badge/button General and Billing use.
    //
    // 2026-10-31: the grouped white cards ("plaques", 2026-10-21) are gone. They
    // made this the one tab that looked different from all the others.
    <SettingsMotionReady.Provider value={motionReady}>
    <div className="space-y-6 animated fadeIn" data-settings-stagger>
      {/* ── The pane title, General's: 18px bold heading and one line under it. ── */}
      <section>
        <SettingsSectionHeading
          title={t('Intelligence')}
          subtitle={t('Skills and how Natively writes your notes and answers.')}
        />
      </section>

      {/* ── Skills: the instructions the chat follows; leads the page. ── */}
      <section>
        <SkillsSettings />
      </section>

      {/* ── Notes & answers, right under Skills and above Memory (owner's order,
          2026-10-31). "About you" moved to Profile Intelligence › Cue Cards on
          2026-11-01 (Pro, owner's call for conversion). ── */}
      <section>
        <SettingsSectionHeading
          title={t('Notes & answers')}
          subtitle={t('How meeting notes are written and live answers are checked.')}
        />
        {flagRows('notes')}
      </section>

      {/* ── Auto Answer: the on-device model and transcript sharing (moved from
          under General's Auto Answer switch, Evin 2026-11-15). The switch stays in General. ── */}
      {autoAnswer ? (
        <section ref={autoAnswerRef} className="scroll-mt-4">
          <SettingsSectionHeading
            title={t('Auto Answer')}
            subtitle={t('The on-device model and transcript sharing. Turn Auto Answer on or off in General.')}
          />
          {autoAnswer}
        </section>
      ) : null}

      {/* What Natively has learned about each provider's speed, and what it does
          with it. Lives here rather than in AI Providers because it is mostly a
          DIAGNOSTIC read-out; its three switches are listed above the read-out. */}
      <section>
        <ProviderPerformanceSettings settings={flagRows('provider')} />
      </section>

      {/* Developer options — diagnostics only, General's ADVANCED disclosure at the foot. */}
      {byGroup.dev.length ? (
        <section>
          <SettingsDisclosureButton
            open={showDev}
            onToggle={() => setShowDev((v) => !v)}
            label={t('Developer options')}
          />
          <Disclosure open={showDev}>
            <div className="mt-1">
              {flagRows('dev')}
              <ContextDebugSection />
            </div>
          </Disclosure>
        </section>
      ) : null}
    </div>
    </SettingsMotionReady.Provider>
  );
};

export default IntelligenceSettings;
