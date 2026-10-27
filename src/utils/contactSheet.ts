import { repo } from "../repo";
import { stockLabel } from "../stocks";
import { tGlobal } from "../i18n";
import type { Frame, GearData, Roll } from "../types";

const CELL_COLS = 4;
const CELL_ROWS = 3;

async function getFrameImage(
  scanFolder: string,
  frame: Frame
): Promise<{ data: string; format: "JPEG" } | null> {
  if (!frame.fileName) return null;
  const abs = `${scanFolder.replace(/[\\/]+$/, "")}/${frame.fileName}`;
  try {
    return { data: await repo.frameThumbnail(abs, 1600), format: "JPEG" };
  } catch {
    return null;
  }
}

export async function buildContactSheetBase64(
  roll: Roll,
  gear: GearData | undefined
): Promise<{ base64: string; skipped: number }> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = 297;
  const pageH = 210;
  const margin = 8;
  const gap = 3;
  const cellW = (pageW - margin * 2 - gap * (CELL_COLS - 1)) / CELL_COLS;
  const imgH = (cellW * 2) / 3;
  const labelH = 5;
  const rowH = imgH + labelH + gap;

  const camera = gear?.cameras.find((c) => c.id === roll.cameraId)?.name;
  const lens = gear?.lenses.find((l) => l.id === roll.lensId)?.designation;
  const devLine = roll.dev
    ? `${roll.dev.developer}${roll.dev.dilution ? ` ${roll.dev.dilution}` : ""}${roll.dev.time ? ` | ${roll.dev.time}` : ""}${roll.dev.tempC != null ? ` | ${roll.dev.tempC} C` : ""}`
    : roll.lab
      ? `${tGlobal("Lab")}: ${roll.lab.labName}`
      : tGlobal("not developed yet");

  const drawHeader = (first: boolean): number => {
    doc.setTextColor(20, 20, 20);
    doc.setFontSize(14);
    doc.text(
      `${tGlobal("Roll")} #${String(roll.number).padStart(3, "0")} - ${stockLabel(roll.stockRef)} @ EI ${roll.ei}${roll.pushStops !== 0 ? ` (${roll.pushStops > 0 ? "+" : ""}${roll.pushStops})` : ""}`,
      margin,
      first ? 14 : 10
    );
    doc.setFontSize(9);
    doc.setTextColor(90, 90, 90);
    const meta = [
      camera,
      lens,
      roll.location,
      `${tGlobal("loaded")} ${roll.dateLoaded}`,
      roll.dateFinished ? `${tGlobal("finished")} ${roll.dateFinished}` : null,
      devLine,
      roll.archive
        ? `${tGlobal("archive")}: ${tGlobal("Binder")} ${roll.archive.binder}, ${tGlobal("Page")} ${roll.archive.page}`
        : null,
    ]
      .filter(Boolean)
      .join("   |   ");
    const metaLines = doc.splitTextToSize(meta, pageW - margin * 2);
    doc.text(metaLines, margin, first ? 20 : 15);
    const metaBottom = (first ? 20 : 15) + Math.max(1, metaLines.length) * 4.2;
    return metaBottom + 3;
  };

  let skipped = 0;
  let framesOnPage = 0;
  let cursorY = drawHeader(true);

  const thumbnails = new Map<number, string | null>();
  const scanFolder = roll.scanFolder;
  if (scanFolder && roll.frames.length > 0) {
    const queue = [...roll.frames];
    const workerCount = Math.min(4, queue.length);
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (queue.length > 0) {
          const frame = queue.shift();
          if (!frame) break;
          const image = await getFrameImage(scanFolder, frame);
          thumbnails.set(frame.index, image?.data ?? null);
        }
      })
    );
  }

  for (const frame of roll.frames) {
    if (framesOnPage >= CELL_COLS * CELL_ROWS) {
      doc.addPage();
      framesOnPage = 0;
      cursorY = drawHeader(false);
    }
    const col = framesOnPage % CELL_COLS;
    const row = Math.floor(framesOnPage / CELL_COLS);
    const x = margin + col * (cellW + gap);
    const y = cursorY + row * rowH;

    const data = thumbnails.get(frame.index) ?? null;
    if (data) {
      try {
        doc.addImage(data, "JPEG", x, y, cellW, imgH);
      } catch {
        doc.setFillColor(30, 30, 30);
        doc.rect(x, y, cellW, imgH, "F");
        doc.setTextColor(160, 160, 160);
        doc.setFontSize(8);
        doc.text(tGlobal("image error"), x + cellW / 2, y + imgH / 2, { align: "center" });
        doc.setTextColor(20, 20, 20);
        skipped += 1;
      }
    } else {
      doc.setFillColor(30, 30, 30);
      doc.rect(x, y, cellW, imgH, "F");
      doc.setTextColor(160, 160, 160);
      doc.setFontSize(8);
      doc.text(tGlobal("no preview"), x + cellW / 2, y + imgH / 2, { align: "center" });
      doc.setTextColor(20, 20, 20);
      skipped += 1;
    }

    doc.setFontSize(8);
    doc.setTextColor(60, 60, 60);
    doc.text(
      `#${frame.index}  ${frame.rating > 0 ? `${frame.rating}/5` : tGlobal("unrated")}${frame.keeper ? `  ${tGlobal("keeper")}` : ""}`,
      x,
      y + imgH + labelH - 1
    );
    doc.setTextColor(20, 20, 20);
    framesOnPage += 1;
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text(
      `${tGlobal("FilmLogPro contact sheet")} | ${tGlobal("page")} ${page}/${pages}`,
      pageW - margin,
      pageH - 5,
      { align: "right" }
    );
  }

  const dataUri = doc.output("datauristring");
  return { base64: dataUri.split(",")[1] ?? "", skipped };
}
