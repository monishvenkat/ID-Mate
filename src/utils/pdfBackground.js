import * as pdfjsLib from 'pdfjs-dist';

// Configure PDF.js worker for Vite bundling
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg']);

export function toMm(value, unit) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return unit === 'in' ? +(num * 25.4).toFixed(2) : +num.toFixed(2);
}

export function fromMm(mm, unit) {
  const num = Number(mm);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return unit === 'in' ? +(num / 25.4).toFixed(3) : +num.toFixed(2);
}

function getExtension(fileName) {
  const idx = String(fileName || '').lastIndexOf('.');
  return idx === -1 ? '' : fileName.slice(idx + 1).toLowerCase();
}

function hasValidBgSignature(bytes, ext) {
  if (!bytes || bytes.length < 8) return false;
  if (ext === 'png') {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }
  if (ext === 'jpg' || ext === 'jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (ext === 'pdf') {
    // %PDF-
    return (
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46
    );
  }
  return false;
}

function readBlobAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read image data.'));
    reader.readAsDataURL(blob);
  });
}

function getImageDimensions(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('Could not decode image dimensions.'));
    img.src = dataUrl;
  });
}

/**
 * Processes a PNG, JPG/JPEG, or single-page PDF file into a flattened
 * background asset ready for IndexedDB storage and previewing.
 */
export async function processBackgroundFile(file) {
  if (!file) {
    throw new Error('No file selected.');
  }

  const fileName = file.name || 'background';
  const ext = getExtension(fileName);

  if (!IMAGE_EXTENSIONS.has(ext) && ext !== 'pdf') {
    throw new Error(
      `Unsupported file "${fileName}". Please upload a PNG, JPG/JPEG, or single-page PDF.`
    );
  }

  if (file.size === 0) {
    throw new Error(`The file "${fileName}" is empty.`);
  }

  const headerBytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!hasValidBgSignature(headerBytes, ext)) {
    throw new Error(
      `"${fileName}" is not a valid or uncorrupted ${ext.toUpperCase()} file.`
    );
  }

  if (ext === 'pdf') {
    return rasterizeSinglePagePdf(file, fileName);
  }

  const dataUrl = await readBlobAsDataUrl(file);
  const dims = await getImageDimensions(dataUrl);

  return {
    fileName,
    sourceType: ext === 'jpeg' ? 'jpg' : ext,
    dataUrl,
    pixelWidth: dims.width,
    pixelHeight: dims.height,
    aspectRatio: dims.height > 0 ? dims.width / dims.height : 1.586,
  };
}

async function rasterizeSinglePagePdf(file, fileName) {
  let pdf;
  try {
    const buffer = await file.arrayBuffer();
    pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  } catch {
    throw new Error(`Could not open PDF "${fileName}". It may be corrupted or password-protected.`);
  }

  if (!pdf || pdf.numPages < 1) {
    throw new Error(`PDF "${fileName}" contains no pages.`);
  }

  if (pdf.numPages > 1) {
    throw new Error(
      `"${fileName}" has ${pdf.numPages} pages. Only single-page PDFs are supported as card backgrounds.`
    );
  }

  const page = await pdf.getPage(1);
  const baseViewport = page.getViewport({ scale: 1 });
  const pdfPageWidthMm = +((baseViewport.width * 25.4) / 72).toFixed(2);
  const pdfPageHeightMm = +((baseViewport.height * 25.4) / 72).toFixed(2);

  // Render at 3x scale (~216 DPI on 1:1 card PDFs, higher for large pages)
  const viewport = page.getViewport({ scale: 3 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);

  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport }).promise;

  const dataUrl = canvas.toDataURL('image/png');
  return {
    fileName,
    sourceType: 'pdf',
    dataUrl,
    pixelWidth: canvas.width,
    pixelHeight: canvas.height,
    pdfPageWidthMm,
    pdfPageHeightMm,
    aspectRatio: canvas.height > 0 ? canvas.width / canvas.height : 1.586,
  };
}

/**
 * Validates a background image or rasterized PDF against the target physical card dimensions.
 * Uses 300 DPI as the recommended print-quality target.
 */
export function validateBackgroundForCard(asset, cardWidthMm, cardHeightMm) {
  if (!asset || !cardWidthMm || !cardHeightMm || cardWidthMm <= 0 || cardHeightMm <= 0) {
    return null;
  }

  const widthIn = cardWidthMm / 25.4;
  const heightIn = cardHeightMm / 25.4;

  const dpiX = Math.round(asset.pixelWidth / widthIn);
  const dpiY = Math.round(asset.pixelHeight / heightIn);
  const effectiveDpi = Math.min(dpiX, dpiY);

  const recommendedMinPxWidth = Math.round(widthIn * 300);
  const recommendedMinPxHeight = Math.round(heightIn * 300);

  const imageRatio = asset.pixelHeight > 0 ? asset.pixelWidth / asset.pixelHeight : 1;
  const cardRatio = cardWidthMm / cardHeightMm;
  const ratioDiffPct = Math.abs(imageRatio - cardRatio) / cardRatio;

  const hasAspectMismatch = ratioDiffPct > 0.03;
  const isLowResolution = effectiveDpi < 300;
  const issues = [];

  if (hasAspectMismatch) {
    issues.push(
      `Aspect ratio mismatch: background is ${asset.pixelWidth}×${asset.pixelHeight}px (ratio ${imageRatio.toFixed(2)}), while card size ${cardWidthMm}×${cardHeightMm} mm has ratio ${cardRatio.toFixed(2)}. Potential stretching or cropping may occur.`
    );
  }

  if (isLowResolution) {
    issues.push(
      `Low resolution (${effectiveDpi} DPI): recommended minimum for 300 DPI print quality at ${cardWidthMm}×${cardHeightMm} mm is ${recommendedMinPxWidth}×${recommendedMinPxHeight}px (uploaded: ${asset.pixelWidth}×${asset.pixelHeight}px).`
    );
  }

  if (asset.sourceType === 'pdf' && asset.pdfPageWidthMm && asset.pdfPageHeightMm) {
    const pdfSizeDiff =
      Math.abs(asset.pdfPageWidthMm - cardWidthMm) > 2 ||
      Math.abs(asset.pdfPageHeightMm - cardHeightMm) > 2;
    if (pdfSizeDiff) {
      issues.push(
        `PDF page size is ${asset.pdfPageWidthMm}×${asset.pdfPageHeightMm} mm, which differs from target card size ${cardWidthMm}×${cardHeightMm} mm.`
      );
    }
  }

  return {
    status: issues.length === 0 ? 'suitable' : 'warning',
    effectiveDpi,
    dpiX,
    dpiY,
    recommendedMinPxWidth,
    recommendedMinPxHeight,
    imageRatio: +imageRatio.toFixed(3),
    cardRatio: +cardRatio.toFixed(3),
    hasAspectMismatch,
    isLowResolution,
    issues,
  };
}
