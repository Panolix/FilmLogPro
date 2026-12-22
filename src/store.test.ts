import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChemistryData, DevSession, Roll } from "./types";

const repoMock = vi.hoisted(() => ({
  readJson: vi.fn(),
  writeJson: vi.fn(async () => undefined),
  listJson: vi.fn(async (_relDir: string) => [] as string[]),
  trashFile: vi.fn(async () => undefined),
  quarantineFile: vi.fn(async () => ""),
  listTrash: vi.fn(async () => [] as { name: string; origin: string | null }[]),
  restoreFromTrash: vi.fn(async () => "Rolls/r1.json"),
  listBackups: vi.fn(async () => []),
  backupVault: vi.fn(async () => ""),
}));

const moduleMocks = vi.hoisted(() => {
  let counter = 0;
  return {
    newId: vi.fn(() => `generated-${++counter}`),
    flushQueuedWrites: vi.fn(async () => undefined),
    flushAllWrites: vi.fn(async () => undefined),
    writeJsonQueued: vi.fn(async () => undefined),
    retryFailedWrites: vi.fn(async () => undefined),
    clearFailedWrites: vi.fn(),
    setWriteErrorHandler: vi.fn(),
  };
});

vi.mock("./repo", () => ({ repo: repoMock, ...moduleMocks }));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(async () => ({ path: "/vault", rolls: 0, sessions: 0 })),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(async () => null) }));
vi.mock("@tauri-apps/plugin-store", () => ({
  load: vi.fn(async () => ({ get: vi.fn(async () => null), set: vi.fn(async () => undefined) })),
}));

vi.stubGlobal("window", {
  matchMedia: () => ({ matches: false, addEventListener: () => undefined }),
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  setInterval: vi.fn(() => 0),
});

const { useStore } = await import("./store");

function roll(overrides: Partial<Roll> & { id: string; number: number }): Roll {
  return {
    stockRef: "portra400",
    stockName: "Kodak Portra 400",
    ei: 400,
    format: "135",
    dateLoaded: "2026-01-01",
    status: "loaded",
    pushStops: 0,
    frames: [],
    ...overrides,
  } as Roll;
}

function session(overrides: Partial<DevSession> & { id: string }): DevSession {
  return {
    date: "2026-01-02",
    kind: "self",
    developer: "D-76",
    rolls: [],
    results: [],
    ...overrides,
  } as DevSession;
}

beforeEach(() => {
  vi.clearAllMocks();
  repoMock.readJson.mockReset();
  repoMock.readJson.mockRejectedValue(new Error("missing"));
  repoMock.listTrash.mockReset();
  repoMock.listTrash.mockResolvedValue([]);
  repoMock.listJson.mockReset();
  repoMock.listJson.mockResolvedValue([]);
  repoMock.restoreFromTrash.mockReset();
  repoMock.restoreFromTrash.mockResolvedValue("Rolls/r1.json");
  repoMock.writeJson.mockClear();
  useStore.setState({
    rolls: [],
    sessions: [],
    chemistry: null,
    gear: null,
    writeError: null,
    loadIssues: [],
    openError: null,
  });
});

describe("createRoll", () => {
  it("continues numbering from the highest roll still in the Trash", async () => {
    repoMock.listTrash.mockResolvedValue([{ name: "Rolls__old.json", origin: "Rolls" }]);
    repoMock.readJson.mockResolvedValue({ number: 7 });
    useStore.setState({ rolls: [roll({ id: "existing", number: 3 })] });

    await useStore.getState().createRoll({
      stockRef: "portra400",
      ei: 400,
      format: "135",
      pushStops: 0,
      dateLoaded: "2026-02-01",
    });

    const rolls = useStore.getState().rolls ?? [];
    expect(rolls[0].number).toBe(8);
    expect(repoMock.writeJson).toHaveBeenCalledWith(
      expect.stringMatching(/^Rolls\/.+\.json$/),
      expect.objectContaining({ number: 8 })
    );
  });

  it("persists notes when creating a roll", async () => {
    await useStore.getState().createRoll({
      stockRef: "portra400",
      ei: 400,
      format: "135",
      pushStops: 0,
      dateLoaded: "2026-02-01",
      notes: "Overexposed by one stop",
    });

    const created = (useStore.getState().rolls ?? [])[0];
    expect(created.notes).toBe("Overexposed by one stop");
    expect(repoMock.writeJson).toHaveBeenCalledWith(
      expect.stringMatching(/^Rolls\/.+\.json$/),
      expect.objectContaining({ notes: "Overexposed by one stop" })
    );
  });

  it("takes one roll from tracked film stock, persists expiry and restores stock on delete", async () => {
    useStore.setState({
      chemistry: {
        filmStock: [{ stockRef: "portra400", rollsLeft: 3, storage: "fridge" }],
        chemistry: [],
        shoppingList: [],
      },
      rolls: [],
      sessions: [],
    });

    await useStore.getState().createRoll({
      stockRef: "portra400",
      ei: 400,
      format: "135",
      pushStops: 0,
      dateLoaded: "2026-02-01",
      expiry: "2027-04-30",
      storage: "freezer",
      capacity: 36,
    });

    const created = (useStore.getState().rolls ?? [])[0];
    expect(created.expiry).toBe("2027-04-30");
    expect(created.storage).toBe("freezer");
    expect(created.capacity).toBe(36);
    expect(useStore.getState().chemistry?.filmStock[0].rollsLeft).toBe(2);

    await useStore.getState().deleteRoll(created.id);
    expect(useStore.getState().chemistry?.filmStock[0].rollsLeft).toBe(3);
  });

  it("leaves film stock untouched when the stock is not tracked", async () => {
    useStore.setState({
      chemistry: {
        filmStock: [{ stockRef: "hp5", rollsLeft: 4, storage: "shelf" }],
        chemistry: [],
        shoppingList: [],
      },
      rolls: [],
      sessions: [],
    });

    await useStore.getState().createRoll({
      stockRef: "portra400",
      ei: 400,
      format: "135",
      pushStops: 0,
      dateLoaded: "2026-02-01",
    });

    expect(useStore.getState().chemistry?.filmStock[0].rollsLeft).toBe(4);
  });
});

describe("updateFrame", () => {
  it("saves exposure overrides onto the frame", async () => {
    useStore.setState({
      rolls: [
        roll({
          id: "r1",
          number: 1,
          frames: [{ index: 1, rating: 0, keeper: false, tags: [] }],
        }),
      ],
    });

    await useStore.getState().updateFrame("r1", 1, {
      exposure: { aperture: "f/8", shutter: "1/125" },
    });

    const updated = (useStore.getState().rolls ?? [])[0];
    expect(updated.frames[0].exposure).toEqual({ aperture: "f/8", shutter: "1/125" });
    expect(moduleMocks.writeJsonQueued).toHaveBeenCalledWith(
      "Rolls/r1.json",
      expect.objectContaining({
        frames: [
          expect.objectContaining({ exposure: { aperture: "f/8", shutter: "1/125" } }),
        ],
      }),
      250
    );
  });
});

describe("switchVault", () => {
  it("starts the hourly auto-backup timer on a vault switch", async () => {
    repoMock.readJson.mockImplementation(async (rel: string) => {
      if (rel === "gear.json") return { cameras: [], lenses: [], maintenance: [] };
      if (rel === "chemistry.json") {
        return { filmStock: [], chemistry: [], shoppingList: [] };
      }
      throw new Error("missing");
    });
    repoMock.listJson.mockResolvedValue([]);
    const setIntervalMock = vi.mocked(window.setInterval);
    setIntervalMock.mockClear();

    await useStore.getState().switchVault("/new-vault");

    expect(setIntervalMock).toHaveBeenCalledTimes(1);
    expect(setIntervalMock).toHaveBeenCalledWith(expect.any(Function), 3600 * 1000);
  });
});

describe("createSession", () => {
  it("records the lab name without dropping an existing lab cost", async () => {
    useStore.setState({
      rolls: [
        roll({ id: "r1", number: 1, status: "shot", lab: { labName: "Foto Alt", cost: 12 } }),
      ],
    });

    await useStore.getState().createSession({
      date: "2026-01-03",
      kind: "lab",
      developer: "Foto Neu",
      labName: "Foto Neu",
      rolls: [{ rollId: "r1", verdict: "lab-ok" }],
    });

    const updated = (useStore.getState().rolls ?? []).find((entry) => entry.id === "r1");
    expect(updated?.status).toBe("developed");
    expect(updated?.lab).toEqual({ labName: "Foto Neu", cost: 12 });
  });

  it("stores lab cost on the session and its rolls", async () => {
    useStore.setState({
      rolls: [roll({ id: "r1", number: 1, status: "shot" })],
      sessions: [],
      chemistry: null,
    });

    await useStore.getState().createSession({
      date: "2026-01-03",
      kind: "lab",
      developer: "Foto Neu",
      labName: "Foto Neu",
      cost: 7.5,
      rolls: [{ rollId: "r1", verdict: "lab-ok" }],
    });

    expect(useStore.getState().sessions?.[0].cost).toBe(7.5);
    expect(useStore.getState().rolls?.[0].lab).toEqual({ labName: "Foto Neu", cost: 7.5 });
  });

  it("does not count lab sessions against chemistry usage", async () => {
    useStore.setState({
      rolls: [roll({ id: "r1", number: 1, status: "shot" })],
      sessions: [],
      chemistry: {
        filmStock: [],
        chemistry: [{ id: "c1", name: "D-76", kind: "bw-dev", usedRolls: 1 }],
        shoppingList: [],
      },
    });

    await useStore.getState().createSession({
      date: "2026-01-03",
      kind: "lab",
      developer: "D-76",
      labName: "D-76",
      rolls: [{ rollId: "r1", verdict: "lab-ok" }],
    });

    expect(useStore.getState().chemistry?.chemistry[0].usedRolls).toBe(1);
  });
});

describe("deleteSession", () => {
  it("decrements chemistry usage and returns affected rolls to shot", async () => {
    const chemistry = {
      filmStock: [],
      chemistry: [{ id: "c1", name: "D-76", usedRolls: 2 }],
      shoppingList: [],
    } as unknown as ChemistryData;
    useStore.setState({
      chemistry,
      sessions: [session({ id: "s1", rolls: ["r1"] })],
      rolls: [
        roll({
          id: "r1",
          number: 1,
          status: "developed",
          dev: { developer: "D-76", sessionRef: "s1" },
        }),
      ],
    });

    await useStore.getState().deleteSession("s1");

    expect(useStore.getState().chemistry?.chemistry[0].usedRolls).toBe(1);
    const updated = useStore.getState().rolls?.[0];
    expect(updated?.status).toBe("shot");
    expect(updated?.dev).toBeUndefined();
  });

  it("does not adjust chemistry when deleting a lab session", async () => {
    useStore.setState({
      chemistry: {
        filmStock: [],
        chemistry: [{ id: "c1", name: "D-76", kind: "bw-dev", usedRolls: 2 }],
        shoppingList: [],
      },
      sessions: [
        session({
          id: "s1",
          kind: "lab",
          developer: "D-76",
          rolls: ["r1"],
          results: [{ rollId: "r1", verdict: "lab-ok" }],
        }),
      ],
      rolls: [roll({ id: "r1", number: 1, status: "developed", lab: { labName: "D-76" } })],
    });

    await useStore.getState().deleteSession("s1");

    expect(useStore.getState().chemistry?.chemistry[0].usedRolls).toBe(2);
  });
});

describe("deleteRoll", () => {
  it("removes dangling references from dev sessions and adjusts chemistry usage", async () => {
    useStore.setState({
      chemistry: {
        filmStock: [],
        chemistry: [
          { id: "c1", name: "D-76", kind: "bw-dev", usedRolls: 2 },
        ],
        shoppingList: [],
      } as unknown as ChemistryData,
      rolls: [roll({ id: "r1", number: 1 }), roll({ id: "r2", number: 2 })],
      sessions: [
        session({
          id: "s1",
          rolls: ["r1", "r2"],
          results: [
            { rollId: "r1", verdict: "spot-on" },
            { rollId: "r2", verdict: "dense" },
          ],
        }),
      ],
    });

    await useStore.getState().deleteRoll("r1");

    const stored = useStore.getState().sessions?.[0];
    expect(stored?.rolls).toEqual(["r2"]);
    expect(stored?.results).toEqual([{ rollId: "r2", verdict: "dense" }]);
    expect(repoMock.writeJson).toHaveBeenCalledWith(
      "Dev Sessions/s1.json",
      expect.objectContaining({ id: "s1" })
    );
    expect(useStore.getState().chemistry?.chemistry[0].usedRolls).toBe(1);
  });
});

describe("updateRoll stock reconciliation", () => {
  it("moves a roll between tracked stock entries when its film stock changes", async () => {
    useStore.setState({
      chemistry: {
        filmStock: [
          { stockRef: "portra400", rollsLeft: 2, storage: "fridge" },
          { stockRef: "hp5", rollsLeft: 3, storage: "shelf" },
        ],
        chemistry: [],
        shoppingList: [],
      },
      rolls: [roll({ id: "r1", number: 1 })],
    });

    await useStore.getState().updateRoll("r1", { stockRef: "hp5", stockName: "Ilford HP5+" });

    expect(useStore.getState().rolls?.[0].stockRef).toBe("hp5");
    const stock = useStore.getState().chemistry?.filmStock ?? [];
    expect(stock.find((f) => f.stockRef === "portra400")?.rollsLeft).toBe(3);
    expect(stock.find((f) => f.stockRef === "hp5")?.rollsLeft).toBe(2);
  });

  it("leaves stock untouched when the stock does not change", async () => {
    useStore.setState({
      chemistry: {
        filmStock: [{ stockRef: "portra400", rollsLeft: 2, storage: "fridge" }],
        chemistry: [],
        shoppingList: [],
      },
      rolls: [roll({ id: "r1", number: 1 })],
    });

    await useStore.getState().updateRoll("r1", { stockRef: "portra400", notes: "same film" });

    expect(useStore.getState().chemistry?.filmStock[0].rollsLeft).toBe(2);
  });
});

describe("restoreFromTrash", () => {
  it("consumes one from tracked stock when a restored item is a roll", async () => {
    repoMock.restoreFromTrash.mockResolvedValue("Rolls/r1.json");
    repoMock.readJson.mockImplementation(async (rel: string) => {
      if (rel === "gear.json") return { cameras: [], lenses: [], maintenance: [] };
      if (rel === "chemistry.json") {
        return {
          filmStock: [{ stockRef: "portra400", rollsLeft: 3, storage: "shelf" }],
          chemistry: [],
          shoppingList: [],
        };
      }
      if (rel === "Rolls/r1.json") return roll({ id: "r1", number: 1 });
      throw new Error("missing");
    });

    await useStore.getState().restoreFromTrash("Rolls__r1.json");

    expect(repoMock.restoreFromTrash).toHaveBeenCalledWith("Rolls__r1.json");
    expect(useStore.getState().chemistry?.filmStock[0].rollsLeft).toBe(2);
  });
});

describe("reloadData validation", () => {
  it("quarantines structurally invalid files instead of loading them", async () => {
    repoMock.listJson.mockImplementation(async (dir: string) =>
      dir === "Rolls" ? ["bad.json"] : []
    );
    repoMock.readJson.mockImplementation(async (rel: string) => {
      if (rel === "gear.json") return { cameras: [], lenses: [], maintenance: [] };
      if (rel === "chemistry.json") {
        return { filmStock: [], chemistry: [], shoppingList: [] };
      }
      if (rel === "Rolls/bad.json") return { id: "bad", number: "one" };
      throw new Error(`missing ${rel}`);
    });

    await useStore.getState().reloadData();

    expect(useStore.getState().rolls).toEqual([]);
    expect(repoMock.quarantineFile).toHaveBeenCalledWith("Rolls/bad.json");
    expect(useStore.getState().loadIssues).toContain("Rolls/bad.json");
  });
});

describe("updateSession", () => {
  it("can clear optional fields while keeping omitted ones", async () => {
    useStore.setState({
      rolls: [],
      chemistry: null,
      sessions: [
        session({
          id: "s1",
          dilution: "1+1",
          tempC: 20,
          time: "9:30",
          stockTime: "9:00",
          agitation: "4/min",
          notes: "hello",
          rolls: [],
        }),
      ],
    });

    await useStore.getState().updateSession("s1", {
      dilution: undefined,
      tempC: undefined,
      time: undefined,
      stockTime: undefined,
      agitation: undefined,
      notes: undefined,
    });

    const cleared = useStore.getState().sessions?.[0];
    expect(cleared?.dilution).toBeUndefined();
    expect(cleared?.tempC).toBeUndefined();
    expect(cleared?.time).toBeUndefined();
    expect(cleared?.stockTime).toBeUndefined();
    expect(cleared?.agitation).toBeUndefined();
    expect(cleared?.notes).toBeUndefined();

    await useStore.getState().updateSession("s1", { date: "2026-03-01" });
    const updated = useStore.getState().sessions?.[0];
    expect(updated?.date).toBe("2026-03-01");
    expect(updated?.developer).toBe("D-76");
  });

  it("updates lab cost on the session and its rolls without touching chemistry", async () => {
    useStore.setState({
      chemistry: {
        filmStock: [],
        chemistry: [{ id: "c1", name: "D-76", kind: "bw-dev", usedRolls: 1 }],
        shoppingList: [],
      },
      sessions: [
        session({
          id: "s1",
          kind: "lab",
          developer: "D-76",
          cost: 5,
          rolls: ["r1"],
          results: [{ rollId: "r1", verdict: "lab-ok" }],
        }),
      ],
      rolls: [
        roll({ id: "r1", number: 1, status: "developed", lab: { labName: "D-76", cost: 5 } }),
      ],
    });

    await useStore.getState().updateSession("s1", { developer: "D-76 Lab", cost: 8 });

    expect(useStore.getState().chemistry?.chemistry[0].usedRolls).toBe(1);
    expect(useStore.getState().sessions?.[0].cost).toBe(8);
    expect(useStore.getState().rolls?.[0].lab).toEqual({ labName: "D-76 Lab", cost: 8 });

    await useStore.getState().updateSession("s1", { cost: undefined });
    expect(useStore.getState().sessions?.[0].cost).toBeUndefined();
    expect(useStore.getState().rolls?.[0].lab).toEqual({ labName: "D-76 Lab", cost: undefined });
  });

  it("adds and removes rolls in an existing session and tracks chemistry usage", async () => {
    useStore.setState({
      chemistry: {
        filmStock: [],
        chemistry: [{ id: "c1", name: "D-76", kind: "bw-dev", usedRolls: 2 }],
        shoppingList: [],
      },
      sessions: [
        session({
          id: "s1",
          kind: "self",
          developer: "D-76",
          rolls: ["r1"],
          results: [{ rollId: "r1", verdict: "spot-on" }],
        }),
      ],
      rolls: [
        roll({
          id: "r1",
          number: 1,
          status: "developed",
          dev: { developer: "D-76", sessionRef: "s1" },
        }),
        roll({ id: "r2", number: 2, status: "shot" }),
      ],
    });

    await useStore.getState().updateSession("s1", {
      rolls: ["r1", "r2"],
      results: [
        { rollId: "r1", verdict: "spot-on" },
        { rollId: "r2", verdict: "dense" },
      ],
    });

    let stored = useStore.getState().sessions?.[0];
    expect(stored?.rolls).toEqual(["r1", "r2"]);
    expect(stored?.results.map((r) => r.verdict)).toEqual(["spot-on", "dense"]);
    expect(useStore.getState().chemistry?.chemistry[0].usedRolls).toBe(3);
    let stateRolls = useStore.getState().rolls ?? [];
    expect(stateRolls.find((r) => r.id === "r2")?.status).toBe("developed");
    expect(stateRolls.find((r) => r.id === "r2")?.dev?.developer).toBe("D-76");
    expect(stateRolls.find((r) => r.id === "r2")?.dev?.sessionRef).toBe("s1");

    await useStore.getState().updateSession("s1", {
      rolls: ["r2"],
      results: [{ rollId: "r2", verdict: "dense" }],
    });

    stored = useStore.getState().sessions?.[0];
    expect(stored?.rolls).toEqual(["r2"]);
    expect(useStore.getState().chemistry?.chemistry[0].usedRolls).toBe(2);
    stateRolls = useStore.getState().rolls ?? [];
    expect(stateRolls.find((r) => r.id === "r1")?.status).toBe("shot");
    expect(stateRolls.find((r) => r.id === "r1")?.dev).toBeUndefined();
    expect(stateRolls.find((r) => r.id === "r2")?.status).toBe("developed");
  });

  it("adds and removes rolls on a lab session with the lab details", async () => {
    useStore.setState({
      chemistry: null,
      sessions: [
        session({
          id: "s1",
          kind: "lab",
          developer: "Foto Müller",
          cost: 6,
          rolls: ["r1"],
          results: [{ rollId: "r1", verdict: "lab-ok" }],
        }),
      ],
      rolls: [
        roll({
          id: "r1",
          number: 1,
          status: "developed",
          lab: { labName: "Foto Müller", cost: 6 },
        }),
        roll({ id: "r2", number: 2, status: "shot" }),
      ],
    });

    await useStore.getState().updateSession("s1", {
      rolls: ["r1", "r2"],
      results: [
        { rollId: "r1", verdict: "lab-ok" },
        { rollId: "r2", verdict: "lab-ok" },
      ],
    });

    let stateRolls = useStore.getState().rolls ?? [];
    expect(stateRolls.find((r) => r.id === "r2")?.status).toBe("developed");
    expect(stateRolls.find((r) => r.id === "r2")?.lab).toEqual({
      labName: "Foto Müller",
      cost: 6,
    });

    await useStore.getState().updateSession("s1", {
      rolls: ["r2"],
      results: [{ rollId: "r2", verdict: "lab-ok" }],
    });

    stateRolls = useStore.getState().rolls ?? [];
    expect(stateRolls.find((r) => r.id === "r1")?.status).toBe("shot");
    expect(stateRolls.find((r) => r.id === "r1")?.lab).toBeUndefined();
    expect(stateRolls.find((r) => r.id === "r2")?.status).toBe("developed");
  });
});

describe("deleteFrame", () => {
  it("snapshots the roll before deleting a frame", async () => {
    useStore.setState({
      rolls: [
        roll({
          id: "r1",
          number: 1,
          frames: [
            { index: 1, rating: 3, keeper: false, tags: [] },
            { index: 2, rating: 0, keeper: true, tags: ["street"] },
          ],
        }),
      ],
    });

    await useStore.getState().deleteFrame("r1", 1);

    expect(useStore.getState().rolls?.[0].frames.map((f) => f.index)).toEqual([2]);
    expect(repoMock.writeJson).toHaveBeenCalledWith(
      expect.stringMatching(/^\.filmlogpro\/snapshots\/roll-r1-\d+\.json$/),
      expect.objectContaining({ id: "r1" })
    );
  });
});

describe("status transitions", () => {
  it("only marks loaded rolls as shot", async () => {
    useStore.setState({
      rolls: [roll({ id: "r1", number: 1, status: "archived" })],
    });
    await useStore.getState().markShot("r1");
    expect(useStore.getState().rolls?.[0].status).toBe("archived");
    expect(moduleMocks.writeJsonQueued).not.toHaveBeenCalled();
  });

  it("clears stale lab info when developing a roll at home", async () => {
    useStore.setState({
      rolls: [
        roll({
          id: "r1",
          number: 1,
          status: "shot",
          lab: { labName: "Old Lab", cost: 5 },
        }),
      ],
    });
    await useStore.getState().setDeveloped("r1", { developer: "D-76" });
    const updated = useStore.getState().rolls?.[0];
    expect(updated?.status).toBe("developed");
    expect(updated?.lab).toBeUndefined();
    expect(updated?.dev?.developer).toBe("D-76");
  });
});

describe("deleteSession dangling references", () => {
  it("clears sessionRef on scanned rolls without reverting their status", async () => {
    useStore.setState({
      chemistry: null,
      sessions: [session({ id: "s1", rolls: ["r1"] })],
      rolls: [
        roll({
          id: "r1",
          number: 1,
          status: "scanned",
          dev: { developer: "D-76", sessionRef: "s1" },
        }),
      ],
    });
    await useStore.getState().deleteSession("s1");
    const updated = useStore.getState().rolls?.[0];
    expect(updated?.status).toBe("scanned");
    expect(updated?.dev?.sessionRef).toBeNull();
  });
});

describe("deleteCamera and deleteLens", () => {
  it("clears dangling gear references on rolls", async () => {
    useStore.setState({
      gear: {
        cameras: [
          {
            id: "c1",
            name: "OM-1",
            brand: "Olympus",
            format: "135",
            mount: "OM",
            condition: "Good",
          },
        ],
        lenses: [
          {
            id: "l1",
            designation: "50mm f/1.8",
            mount: "OM",
            maxAperture: "f/1.8",
            condition: "Good",
          },
        ],
        maintenance: [],
      },
      rolls: [roll({ id: "r1", number: 1, cameraId: "c1", lensId: "l1" })],
    });

    await useStore.getState().deleteCamera("c1");
    expect(useStore.getState().rolls?.[0].cameraId).toBeUndefined();

    await useStore.getState().deleteLens("l1");
    expect(useStore.getState().rolls?.[0].lensId).toBeUndefined();
  });
});
