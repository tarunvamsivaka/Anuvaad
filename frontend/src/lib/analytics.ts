/**
 * Lightweight no-op analytics module (PostHog removed in V2 Reset).
 */

/* eslint-disable @typescript-eslint/no-unused-vars */
export function track(_event: string, _properties?: Record<string, unknown>) {
  // Intentionally no-op
}

export function identifyUser(_userId: string, _traits?: Record<string, unknown>) {
  // Intentionally no-op
}
/* eslint-enable @typescript-eslint/no-unused-vars */

export function resetIdentity() {
  // Intentionally no-op
}
