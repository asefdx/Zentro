import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { BCRYPT_ROUNDS, readAdminInput } from '../src/users/admin-input.js';

/**
 * Creates the first (or another) ADMIN account. Works in production, unlike the dev seed.
 *
 *   ADMIN_EMAIL=owner@shop.example ADMIN_PASSWORD='long random passphrase' npm run admin:create
 *
 * Optional: ADMIN_NAME, ADMIN_PROMOTE=true (turn an EXISTING account into an admin; its password
 * is left alone). The values come from the environment only, so they never appear on a command
 * line argument list. The password is never printed.
 */
async function main(): Promise<void> {
  const input = readAdminInput(process.env);

  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Set DIRECT_URL (or DATABASE_URL) so the script knows which database to use.');
  }
  // Show WHICH database is about to change (host only, never the credentials).
  console.log(`Database host: ${new URL(connectionString).hostname}`);

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const existing = await prisma.user.findUnique({ where: { email: input.email } });

    if (existing) {
      if (existing.role === 'ADMIN') {
        console.log(`${input.email} is already an admin. Nothing changed.`);
        return;
      }
      if (!input.promote) {
        throw new Error(
          `${input.email} already exists as a customer. Run again with ADMIN_PROMOTE=true to make it an admin (its password stays as it is).`,
        );
      }
      await prisma.user.update({ where: { id: existing.id }, data: { role: 'ADMIN' } });
      console.log(`Promoted ${input.email} to admin. Its password was not changed.`);
      return;
    }

    const password = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    await prisma.user.create({
      data: { name: input.name, email: input.email, password, role: 'ADMIN' },
    });
    console.log(`Admin created: ${input.email}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
