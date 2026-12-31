import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { and, asc, desc, eq, ilike, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  aggregateStatistics,
  auditLogs,
  cases,
  correctionRequests,
  importJobs,
  safetyGuides,
  sources,
} from './src/db/schema.ts';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  ARCHIVE_TARGET_RECORDS,
  FRAUD_CATEGORIES,
  NEPAL_REPORTING_RESOURCES,
} from './src/shared/constants.ts';
import {
  runSourceFeedImport,
  runStructuredBatchImport,
} from './src/server/importer.ts';
import {
  computeDedupeHash,
  generateRecordId,
  parseDateToYear,
  safeCsvCell,
} from './src/server/utils.ts';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Prevent clickjacking while keeping AI Studio preview iframe compatibility intact
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const safeUrlSchema = z
  .string()
  .trim()
  .url()
  .refine((v) => {
    const p = new URL(v).protocol;
    return p === 'https:' || p === 'http:';
  }, 'URL must use http or https');

const categoryKeys = FRAUD_CATEGORIES.map((c) => c.key) as [string, ...string[]];

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function dbErrorMessage(err: unknown): string {
  console.error('API database error:', err);
  return 'A database error occurred. Please try again.';
}

// Short-lived facet cache (invalidated immediately on admin mutations)
interface FacetsPayload {
  countries: Array<{ code: string | null; name: string | null; count: number }>;
  years: Array<{ year: number | null; count: number }>;
  sources: Array<{ slug: string; name: string; count: number }>;
}
let cachedFacets: { value: FacetsPayload; expiresAt: number } | null = null;
const FACET_CACHE_TTL_MS = 30_000;

function invalidateFacetCache(): void {
  cachedFacets = null;
}

// Sliding-window rate limiter for public correction/removal submissions
const correctionRateBuckets = new Map<string, number[]>();
const CORRECTION_WINDOW_MS = 10 * 60 * 1000;
const CORRECTION_MAX_PER_WINDOW = 5;

function allowCorrectionSubmission(ipKey: string): boolean {
  const now = Date.now();
  const recent = (correctionRateBuckets.get(ipKey) ?? []).filter((t) => now - t < CORRECTION_WINDOW_MS);
  if (recent.length >= CORRECTION_MAX_PER_WINDOW) {
    correctionRateBuckets.set(ipKey, recent);
    return false;
  }
  recent.push(now);
  correctionRateBuckets.set(ipKey, recent);
  if (correctionRateBuckets.size > 5000) {
    correctionRateBuckets.clear();
  }
  return true;
}

// ============================================================================
// PUBLIC API ROUTES (No authentication required)
// ============================================================================

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'SPPyntex CyberWatch' });
});

app.get('/api/overview', async (_req, res) => {
  try {
    const publicWhere = and(eq(cases.isPublished, true), eq(cases.isSyntheticTest, false));

    const [
      totalsRows,
      latestSourceRows,
      byYear,
      byCategory,
      recentAlerts,
      featuredNepal,
      aggSummaryRows,
    ] = await Promise.all([
      db
        .select({
          publishedCases: sql<number>`count(*)::int`,
          countriesRepresented: sql<number>`count(DISTINCT ${cases.countryCode})::int`,
          categoriesRepresented: sql<number>`count(DISTINCT ${cases.category})::int`,
          documentedCases: sql<number>`count(*) FILTER (WHERE ${cases.recordType} = 'documented_case')::int`,
          officialWarnings: sql<number>`count(*) FILTER (WHERE ${cases.recordType} = 'official_warning')::int`,
          unverifiedLeads: sql<number>`count(*) FILTER (WHERE ${cases.recordType} = 'unverified_lead')::int`,
        })
        .from(cases)
        .where(publicWhere),
      db
        .select({
          latestCheck: sql<string | null>`max(${sources.lastSuccessfulCheckAt})::text`,
          sourceCount: sql<number>`count(*)::int`,
          estimatedEligibleTotal: sql<number>`coalesce(sum(${sources.estimatedAvailableRecords}), 0)::int`,
        })
        .from(sources),
      db
        .select({
          year: cases.year,
          count: sql<number>`count(*)::int`,
        })
        .from(cases)
        .where(and(publicWhere, sql`${cases.year} IS NOT NULL`))
        .groupBy(cases.year)
        .orderBy(asc(cases.year)),
      db
        .select({
          category: cases.category,
          count: sql<number>`count(*)::int`,
        })
        .from(cases)
        .where(publicWhere)
        .groupBy(cases.category)
        .orderBy(desc(sql`count(*)`)),
      db
        .select({
          recordId: cases.recordId,
          title: cases.title,
          summary: cases.summary,
          countryCode: cases.countryCode,
          countryName: cases.countryName,
          region: cases.region,
          publicationDate: cases.publicationDate,
          category: cases.category,
          recordType: cases.recordType,
          claimStatus: cases.claimStatus,
          sourceUrl: cases.sourceUrl,
          sourceName: sources.name,
          lastCheckedAt: sources.lastSuccessfulCheckAt,
        })
        .from(cases)
        .innerJoin(sources, eq(cases.sourceId, sources.id))
        .where(publicWhere)
        .orderBy(desc(cases.publicationDate), desc(cases.id))
        .limit(5),
      db
        .select({
          recordId: cases.recordId,
          title: cases.title,
          summary: cases.summary,
          publicationDate: cases.publicationDate,
          category: cases.category,
          claimStatus: cases.claimStatus,
          sourceName: sources.name,
          sourceUrl: cases.sourceUrl,
        })
        .from(cases)
        .innerJoin(sources, eq(cases.sourceId, sources.id))
        .where(and(publicWhere, eq(cases.countryCode, 'NP')))
        .orderBy(desc(cases.isNepalFeatured), desc(cases.publicationDate))
        .limit(4),
      db
        .select({
          count: sql<number>`count(*)::int`,
        })
        .from(aggregateStatistics)
        .where(eq(aggregateStatistics.isSyntheticTest, false)),
    ]);

    const totals = totalsRows[0];
    const latestSource = latestSourceRows[0];
    const aggSummary = aggSummaryRows[0];

    res.json({
      metrics: {
        publishedCases: totals?.publishedCases ?? 0,
        countriesRepresented: totals?.countriesRepresented ?? 0,
        categoriesRepresented: totals?.categoriesRepresented ?? 0,
        documentedCases: totals?.documentedCases ?? 0,
        officialWarnings: totals?.officialWarnings ?? 0,
        unverifiedLeads: totals?.unverifiedLeads ?? 0,
        sourceCount: latestSource?.sourceCount ?? 0,
        latestSourceUpdate: latestSource?.latestCheck ?? null,
        aggregateMetricsCount: aggSummary?.count ?? 0,
        archiveTarget: ARCHIVE_TARGET_RECORDS,
        estimatedEligibleFromCurrentSources: latestSource?.estimatedEligibleTotal ?? 0,
      },
      byYear,
      byCategory,
      recentAlerts,
      featuredNepal,
    });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.get('/api/cases', async (req, res) => {
  try {
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().slice(0, 160) : '';
    const country = typeof req.query['country'] === 'string' ? req.query['country'].trim().toUpperCase().slice(0, 2) : '';
    const yearParam = typeof req.query['year'] === 'string' ? Number(req.query['year']) : NaN;
    const category = typeof req.query['category'] === 'string' ? req.query['category'].trim() : '';
    const sourceSlug = typeof req.query['source'] === 'string' ? req.query['source'].trim() : '';
    const recordType = typeof req.query['recordType'] === 'string' ? req.query['recordType'].trim() : '';
    const claimStatus = typeof req.query['claimStatus'] === 'string' ? req.query['claimStatus'].trim() : '';
    const scope = typeof req.query['scope'] === 'string' ? req.query['scope'].trim() : '';
    const sort = typeof req.query['sort'] === 'string' ? req.query['sort'].trim() : 'date_desc';

    const requestedPage = Math.max(1, Number.parseInt(String(req.query['page'] ?? '1'), 10) || 1);
    const pageSize = Math.min(50, Math.max(5, Number.parseInt(String(req.query['pageSize'] ?? '12'), 10) || 12));

    const conditions = [eq(cases.isPublished, true), eq(cases.isSyntheticTest, false)];

    if (country) {
      conditions.push(eq(cases.countryCode, country));
    }
    if (scope === 'nepal') {
      conditions.push(eq(cases.countryCode, 'NP'));
    } else if (scope === 'international') {
      conditions.push(or(ne(cases.countryCode, 'NP'), sql`${cases.countryCode} IS NULL`)!);
    }
    if (Number.isInteger(yearParam) && yearParam >= 1990 && yearParam <= 2100) {
      conditions.push(eq(cases.year, yearParam));
    }
    if (category) {
      conditions.push(eq(cases.category, category));
    }
    if (sourceSlug) {
      conditions.push(eq(sources.slug, sourceSlug));
    }
    if (recordType) {
      conditions.push(eq(cases.recordType, recordType));
    }
    if (claimStatus) {
      conditions.push(eq(cases.claimStatus, claimStatus));
    }
    const ftsExpr = sql`to_tsvector('english', coalesce(${cases.title}, '') || ' ' || coalesce(${cases.summary}, '') || ' ' || coalesce(${cases.sourceReports}, '') || ' ' || coalesce(${cases.countryName}, ''))`;
    if (q) {
      const prefixPattern = `${q}%`;
      conditions.push(
        or(
          sql`${ftsExpr} @@ plainto_tsquery('english', ${q})`,
          ilike(cases.recordId, prefixPattern),
          ilike(sources.name, `%${q}%`),
        )!,
      );
    }

    const whereClause = and(...conditions);

    const [countRow] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(cases)
      .innerJoin(sources, eq(cases.sourceId, sources.id))
      .where(whereClause);

    const total = countRow?.total ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const offset = (page - 1) * pageSize;

    const orderBy =
      sort === 'date_asc'
        ? [asc(cases.publicationDate), asc(cases.id)]
        : sort === 'relevance' && q
          ? [
              desc(sql`ts_rank(${ftsExpr}, plainto_tsquery('english', ${q}))`),
              desc(cases.publicationDate),
            ]
          : [desc(cases.publicationDate), desc(cases.id)];

    const items = await db
      .select({
        recordId: cases.recordId,
        title: cases.title,
        countryCode: cases.countryCode,
        countryName: cases.countryName,
        region: cases.region,
        provinceDistrict: cases.provinceDistrict,
        incidentDate: cases.incidentDate,
        publicationDate: cases.publicationDate,
        year: cases.year,
        category: cases.category,
        recordType: cases.recordType,
        claimStatus: cases.claimStatus,
        reviewStatus: cases.reviewStatus,
        summary: cases.summary,
        sourceUrl: cases.sourceUrl,
        sourceSlug: sources.slug,
        sourceName: sources.name,
        sourceLastCheckedAt: sources.lastSuccessfulCheckAt,
        lastCheckedAt: cases.lastCheckedAt,
      })
      .from(cases)
      .innerJoin(sources, eq(cases.sourceId, sources.id))
      .where(whereClause)
      .orderBy(...orderBy)
      .limit(pageSize)
      .offset(offset);

    let facets: FacetsPayload;
    if (cachedFacets && cachedFacets.expiresAt > Date.now()) {
      facets = cachedFacets.value;
    } else {
      const publicOnly = and(eq(cases.isPublished, true), eq(cases.isSyntheticTest, false));
      const [countryFacets, yearFacets, sourceFacets] = await Promise.all([
        db
          .select({
            code: cases.countryCode,
            name: cases.countryName,
            count: sql<number>`count(*)::int`,
          })
          .from(cases)
          .where(and(publicOnly, sql`${cases.countryCode} IS NOT NULL`))
          .groupBy(cases.countryCode, cases.countryName)
          .orderBy(asc(cases.countryName)),
        db
          .select({
            year: cases.year,
            count: sql<number>`count(*)::int`,
          })
          .from(cases)
          .where(and(publicOnly, sql`${cases.year} IS NOT NULL`))
          .groupBy(cases.year)
          .orderBy(desc(cases.year)),
        db
          .select({
            slug: sources.slug,
            name: sources.name,
            count: sql<number>`count(${cases.id})::int`,
          })
          .from(sources)
          .leftJoin(cases, and(eq(cases.sourceId, sources.id), eq(cases.isPublished, true), eq(cases.isSyntheticTest, false)))
          .groupBy(sources.id, sources.slug, sources.name)
          .orderBy(asc(sources.name)),
      ]);
      facets = { countries: countryFacets, years: yearFacets, sources: sourceFacets };
      cachedFacets = { value: facets, expiresAt: Date.now() + FACET_CACHE_TTL_MS };
    }

    res.json({
      items,
      total,
      page,
      pageSize,
      totalPages,
      facets,
    });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.get('/api/cases/:recordId', async (req, res) => {
  try {
    const recordId = String(req.params['recordId'] ?? '').trim().toUpperCase();
    if (!recordId || recordId.length > 64) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }

    const [record] = await db
      .select({
        recordId: cases.recordId,
        title: cases.title,
        countryCode: cases.countryCode,
        countryName: cases.countryName,
        region: cases.region,
        provinceDistrict: cases.provinceDistrict,
        incidentDate: cases.incidentDate,
        publicationDate: cases.publicationDate,
        year: cases.year,
        category: cases.category,
        recordType: cases.recordType,
        claimStatus: cases.claimStatus,
        reviewStatus: cases.reviewStatus,
        summary: cases.summary,
        sourceReports: cases.sourceReports,
        remainsUnknown: cases.remainsUnknown,
        sourceUrl: cases.sourceUrl,
        sourcePublishedAt: cases.sourcePublishedAt,
        lastCheckedAt: cases.lastCheckedAt,
        alternateSourceUrls: cases.alternateSourceUrls,
        correctionsNote: cases.correctionsNote,
        sourceName: sources.name,
        sourceSlug: sources.slug,
        sourceOfficialUrl: sources.officialUrl,
        sourceAttribution: sources.attributionRequired,
        sourceReuseTerms: sources.reuseTerms,
        sourceLastSuccessfulCheck: sources.lastSuccessfulCheckAt,
      })
      .from(cases)
      .innerJoin(sources, eq(cases.sourceId, sources.id))
      .where(
        and(
          eq(cases.recordId, recordId),
          eq(cases.isPublished, true),
          eq(cases.isSyntheticTest, false),
        ),
      )
      .limit(1);

    if (!record) {
      res.status(404).json({ error: 'Published record not found.' });
      return;
    }

    const related = await db
      .select({
        recordId: cases.recordId,
        title: cases.title,
        countryName: cases.countryName,
        publicationDate: cases.publicationDate,
        category: cases.category,
        recordType: cases.recordType,
        sourceName: sources.name,
      })
      .from(cases)
      .innerJoin(sources, eq(cases.sourceId, sources.id))
      .where(
        and(
          eq(cases.isPublished, true),
          eq(cases.isSyntheticTest, false),
          ne(cases.recordId, recordId),
          or(
            eq(cases.category, record.category),
            record.countryCode ? eq(cases.countryCode, record.countryCode) : sql`false`,
          ),
        ),
      )
      .orderBy(desc(cases.publicationDate))
      .limit(4);

    res.json({
      record: {
        ...record,
        alternateSourceUrls: safeParseJson<string[]>(record.alternateSourceUrls, []),
        corrections: safeParseJson<Array<{ date: string; note: string }>>(record.correctionsNote, []),
      },
      related,
    });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.get('/api/nepal', async (_req, res) => {
  try {
    const nepalWhere = and(
      eq(cases.isPublished, true),
      eq(cases.isSyntheticTest, false),
      eq(cases.countryCode, 'NP'),
    );

    const items = await db
      .select({
        recordId: cases.recordId,
        title: cases.title,
        provinceDistrict: cases.provinceDistrict,
        publicationDate: cases.publicationDate,
        year: cases.year,
        category: cases.category,
        recordType: cases.recordType,
        claimStatus: cases.claimStatus,
        summary: cases.summary,
        sourceName: sources.name,
        sourceSlug: sources.slug,
        sourceUrl: cases.sourceUrl,
        lastCheckedAt: sources.lastSuccessfulCheckAt,
        isNepalFeatured: cases.isNepalFeatured,
      })
      .from(cases)
      .innerJoin(sources, eq(cases.sourceId, sources.id))
      .where(nepalWhere)
      .orderBy(desc(cases.isNepalFeatured), desc(cases.publicationDate));

    const byCategory = await db
      .select({
        category: cases.category,
        count: sql<number>`count(*)::int`,
      })
      .from(cases)
      .where(nepalWhere)
      .groupBy(cases.category)
      .orderBy(desc(sql`count(*)`));

    const byYear = await db
      .select({
        year: cases.year,
        count: sql<number>`count(*)::int`,
      })
      .from(cases)
      .where(and(nepalWhere, sql`${cases.year} IS NOT NULL`))
      .groupBy(cases.year)
      .orderBy(asc(cases.year));

    const nepalSources = await db
      .select({
        slug: sources.slug,
        name: sources.name,
        officialUrl: sources.officialUrl,
        dataFormat: sources.dataFormat,
        collectionStatus: sources.collectionStatus,
        lastSuccessfulCheckAt: sources.lastSuccessfulCheckAt,
        coverageNotes: sources.coverageNotes,
      })
      .from(sources)
      .where(eq(sources.countryCode, 'NP'));

    const nepalGuides = await db
      .select()
      .from(safetyGuides)
      .where(eq(safetyGuides.audience, 'Nepal'))
      .orderBy(asc(safetyGuides.sortOrder));

    res.json({
      totalRecords: items.length,
      items,
      byCategory,
      byYear,
      sources: nepalSources,
      reportingResources: NEPAL_REPORTING_RESOURCES,
      guides: nepalGuides.map((g) => ({
        ...g,
        warningSigns: safeParseJson<string[]>(g.warningSignsJson, []),
        preventionSteps: safeParseJson<string[]>(g.preventionStepsJson, []),
        responseSteps: safeParseJson<string[]>(g.responseStepsJson, []),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.get('/api/statistics', async (_req, res) => {
  try {
    const publicWhere = and(eq(cases.isPublished, true), eq(cases.isSyntheticTest, false));

    const byCountry = await db
      .select({
        countryCode: cases.countryCode,
        countryName: cases.countryName,
        archivedCount: sql<number>`count(*)::int`,
        documentedCases: sql<number>`count(*) FILTER (WHERE ${cases.recordType} = 'documented_case')::int`,
        officialWarnings: sql<number>`count(*) FILTER (WHERE ${cases.recordType} = 'official_warning')::int`,
      })
      .from(cases)
      .where(and(publicWhere, sql`${cases.countryCode} IS NOT NULL`))
      .groupBy(cases.countryCode, cases.countryName)
      .orderBy(desc(sql`count(*)`));

    const byYear = await db
      .select({
        year: cases.year,
        officialWarnings: sql<number>`count(*) FILTER (WHERE ${cases.recordType} = 'official_warning')::int`,
        documentedCases: sql<number>`count(*) FILTER (WHERE ${cases.recordType} = 'documented_case')::int`,
        total: sql<number>`count(*)::int`,
      })
      .from(cases)
      .where(and(publicWhere, sql`${cases.year} IS NOT NULL`))
      .groupBy(cases.year)
      .orderBy(asc(cases.year));

    const byCategory = await db
      .select({
        category: cases.category,
        count: sql<number>`count(*)::int`,
      })
      .from(cases)
      .where(publicWhere)
      .groupBy(cases.category)
      .orderBy(desc(sql`count(*)`));

    const byClaimStatus = await db
      .select({
        claimStatus: cases.claimStatus,
        count: sql<number>`count(*)::int`,
      })
      .from(cases)
      .where(publicWhere)
      .groupBy(cases.claimStatus)
      .orderBy(desc(sql`count(*)`));

    const aggregates = await db
      .select({
        id: aggregateStatistics.id,
        statKey: aggregateStatistics.statKey,
        countryCode: aggregateStatistics.countryCode,
        countryName: aggregateStatistics.countryName,
        reportYear: aggregateStatistics.reportYear,
        reportTitle: aggregateStatistics.reportTitle,
        metricName: aggregateStatistics.metricName,
        metricValue: aggregateStatistics.metricValue,
        unit: aggregateStatistics.unit,
        currency: aggregateStatistics.currency,
        categoryBreakdownJson: aggregateStatistics.categoryBreakdownJson,
        sourceUrl: aggregateStatistics.sourceUrl,
        sourceName: sources.name,
        notes: aggregateStatistics.notes,
        publishedDate: aggregateStatistics.publishedDate,
      })
      .from(aggregateStatistics)
      .innerJoin(sources, eq(aggregateStatistics.sourceId, sources.id))
      .where(eq(aggregateStatistics.isSyntheticTest, false))
      .orderBy(desc(aggregateStatistics.reportYear), asc(aggregateStatistics.countryName));

    res.json({
      archiveCounts: {
        byCountry,
        byYear,
        byCategory,
        byClaimStatus,
      },
      aggregateStatistics: aggregates.map((row) => ({
        ...row,
        categoryBreakdown: safeParseJson<Array<Record<string, unknown>>>(row.categoryBreakdownJson, []),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.get('/api/sources', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: sources.id,
        slug: sources.slug,
        name: sources.name,
        countryCode: sources.countryCode,
        countryName: sources.countryName,
        officialUrl: sources.officialUrl,
        hasAutomatedFeed: sql<boolean>`${sources.feedUrl} IS NOT NULL`,
        dataFormat: sources.dataFormat,
        collectionMethod: sources.collectionMethod,
        reuseTerms: sources.reuseTerms,
        attributionRequired: sources.attributionRequired,
        collectionStatus: sources.collectionStatus,
        estimatedAvailableRecords: sources.estimatedAvailableRecords,
        coverageNotes: sources.coverageNotes,
        lastCheckedAt: sources.lastCheckedAt,
        lastSuccessfulCheckAt: sources.lastSuccessfulCheckAt,
        publishedCount: sql<number>`count(${cases.id})::int`,
      })
      .from(sources)
      .leftJoin(
        cases,
        and(eq(cases.sourceId, sources.id), eq(cases.isPublished, true), eq(cases.isSyntheticTest, false)),
      )
      .groupBy(sources.id)
      .orderBy(asc(sources.countryName), asc(sources.name));

    res.json({
      sources: rows,
      archiveTarget: ARCHIVE_TARGET_RECORDS,
    });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.get('/api/safety-guides', async (req, res) => {
  try {
    const audience = typeof req.query['audience'] === 'string' ? req.query['audience'].trim() : '';
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().slice(0, 120) : '';

    const conditions = [];
    if (audience && audience !== 'All') {
      conditions.push(eq(safetyGuides.audience, audience));
    }
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(or(ilike(safetyGuides.title, pattern), ilike(safetyGuides.summary, pattern))!);
    }

    const rows = await db
      .select()
      .from(safetyGuides)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(asc(safetyGuides.sortOrder));

    res.json({
      guides: rows.map((g) => ({
        ...g,
        warningSigns: safeParseJson<string[]>(g.warningSignsJson, []),
        preventionSteps: safeParseJson<string[]>(g.preventionStepsJson, []),
        responseSteps: safeParseJson<string[]>(g.responseStepsJson, []),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

const correctionSubmissionSchema = z.object({
  caseRecordId: z.string().trim().max(64).optional().nullable(),
  requestType: z.enum(['correction', 'removal', 'source_update']),
  reason: z.string().trim().min(15).max(2000),
  evidenceUrl: safeUrlSchema.optional().nullable().or(z.literal('')),
  contactEmail: z.string().trim().email().max(160).optional().nullable().or(z.literal('')),
});

app.post('/api/correction-requests', async (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  if (!allowCorrectionSubmission(clientIp)) {
    res.status(429).json({
      error: 'Too many requests submitted recently. Please wait a few minutes and try again.',
    });
    return;
  }

  const parsed = correctionSubmissionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Please check your request details.',
      issues: parsed.error.issues.map((i) => i.message),
    });
    return;
  }

  try {
    const [created] = await db
      .insert(correctionRequests)
      .values({
        caseRecordId: parsed.data.caseRecordId || null,
        requestType: parsed.data.requestType,
        reason: parsed.data.reason,
        evidenceUrl: parsed.data.evidenceUrl || null,
        contactEmail: parsed.data.contactEmail || null,
        status: 'open',
      })
      .returning({ id: correctionRequests.id, status: correctionRequests.status });

    res.status(201).json({
      message: 'Your request has been logged privately for editorial review.',
      referenceId: created.id,
    });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

// ============================================================================
// AUTHENTICATED USER PROFILE
// ============================================================================

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({
    uid: req.user!.uid,
    email: req.user!.email ?? null,
    displayName: req.user!.name ?? null,
    role: req.userRole ?? 'visitor',
  });
});

// ============================================================================
// PRIVATE ADMINISTRATOR ROUTES (Firebase ID token + admin role enforced)
// ============================================================================

app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
  try {
    const [caseCounts] = await db
      .select({
        approved: sql<number>`count(*) FILTER (WHERE ${cases.reviewStatus} = 'approved' AND ${cases.isPublished} = true)::int`,
        pendingReview: sql<number>`count(*) FILTER (WHERE ${cases.reviewStatus} = 'pending_review')::int`,
        needsInfo: sql<number>`count(*) FILTER (WHERE ${cases.reviewStatus} = 'needs_info')::int`,
        draft: sql<number>`count(*) FILTER (WHERE ${cases.reviewStatus} = 'draft')::int`,
        rejected: sql<number>`count(*) FILTER (WHERE ${cases.reviewStatus} = 'rejected')::int`,
      })
      .from(cases)
      .where(eq(cases.isSyntheticTest, false));

    const [corrCounts] = await db
      .select({
        openCount: sql<number>`count(*) FILTER (WHERE ${correctionRequests.status} IN ('open', 'under_review'))::int`,
      })
      .from(correctionRequests);

    const [syntheticCount] = await db
      .select({
        count: sql<number>`count(*)::int`,
      })
      .from(cases)
      .where(eq(cases.isSyntheticTest, true));

    res.json({
      cases: caseCounts ?? { approved: 0, pendingReview: 0, needsInfo: 0, draft: 0, rejected: 0 },
      openCorrections: corrCounts?.openCount ?? 0,
      syntheticRecordsExcluded: syntheticCount?.count ?? 0,
    });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.get('/api/admin/cases', requireAdmin, async (req, res) => {
  try {
    const status = typeof req.query['status'] === 'string' ? req.query['status'].trim() : '';
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().slice(0, 120) : '';

    const conditions = [eq(cases.isSyntheticTest, false)];
    if (status && status !== 'all') {
      conditions.push(eq(cases.reviewStatus, status));
    }
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(or(ilike(cases.title, pattern), ilike(cases.recordId, pattern))!);
    }

    const rows = await db
      .select({
        id: cases.id,
        recordId: cases.recordId,
        title: cases.title,
        countryCode: cases.countryCode,
        countryName: cases.countryName,
        region: cases.region,
        provinceDistrict: cases.provinceDistrict,
        incidentDate: cases.incidentDate,
        publicationDate: cases.publicationDate,
        year: cases.year,
        category: cases.category,
        recordType: cases.recordType,
        claimStatus: cases.claimStatus,
        reviewStatus: cases.reviewStatus,
        summary: cases.summary,
        sourceReports: cases.sourceReports,
        remainsUnknown: cases.remainsUnknown,
        sourceId: cases.sourceId,
        sourceName: sources.name,
        sourceUrl: cases.sourceUrl,
        isNepalFeatured: cases.isNepalFeatured,
        isPublished: cases.isPublished,
        correctionsNote: cases.correctionsNote,
        reviewedByUid: cases.reviewedByUid,
        reviewedAt: cases.reviewedAt,
        createdAt: cases.createdAt,
        updatedAt: cases.updatedAt,
      })
      .from(cases)
      .innerJoin(sources, eq(cases.sourceId, sources.id))
      .where(and(...conditions))
      .orderBy(desc(cases.updatedAt), desc(cases.id))
      .limit(100);

    res.json({
      items: rows.map((r) => ({
        ...r,
        corrections: safeParseJson<Array<{ date: string; note: string }>>(r.correctionsNote, []),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

const adminCreateCaseSchema = z.object({
  title: z.string().trim().min(6).max(240),
  sourceId: z.number().int().positive(),
  sourceUrl: safeUrlSchema,
  countryCode: z.string().trim().toUpperCase().length(2).optional().nullable().or(z.literal('')),
  countryName: z.string().trim().max(80).optional().nullable(),
  region: z.string().trim().min(2).max(80),
  provinceDistrict: z.string().trim().max(120).optional().nullable(),
  incidentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal('')),
  publicationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal('')),
  category: z.enum(categoryKeys),
  recordType: z.enum(['documented_case', 'official_warning', 'unverified_lead']),
  claimStatus: z.enum(['official_warning', 'reported_incident', 'allegation', 'confirmed_finding']),
  summary: z.string().trim().min(15).max(1600),
  sourceReports: z.string().trim().min(10).max(1600),
  remainsUnknown: z.string().trim().min(6).max(1200),
  isNepalFeatured: z.boolean().optional(),
  approveAndPublish: z.boolean().optional(),
});

app.post('/api/admin/cases', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = adminCreateCaseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid record fields.', issues: parsed.error.issues });
    return;
  }

  try {
    const d = parsed.data;
    const [source] = await db.select().from(sources).where(eq(sources.id, d.sourceId)).limit(1);
    if (!source) {
      res.status(404).json({ error: 'Referenced source not found.' });
      return;
    }

    const pubDate = d.publicationDate || null;
    const incDate = d.incidentDate || null;
    const year = parseDateToYear(pubDate) ?? parseDateToYear(incDate) ?? new Date().getUTCFullYear();
    const cc = d.countryCode ? d.countryCode.toUpperCase() : null;
    const dedupeHash = computeDedupeHash({
      sourceSlug: source.slug,
      title: d.title,
      publicationDate: pubDate ?? incDate,
      sourceUrl: d.sourceUrl,
    });

    const dup = await db
      .select({ recordId: cases.recordId })
      .from(cases)
      .where(eq(cases.dedupeHash, dedupeHash))
      .limit(1);
    if (dup.length > 0) {
      res.status(409).json({
        error: `A matching record (${dup[0].recordId}) already exists in the archive or review queue.`,
      });
      return;
    }

    const publish = Boolean(d.approveAndPublish);
    const now = new Date();
    const [created] = await db
      .insert(cases)
      .values({
        recordId: generateRecordId(cc, year),
        title: d.title,
        countryCode: cc,
        countryName: d.countryName || (cc === 'NP' ? 'Nepal' : null),
        region: d.region,
        provinceDistrict: d.provinceDistrict || null,
        incidentDate: incDate,
        publicationDate: pubDate,
        year,
        category: d.category,
        recordType: d.recordType,
        claimStatus: d.claimStatus,
        reviewStatus: publish ? 'approved' : 'pending_review',
        summary: d.summary,
        sourceReports: d.sourceReports,
        remainsUnknown: d.remainsUnknown,
        sourceId: source.id,
        sourceUrl: d.sourceUrl,
        sourcePublishedAt: pubDate,
        lastCheckedAt: now,
        isNepalFeatured: Boolean(d.isNepalFeatured),
        isPublished: publish,
        isSyntheticTest: false,
        dedupeHash,
        reviewedByUid: publish ? req.user!.uid : null,
        reviewedAt: publish ? now : null,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUid: req.user!.uid,
      actorEmail: req.user!.email ?? 'admin',
      action: publish ? 'manual_create_published' : 'manual_create_queued',
      entityType: 'case',
      entityId: created.recordId,
      summary: `${publish ? 'Created & published' : 'Created in review queue'}: ${created.title}`,
    });

    invalidateFacetCache();
    res.status(201).json({ case: created });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

const adminUpdateCaseSchema = z.object({
  title: z.string().trim().min(6).max(240).optional(),
  summary: z.string().trim().min(15).max(1600).optional(),
  sourceReports: z.string().trim().min(10).max(1600).optional(),
  remainsUnknown: z.string().trim().min(6).max(1200).optional(),
  category: z.enum(categoryKeys).optional(),
  recordType: z.enum(['documented_case', 'official_warning', 'unverified_lead']).optional(),
  claimStatus: z.enum(['official_warning', 'reported_incident', 'allegation', 'confirmed_finding']).optional(),
  reviewStatus: z.enum(['draft', 'pending_review', 'approved', 'needs_info', 'rejected']).optional(),
  provinceDistrict: z.string().trim().max(120).optional().nullable(),
  isNepalFeatured: z.boolean().optional(),
  correctionNote: z.string().trim().min(4).max(600).optional(),
});

app.patch('/api/admin/cases/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number.parseInt(String(req.params['id']), 10);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid record identifier.' });
    return;
  }

  const parsed = adminUpdateCaseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update payload.', issues: parsed.error.issues });
    return;
  }

  try {
    const [existing] = await db.select().from(cases).where(eq(cases.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Record not found.' });
      return;
    }

    const d = parsed.data;
    const now = new Date();
    const updates: Partial<typeof cases.$inferInsert> = {
      updatedAt: now,
    };

    if (d.title !== undefined) updates.title = d.title;
    if (d.summary !== undefined) updates.summary = d.summary;
    if (d.sourceReports !== undefined) updates.sourceReports = d.sourceReports;
    if (d.remainsUnknown !== undefined) updates.remainsUnknown = d.remainsUnknown;
    if (d.category !== undefined) updates.category = d.category;
    if (d.recordType !== undefined) updates.recordType = d.recordType;
    if (d.claimStatus !== undefined) updates.claimStatus = d.claimStatus;
    if (d.provinceDistrict !== undefined) updates.provinceDistrict = d.provinceDistrict || null;
    if (d.isNepalFeatured !== undefined) updates.isNepalFeatured = d.isNepalFeatured;

    if (d.reviewStatus !== undefined) {
      updates.reviewStatus = d.reviewStatus;
      updates.isPublished = d.reviewStatus === 'approved';
      updates.reviewedByUid = req.user!.uid;
      updates.reviewedAt = now;
    }

    if (d.correctionNote) {
      const existingCorrections = safeParseJson<Array<{ date: string; note: string }>>(
        existing.correctionsNote,
        [],
      );
      existingCorrections.push({
        date: now.toISOString().slice(0, 10),
        note: d.correctionNote,
      });
      updates.correctionsNote = JSON.stringify(existingCorrections);
    }

    const [updated] = await db.update(cases).set(updates).where(eq(cases.id, id)).returning();

    await db.insert(auditLogs).values({
      actorUid: req.user!.uid,
      actorEmail: req.user!.email ?? 'admin',
      action: d.reviewStatus ? `review_status_${d.reviewStatus}` : 'case_updated',
      entityType: 'case',
      entityId: updated.recordId,
      summary: d.correctionNote
        ? `Correction added to ${updated.recordId}: ${d.correctionNote}`
        : `Updated ${updated.recordId} (status: ${updated.reviewStatus}, published: ${updated.isPublished})`,
    });

    invalidateFacetCache();
    res.json({ case: updated });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.delete('/api/admin/cases/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number.parseInt(String(req.params['id']), 10);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid record identifier.' });
    return;
  }

  try {
    const [deleted] = await db.delete(cases).where(eq(cases.id, id)).returning({ recordId: cases.recordId, title: cases.title });
    if (!deleted) {
      res.status(404).json({ error: 'Record not found.' });
      return;
    }

    await db.insert(auditLogs).values({
      actorUid: req.user!.uid,
      actorEmail: req.user!.email ?? 'admin',
      action: 'case_deleted',
      entityType: 'case',
      entityId: deleted.recordId,
      summary: `Deleted record ${deleted.recordId}: ${deleted.title}`,
    });

    invalidateFacetCache();
    res.json({ deleted: deleted.recordId });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.get('/api/admin/sources', requireAdmin, async (_req, res) => {
  try {
    const rows = await db.select().from(sources).orderBy(asc(sources.name));
    res.json({ sources: rows });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

const sourceCreateSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/).min(3).max(60),
  name: z.string().trim().min(3).max(160),
  countryCode: z.string().trim().toUpperCase().max(10).default('GLOBAL'),
  countryName: z.string().trim().min(2).max(80),
  officialUrl: safeUrlSchema,
  feedUrl: safeUrlSchema.optional().nullable().or(z.literal('')),
  dataFormat: z.string().trim().min(2).max(120),
  collectionMethod: z.string().trim().min(4).max(200),
  reuseTerms: z.string().trim().min(6).max(600),
  attributionRequired: z.string().trim().min(6).max(400),
  collectionStatus: z.enum(['active', 'manual_only', 'evaluating', 'paused']).default('evaluating'),
  estimatedAvailableRecords: z.number().int().min(0).max(5000000).optional().nullable(),
  coverageNotes: z.string().trim().max(800).optional().nullable(),
});

app.post('/api/admin/sources', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = sourceCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid source details.', issues: parsed.error.issues });
    return;
  }

  try {
    const [created] = await db
      .insert(sources)
      .values({
        ...parsed.data,
        feedUrl: parsed.data.feedUrl || null,
        estimatedAvailableRecords: parsed.data.estimatedAvailableRecords ?? null,
        coverageNotes: parsed.data.coverageNotes || null,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUid: req.user!.uid,
      actorEmail: req.user!.email ?? 'admin',
      action: 'source_added',
      entityType: 'source',
      entityId: created.slug,
      summary: `Registered official source: ${created.name}`,
    });

    invalidateFacetCache();
    res.status(201).json({ source: created });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.patch('/api/admin/sources/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number.parseInt(String(req.params['id']), 10);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid source identifier.' });
    return;
  }

  const parsed = sourceCreateSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update fields.' });
    return;
  }

  try {
    const [updated] = await db
      .update(sources)
      .set({
        ...parsed.data,
        feedUrl: parsed.data.feedUrl === '' ? null : parsed.data.feedUrl,
        updatedAt: new Date(),
      })
      .where(eq(sources.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Source not found.' });
      return;
    }

    await db.insert(auditLogs).values({
      actorUid: req.user!.uid,
      actorEmail: req.user!.email ?? 'admin',
      action: 'source_updated',
      entityType: 'source',
      entityId: updated.slug,
      summary: `Updated source configuration for ${updated.name} (status: ${updated.collectionStatus})`,
    });

    invalidateFacetCache();
    res.json({ source: updated });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.get('/api/admin/imports', requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: importJobs.id,
        sourceId: importJobs.sourceId,
        sourceName: sources.name,
        mode: importJobs.mode,
        status: importJobs.status,
        initiatedByEmail: importJobs.initiatedByEmail,
        totalFetched: importJobs.totalFetched,
        acceptedCount: importJobs.acceptedCount,
        duplicateCount: importJobs.duplicateCount,
        rejectedCount: importJobs.rejectedCount,
        errorSummary: importJobs.errorSummary,
        startedAt: importJobs.startedAt,
        completedAt: importJobs.completedAt,
      })
      .from(importJobs)
      .innerJoin(sources, eq(importJobs.sourceId, sources.id))
      .orderBy(desc(importJobs.startedAt))
      .limit(30);

    res.json({ jobs: rows });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.post('/api/admin/imports/feed', requireAdmin, async (req: AuthRequest, res) => {
  const schema = z.object({
    sourceId: z.number().int().positive(),
    mode: z.enum(['dry_run', 'live']).default('dry_run'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Select a valid source and import mode.' });
    return;
  }

  try {
    const result = await runSourceFeedImport({
      sourceId: parsed.data.sourceId,
      mode: parsed.data.mode,
      actorUid: req.user!.uid,
      actorEmail: req.user!.email ?? 'admin',
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Feed import failed.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/admin/imports/batch', requireAdmin, async (req: AuthRequest, res) => {
  const schema = z.object({
    sourceId: z.number().int().positive(),
    mode: z.enum(['dry_run', 'live']).default('dry_run'),
    items: z.array(z.unknown()).min(1).max(200),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid source and 1–200 structured records.' });
    return;
  }

  try {
    const result = await runStructuredBatchImport({
      sourceId: parsed.data.sourceId,
      mode: parsed.data.mode,
      items: parsed.data.items,
      actorUid: req.user!.uid,
      actorEmail: req.user!.email ?? 'admin',
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Structured import failed.';
    res.status(400).json({ error: message });
  }
});

app.get('/api/admin/corrections', requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(correctionRequests)
      .orderBy(desc(correctionRequests.createdAt))
      .limit(100);
    res.json({ requests: rows });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.patch('/api/admin/corrections/:id', requireAdmin, async (req: AuthRequest, res) => {
  const id = Number.parseInt(String(req.params['id']), 10);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid request ID.' });
    return;
  }

  const schema = z.object({
    status: z.enum(['open', 'under_review', 'resolved', 'dismissed']),
    adminNotes: z.string().trim().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status update.' });
    return;
  }

  try {
    const now = new Date();
    const [updated] = await db
      .update(correctionRequests)
      .set({
        status: parsed.data.status,
        adminNotes: parsed.data.adminNotes ?? null,
        resolvedAt:
          parsed.data.status === 'resolved' || parsed.data.status === 'dismissed' ? now : null,
      })
      .where(eq(correctionRequests.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }

    await db.insert(auditLogs).values({
      actorUid: req.user!.uid,
      actorEmail: req.user!.email ?? 'admin',
      action: `correction_${parsed.data.status}`,
      entityType: 'correction_request',
      entityId: String(id),
      summary: `Marked correction request #${id} as ${parsed.data.status}.`,
    });

    res.json({ request: updated });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.get('/api/admin/audit-logs', requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(100);
    res.json({ logs: rows });
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

app.get('/api/admin/export', requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select({
        recordId: cases.recordId,
        title: cases.title,
        countryCode: cases.countryCode,
        countryName: cases.countryName,
        region: cases.region,
        publicationDate: cases.publicationDate,
        category: cases.category,
        recordType: cases.recordType,
        claimStatus: cases.claimStatus,
        reviewStatus: cases.reviewStatus,
        isPublished: cases.isPublished,
        sourceName: sources.name,
        sourceUrl: cases.sourceUrl,
      })
      .from(cases)
      .innerJoin(sources, eq(cases.sourceId, sources.id))
      .where(eq(cases.isSyntheticTest, false))
      .orderBy(desc(cases.publicationDate));

    const header = [
      'record_id',
      'title',
      'country_code',
      'country_name',
      'region',
      'publication_date',
      'category',
      'record_type',
      'claim_status',
      'review_status',
      'is_published',
      'source_name',
      'source_url',
    ].join(',');

    const lines = rows.map((r) =>
      [
        r.recordId,
        r.title,
        r.countryCode ?? '',
        r.countryName ?? '',
        r.region,
        r.publicationDate ?? '',
        r.category,
        r.recordType,
        r.claimStatus,
        r.reviewStatus,
        r.isPublished ? 'true' : 'false',
        r.sourceName,
        r.sourceUrl,
      ]
        .map(safeCsvCell)
        .join(','),
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sppyntex-cyberwatch-export.csv"');
    res.send([header, ...lines].join('\n'));
  } catch (err) {
    res.status(500).json({ error: dbErrorMessage(err) });
  }
});

// Return JSON 404 for unknown API paths
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC FRONTEND
// ============================================================================

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';
  const port = Number(process.env['PORT'] ?? 3000);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SPPyntex CyberWatch running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
