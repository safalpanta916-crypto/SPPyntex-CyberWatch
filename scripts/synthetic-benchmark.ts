/**
 * Separate Test-Environment Scale Benchmark Script (100,000 synthetic records)
 *
 * SAFETY GUARD:
 * - Refuses to run unless ALLOW_SYNTHETIC_BENCHMARK=true is explicitly set.
 * - Marks every inserted row with is_synthetic_test = true and is_published = false.
 * - Public API routes ALWAYS filter WHERE is_synthetic_test = false AND is_published = true.
 * - Use `--cleanup` to remove all synthetic test rows after benchmarking.
 *
 * Usage (in an isolated staging/test database only):
 *   ALLOW_SYNTHETIC_BENCHMARK=true npx tsx scripts/synthetic-benchmark.ts --count=100000
 *   ALLOW_SYNTHETIC_BENCHMARK=true npx tsx scripts/synthetic-benchmark.ts --cleanup
 */
import 'dotenv/config';
import { eq, sql } from 'drizzle-orm';
import { db, pool } from '../src/db/index.ts';
import { cases, sources } from '../src/db/schema.ts';
import { FRAUD_CATEGORIES } from '../src/shared/constants.ts';

if (process.env['ALLOW_SYNTHETIC_BENCHMARK'] !== 'true') {
  console.error(
    'Refusing to run: set ALLOW_SYNTHETIC_BENCHMARK=true ONLY against an isolated test environment.',
  );
  process.exit(1);
}

const isCleanup = process.argv.includes('--cleanup');
const countArg = process.argv.find((a) => a.startsWith('--count='));
const targetCount = Math.min(Math.max(Number(countArg?.split('=')[1] ?? 100000), 1000), 100000);

async function run() {
  if (isCleanup) {
    console.log('Removing all synthetic benchmark rows (is_synthetic_test = true)...');
    const deleted = await db
      .delete(cases)
      .where(eq(cases.isSyntheticTest, true))
      .returning({ id: cases.id });
    console.log(`Removed ${deleted.length} synthetic rows.`);
    return;
  }

  const [firstSource] = await db.select({ id: sources.id }).from(sources).limit(1);
  if (!firstSource) {
    throw new Error('Seed at least one source before running benchmark.');
  }

  const countries = [
    { code: 'NP', name: 'Nepal', region: 'South Asia' },
    { code: 'US', name: 'United States', region: 'North America' },
    { code: 'AU', name: 'Australia', region: 'Oceania' },
    { code: 'GB', name: 'United Kingdom', region: 'Europe' },
    { code: 'SG', name: 'Singapore', region: 'Southeast Asia' },
  ];

  const batchSize = 1000;
  const start = Date.now();
  for (let offset = 0; offset < targetCount; offset += batchSize) {
    const batch = [];
    const limit = Math.min(batchSize, targetCount - offset);
    for (let i = 0; i < limit; i += 1) {
      const idx = offset + i + 1;
      const country = countries[idx % countries.length];
      const cat = FRAUD_CATEGORIES[idx % FRAUD_CATEGORIES.length].key;
      const year = 2018 + (idx % 8);
      batch.push({
        recordId: `SYNTH-${year}-${String(idx).padStart(6, '0')}`,
        title: `[SYNTHETIC TEST] Indexed benchmark record #${idx}`,
        countryCode: country.code,
        countryName: country.name,
        region: country.region,
        publicationDate: `${year}-01-15`,
        year,
        category: cat,
        recordType: 'official_warning',
        claimStatus: 'official_warning',
        reviewStatus: 'draft',
        summary: 'Synthetic benchmark record strictly excluded from public archive queries.',
        sourceReports: 'Generated solely for PostgreSQL index performance verification.',
        remainsUnknown: 'Not a real incident.',
        sourceId: firstSource.id,
        sourceUrl: 'https://example.invalid/synthetic-test-only',
        isPublished: false,
        isSyntheticTest: true,
        dedupeHash: `synth-bench-${idx}-${firstSource.id}`,
      });
    }
    await db.insert(cases).values(batch).onConflictDoNothing();
    if ((offset + limit) % 10000 === 0 || offset + limit === targetCount) {
      console.log(`Inserted ${offset + limit}/${targetCount} synthetic rows...`);
    }
  }

  const queryStart = Date.now();
  const sample = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(cases)
    .where(sql`is_synthetic_test = true AND country_code = 'NP' AND year = 2024`);
  const elapsed = Date.now() - queryStart;
  console.log(`Benchmark done in ${((Date.now() - start) / 1000).toFixed(1)}s. Filtered count=${sample[0]?.count} in ${elapsed}ms.`);
}

run()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
