import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    // Pooled connection string (Supabase pooler). Connects lazily on first query.
    // The timeouts make a dead connection fail fast (and be replaced) instead of hanging a request
    // for minutes, which is what a connection closed by the pooler looked like before.
    super({
      adapter: new PrismaPg({
        connectionString: process.env.DATABASE_URL,
        max: 10,
        connectionTimeoutMillis: 10_000,
        idleTimeoutMillis: 10_000,
        query_timeout: 25_000,
        keepAlive: true,
      }),
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
