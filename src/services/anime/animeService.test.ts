import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import axios from "axios";
import { OfflineError } from "@/lib/offline";
import { tauriHttpAdapter } from "@/lib/tauriHttpAdapter";
import { createInMemoryStoreService } from "../storeBacking";
import { AnimeService } from "./animeService";
import type { AnimeApiProvider } from "./types";

const hadWindow = "window" in globalThis;

beforeEach(() => {
  if (!hadWindow) Object.assign(globalThis, { window: globalThis });
});

afterEach(() => {
  clearMocks();
  if (!hadWindow) Reflect.deleteProperty(globalThis, "window");
});

/** Answers HTTP requests with the given statuses; undefined never answers. */
const mockHttp = (
  statuses: (number | undefined)[],
  body: unknown,
  onRequest?: () => Promise<void>,
) => {
  const calls = { count: 0 };
  let isBodyRead = false;
  let cancel: (() => void) | undefined;
  mockIPC(async (cmd) => {
    if (cmd === "plugin:http|fetch") return 1;
    if (cmd === "plugin:http|fetch_send") {
      const status = statuses[calls.count++];
      await onRequest?.();
      if (status === undefined) {
        return new Promise((_, reject) => {
          cancel = () => reject(new Error("Request canceled"));
        });
      }
      isBodyRead = false;
      return { status, statusText: "", url: "", headers: [], rid: 2 };
    }
    if (cmd === "plugin:http|fetch_cancel") return cancel?.();
    if (cmd === "plugin:http|fetch_read_body") {
      // the last byte tells whether the body is complete
      if (isBodyRead) return [1];
      isBodyRead = true;
      return [...new TextEncoder().encode(JSON.stringify(body)), 0];
    }
  });
  return calls;
};

const createService = async (apiProvider: AnimeApiProvider) => {
  const store = createInMemoryStoreService();
  await store.setUserStore({ vaultPath: "D:/Anime", apiProvider });
  return { store, service: new AnimeService(store) };
};

describe("AnimeService", () => {
  test.each([
    ["jikan" as const, { data: [{ name: "Action" }] }],
    [
      "anilist" as const,
      { data: { GenreCollection: ["Action"], MediaTagCollection: [] } },
    ],
  ])("repeats a rate limited request: %s", async (provider, body) => {
    const calls = mockHttp([429, 200], body);
    const { service } = await createService(provider);

    expect(await service.getTags()).toEqual(["Action"]);
    expect(calls.count).toBe(2);
  });

  test("does not repeat a request once offline mode is enabled", async () => {
    const { store, service } = await createService("jikan");
    const calls = mockHttp([429, 200], { data: [] }, () =>
      store.setUserStore({ vaultPath: "D:/Anime", offlineMode: true }),
    );

    const error = await service.getTags().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(OfflineError);
    expect(calls.count).toBe(1);
  });
});

describe("tauriHttpAdapter", () => {
  test("a server that never answers results in a timeout", async () => {
    mockHttp([undefined], {});
    // AbortSignal.timeout alone does not keep the event loop of Bun running
    const keepAlive = setTimeout(() => undefined, 2000);
    const error = await axios
      .get("https://example.com", { adapter: tauriHttpAdapter, timeout: 20 })
      .catch((e: unknown) => e);
    clearTimeout(keepAlive);
    expect(error).toMatchObject({ code: "ETIMEDOUT" });
  });
});
