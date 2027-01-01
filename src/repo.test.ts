import { beforeEach, describe, expect, it, vi } from "vitest";

const invokeMock = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock }));

type InvokeArgs = { relPath: string; value: unknown };

async function loadRepo() {
  vi.resetModules();
  return import("./repo");
}

describe("repo write queue", () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(undefined);
  });

  it("coalesces rapid writes and persists the latest snapshot", async () => {
    const repo = await loadRepo();
    const first = repo.writeJsonQueued("Rolls/r1.json", { n: 1 }, 10);
    const second = repo.writeJsonQueued("Rolls/r1.json", { n: 2 }, 10);
    await Promise.all([first, second]);
    expect(invokeMock).toHaveBeenCalledTimes(1);
    expect(invokeMock).toHaveBeenCalledWith("write_json", {
      relPath: "Rolls/r1.json",
      value: { n: 2 },
    });
  });

  it("flushes pending writes immediately", async () => {
    const repo = await loadRepo();
    const pending = repo.writeJsonQueued("gear.json", { cameras: [] }, 5000);
    await repo.flushQueuedWrites();
    await pending;
    expect(invokeMock).toHaveBeenCalledTimes(1);
    expect(invokeMock).toHaveBeenCalledWith("write_json", {
      relPath: "gear.json",
      value: { cameras: [] },
    });
  });

  it("retries every failed path even if one fails again", async () => {
    const repo = await loadRepo();
    const calls: string[] = [];
    let failAll = true;
    invokeMock.mockImplementation(async (_cmd: string, args: InvokeArgs) => {
      calls.push(args.relPath);
      if (failAll) throw new Error("disk full");
      if (args.relPath === "a.json") throw new Error("disk full");
      return undefined;
    });

    await repo.writeJsonQueued("a.json", { a: 1 }, 0).catch(() => undefined);
    await repo.writeJsonQueued("b.json", { b: 2 }, 0).catch(() => undefined);
    expect(calls).toEqual(["a.json", "b.json"]);

    calls.length = 0;
    failAll = false;
    await expect(repo.retryFailedWrites()).rejects.toThrow("disk full");
    expect(calls).toEqual(["a.json", "b.json"]);

    // The still-failing write stays queued for a later retry.
    calls.length = 0;
    invokeMock.mockImplementation(async (_cmd: string, args: InvokeArgs) => {
      calls.push(args.relPath);
      return undefined;
    });
    await repo.retryFailedWrites();
    expect(calls).toEqual(["a.json"]);
  });

  it("flushAllWrites flushes coalesced and failed writes together", async () => {
    const repo = await loadRepo();
    const calls: string[] = [];
    let failA = true;
    invokeMock.mockImplementation(async (_cmd: string, args: InvokeArgs) => {
      calls.push(args.relPath);
      if (args.relPath === "a.json" && failA) throw new Error("offline vault");
      return undefined;
    });

    await repo.writeJsonQueued("a.json", { a: 1 }, 0).catch(() => undefined);
    expect(calls).toEqual(["a.json"]);

    const pending = repo.writeJsonQueued("b.json", { b: 2 }, 5000);
    failA = false;
    await repo.flushAllWrites();
    await pending;
    // Coalesced writes are flushed first, then previously failed writes retried.
    expect(calls).toEqual(["a.json", "b.json", "a.json"]);
  });

  it("reports write errors and clears the banner once all writes succeed", async () => {
    const repo = await loadRepo();
    const events: Array<{ path: string; error: unknown }> = [];
    repo.setWriteErrorHandler((path, error) => events.push({ path, error }));

    invokeMock.mockRejectedValueOnce(new Error("disk full"));
    await repo.writeJsonQueued("Rolls/r1.json", { n: 1 }, 0).catch(() => undefined);
    expect(events).toHaveLength(1);
    expect(events[0].error).toBeInstanceOf(Error);

    await repo.retryFailedWrites();
    expect(events).toHaveLength(2);
    expect(events[1]).toEqual({ path: "Rolls/r1.json", error: null });
  });

  it("discards a failed snapshot for a trashed file so retries cannot resurrect it", async () => {
    const repo = await loadRepo();
    invokeMock.mockRejectedValueOnce(new Error("disk full"));
    await repo.writeJsonQueued("Rolls/r1.json", { n: 1 }, 0).catch(() => undefined);
    invokeMock.mockClear();

    repo.discardFailedWrite("Rolls/r1.json");
    await repo.retryFailedWrites();

    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("flushes writes queued while an earlier flush is still in flight", async () => {
    const repo = await loadRepo();
    const calls: string[] = [];
    let followUp = true;
    invokeMock.mockImplementation(async (_cmd: string, args: InvokeArgs) => {
      calls.push(args.relPath);
      if (args.relPath === "Rolls/r1.json" && followUp) {
        followUp = false;
        void repo.writeJsonQueued("chemistry.json", { used: 1 }, 0).catch(() => undefined);
      }
      return undefined;
    });

    const pending = repo.writeJsonQueued("Rolls/r1.json", { n: 1 }, 5000);
    await repo.flushAllWrites();
    await pending;

    expect(calls).toEqual(["Rolls/r1.json", "chemistry.json"]);
  });

  it("blocks writes for a path while it is being trashed and cancels pending work", async () => {
    const repo = await loadRepo();
    const pending = repo.writeJsonQueued("Rolls/r1.json", { n: 1 }, 5000);

    repo.blockWrites("Rolls/r1.json");
    await expect(pending).rejects.toThrow(/cancelled/);
    await expect(repo.writeJsonQueued("Rolls/r1.json", { n: 2 }, 0)).rejects.toThrow(
      /being removed/
    );
    expect(invokeMock).not.toHaveBeenCalled();

    repo.unblockWrites("Rolls/r1.json");
    await repo.writeJsonQueued("Rolls/r1.json", { n: 3 }, 0);
    expect(invokeMock).toHaveBeenCalledWith("write_json", {
      relPath: "Rolls/r1.json",
      value: { n: 3 },
    });
  });

  it("rejects flushAllWrites when a failed write keeps failing", async () => {
    const repo = await loadRepo();
    invokeMock.mockRejectedValue(new Error("disk full"));
    await repo.writeJsonQueued("a.json", { a: 1 }, 0).catch(() => undefined);
    invokeMock.mockClear();

    await expect(repo.flushAllWrites()).rejects.toThrow("disk full");
    expect(invokeMock).toHaveBeenCalledTimes(1);
  });

  it("skips failed entries that received a newer write during the retry loop", async () => {
    const repo = await loadRepo();
    invokeMock.mockRejectedValue(new Error("disk full"));
    await repo.writeJsonQueued("a.json", { a: 1 }, 0).catch(() => undefined);
    await repo.writeJsonQueued("b.json", { b: 1 }, 0).catch(() => undefined);
    invokeMock.mockReset();

    let releaseA: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      releaseA = resolve;
    });
    invokeMock.mockImplementation(async (_cmd: string, args: InvokeArgs) => {
      if (args.relPath === "a.json") await gate;
      return undefined;
    });

    const retry = repo.retryFailedWrites();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const newer = repo.writeJsonQueued("b.json", { b: 2 }, 5000);
    releaseA?.();
    await retry;

    const wroteB = invokeMock.mock.calls.some(([, args]) => args.relPath === "b.json");
    expect(wroteB).toBe(false);
    expect(invokeMock).toHaveBeenCalledWith("write_json", { relPath: "a.json", value: { a: 1 } });

    await repo.flushQueuedWrites();
    await newer;
    expect(invokeMock).toHaveBeenLastCalledWith("write_json", {
      relPath: "b.json",
      value: { b: 2 },
    });
  });
});
