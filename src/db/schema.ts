import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('visitor'), // 'admin' | 'visitor'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
});

export const sources = pgTable(
  'sources',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    countryCode: text('country_code'), // ISO-2 or 'GLOBAL'
    countryName: text('country_name').notNull(),
    officialUrl: text('official_url').notNull(),
    feedUrl: text('feed_url'), // Optional permitted RSS/JSON feed URL
    dataFormat: text('data_format').notNull(),
    collectionMethod: text('collection_method').notNull(),
    reuseTerms: text('reuse_terms').notNull(),
    attributionRequired: text('attribution_required').notNull(),
    collectionStatus: text('collection_status').notNull().default('manual_only'), // 'active' | 'manual_only' | 'evaluating' | 'paused'
    estimatedAvailableRecords: integer('estimated_available_records'),
    coverageNotes: text('coverage_notes'),
    lastCheckedAt: timestamp('last_checked_at'),
    lastSuccessfulCheckAt: timestamp('last_successful_check_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('sources_country_idx').on(table.countryCode)],
);

export const cases = pgTable(
  'cases',
  {
    id: serial('id').primaryKey(),
    recordId: text('record_id').notNull().unique(),
    title: text('title').notNull(),
    countryCode: text('country_code'), // ISO-2 nullable
    countryName: text('country_name'),
    region: text('region').notNull(), // e.g., 'South Asia', 'North America', 'Global'
    provinceDistrict: text('province_district'), // Strictly populated only if verified in source
    incidentDate: text('incident_date'), // YYYY-MM-DD nullable
    publicationDate: text('publication_date'), // YYYY-MM-DD nullable
    year: integer('year'), // Derived from publicationDate or incidentDate
    category: text('category').notNull(),
    recordType: text('record_type').notNull().default('official_warning'), // 'documented_case' | 'official_warning' | 'unverified_lead'
    claimStatus: text('claim_status').notNull().default('official_warning'), // 'official_warning' | 'reported_incident' | 'allegation' | 'confirmed_finding'
    reviewStatus: text('review_status').notNull().default('pending_review'), // 'draft' | 'pending_review' | 'approved' | 'needs_info' | 'rejected'
    summary: text('summary').notNull(), // Concise original CyberWatch editorial summary
    sourceReports: text('source_reports').notNull(), // What the source explicitly reports
    remainsUnknown: text('remains_unknown').notNull(), // What remains unknown or unverified
    sourceId: integer('source_id')
      .references(() => sources.id)
      .notNull(),
    sourceUrl: text('source_url').notNull(),
    sourcePublishedAt: text('source_published_at'), // YYYY-MM-DD nullable
    lastCheckedAt: timestamp('last_checked_at'),
    isNepalFeatured: boolean('is_nepal_featured').notNull().default(false),
    isPublished: boolean('is_published').notNull().default(false),
    isSyntheticTest: boolean('is_synthetic_test').notNull().default(false),
    dedupeHash: text('dedupe_hash').notNull(),
    alternateSourceUrls: text('alternate_source_urls'), // JSON array of secondary source URLs merged on dedupe
    correctionsNote: text('corrections_note'), // Dated editorial corrections log (JSON array)
    reviewedByUid: text('reviewed_by_uid'),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('cases_public_list_idx').on(table.isPublished, table.isSyntheticTest, table.publicationDate),
    index('cases_country_idx').on(table.countryCode),
    index('cases_year_idx').on(table.year),
    index('cases_category_idx').on(table.category),
    index('cases_record_type_idx').on(table.recordType),
    index('cases_review_status_idx').on(table.reviewStatus),
    index('cases_source_id_idx').on(table.sourceId),
    uniqueIndex('cases_dedupe_hash_idx').on(table.dedupeHash),
  ],
);

export const aggregateStatistics = pgTable(
  'aggregate_statistics',
  {
    id: serial('id').primaryKey(),
    statKey: text('stat_key').notNull().unique(),
    sourceId: integer('source_id')
      .references(() => sources.id)
      .notNull(),
    countryCode: text('country_code').notNull(),
    countryName: text('country_name').notNull(),
    reportYear: integer('report_year').notNull(),
    reportTitle: text('report_title').notNull(),
    metricName: text('metric_name').notNull(),
    metricValue: doublePrecision('metric_value').notNull(),
    unit: text('unit').notNull(), // 'complaints' | 'reports' | 'cases' | 'currency'
    currency: text('currency'), // 'USD' | 'AUD' | 'SGD' | 'NPR' | null
    categoryBreakdownJson: text('category_breakdown_json'),
    sourceUrl: text('source_url').notNull(),
    notes: text('notes'),
    isSyntheticTest: boolean('is_synthetic_test').notNull().default(false),
    publishedDate: text('published_date'), // YYYY-MM-DD
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('agg_stats_country_year_idx').on(table.countryCode, table.reportYear),
    index('agg_stats_source_idx').on(table.sourceId),
  ],
);

export const importJobs = pgTable(
  'import_jobs',
  {
    id: serial('id').primaryKey(),
    sourceId: integer('source_id')
      .references(() => sources.id)
      .notNull(),
    mode: text('mode').notNull().default('dry_run'), // 'dry_run' | 'live'
    status: text('status').notNull().default('running'), // 'previewed' | 'running' | 'completed' | 'failed'
    initiatedByUid: text('initiated_by_uid').notNull(),
    initiatedByEmail: text('initiated_by_email').notNull(),
    totalFetched: integer('total_fetched').notNull().default(0),
    acceptedCount: integer('accepted_count').notNull().default(0),
    duplicateCount: integer('duplicate_count').notNull().default(0),
    rejectedCount: integer('rejected_count').notNull().default(0),
    previewJson: text('preview_json'),
    errorSummary: text('error_summary'),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [index('import_jobs_source_idx').on(table.sourceId)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUid: text('actor_uid').notNull(),
    actorEmail: text('actor_email').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    summary: text('summary').notNull(),
    detailsJson: text('details_json'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_logs_created_idx').on(table.createdAt)],
);

export const correctionRequests = pgTable(
  'correction_requests',
  {
    id: serial('id').primaryKey(),
    caseRecordId: text('case_record_id'),
    requestType: text('request_type').notNull(), // 'correction' | 'removal' | 'source_update'
    reason: text('reason').notNull(),
    evidenceUrl: text('evidence_url'),
    contactEmail: text('contact_email'), // Private — never exposed publicly
    status: text('status').notNull().default('open'), // 'open' | 'under_review' | 'resolved' | 'dismissed'
    adminNotes: text('admin_notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    resolvedAt: timestamp('resolved_at'),
  },
  (table) => [index('correction_requests_status_idx').on(table.status)],
);

export const safetyGuides = pgTable('safety_guides', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  audience: text('audience').notNull(), // 'General Public' | 'Nepal' | 'Small Business' | 'Families & Seniors'
  summary: text('summary').notNull(),
  warningSignsJson: text('warning_signs_json').notNull(),
  preventionStepsJson: text('prevention_steps_json').notNull(),
  responseStepsJson: text('response_steps_json').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
