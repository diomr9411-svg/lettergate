import { useEffect, useMemo, useRef, useState } from 'react';
import { cloudConfigured, cloudDisabledByBuild } from '../lib/config';
import type { LedgerEntry } from '../lib/ledger';
import { maskLetter } from '../lib/mask';
import type { NanoAvailability } from '../lib/nano';
import { DEEP_TASKS, type DeepAnswer, type DeepTask } from '../lib/prompts';
import type { MaskedItem } from '../lib/redact';
import {
  deepHelp,
  onDeviceStatus,
  prepareOnDevice,
  readOnDevice,
  readWithCloud,
  RouterError,
  toRouterError,
} from '../lib/router';
import { buildView, type CardView } from '../lib/view';
import { loadSample } from './samples';

export type Phase = 'idle' | 'reading' | 'done' | 'error';

/** Where the next "Read" will run: on this device, or in the cloud on masked text (after the click). */
export type ReadMode = 'device' | 'cloud';

export interface CloudState {
  phase: 'idle' | 'working' | 'done' | 'error';
  task: DeepTask | null;
  answer: DeepAnswer | null;
  /** The masked items at the time of the request, so placeholders in the answer are put back correctly. */
  items: MaskedItem[];
  error: RouterError | null;
}

interface Found {
  persons: string[];
}

const IDLE_CLOUD: CloudState = { phase: 'idle', task: null, answer: null, items: [], error: null };
const NOTHING_FOUND: Found = { persons: [] };

/** The controller: reads state, decides what runs where. Views only render what they are given. */
export function useLetterGate() {
  const [raw, setRaw] = useState('');
  const [hidden, setHidden] = useState<string[]>([]);
  const [found, setFound] = useState<Found>(NOTHING_FOUND);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<RouterError | null>(null);
  const [view, setView] = useState<CardView | null>(null);
  const [cardWhere, setCardWhere] = useState<'on_device' | 'in_cloud'>('on_device');
  const [cardItems, setCardItems] = useState<MaskedItem[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [cloud, setCloud] = useState<CloudState>(IDLE_CLOUD);
  const [nano, setNano] = useState<NanoAvailability>('api-missing');
  const [progress, setProgress] = useState<number | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const runId = useRef(0);

  // Live masking: the preview always shows what would leave the device right now.
  const masked = useMemo(() => maskLetter(raw, { persons: found.persons, other: hidden }), [raw, found, hidden]);

  useEffect(() => {
    void onDeviceStatus().then(setNano);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  const readMode: ReadMode = nano === 'available' ? 'device' : 'cloud';

  const reset = () => {
    runId.current++;
    setPhase('idle');
    setError(null);
    setView(null);
    setFound(NOTHING_FOUND);
    setLedger([]);
    setCloud(IDLE_CLOUD);
  };

  const changeRaw = (value: string) => {
    setRaw(value);
    if (phase !== 'idle') reset();
  };

  const clear = () => {
    setRaw('');
    setHidden([]);
    reset();
  };

  const chooseSample = async (file: string) => {
    setSampleError(null);
    try {
      const text = await loadSample(file);
      setRaw(text);
      setHidden([]);
      reset();
    } catch (err) {
      setSampleError(err instanceof Error ? err.message : 'Could not load the sample letter.');
    }
  };

  const addHidden = (term: string) => {
    const value = term.trim();
    if (value.length < 3 || hidden.includes(value)) return;
    setHidden([...hidden, value]);
  };

  const removeHidden = (term: string) => setHidden(hidden.filter((t) => t !== term));

  const analyze = async () => {
    if (raw.trim() === '') return;
    const id = ++runId.current;
    setPhase('reading');
    setError(null);
    setView(null);
    setCloud(IDLE_CLOUD);

    const entries: LedgerEntry[] = [];
    try {
      if (readMode === 'device') {
        // Raw text, on this device only. The same call finds the person names the rules cannot know.
        const out = await readOnDevice(raw);
        if (id !== runId.current) return;
        const t0 = performance.now();
        const m = maskLetter(raw, { persons: out.value.persons, other: hidden });
        entries.push(
          { id: 1, step: 'Read the letter', where: out.where, mode: out.mode, charsSent: 0, itemsBlocked: 0, ms: out.ms },
          { id: 2, step: 'Hide personal data', where: 'rules', charsSent: 0, itemsBlocked: m.items.length, ms: performance.now() - t0 },
        );
        setFound({ persons: out.value.persons });
        setView(buildView(out.value.card, raw));
        setCardWhere(out.where);
        setCardItems(m.items);
      } else {
        // No on-device model: the cloud reads the MASKED text. The user has clicked for this.
        if (!cloudConfigured) throw new RouterError('no-on-device-model', 'The on-device model is not ready.');
        const t0 = performance.now();
        const m = maskLetter(raw, { other: hidden });
        entries.push({ id: 1, step: 'Hide personal data', where: 'rules', charsSent: 0, itemsBlocked: m.items.length, ms: performance.now() - t0 });
        const out = await readWithCloud(m.masked);
        if (id !== runId.current) return;
        // PREFER_IN_CLOUD tries the cloud first, so the masked text leaves the device even when the cloud then
        // refuses and the SDK falls back to the on-device model. Only when we are offline can nothing have left.
        const reachable = typeof navigator === 'undefined' || navigator.onLine !== false;
        entries.push({
          id: 2,
          step: 'Read the letter',
          where: out.where,
          mode: out.where === 'on_device' ? `${out.mode}, cloud not used, read on device` : out.mode,
          charsSent: reachable ? m.masked.length : 0,
          itemsBlocked: m.items.length,
          ms: out.ms,
        });
        setView(buildView(out.value, raw));
        setCardWhere(out.where);
        setCardItems(m.items);
      }
      setLedger(entries);
      setPhase('done');
    } catch (err) {
      if (id !== runId.current) return;
      setLedger(entries);
      setError(toRouterError(err));
      setPhase('error');
    }
  };

  const askCloud = async (task: DeepTask) => {
    if (raw.trim() === '') return;
    const m = maskLetter(raw, { persons: found.persons, other: hidden });
    setCloud({ phase: 'working', task, answer: null, items: m.items, error: null });
    try {
      const out = await deepHelp(m.masked, task);
      setCloud({ phase: 'done', task, answer: out.value, items: m.items, error: null });
      setLedger((prev) => [
        ...prev,
        {
          id: prev.length + 1,
          step: `Deeper help: ${DEEP_TASKS[task].label}`,
          where: 'in_cloud',
          mode: out.mode,
          charsSent: m.masked.length,
          itemsBlocked: m.items.length,
          ms: out.ms,
        },
      ]);
    } catch (err) {
      setCloud({ phase: 'error', task, answer: null, items: m.items, error: toRouterError(err) });
    }
  };

  const downloadModel = async () => {
    setProgress(0);
    try {
      await prepareOnDevice(setProgress);
    } catch {
      /* the status below tells the user what state the model is in */
    } finally {
      setProgress(null);
      setNano(await onDeviceStatus());
    }
  };

  const cloudReason = cloudDisabledByBuild
    ? 'Cloud help is turned off in this build. Everything here runs on your device.'
    : !cloudConfigured
      ? 'Cloud help is not set up in this build.'
      : !online
        ? 'You are offline.'
        : null;

  return {
    raw,
    hidden,
    masked,
    phase,
    error,
    view,
    cardWhere,
    cardItems,
    ledger,
    cloud,
    nano,
    readMode,
    progress,
    online,
    sampleError,
    cloudReason,
    changeRaw,
    clear,
    chooseSample,
    addHidden,
    removeHidden,
    analyze,
    askCloud,
    downloadModel,
  };
}

export type LetterGate = ReturnType<typeof useLetterGate>;
