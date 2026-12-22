export interface CompressedImageResult {
  file: File;
  blob: Blob;
  width: number;
  height: number;
  originalSize: number;
  compressedSize: number;
}

const MAX_WIDTH = 1200;
const WEBP_QUALITY = 0.85;

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gagal membaca file gambar. Pastikan format gambar valid.'));
    };

    img.src = objectUrl;
  });
}

function canvasToWebpBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal mengompresi gambar ke format WebP.'));
          return;
        }
        resolve(blob);
      },
      'image/webp',
      quality
    );
  });
}

/**
 * Mengompresi gambar di sisi klien via HTML <canvas>:
 * - Lebar maksimal 1200px (rasio aspek dipertahankan, tidak memperbesar gambar kecil)
 * - Format output image/webp dengan kualitas 0.85
 */
export async function compressImageToWebp(
  sourceFile: File,
  maxWidth = MAX_WIDTH,
  quality = WEBP_QUALITY
): Promise<CompressedImageResult> {
  const img = await loadImageFromFile(sourceFile);

  const naturalWidth = img.naturalWidth || img.width;
  const naturalHeight = img.naturalHeight || img.height;

  if (!naturalWidth || !naturalHeight) {
    throw new Error('Dimensi gambar tidak valid.');
  }

  const targetWidth = naturalWidth > maxWidth ? maxWidth : naturalWidth;
  const targetHeight = Math.round((naturalHeight * targetWidth) / naturalWidth);

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung Canvas 2D untuk kompresi gambar.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const blob = await canvasToWebpBlob(canvas, quality);
  const baseName = sourceFile.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
  const outputFile = new File([blob], `${baseName || 'soal'}.webp`, {
    type: 'image/webp',
    lastModified: Date.now(),
  });

  return {
    file: outputFile,
    blob,
    width: targetWidth,
    height: targetHeight,
    originalSize: sourceFile.size,
    compressedSize: blob.size,
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
