import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { StorageService } from './storage.service.js';

const config = (values: Record<string, string>) =>
  ({ get: (k: string) => values[k] }) as unknown as ConfigService;

describe('StorageService', () => {
  it('is not configured with placeholder values and refuses to upload (503)', async () => {
    const s = new StorageService(
      config({ SUPABASE_URL: 'https://YOUR_PROJECT.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'change-me' }),
    );
    expect(s.isConfigured).toBe(false);
    await expect(s.upload('a.png', Buffer.from('x'), 'image/png')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(() => s.publicUrl('a.png')).toThrow(ServiceUnavailableException);
    expect(s.pathFromPublicUrl('https://x.supabase.co/storage/v1/object/public/product-images/a.png')).toBeNull();
  });

  it('rejects a non-supabase URL', () => {
    const s = new StorageService(
      config({ SUPABASE_URL: 'http://evil.example.com', SUPABASE_SERVICE_ROLE_KEY: 'a-real-looking-key' }),
    );
    expect(s.isConfigured).toBe(false);
  });

  describe('when configured', () => {
    const s = new StorageService(
      config({ SUPABASE_URL: 'https://abc123.supabase.co/', SUPABASE_SERVICE_ROLE_KEY: 'a-real-looking-key' }),
    );
    it('builds public URLs and maps them back to object paths', () => {
      expect(s.isConfigured).toBe(true);
      const url = s.publicUrl('products/p1/x.jpg');
      expect(url).toBe('https://abc123.supabase.co/storage/v1/object/public/product-images/products/p1/x.jpg');
      expect(s.pathFromPublicUrl(url)).toBe('products/p1/x.jpg');
    });
    it('only maps its own bucket URLs back to paths', () => {
      expect(s.pathFromPublicUrl('https://other.supabase.co/storage/v1/object/public/product-images/a.jpg')).toBeNull();
      expect(s.pathFromPublicUrl('https://abc123.supabase.co/storage/v1/object/public/other-bucket/a.jpg')).toBeNull();
      expect(s.pathFromPublicUrl('https://example.com/a.jpg')).toBeNull();
    });
  });
});
