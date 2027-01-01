import { describe, expect, it } from "vitest";
import { buildXmp, escXml } from "./xmp";

describe("buildXmp", () => {
  it("writes dc:description as an rdf:Alt language alternative", () => {
    const xmp = buildXmp({
      rating: 4,
      keeper: true,
      description: "Rain & <street>",
      tags: ["street"],
    });
    expect(xmp).toContain(
      '<dc:description><rdf:Alt><rdf:li xml:lang="x-default">Rain &amp; &lt;street&gt;</rdf:li></rdf:Alt></dc:description>'
    );
    expect(xmp).not.toContain("dc:description=");
    expect(xmp).toContain('xmp:Rating="4"');
    expect(xmp).toContain('xmp:Label="Keeper"');
    expect(xmp).toContain("<dc:subject><rdf:Bag><rdf:li>street</rdf:li></rdf:Bag></dc:subject>");
  });

  it("omits the subject block when there are no tags", () => {
    const xmp = buildXmp({ rating: 0, keeper: false, description: "", tags: [] });
    expect(xmp).not.toContain("dc:subject");
    expect(xmp).toContain('xmp:Label=""');
  });

  it("clamps out-of-range ratings", () => {
    expect(buildXmp({ rating: 9, keeper: false, description: "", tags: [] })).toContain(
      'xmp:Rating="5"'
    );
    expect(buildXmp({ rating: -2, keeper: false, description: "", tags: [] })).toContain(
      'xmp:Rating="0"'
    );
  });
});

describe("escXml", () => {
  it("strips illegal XML 1.0 control characters and escapes markup", () => {
    expect(escXml("a\u0000b\u0008c\u001Fd\tok\n")).toBe("abcd\tok\n");
    expect(escXml('"x" & <y>')).toBe("&quot;x&quot; &amp; &lt;y&gt;");
  });
});
