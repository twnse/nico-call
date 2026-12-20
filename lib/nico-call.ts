/**
 * Shared constants/helpers for Nico's call page routes.
 *
 * Mirrors the BOLEY landing page's guardrail style (same pinned LiveKit
 * sandbox project, same safe-error shape) with two Nico differences:
 *  - the dispatched worker agent is "nico-agent" (Nico's own worker
 *    entrypoint in src/nico.py), never "boley-agent";
 *  - dispatch is FAIL-CLOSED while Nico's calls are paused
 *    (NICO_PAUSED != "0"), matching the worker-side pause gate.
 *
 * The BOLEY page's paid-session/Stripe layer is intentionally NOT
 * copied: Nico's payment step is Naydu's decision, still pending.
 * Nothing here can start a call while paused.
 */

export const SANDBOX_LIVEKIT_HOST = "boley-test-sandbox-pwvvxvlq.livekit.cloud";
export const NICO_AGENT_NAME = "nico-agent";
export const NICO_SANDBOX_DEPLOYMENT = "nico-sandbox";
export const NICO_ROOM_PREFIX = "nico-sandbox-";

export function nicoCallsPaused(): boolean {
  return process.env.NICO_PAUSED !== "0";
}

export function configuredSandboxHost(): string {
  try {
    return new URL(process.env.LIVEKIT_URL || "").hostname === SANDBOX_LIVEKIT_HOST
      ? SANDBOX_LIVEKIT_HOST
      : "";
  } catch {
    return "";
  }
}

export function safeErrorType(error: unknown): string {
  if (error instanceof Error) return error.name || "Error";
  return typeof error;
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
