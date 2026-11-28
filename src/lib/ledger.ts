/**
 * The privacy ledger: one line per step, saying where it ran and how much text left the device.
 */

/** `recorded` is a saved answer of the on-device model, replayed for a sample letter. No model ran just now. */
export type Where = 'rules' | 'on_device' | 'in_cloud' | 'recorded';

export interface LedgerEntry {
  id: number;
  step: string;
  where: Where;
  /** Inference mode used, if a model was involved. */
  mode?: string;
  /** Characters that left the device in this step. 0 for local steps. */
  charsSent: number;
  /** Personal items hidden before this step. */
  itemsBlocked: number;
  ms: number;
}

export interface LedgerSummary {
  steps: number;
  local: number;
  cloud: number;
  /** Share of steps that ran on the device (rules or the on-device model), 0..1. */
  localShare: number;
  charsSent: number;
  itemsBlocked: number;
}

export function summarize(entries: readonly LedgerEntry[]): LedgerSummary {
  const steps = entries.length;
  const cloud = entries.filter((e) => e.where === 'in_cloud').length;
  const local = steps - cloud;
  return {
    steps,
    local,
    cloud,
    localShare: steps === 0 ? 0 : local / steps,
    charsSent: entries.reduce((sum, e) => sum + e.charsSent, 0),
    itemsBlocked: entries.reduce((max, e) => Math.max(max, e.itemsBlocked), 0),
  };
}
