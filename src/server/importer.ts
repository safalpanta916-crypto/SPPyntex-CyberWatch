import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { auditLogs, cases, importJobs, sources } from '../db/schema.ts';
import { FRAUD_CATEGORIES } from '../shared/constants.ts';
import {
  computeDedupeHash,
  generateRecordId,
  inferCategoryFromText,
  parseDateToYear,
  parseRssOrAtomItems,
} from './utils.ts';

// Strict outbound allowlist to prevent SSRF — only official approved public feed hosts
const ALLOWED_FEED_HOSTS = new Set([
  'www.ftc.gov',
  'consumer.ftc.gov',
  'www.ic3.gov',
  'www.scamwatch.gov.au',
  'www.ncsc.gov.uk',
  'www.police.gov.sg',
  'cyberbureau.nepalpolice.gov.np',
  'www.nrb.org.np',
]);

export interface ImportPreviewItem {
  title: string;
  sourceUrl: string;
  publicationDate: string | null;
  category: string;
  summary: string;
  status: 'accepted' | 'duplicate' | 'rejected';
  reason?: string;
  dedupeHash: string;
}

export const structuredImportItemSchema = z.object({
  title: z.string().trim().min(5).max(240),
  sourceUrl: z
    .string()
    .trim()
    .url()
    .refine((val) => {
      const p = new URL(val).protocol;
      return p === 'https:' || p === 'http:';
    }, 'Only HTTP/HTTPS URLs are permitted'),
  publicationDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  incidentDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(2)
    .optional()
    .nullable(),
  countryName: z.string().trim().max(80).optional().nullable(),
  region: z.string().trim().max(80).default('International'),
  provinceDistrict: z.string().trim().max(120).optional().nullable(),
  category: z.enum(FRAUD_CATEGORIES.map((c) => c.key) as [string, ...string[]]).optional(),
  recordType: z.enum(['documented_case', 'official_warning', 'unverified_lead']).default('official_warning'),
  claimStatus: z
    .enum(['official_warning', 'reported_incident', 'allegation', 'confirmed_finding'])
    .default('official_warning'),
  summary: z.string().trim().min(12).max(1200),
  sourceReports: z.string().trim().min(8).max(1200).optional(),
  remainsUnknown: z.string().trim().max(800).optional(),
});

function isAllowedFeedUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_FEED_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export async function runSourceFeedImport(params: {
  sourceId: number;
  mode: 'dry_run' | 'live';
  actorUid: string;
  actorEmail: string;
}) {
  const [source] = await db.select().from(sources).where(eq(sources.id, params.sourceId)).limit(1);
  if (!source) {
    throw new Error('Selected source not found in registry.');
  }
  if (!source.feedUrl || !isAllowedFeedUrl(source.feedUrl)) {
    throw new Error(
      'This source does not have an allowlisted machine-readable HTTPS feed configured. Use structured import or manual entry instead.',
    );
  }

  const [job] = await db
    .insert(importJobs)
    .values({
      sourceId: source.id,
      mode: params.mode,
      status: 'running',
      initiatedByUid: params.actorUid,
      initiatedByEmail: params.actorEmail,
    })
    .returning();

  const checkedAt = new Date();
  await db
    .update(sources)
    .set({ lastCheckedAt: checkedAt, updatedAt: checkedAt })
    .where(eq(sources.id, source.id));

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    let currentUrl = source.feedUrl;
    let response: Response | null = null;

    for (let hop = 0; hop <= 3; hop += 1) {
      if (!isAllowedFeedUrl(currentUrl)) {
        clearTimeout(timeout);
        throw new Error('Feed redirect target is outside the approved HTTPS source host allowlist.');
      }

      response = await fetch(currentUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'SPPyntex-CyberWatch/1.0 (https://sppyntex.vercel.app/; public-advisory-archive)',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*;q=0.5',
        },
        redirect: 'manual',
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location || hop === 3) {
          clearTimeout(timeout);
          throw new Error(`Source feed redirected unexpectedly (HTTP ${response.status}).`);
        }
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }
      break;
    }
    clearTimeout(timeout);

    if (!response) {
      throw new Error('No response received from source feed.');
    }

    if (!response.ok) {
      if (response.status === 403 || response.status === 404) {
        throw new Error(
          `Source feed returned HTTP ${response.status}. The agency or hosting firewall may block automated feed requests—download the official export and use the CSV/JSON Batch Importer instead. No records were published.`,
        );
      }
      throw new Error(`Source feed returned HTTP ${response.status}. No records were published.`);
    }

    const xml = await response.text();
    const parsedItems = parseRssOrAtomItems(xml);

    if (parsedItems.length === 0) {
      throw new Error('Feed responded, but zero valid RSS/Atom items were parsed.');
    }

    const preview: ImportPreviewItem[] = [];
    let acceptedCount = 0;
    let duplicateCount = 0;
    let rejectedCount = 0;

    for (const item of parsedItems) {
      if (item.title.length < 6) {
        rejectedCount += 1;
        preview.push({
          title: item.title || '(Empty title)',
          sourceUrl: item.link,
          publicationDate: item.pubDate,
          category: 'other_online_fraud',
          summary: item.description,
          status: 'rejected',
          reason: 'Title too short or incomplete.',
          dedupeHash: '',
        });
        continue;
      }

      const dedupeHash = computeDedupeHash({
        sourceSlug: source.slug,
        title: item.title,
        publicationDate: item.pubDate,
        sourceUrl: item.link,
      });

      const existing = await db
        .select({ id: cases.id, alternateSourceUrls: cases.alternateSourceUrls, sourceUrl: cases.sourceUrl })
        .from(cases)
        .where(eq(cases.dedupeHash, dedupeHash))
        .limit(1);

      const category = inferCategoryFromText(`${item.title} ${item.description}`);
      const conciseSummary =
        item.description.length > 20
          ? `${source.name} published an official consumer notice regarding: ${item.title}. Summary derived from the official feed excerpt: ${item.description.slice(0, 280)}`
          : `${source.name} published an official public advisory titled "${item.title}". Review the original source link for complete details.`;

      if (existing.length > 0) {
        duplicateCount += 1;
        if (params.mode === 'live') {
          const prev = existing[0];
          const altUrls: string[] = prev.alternateSourceUrls ? safeParseStringArray(prev.alternateSourceUrls) : [];
          if (item.link !== prev.sourceUrl && !altUrls.includes(item.link)) {
            altUrls.push(item.link);
            await db
              .update(cases)
              .set({
                alternateSourceUrls: JSON.stringify(altUrls),
                lastCheckedAt: checkedAt,
                updatedAt: checkedAt,
              })
              .where(eq(cases.id, prev.id));
          }
        }
        preview.push({
          title: item.title,
          sourceUrl: item.link,
          publicationDate: item.pubDate,
          category,
          summary: conciseSummary,
          status: 'duplicate',
          reason: 'Already exists in archive or review queue (source link preserved).',
          dedupeHash,
        });
        continue;
      }

      acceptedCount += 1;
      if (params.mode === 'live') {
        const year = parseDateToYear(item.pubDate) ?? new Date().getUTCFullYear();
        const region = source.countryCode === 'NP' ? 'South Asia' : source.countryCode === 'US' ? 'North America' : 'International';
        await db.insert(cases).values({
          recordId: generateRecordId(source.countryCode === 'GLOBAL' ? 'GL' : source.countryCode, year),
          title: item.title,
          countryCode: source.countryCode === 'GLOBAL' ? null : source.countryCode,
          countryName: source.countryCode === 'GLOBAL' ? null : source.countryName,
          region,
          publicationDate: item.pubDate,
          year,
          category,
          recordType: 'official_warning',
          claimStatus: 'official_warning',
          reviewStatus: 'pending_review', // Always enters private review queue first!
          summary: conciseSummary,
          sourceReports: item.description || `Headline published by ${source.name} on ${item.pubDate ?? 'an unspecified date'}.`,
          remainsUnknown: 'Pending full editorial verification against the linked official publication.',
          sourceId: source.id,
          sourceUrl: item.link,
          sourcePublishedAt: item.pubDate,
          lastCheckedAt: checkedAt,
          isNepalFeatured: source.countryCode === 'NP',
          isPublished: false,
          isSyntheticTest: false,
          dedupeHash,
        });
      }

      preview.push({
        title: item.title,
        sourceUrl: item.link,
        publicationDate: item.pubDate,
        category,
        summary: conciseSummary,
        status: 'accepted',
        dedupeHash,
      });
    }

    const finalStatus = params.mode === 'dry_run' ? 'previewed' : 'completed';
    const [updatedJob] = await db
      .update(importJobs)
      .set({
        status: finalStatus,
        totalFetched: parsedItems.length,
        acceptedCount,
        duplicateCount,
        rejectedCount,
        previewJson: JSON.stringify(preview),
        completedAt: new Date(),
      })
      .where(eq(importJobs.id, job.id))
      .returning();

    await db
      .update(sources)
      .set({ lastSuccessfulCheckAt: new Date(), updatedAt: new Date() })
      .where(eq(sources.id, source.id));

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: params.mode === 'dry_run' ? 'import_dry_run' : 'import_live_queued',
      entityType: 'import_job',
      entityId: String(job.id),
      summary: `${params.mode === 'dry_run' ? 'Dry-run preview' : 'Feed import'} from ${source.name}: ${acceptedCount} accepted to review queue, ${duplicateCount} duplicates, ${rejectedCount} rejected.`,
    });

    return { job: updatedJob, preview };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Feed import failed unexpectedly.';
    const [failedJob] = await db
      .update(importJobs)
      .set({
        status: 'failed',
        errorSummary: message,
        completedAt: new Date(),
      })
      .where(eq(importJobs.id, job.id))
      .returning();

    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      action: 'import_failed',
      entityType: 'import_job',
      entityId: String(job.id),
      summary: `Import failed for ${source.name}: ${message}`,
    });

    return { job: failedJob, preview: [], error: message };
  }
}

export async function runStructuredBatchImport(params: {
  sourceId: number;
  mode: 'dry_run' | 'live';
  items: unknown[];
  actorUid: string;
  actorEmail: string;
}) {
  const [source] = await db.select().from(sources).where(eq(sources.id, params.sourceId)).limit(1);
  if (!source) {
    throw new Error('Selected source not found in registry.');
  }

  const [job] = await db
    .insert(importJobs)
    .values({
      sourceId: source.id,
      mode: params.mode,
      status: 'running',
      initiatedByUid: params.actorUid,
      initiatedByEmail: params.actorEmail,
      totalFetched: params.items.length,
    })
    .returning();

  const preview: ImportPreviewItem[] = [];
  let acceptedCount = 0;
  let duplicateCount = 0;
  let rejectedCount = 0;
  const now = new Date();

  for (const raw of params.items.slice(0, 200)) {
    const parsed = structuredImportItemSchema.safeParse(raw);
    if (!parsed.success) {
      rejectedCount += 1;
      preview.push({
        title: typeof (raw as { title?: unknown })?.title === 'string' ? (raw as { title: string }).title : '(Invalid record)',
        sourceUrl: '',
        publicationDate: null,
        category: 'other_online_fraud',
        summary: '',
        status: 'rejected',
        reason: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
        dedupeHash: '',
      });
      continue;
    }

    const item = parsed.data;
    const dedupeHash = computeDedupeHash({
      sourceSlug: source.slug,
      title: item.title,
      publicationDate: item.publicationDate ?? item.incidentDate,
      sourceUrl: item.sourceUrl,
    });

    const existing = await db
      .select({ id: cases.id, alternateSourceUrls: cases.alternateSourceUrls, sourceUrl: cases.sourceUrl })
      .from(cases)
      .where(eq(cases.dedupeHash, dedupeHash))
      .limit(1);

    const category = item.category ?? inferCategoryFromText(`${item.title} ${item.summary}`);

    if (existing.length > 0) {
      duplicateCount += 1;
      if (params.mode === 'live') {
        const prev = existing[0];
        const altUrls = prev.alternateSourceUrls ? safeParseStringArray(prev.alternateSourceUrls) : [];
        if (item.sourceUrl !== prev.sourceUrl && !altUrls.includes(item.sourceUrl)) {
          altUrls.push(item.sourceUrl);
          await db
            .update(cases)
            .set({ alternateSourceUrls: JSON.stringify(altUrls), updatedAt: now })
            .where(eq(cases.id, prev.id));
        }
      }
      preview.push({
        title: item.title,
        sourceUrl: item.sourceUrl,
        publicationDate: item.publicationDate ?? null,
        category,
        summary: item.summary,
        status: 'duplicate',
        reason: 'Matches an existing record hash; source reference preserved.',
        dedupeHash,
      });
      continue;
    }

    acceptedCount += 1;
    if (params.mode === 'live') {
      const year =
        parseDateToYear(item.publicationDate) ??
        parseDateToYear(item.incidentDate) ??
        new Date().getUTCFullYear();
      await db.insert(cases).values({
        recordId: generateRecordId(item.countryCode ?? source.countryCode, year),
        title: item.title,
        countryCode: item.countryCode ?? (source.countryCode === 'GLOBAL' ? null : source.countryCode),
        countryName: item.countryName ?? (source.countryCode === 'GLOBAL' ? null : source.countryName),
        region: item.region,
        provinceDistrict: item.provinceDistrict ?? null,
        incidentDate: item.incidentDate ?? null,
        publicationDate: item.publicationDate ?? null,
        year,
        category,
        recordType: item.recordType,
        claimStatus: item.claimStatus,
        reviewStatus: 'pending_review',
        summary: item.summary,
        sourceReports: item.sourceReports ?? item.summary,
        remainsUnknown: item.remainsUnknown ?? 'Pending editorial review and cross-checking against primary source.',
        sourceId: source.id,
        sourceUrl: item.sourceUrl,
        sourcePublishedAt: item.publicationDate ?? null,
        lastCheckedAt: now,
        isNepalFeatured: (item.countryCode ?? source.countryCode) === 'NP',
        isPublished: false,
        isSyntheticTest: false,
        dedupeHash,
      });
    }

    preview.push({
      title: item.title,
      sourceUrl: item.sourceUrl,
      publicationDate: item.publicationDate ?? null,
      category,
      summary: item.summary,
      status: 'accepted',
      dedupeHash,
    });
  }

  const finalStatus = params.mode === 'dry_run' ? 'previewed' : 'completed';
  const [updatedJob] = await db
    .update(importJobs)
    .set({
      status: finalStatus,
      acceptedCount,
      duplicateCount,
      rejectedCount,
      previewJson: JSON.stringify(preview),
      completedAt: new Date(),
    })
    .where(eq(importJobs.id, job.id))
    .returning();

  await db.insert(auditLogs).values({
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    action: params.mode === 'dry_run' ? 'batch_dry_run' : 'batch_import_queued',
    entityType: 'import_job',
    entityId: String(job.id),
    summary: `Structured ${params.mode === 'dry_run' ? 'dry-run' : 'import'} for ${source.name}: ${acceptedCount} accepted, ${duplicateCount} duplicates, ${rejectedCount} rejected.`,
  });

  return { job: updatedJob, preview };
}

function safeParseStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
