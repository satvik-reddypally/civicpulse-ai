import sharp from 'sharp';

export interface NormalizedImage {
  buffer: Buffer;
  mimeType: string;
  normalized: boolean;
}

/**
 * Gives every photo the same shape before it reaches the model: upright, at most 1280 px on the
 * long side, JPEG at quality 80. That keeps the request small (faster upload, fewer image tokens,
 * less time for the model) and strips camera metadata such as GPS coordinates. If the photo
 * cannot be decoded (for example some HEIC files), the original is passed through untouched.
 */
export async function normalizeImage(input: Buffer, mimeType: string): Promise<NormalizedImage> {
  try {
    const buffer = await sharp(input, { failOn: 'none' })
      .rotate()
      .resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
    return { buffer, mimeType: 'image/jpeg', normalized: true };
  } catch {
    return { buffer: input, mimeType, normalized: false };
  }
}
