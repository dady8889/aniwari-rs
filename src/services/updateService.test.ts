import { describe, expect, test } from "bun:test";
import type { DownloadEvent } from "@tauri-apps/plugin-updater";
import { UpdateService, type UpdateState } from "./updateService";

const setup = ({
  events = [],
  failing,
}: {
  events?: DownloadEvent[];
  failing?: "download" | "closeSession" | "install";
} = {}) => {
  const calls: string[] = [];
  const run = (name: string) => {
    calls.push(name);
    return name === failing
      ? Promise.reject(new Error(`${name} failed`))
      : Promise.resolve();
  };

  const update = {
    version: "1.1.0",
    download: (onEvent?: (event: DownloadEvent) => void) => {
      events.forEach((event) => onEvent?.(event));
      return run("download");
    },
    install: () => run("install"),
  };
  const service = new UpdateService({
    check: () => Promise.resolve(update),
    closeSession: () => run("closeSession"),
    restartApp: () => run("restartApp"),
  });

  const states: UpdateState[] = [];
  service.subscribe(() => states.push(service.getState()));
  return { service, update, calls, states };
};

describe("UpdateService", () => {
  test("closes the session before the install and restarts the app after it", async () => {
    const { service, update, calls } = setup();
    await service.install(update);
    expect(calls).toEqual([
      "download",
      "closeSession",
      "install",
      "restartApp",
    ]);
  });

  test("reports the progress of the download", async () => {
    const { service, update, states } = setup({
      events: [
        { event: "Started", data: { contentLength: 200 } },
        { event: "Progress", data: { chunkLength: 50 } },
        { event: "Progress", data: { chunkLength: 150 } },
        { event: "Finished" },
      ],
    });
    await service.install(update);
    expect(states).toEqual([
      { status: "downloading" },
      { status: "downloading", progress: 0.25 },
      { status: "downloading", progress: 1 },
      { status: "installing" },
    ]);
  });

  test("has no progress when the size is not known", async () => {
    const { service, update, states } = setup({
      events: [
        { event: "Started", data: {} },
        { event: "Progress", data: { chunkLength: 50 } },
      ],
    });
    await service.install(update);
    expect(states[1]).toEqual({ status: "downloading", progress: undefined });
  });

  test("a failed download keeps the session and can be repeated", async () => {
    const { service, update, calls } = setup({ failing: "download" });
    for (let attempt = 0; attempt < 2; attempt++) {
      const error = await service.install(update).catch((e: unknown) => e);
      expect(error).toEqual(new Error("download failed"));
      expect(service.getState()).toEqual({ status: "idle" });
    }
    expect(calls).toEqual(["download", "download"]);
  });

  test("a failed install restarts the app", async () => {
    const { service, update, calls } = setup({ failing: "install" });
    await service.install(update);
    expect(calls).toEqual([
      "download",
      "closeSession",
      "install",
      "restartApp",
    ]);
  });

  test("runs only once at a time", async () => {
    const { service, update, calls } = setup();
    await Promise.all([service.install(update), service.install(update)]);
    expect(calls).toEqual([
      "download",
      "closeSession",
      "install",
      "restartApp",
    ]);
  });
});
