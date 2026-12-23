/** A recent scheduler run suppresses browser-assisted scans, never data refresh. */
export function needsScan(lastPollAt: string | null, now: number): boolean {
  const at = lastPollAt ? Date.parse(lastPollAt) : NaN;
  return !Number.isFinite(at) || now - at >= 20_000;
}

export function requireSuccessfulScan(result: { ok: boolean; error?: string }): void {
  if (!result.ok || result.error) throw new Error(result.error ?? "Scan did not complete");
}