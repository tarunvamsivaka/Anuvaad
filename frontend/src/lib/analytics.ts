/**
 * Lightweight no-op analytics module (PostHog removed in V2 Reset).
 */

export function track(_event: string, _properties?: Record<string, unknown>) {
  // Intentionally no-op
}

export function identifyUser(_userId: string, _traits?: Record<string, unknown>) {
  // Intentionally no-op
}

export function resetIdentity() {
  // Intentionally no-op
}
