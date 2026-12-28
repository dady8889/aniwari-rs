/**
 * Automatic retries of API requests.
 *
 * Only errors that are expected to go away on their own are retried: rate
 * limiting (HTTP 429) and timeouts. Works with the errors of both HTTP clients
 * in use, ky and axios.
 */

const RATE_LIMIT_RETRIES = 3;
const TIMEOUT_RETRIES = 1;
const BASE_DELAY_MS = 1000;

/**
 * The APIs count requests per minute, so waiting longer than that is not worth
 * it; the error is shown instead.
 */
export const MAX_RETRY_WAIT_MS = 60 * 1000;

interface HttpError {
  name?: string;
  code?: string;
  response?: {
    status?: number;
    headers?: Headers | Record<string, unknown>;
  };
}

const isRateLimited = (error: unknown) =>
  (error as HttpError | undefined)?.response?.status === 429;

const isTimeout = (error: unknown) => {
  const { name, code } = (error ?? {}) as HttpError;
  return name === "TimeoutError" || code === "ETIMEDOUT";
};

/** Reads the Retry-After header, which holds either seconds or a date. */
const getRetryAfterMs = (error: unknown): number => {
  const headers = (error as HttpError).response?.headers;
  const value =
    headers instanceof Headers
      ? headers.get("retry-after")
      : headers?.["retry-after"];
  if (typeof value !== "string" || !value.trim()) {
    return 0;
  }

  const seconds = Number(value);
  const ms = isNaN(seconds) ? Date.parse(value) - Date.now() : seconds * 1000;
  return isNaN(ms) ? 0 : Math.max(0, ms);
};

const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs a request and repeats it when it was rate limited or timed out. Waits
 * for as long as the server asks for, with an increasing delay as the minimum.
 */
export const withRetry = async <T>(
  request: () => Promise<T>,
  sleep: (ms: number) => Promise<void> = delay,
): Promise<T> => {
  let waitedMs = 0;
  for (let attempt = 0; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      const rateLimited = isRateLimited(error);
      const maxRetries = rateLimited
        ? RATE_LIMIT_RETRIES
        : isTimeout(error)
          ? TIMEOUT_RETRIES
          : 0;
      if (attempt >= maxRetries) {
        throw error;
      }

      const backoffMs = BASE_DELAY_MS * 2 ** attempt;
      const waitMs = Math.max(
        backoffMs,
        rateLimited ? getRetryAfterMs(error) : 0,
      );
      waitedMs += waitMs;
      if (waitedMs > MAX_RETRY_WAIT_MS) {
        throw error;
      }

      console.warn(
        `[retry] ${rateLimited ? "rate limited" : "timed out"}, attempt ${attempt + 1}, waiting ${waitMs} ms`,
        error,
      );
      // the random part keeps requests that were rejected together, e.g. by the
      // watchlist, from all being repeated at the same moment
      await sleep(waitMs + Math.random() * backoffMs);
    }
  }
};

/**
 * React Query retry policy: one more attempt, except for the errors that
 * {@link withRetry} has already given up on.
 */
export const shouldRetryQuery = (failureCount: number, error: unknown) =>
  failureCount < 1 && !isRateLimited(error) && !isTimeout(error);
