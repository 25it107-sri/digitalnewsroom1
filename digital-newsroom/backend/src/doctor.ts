import 'dotenv/config';
import { preflight } from './lib/preflight';
import { prisma, prismaReady } from './lib/prisma';

/** `npm run doctor` - says exactly what is missing, and exits non-zero if blocked. */
async function main() {
  console.log('Checking the newsroom backend…\n');
  console.log(`  DATABASE_URL  ${process.env.DATABASE_URL ? 'set' : 'MISSING — copy .env.example to .env'}`);
  console.log(`  JWT_SECRET    ${process.env.JWT_SECRET ? 'set' : 'missing — using an insecure development default'}`);
  console.log(`  Prisma client ${prismaReady() ? 'generated' : 'NOT generated — run "npm run prisma:generate"'}`);

  const problem = await preflight();
  if (problem) {
    console.error(`\n  Database: ${problem.message}`);
    console.error(`  Fix:      ${problem.hint}\n`);
    process.exit(1);
  }

  const [roles, users, stories] = await Promise.all([
    prisma.role.count(),
    prisma.user.count(),
    prisma.story.count(),
  ]);
  console.log(`  Database      reachable, migrations applied`);
  console.log(`  Seed data     ${roles} roles, ${users} users, ${stories} stories`);
  if (users === 0) console.log('\n  No users yet. Run "npm run seed" to load the demo newsroom.');
  else console.log('\n  Everything checks out. Start the API with "npm run dev".');
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
