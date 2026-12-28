import { describe, expect, test } from "bun:test";
import { shouldRetryQuery, withRetry } from "./retry";

const rateLimit = (headers?: Headers | Record<string, string>) =>
  Object.assign(new Error("429"), { response: { status: 429, headers } });
const kyTimeout = () =>
  Object.assign(new Error("timeout"), { name: "TimeoutError" });
const axiosTimeout = () =>
  Object.assign(new Error("timeout"), { code: "ETIMEDOUT" });

/** Fails with the given errors in order, then succeeds. */
const run = async (...errors: Error[]) => {
  const waits: number[] = [];
  let calls = 0;
  const result = await withRetry(
    () => {
      const error = errors[calls++];
      return error ? Promise.reject(error) : Promise.resolve("ok");
    },
    (ms) => {
      waits.push(ms);
      return Promise.resolve();
    },
  ).catch((e: unknown) => e);
  return { result, calls, waits };
};

describe("withRetry", () => {
  test("a successful request runs once", async () => {
    expect(await run()).toEqual({ result: "ok", calls: 1, waits: [] });
  });

  test("a rate limited request is repeated with growing delays", async () => {
    const { result, waits } = await run(rateLimit(), rateLimit(), rateLimit());
    expect(result).toBe("ok");
    expect(waits).toHaveLength(3);
    waits.forEach((ms, i) => {
      expect(ms).toBeGreaterThanOrEqual(1000 * 2 ** i);
      expect(ms).toBeLessThanOrEqual(2000 * 2 ** i);
    });
  });

  test("gives up on a rate limit after three retries", async () => {
    const errors = Array.from({ length: 5 }, () => rateLimit());
    const { result, calls } = await run(...errors);
    expect(result).toBe(errors[3]);
    expect(calls).toBe(4);
  });

  test.each([
    ["ky headers", new Headers({ "Retry-After": "30" })],
    ["axios headers", { "retry-after": "30" }],
    [
      "a date",
      { "retry-after": new Date(Date.now() + 31_000).toUTCString() },
    ],
  ])("waits for as long as the server asks for: %s", async (_, headers) => {
    const { result, waits } = await run(rateLimit(headers));
    expect(result).toBe("ok");
    expect(waits[0]).toBeGreaterThan(28_000);
    expect(waits[0]).toBeLessThan(33_000);
  });

  test("does not wait longer than a minute in total", async () => {
    expect((await run(rateLimit({ "retry-after": "61" }))).calls).toBe(1);

    const twice = rateLimit({ "retry-after": "40" });
    expect((await run(twice, twice)).calls).toBe(2);
  });

  test("an unreadable Retry-After falls back to the default delay", async () => {
    const { result, waits } = await run(rateLimit({ "retry-after": "soon" }));
    expect(result).toBe("ok");
    expect(waits[0]).toBeLessThanOrEqual(2000);
  });

  test.each([
    ["ky", kyTimeout],
    ["axios", axiosTimeout],
  ])("a timeout is retried once: %s", async (_, timeout) => {
    expect((await run(timeout())).result).toBe("ok");
    expect((await run(timeout(), timeout(), timeout())).calls).toBe(2);
  });

  test("other errors are not retried", async () => {
    expect((await run(new Error("no internet"))).calls).toBe(1);
  });
});

describe("shouldRetryQuery", () => {
  test("retries other errors once", () => {
    expect(shouldRetryQuery(0, new Error("no internet"))).toBe(true);
    expect(shouldRetryQuery(1, new Error("no internet"))).toBe(false);
  });

  test("leaves errors that were already retried alone", () => {
    expect(shouldRetryQuery(0, rateLimit())).toBe(false);
    expect(shouldRetryQuery(0, kyTimeout())).toBe(false);
  });
});
