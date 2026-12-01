/**
 * L-08 / RF-35 · Auto-close an abandoned workout after 3 hours of inactivity.
 */

export const INACTIVITY_LIMIT_MS = 3 * 60 * 60 * 1000

export type AutoCloseDecision =
  | { kind: 'keepOpen' }
  | { kind: 'close'; endedAt: number }
  | { kind: 'delete' }

export function decideAutoClose(
  startedAt: number,
  completedAtTimestamps: number[],
  now: number,
): AutoCloseDecision {
  const lastActivity =
    completedAtTimestamps.length > 0
      ? Math.max(...completedAtTimestamps)
      : startedAt

  if (now - lastActivity <= INACTIVITY_LIMIT_MS) {
    return { kind: 'keepOpen' }
  }
  if (completedAtTimestamps.length === 0) {
    return { kind: 'delete' }
  }
  return { kind: 'close', endedAt: lastActivity }
}
