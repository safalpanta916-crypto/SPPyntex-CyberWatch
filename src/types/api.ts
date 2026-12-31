export interface AuthUserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  role: 'admin' | 'visitor';
}

export interface OverviewResponse {
  metrics: {
    publishedCases: number;
    countriesRepresented: number;
    categoriesRepresented: number;
    documentedCases: number;
    officialWarnings: number;
    unverifiedLeads: number;
    sourceCount: number;
    latestSourceUpdate: string | null;
    aggregateMetricsCount: number;
    archiveTarget: number;
    estimatedEligibleFromCurrentSources: number;
  };
  byYear: Array<{ year: number; count: number }>;
  byCategory: Array<{ category: string; count: number }>;
  recentAlerts: CaseSummary[];
  featuredNepal: Array<{
    recordId: string;
    title: string;
    summary: string;
    publicationDate: string | null;
    category: string;
    claimStatus: string;
    sourceName: string;
    sourceUrl: string;
  }>;
}

export interface CaseSummary {
  recordId: string;
  title: string;
  countryCode: string | null;
  countryName: string | null;
  region: string;
  provinceDistrict?: string | null;
  incidentDate?: string | null;
  publicationDate: string | null;
  year?: number | null;
  category: string;
  recordType: string;
  claimStatus: string;
  reviewStatus?: string;
  summary: string;
  sourceUrl: string;
  sourceSlug?: string;
  sourceName: string;
  sourceLastCheckedAt?: string | null;
  lastCheckedAt?: string | null;
}

export interface CasesListResponse {
  items: CaseSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  facets: {
    countries: Array<{ code: string | null; name: string | null; count: number }>;
    years: Array<{ year: number | null; count: number }>;
    sources: Array<{ slug: string; name: string; count: number }>;
  };
}

export interface CaseDetailResponse {
  record: CaseSummary & {
    sourceReports: string;
    remainsUnknown: string;
    sourcePublishedAt: string | null;
    sourceOfficialUrl: string;
    sourceAttribution: string;
    sourceReuseTerms: string;
    sourceLastSuccessfulCheck: string | null;
    alternateSourceUrls: string[];
    corrections: Array<{ date: string; note: string }>;
  };
  related: Array<{
    recordId: string;
    title: string;
    countryName: string | null;
    publicationDate: string | null;
    category: string;
    recordType: string;
    sourceName: string;
  }>;
}

export interface SourceRecord {
  id: number;
  slug: string;
  name: string;
  countryCode: string | null;
  countryName: string;
  officialUrl: string;
  hasAutomatedFeed?: boolean;
  feedUrl?: string | null;
  dataFormat: string;
  collectionMethod: string;
  reuseTerms: string;
  attributionRequired: string;
  collectionStatus: string;
  estimatedAvailableRecords: number | null;
  coverageNotes: string | null;
  lastCheckedAt: string | null;
  lastSuccessfulCheckAt: string | null;
  publishedCount?: number;
}

export interface SafetyGuide {
  id: number;
  slug: string;
  title: string;
  category: string;
  audience: string;
  summary: string;
  warningSigns: string[];
  preventionSteps: string[];
  responseSteps: string[];
}

export interface NepalResponse {
  totalRecords: number;
  items: Array<CaseSummary & { isNepalFeatured: boolean }>;
  byCategory: Array<{ category: string; count: number }>;
  byYear: Array<{ year: number; count: number }>;
  sources: Array<{
    slug: string;
    name: string;
    officialUrl: string;
    dataFormat: string;
    collectionStatus: string;
    lastSuccessfulCheckAt: string | null;
    coverageNotes: string | null;
  }>;
  reportingResources: Array<{
    name: string;
    channel: string;
    purpose: string;
    url: string;
  }>;
  guides: SafetyGuide[];
}

export interface StatisticsResponse {
  archiveCounts: {
    byCountry: Array<{
      countryCode: string;
      countryName: string;
      archivedCount: number;
      documentedCases: number;
      officialWarnings: number;
    }>;
    byYear: Array<{
      year: number;
      officialWarnings: number;
      documentedCases: number;
      total: number;
    }>;
    byCategory: Array<{ category: string; count: number }>;
    byClaimStatus: Array<{ claimStatus: string; count: number }>;
  };
  aggregateStatistics: Array<{
    id: number;
    statKey: string;
    countryCode: string;
    countryName: string;
    reportYear: number;
    reportTitle: string;
    metricName: string;
    metricValue: number;
    unit: string;
    currency: string | null;
    categoryBreakdown: Array<Record<string, unknown>>;
    sourceUrl: string;
    sourceName: string;
    notes: string | null;
    publishedDate: string | null;
  }>;
}

export interface AdminCaseRecord {
  id: number;
  recordId: string;
  title: string;
  countryCode: string | null;
  countryName: string | null;
  region: string;
  provinceDistrict: string | null;
  incidentDate: string | null;
  publicationDate: string | null;
  year: number | null;
  category: string;
  recordType: string;
  claimStatus: string;
  reviewStatus: string;
  summary: string;
  sourceReports: string;
  remainsUnknown: string;
  sourceId: number;
  sourceName: string;
  sourceUrl: string;
  isNepalFeatured: boolean;
  isPublished: boolean;
  corrections: Array<{ date: string; note: string }>;
  reviewedByUid: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ImportJobRecord {
  id: number;
  sourceId: number;
  sourceName: string;
  mode: string;
  status: string;
  initiatedByEmail: string;
  totalFetched: number;
  acceptedCount: number;
  duplicateCount: number;
  rejectedCount: number;
  errorSummary: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface CorrectionRequestRecord {
  id: number;
  caseRecordId: string | null;
  requestType: string;
  reason: string;
  evidenceUrl: string | null;
  contactEmail: string | null;
  status: string;
  adminNotes: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface AuditLogRecord {
  id: number;
  actorUid: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}
