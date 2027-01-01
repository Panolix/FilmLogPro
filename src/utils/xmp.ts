/** Strips characters that are illegal in XML 1.0, then escapes markup/attribute characters. */
export function escXml(value: string): string {
  let clean = "";
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    const allowed =
      code === 0x9 ||
      code === 0xa ||
      code === 0xd ||
      (code >= 0x20 && code <= 0xd7ff) ||
      (code >= 0xe000 && code <= 0xfffd) ||
      (code >= 0x10000 && code <= 0x10ffff);
    if (allowed) clean += char;
  }
  return clean
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface XmpInput {
  rating: number;
  keeper: boolean;
  description: string;
  tags: string[];
}

/**
 * Builds an XMP sidecar packet. `dc:description` is emitted as an `rdf:Alt`
 * language alternative (the spec-compliant form Lightroom/Bridge read).
 */
export function buildXmp({ rating: rawRating, keeper, description, tags }: XmpInput): string {
  const rating = Number.isFinite(rawRating)
    ? Math.max(0, Math.min(5, Math.round(rawRating)))
    : 0;
  const subjects = tags.map((tag) => `<rdf:li>${escXml(tag)}</rdf:li>`).join("");
  const descriptionBlock =
    `<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${escXml(description)}</rdf:li></rdf:Alt></dc:description>`;
  const subjectBlock = tags.length
    ? `\n   <dc:subject><rdf:Bag>${subjects}</rdf:Bag></dc:subject>`
    : "";
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/">\n <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n  <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:Rating="${rating}" xmp:Label="${keeper ? "Keeper" : ""}">\n   ${descriptionBlock}${subjectBlock}\n  </rdf:Description>\n </rdf:RDF>\n</x:xmpmeta>\n<?xpacket end="w"?>`;
}
