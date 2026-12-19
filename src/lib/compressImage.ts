import { MAX_UPLOAD_BYTES } from "@/types/analysis";

/* ═══════════════════════════════════════════════════════════════════════
 * Client-side photo compression (SPEC §3): longest side ≤ 1200 px, JPEG
 * quality 0.75, target < 350 KB. Re-encoding through <canvas> also drops
 * the photo's EXIF metadata (GPS location, device) before upload.
 * ═══════════════════════════════════════════════════════════════════════ */

export const COMPRESSION_SETTINGS = {
  maxDimension: 1200,
  initialQuality: 0.75,
  minQuality: 0.5,
  targetBytes: 350 * 1024,
  maxAttempts: 8,
} as const;

export type ImageCompressionErrorCode = "not_an_image" | "unreadable" | "too_large";

export class ImageCompressionError extends Error {
  constructor(
    readonly code: ImageCompressionErrorCode,
    readonly messagePtBr: string,
  ) {
    super(code);
    this.name = "ImageCompressionError";
  }
}

export interface CompressedImage {
  blob: Blob;
  width: number;
  height: number;
  originalBytes: number;
  /** True when the browser could not decode the format (e.g. HEIC outside Safari) and the original is sent as-is. */
  passthrough: boolean;
}

/** Scales (width, height) to fit inside a square of `maxDimension`, never enlarging. */
export function fitWithin(width: number, height: number, maxDimension: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxDimension) return { width: Math.round(width), height: Math.round(height) };
  const scale = maxDimension / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Next (quality, scale) step when the output is still above the size target. */
export function nextCompressionStep(quality: number, scale: number): { quality: number; scale: number } {
  if (quality - 0.1 >= COMPRESSION_SETTINGS.minQuality - 1e-9) {
    return { quality: Math.round((quality - 0.1) * 100) / 100, scale };
  }
  return { quality, scale: Math.round(scale * 0.8 * 100) / 100 };
}

const HEIC_TYPES = new Set(["image/heic", "image/heif"]);

function isHeic(file: File): boolean {
  return HEIC_TYPES.has(file.type) || /\.hei[cf]$/i.test(file.name);
}

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      /* fall back to <img> decoding below */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob failed"))), "image/jpeg", quality);
  });
}

export async function compressImage(file: File): Promise<CompressedImage> {
  if (file.type && !file.type.startsWith("image/")) {
    throw new ImageCompressionError("not_an_image", "Esse arquivo não é uma foto. Escolha uma imagem (JPG, PNG ou HEIC).");
  }

  let decoded: DecodedImage;
  try {
    decoded = await decodeImage(file);
  } catch {
    if (isHeic(file) && file.size <= MAX_UPLOAD_BYTES) {
      return { blob: file, width: 0, height: 0, originalBytes: file.size, passthrough: true };
    }
    throw new ImageCompressionError(
      "unreadable",
      "Não conseguimos abrir essa foto no seu celular. Tente tirar outra foto ou escolher uma imagem JPG ou PNG.",
    );
  }

  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no 2d context");

    let quality: number = COMPRESSION_SETTINGS.initialQuality;
    let scale = 1;
    let blob: Blob | null = null;
    let size = fitWithin(decoded.width, decoded.height, COMPRESSION_SETTINGS.maxDimension);

    for (let attempt = 0; attempt < COMPRESSION_SETTINGS.maxAttempts; attempt++) {
      size = fitWithin(decoded.width, decoded.height, COMPRESSION_SETTINGS.maxDimension * scale);
      canvas.width = size.width;
      canvas.height = size.height;
      // JPEG has no transparency: paint white first so transparent PNG areas don't turn black.
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, size.width, size.height);
      context.drawImage(decoded.source, 0, 0, size.width, size.height);
      blob = await canvasToJpeg(canvas, quality);
      if (blob.size <= COMPRESSION_SETTINGS.targetBytes) break;
      ({ quality, scale } = nextCompressionStep(quality, scale));
    }

    canvas.width = 0;
    canvas.height = 0;

    if (!blob) throw new Error("no output");
    if (blob.size > MAX_UPLOAD_BYTES) {
      throw new ImageCompressionError("too_large", "A foto ficou grande demais mesmo depois de comprimida. Tente uma foto mais próxima do papel.");
    }
    return { blob, width: size.width, height: size.height, originalBytes: file.size, passthrough: false };
  } catch (error) {
    if (error instanceof ImageCompressionError) throw error;
    throw new ImageCompressionError("unreadable", "Não conseguimos preparar essa foto. Tente de novo ou escolha outra imagem.");
  } finally {
    decoded.release();
  }
}
