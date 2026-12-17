import { describe, expect, it } from "vitest";
import { sidecarBaseName } from "./sidecar";

describe("sidecarBaseName", () => {
  it("strips the extension from normal image names", () => {
    expect(sidecarBaseName("DSC_0001.jpg")).toBe("DSC_0001");
    expect(sidecarBaseName("photo.v2.JPG")).toBe("photo.v2");
    expect(sidecarBaseName("scan")).toBe("scan");
  });

  it("discards directory components", () => {
    expect(sidecarBaseName("../../evil")).toBe("evil");
    expect(sidecarBaseName("dir/sub/frame.png")).toBe("frame");
    expect(sidecarBaseName("C:\\scans\\frame.tif")).toBe("frame");
  });

  it("rejects empty, dotfile and invalid names", () => {
    expect(sidecarBaseName("")).toBeNull();
    expect(sidecarBaseName("   ")).toBeNull();
    expect(sidecarBaseName(".hidden")).toBeNull();
    expect(sidecarBaseName("..")).toBeNull();
    expect(sidecarBaseName("bad:name.jpg")).toBeNull();
    expect(sidecarBaseName("bad?name.jpg")).toBeNull();
  });
});
