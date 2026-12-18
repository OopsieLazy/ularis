/**
 * Normalised errors thrown by backend adapters.
 *
 * Tauri rejects `invoke` with a plain `{ code, message }` object, while tests
 * and future HTTP adapters may reject with `Error` instances. Components
 * should always show `toUserMessage(error)` so users never see raw stack
 * traces or storage internals.
 */

const FALLBACK_MESSAGE = 'Something went wrong. Please try again.';

export class BackendError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'BackendError';
    this.code = code;
  }
}

/**
 * Turn any thrown value into a `BackendError` with a displayable message.
 * Recognises `BackendError`, Tauri's `{ code, message }`, plain `Error`, and
 * non-empty strings.
 */
export function toBackendError(error: unknown, fallback = FALLBACK_MESSAGE): BackendError {
  if (error instanceof BackendError) {
    return error;
  }

  if (error instanceof Error && error.message.trim()) {
    return new BackendError(normalizeCode((error as { code?: unknown }).code), error.message);
  }

  if (typeof error === 'object' && error !== null) {
    const record = error as Record<string, unknown>;
    if (typeof record.message === 'string' && record.message.trim()) {
      return new BackendError(normalizeCode(record.code), record.message);
    }
  }

  if (typeof error === 'string' && error.trim()) {
    return new BackendError('unknown', error);
  }

  return new BackendError('unknown', fallback);
}

/** Safe, human-readable message for an error banner. */
export function toUserMessage(error: unknown, fallback = FALLBACK_MESSAGE): string {
  const normalised = toBackendError(error, fallback);
  return normalised.message || fallback;
}

function normalizeCode(code: unknown): string {
  return typeof code === 'string' && code.length > 0 ? code : 'unknown';
}
