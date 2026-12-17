import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StorageClient } from '@supabase/storage-js';

const PLACEHOLDER_KEYS = new Set(['', 'change-me', 'changeme']);

/**
 * Thin wrapper around Supabase Storage. It uses the service-role key, which bypasses
 * Row Level Security, so it must only ever run on the backend. Controllers decide who may call it.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly bucket: string;
  private readonly baseUrl: string | null;
  private readonly client: StorageClient | null;

  constructor(config: ConfigService) {
    const url = (config.get<string>('SUPABASE_URL') ?? '').trim().replace(/\/+$/, '');
    const key = (config.get<string>('SUPABASE_SERVICE_ROLE_KEY') ?? '').trim();
    this.bucket = config.get<string>('SUPABASE_BUCKET') ?? 'product-images';

    const configured =
      /^https:\/\/[^/]+\.supabase\.co$/.test(url) &&
      !PLACEHOLDER_KEYS.has(key.toLowerCase());

    if (configured) {
      this.baseUrl = url;
      this.client = new StorageClient(`${url}/storage/v1`, {
        apikey: key,
        Authorization: `Bearer ${key}`,
      });
    } else {
      this.baseUrl = null;
      this.client = null;
      this.logger.warn(
        'Supabase Storage is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY). Image upload endpoints will return 503.',
      );
    }
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  /** Uploads a new object (never overwrites) and returns its public URL. */
  async upload(path: string, body: Buffer, contentType: string): Promise<string> {
    const client = this.requireClient();
    const { error } = await client
      .from(this.bucket)
      .upload(path, body, { contentType, upsert: false, cacheControl: '31536000' });
    if (error) {
      this.logger.error(`Upload failed for ${path}: ${error.message}`);
      throw new ServiceUnavailableException('Could not store the image. Please try again.');
    }
    return this.publicUrl(path);
  }

  async remove(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    const client = this.requireClient();
    const { error } = await client.from(this.bucket).remove(paths);
    if (error) {
      // Callers treat removal as best-effort: a leftover file is harmless, a failed request is not.
      this.logger.warn(`Could not remove ${paths.length} object(s): ${error.message}`);
    }
  }

  publicUrl(path: string): string {
    this.requireClient();
    return `${this.baseUrl}/storage/v1/object/public/${this.bucket}/${path}`;
  }

  /** Returns the object path for one of our own public URLs, or null for any other URL. */
  pathFromPublicUrl(url: string): string | null {
    if (!this.baseUrl) return null;
    const prefix = `${this.baseUrl}/storage/v1/object/public/${this.bucket}/`;
    return url.startsWith(prefix) ? url.slice(prefix.length) : null;
  }

  private requireClient(): StorageClient {
    if (!this.client) {
      throw new ServiceUnavailableException('Image storage is not configured');
    }
    return this.client;
  }
}
