/**
 * Ad conversion events for the OpenAI Ads pixel (components/OpenAIPixelGate).
 *
 * A new registration is detected where /api/auth/sync-user answers
 * isNewRegistration: true, i.e. on /signup (password signups) and on
 * /auth/finish (Google, magic-link and email-confirmation signups). The pixel
 * is deliberately not loaded on /auth/* pages, so the conversion is parked in
 * sessionStorage and sent by the pixel gate on the next page that has the
 * pixel (normally /welcome). Same tab, so the flag survives the client-side
 * navigation, and it is cleared once sent, so one signup counts once.
 *
 * Outside production the pixel never loads, so the flag just sits unused in
 * that tab's sessionStorage.
 */

const PENDING_REGISTRATION_KEY = "oaiq_pending_registration";

type Oaiq = (command: string, ...args: unknown[]) => void;

function getOaiq(): Oaiq | null {
  if (typeof window === "undefined") return null;
  const oaiq = (window as unknown as { oaiq?: unknown }).oaiq;
  return typeof oaiq === "function" ? (oaiq as Oaiq) : null;
}

/** Call once, when the server confirms a first registration. */
export function queueRegistrationConversion(): void {
  try {
    sessionStorage.setItem(PENDING_REGISTRATION_KEY, "1");
  } catch {
    return; // storage blocked: skip rather than break signup
  }
  flushAdConversions();
}

/**
 * Sends a parked conversion if the pixel is ready. Returns true when nothing
 * is left to send, so the caller can stop retrying.
 */
export function flushAdConversions(): boolean {
  try {
    if (!sessionStorage.getItem(PENDING_REGISTRATION_KEY)) return true;
    const oaiq = getOaiq();
    if (!oaiq) return false;
    sessionStorage.removeItem(PENDING_REGISTRATION_KEY);
    // The SDK rejects this event without data.type "customer_action".
    oaiq("measure", "registration_completed", { type: "customer_action" });
    return true;
  } catch {
    return true;
  }
}
