import {
  BadRequestException,
  PayloadTooLargeException,
} from '@nestjs/common';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGES_PER_PRODUCT = 8;

export type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

/** Allowed types, and the file extensions each one may use. */
export const ALLOWED_IMAGES: Record<ImageMime, { ext: string; extensions: string[] }> = {
  'image/jpeg': { ext: 'jpg', extensions: ['jpg', 'jpeg'] },
  'image/png': { ext: 'png', extensions: ['png'] },
  'image/webp': { ext: 'webp', extensions: ['webp'] },
};

/**
 * Identifies the real image type from the first bytes ("magic numbers").
 * The Content-Type header and the file name are chosen by the client and can lie, the bytes cannot.
 */
export function detectImageType(buf: Buffer): ImageMime | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buf.length >= 8 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export interface UploadedFileLike {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/** Throws a 400/413 unless the file is a real JPEG, PNG or WebP under the size limit. */
export function validateImageFile(
  file: UploadedFileLike | undefined,
): { mime: ImageMime; ext: string } {
  if (!file) {
    throw new BadRequestException('No file uploaded. Send it as multipart/form-data in the "file" field.');
  }
  if (file.size === 0 || file.buffer.length === 0) {
    throw new BadRequestException('The uploaded file is empty.');
  }
  if (file.size > MAX_IMAGE_BYTES || file.buffer.length > MAX_IMAGE_BYTES) {
    throw new PayloadTooLargeException('Image is too large. Maximum size is 5 MB.');
  }

  const declared = file.mimetype.toLowerCase();
  if (!Object.hasOwn(ALLOWED_IMAGES, declared)) {
    throw new BadRequestException('Only JPEG, PNG and WebP images are allowed.');
  }
  const mime = declared as ImageMime;

  const extension = file.originalname.includes('.')
    ? file.originalname.split('.').pop()!.toLowerCase()
    : '';
  if (!ALLOWED_IMAGES[mime].extensions.includes(extension)) {
    throw new BadRequestException('File extension does not match the image type.');
  }

  if (detectImageType(file.buffer) !== mime) {
    throw new BadRequestException('File content does not match its image type.');
  }
  return { mime, ext: ALLOWED_IMAGES[mime].ext };
}
