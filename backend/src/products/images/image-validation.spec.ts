import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import {
  detectImageType,
  MAX_IMAGE_BYTES,
  validateImageFile,
  type UploadedFileLike,
} from './image-validation.js';

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]);
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(20),
]);
const WEBP = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.alloc(4),
  Buffer.from('WEBP', 'ascii'),
  Buffer.alloc(8),
]);

const file = (over: Partial<UploadedFileLike> = {}): UploadedFileLike => ({
  originalname: 'photo.jpg',
  mimetype: 'image/jpeg',
  size: JPEG.length,
  buffer: JPEG,
  ...over,
});

describe('detectImageType', () => {
  it('recognises JPEG, PNG and WebP by their first bytes', () => {
    expect(detectImageType(JPEG)).toBe('image/jpeg');
    expect(detectImageType(PNG)).toBe('image/png');
    expect(detectImageType(WEBP)).toBe('image/webp');
  });
  it('returns null for anything else', () => {
    expect(detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(detectImageType(Buffer.from('GIF89a......'))).toBeNull();
    expect(detectImageType(Buffer.alloc(0))).toBeNull();
  });
});

describe('validateImageFile', () => {
  it('accepts a real JPEG, including the .jpeg extension', () => {
    expect(validateImageFile(file())).toEqual({ mime: 'image/jpeg', ext: 'jpg' });
    expect(validateImageFile(file({ originalname: 'PHOTO.JPEG' })).ext).toBe('jpg');
  });
  it('accepts PNG and WebP', () => {
    expect(validateImageFile(file({ originalname: 'a.png', mimetype: 'image/png', buffer: PNG, size: PNG.length })).ext).toBe('png');
    expect(validateImageFile(file({ originalname: 'a.webp', mimetype: 'image/webp', buffer: WEBP, size: WEBP.length })).ext).toBe('webp');
  });
  it('rejects a missing or empty file', () => {
    expect(() => validateImageFile(undefined)).toThrow(BadRequestException);
    expect(() => validateImageFile(file({ size: 0, buffer: Buffer.alloc(0) }))).toThrow(/empty/);
  });
  it('rejects files over 5 MB with 413', () => {
    expect(() => validateImageFile(file({ size: MAX_IMAGE_BYTES + 1 }))).toThrow(PayloadTooLargeException);
  });
  it.each(['image/svg+xml', 'image/gif', 'application/pdf', 'text/html', 'constructor'])(
    'rejects declared type %s',
    (mimetype) => {
      expect(() => validateImageFile(file({ mimetype }))).toThrow(BadRequestException);
    },
  );
  it('rejects a mismatching or double extension', () => {
    expect(() => validateImageFile(file({ originalname: 'photo.png' }))).toThrow(/extension/);
    expect(() => validateImageFile(file({ originalname: 'photo.jpg.php' }))).toThrow(/extension/);
    expect(() => validateImageFile(file({ originalname: 'photo' }))).toThrow(/extension/);
  });
  it('rejects content that is not the declared type (spoofed Content-Type)', () => {
    const html = Buffer.from('<html><script>alert(1)</script></html>');
    expect(() => validateImageFile(file({ buffer: html, size: html.length }))).toThrow(/content/);
    expect(() => validateImageFile(file({ buffer: PNG, size: PNG.length }))).toThrow(/content/);
  });
});
