export interface FontPrintabilityResult {
  printable: boolean;
  estimatedStrokeMm: number;
  minRequiredMm: number;
  reason: string;
}

/**
 * Estimates the typical stroke width (in mm) of an opentype.js parsed font
 * by comparing ink area to ink boundary perimeter across bold test glyphs ("H", "E", "O", "A").
 * For a 0.4 mm nozzle (2 perimeters minimum), average stroke >= 0.8 mm is required.
 */
export function checkFontPrintability(
  parsedFont: any,
  targetTextHeightMm: number,
  minRequiredMm = 0.8
): FontPrintabilityResult {
  try {
    const sample = 'HEOA';
    const fontSize = 80;
    const canvas = document.createElement('canvas');
    canvas.width = 420;
    canvas.height = 120;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const path = parsedFont.getPath(sample, 16, 92, fontSize);
    path.fill = '#ffffff';
    path.stroke = null;
    path.draw(ctx);

    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const W = canvas.width;
    const H = canvas.height;

    let inkPixels = 0;
    let boundaryPixels = 0;
    let minY = H;
    let maxY = 0;

    const isInk = (x: number, y: number) =>
      x >= 0 && x < W && y >= 0 && y < H && img[(y * W + x) * 4] > 128;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!isInk(x, y)) continue;
        inkPixels++;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (!isInk(x - 1, y) || !isInk(x + 1, y) || !isInk(x, y - 1) || !isInk(x, y + 1)) {
          boundaryPixels++;
        }
      }
    }

    if (inkPixels === 0 || boundaryPixels === 0 || maxY <= minY) {
      return {
        printable: false,
        estimatedStrokeMm: 0,
        minRequiredMm,
        reason: 'Could not detect printable glyph strokes in this font file.',
      };
    }

    // Approximate stroke width in pixels = 2 * Area / Perimeter
    const strokePx = (2 * inkPixels) / boundaryPixels;
    const glyphHeightPx = maxY - minY;
    const mmPerPx = targetTextHeightMm / glyphHeightPx;
    const estimatedStrokeMm = Math.round(strokePx * mmPerPx * 100) / 100;

    if (estimatedStrokeMm < minRequiredMm) {
      return {
        printable: false,
        estimatedStrokeMm,
        minRequiredMm,
        reason: `Font rejected: estimated stroke (~${estimatedStrokeMm.toFixed(
          2
        )} mm) is too thin for a 0.4 mm nozzle (minimum ${minRequiredMm.toFixed(
          1
        )} mm required). Try a bolder font or increase text height.`,
      };
    }

    return {
      printable: true,
      estimatedStrokeMm,
      minRequiredMm,
      reason: `Print-safe ✓ (estimated stroke ~${estimatedStrokeMm.toFixed(2)} mm)`,
    };
  } catch {
    return {
      printable: false,
      estimatedStrokeMm: 0,
      minRequiredMm,
      reason: 'Could not analyze font file. Please upload a valid .ttf or .otf font.',
    };
  }
}

export interface CustomQuoteEstimate {
  unitPrice: number;
  discountPct: number;
  totalPrice: number;
  estGramsEach: number;
  tierLabel: string;
}

/**
 * Calculates an instant transparent single-piece or bulk estimate from exact dimensions.
 */
export function calculateCustomShapeQuote(
  widthMm: number,
  heightMm: number,
  thicknessMm: number,
  quantity: number,
  hasBorder: boolean,
  hasSvg: boolean
): CustomQuoteEstimate {
  const qty = Math.max(1, Math.min(500, Math.round(quantity)));
  const volCm3 = (widthMm * heightMm * thicknessMm) / 1000;
  // PLA density ~1.24 g/cm3 * ~0.55 effective shell/infill factor
  const estGramsEach = Math.max(3, Math.round(volCm3 * 0.55 * 1.24));
  const materialCost = estGramsEach * 3.5;
  const setupAndPrint = 75 + (hasBorder ? 20 : 0) + (hasSvg ? 35 : 0);
  const rawUnit = Math.max(99, Math.round((materialCost + setupAndPrint) / 10) * 10);

  let discountPct = 0;
  let tierLabel = 'Single / Small Batch';
  if (qty >= 50) {
    discountPct = 25;
    tierLabel = 'Wholesale (50+ pcs)';
  } else if (qty >= 25) {
    discountPct = 18;
    tierLabel = 'Bulk Tier 2 (25–49 pcs)';
  } else if (qty >= 10) {
    discountPct = 10;
    tierLabel = 'Bulk Tier 1 (10–24 pcs)';
  }

  const unitPrice = Math.round(rawUnit * (1 - discountPct / 100));
  return {
    unitPrice,
    discountPct,
    totalPrice: unitPrice * qty,
    estGramsEach,
    tierLabel,
  };
}
