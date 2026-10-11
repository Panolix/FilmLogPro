import { convertFileSrc } from "@tauri-apps/api/core";
import { repo } from "../repo";
import { stockLabel } from "../stocks";
import type { Frame, GearData, Roll } from "../types";

const CELL_COLS = 4;
const CELL_ROWS = 3;

function extOf(fileName: string): string {
  return fileName.split(".").pop()?.toLowerCase() ?? "";
}

function viaImageElement(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, 1200 / img.naturalWidth);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function getFrameImage(
  scanFolder: string,
  frame: Frame
): Promise<{ data: string; format: "JPEG" | "PNG" } | null> {
  if (!frame.fileName) return null;
  const abs = `${scanFolder.replace(/[\\/]+$/, "")}/${frame.fileName}`;
  const ext = extOf(frame.fileName);
  try {
    if (ext === "jpg" || ext === "jpeg") {
      return { data: await repo.readFileBase64(abs), format: "JPEG" };
    }
    if (ext === "png") {
      return { data: await repo.readFileBase64(abs), format: "PNG" };
    }
    if (ext === "webp" || ext === "avif") {
      const jpeg = await viaImageElement(convertFileSrc(abs));
      return jpeg ? { data: jpeg, format: "JPEG" } : null;
    }
  } catch {
    return null;
  }
  return null;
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
      ? `Lab: ${roll.lab.labName}`
      : "not developed yet";

  const drawHeader = (first: boolean): number => {
    doc.setTextColor(20, 20, 20);
    doc.setFontSize(14);
    doc.text(
      `Roll #${String(roll.number).padStart(3, "0")} - ${stockLabel(roll.stockRef)} @ EI ${roll.ei}${roll.pushStops !== 0 ? ` (${roll.pushStops > 0 ? "+" : ""}${roll.pushStops})` : ""}`,
      margin,
      first ? 14 : 10
    );
    doc.setFontSize(9);
    doc.setTextColor(90, 90, 90);
    const meta = [
      camera,
      lens,
      roll.location,
      `loaded ${roll.dateLoaded}`,
      roll.dateFinished ? `finished ${roll.dateFinished}` : null,
      devLine,
      roll.archive ? `archive: binder ${roll.archive.binder}, page ${roll.archive.page}` : null,
    ]
      .filter(Boolean)
      .join("   |   ");
    doc.text(meta, margin, first ? 20 : 15);
    return first ? 27 : 22;
  };

  let skipped = 0;
  let framesOnPage = 0;
  let cursorY = drawHeader(true);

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

    const image = roll.scanFolder ? await getFrameImage(roll.scanFolder, frame) : null;
    if (image) {
      try {
        doc.addImage(image.data, image.format, x, y, cellW, imgH);
      } catch {
        doc.setFillColor(30, 30, 30);
        doc.rect(x, y, cellW, imgH, "F");
        doc.setTextColor(160, 160, 160);
        doc.setFontSize(8);
        doc.text("image error", x + cellW / 2, y + imgH / 2, { align: "center" });
        doc.setTextColor(20, 20, 20);
        skipped += 1;
      }
    } else {
      doc.setFillColor(30, 30, 30);
      doc.rect(x, y, cellW, imgH, "F");
      doc.setTextColor(160, 160, 160);
      doc.setFontSize(8);
      doc.text("no preview", x + cellW / 2, y + imgH / 2, { align: "center" });
      doc.setTextColor(20, 20, 20);
      skipped += 1;
    }

    doc.setFontSize(8);
    doc.setTextColor(60, 60, 60);
    doc.text(
      `#${frame.index}  ${frame.rating > 0 ? `${frame.rating}/5` : "unrated"}${frame.keeper ? "  KEEPER" : ""}`,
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
      `FilmLogPro contact sheet | page ${page}/${pages}`,
      pageW - margin,
      pageH - 5,
      { align: "right" }
    );
  }

  const dataUri = doc.output("datauristring");
  return { base64: dataUri.split(",")[1] ?? "", skipped };
}
