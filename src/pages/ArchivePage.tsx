import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  RotateCcw,
  Search,
  Share2,
} from 'lucide-react';
import {
  CLAIM_STATUSES,
  FRAUD_CATEGORIES,
  RECORD_TYPES,
  isSafeHttpUrl,
} from '../shared/constants.ts';
import type { CasesListResponse } from '../types/api.ts';
import {
  claimStatusColor,
  formatCategory,
  formatClaimStatus,
  formatDate,
  formatNumber,
  formatRecordType,
} from '../lib/format.ts';
import { buildArchiveUrl } from '../lib/router.ts';
import { fetchApiJson } from '../lib/api.ts';
import { EmptyState, ErrorBanner, LoadingRows } from '../components/StateViews.tsx';

interface ArchivePageProps {
  params: URLSearchParams;
  navigate: (to: string, replace?: boolean) => void;
}

export function ArchivePage({ params, navigate }: ArchivePageProps) {
  const [searchInput, setSearchInput] = useState(params.get('q') ?? '');
  const [data, setData] = useState<CasesListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const q = params.get('q') ?? '';
  const country = params.get('country') ?? '';
  const year = params.get('year') ?? '';
  const category = params.get('category') ?? '';
  const source = params.get('source') ?? '';
  const recordType = params.get('recordType') ?? '';
  const claimStatus = params.get('claimStatus') ?? '';
  const sort = params.get('sort') ?? 'date_desc';
  const page = Number.parseInt(params.get('page') ?? '1', 10) || 1;

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  const load = () => {
    setLoading(true);
    setError(null);
    const apiQs = new URLSearchParams();
    if (q) apiQs.set('q', q);
    if (country) apiQs.set('country', country);
    if (year) apiQs.set('year', year);
    if (category) apiQs.set('category', category);
    if (source) apiQs.set('source', source);
    if (recordType) apiQs.set('recordType', recordType);
    if (claimStatus) apiQs.set('claimStatus', claimStatus);
    apiQs.set('sort', sort);
    apiQs.set('page', String(page));
    apiQs.set('pageSize', '12');

    fetchApiJson<CasesListResponse>(
      `/api/cases?${apiQs.toString()}`,
      'The archive service is temporarily unavailable. Please try again in a moment.',
    )
      .then((json) => setData(json))
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : 'The archive service is temporarily unavailable. Please try again in a moment.',
        ),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [q, country, year, category, source, recordType, claimStatus, sort, page]);

  const updateFilter = (patch: Record<string, string | number | undefined>) => {
    navigate(
      buildArchiveUrl({
        q,
        country,
        year,
        category,
        source,
        recordType,
        claimStatus,
        sort,
        page: 1,
        ...patch,
      }),
      true,
    );
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateFilter({ q: searchInput.trim(), page: 1 });
  };

  const resetAll = () => {
    setSearchInput('');
    navigate('/archive', true);
  };

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const hasFilters = Boolean(q || country || year || category || source || recordType || claimStatus);

  return (
    <div className="space-y-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-800/80">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50">
            Global Case Archive
          </h1>
          <p className="mt-1.5 text-sm text-slate-400 max-w-2xl">
            Server-side paginated repository of approved, source-linked cyber fraud warnings and
            documented cases. Aggregate statistics are maintained separately.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={copyShareUrl}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200 transition-colors whitespace-nowrap"
          >
            <Share2 className="h-3.5 w-3.5" />
            {copied ? 'Link Copied' : 'Share Search'}
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800/70 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filters
            </button>
          )}
        </div>
      </section>

      {/* Search & Filter Controls */}
      <section className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-4 sm:p-5 space-y-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search titles, record IDs (e.g., CW-NP-2025-0001), summaries, or sources..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-md bg-[#080d18] border border-slate-700/80 text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold rounded-md bg-cyan-400 text-[#080d18] hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            Search Archive
          </button>
        </form>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <label className="block">
            <span className="block text-[11px] text-slate-400 mb-1">Country</span>
            <select
              value={country}
              onChange={(e) => updateFilter({ country: e.target.value })}
              className="w-full px-2.5 py-2 text-xs rounded-md bg-[#080d18] border border-slate-700/80 text-slate-100"
            >
              <option value="">All countries</option>
              {data?.facets.countries.map((c) =>
                c.code ? (
                  <option key={c.code} value={c.code}>
                    {c.name || c.code} ({c.count})
                  </option>
                ) : null,
              )}
            </select>
          </label>

          <label className="block">
            <span className="block text-[11px] text-slate-400 mb-1">Year</span>
            <select
              value={year}
              onChange={(e) => updateFilter({ year: e.target.value })}
              className="w-full px-2.5 py-2 text-xs rounded-md bg-[#080d18] border border-slate-700/80 text-slate-100"
            >
              <option value="">All years</option>
              {data?.facets.years.map((y) =>
                y.year ? (
                  <option key={y.year} value={String(y.year)}>
                    {y.year} ({y.count})
                  </option>
                ) : null,
              )}
            </select>
          </label>

          <label className="block">
            <span className="block text-[11px] text-slate-400 mb-1">Fraud Category</span>
            <select
              value={category}
              onChange={(e) => updateFilter({ category: e.target.value })}
              className="w-full px-2.5 py-2 text-xs rounded-md bg-[#080d18] border border-slate-700/80 text-slate-100"
            >
              <option value="">All categories</option>
              {FRAUD_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="block text-[11px] text-slate-400 mb-1">Source</span>
            <select
              value={source}
              onChange={(e) => updateFilter({ source: e.target.value })}
              className="w-full px-2.5 py-2 text-xs rounded-md bg-[#080d18] border border-slate-700/80 text-slate-100"
            >
              <option value="">All sources</option>
              {data?.facets.sources.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name} ({s.count})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="block text-[11px] text-slate-400 mb-1">Record Type</span>
            <select
              value={recordType}
              onChange={(e) => updateFilter({ recordType: e.target.value })}
              className="w-full px-2.5 py-2 text-xs rounded-md bg-[#080d18] border border-slate-700/80 text-slate-100"
            >
              <option value="">All types</option>
              {RECORD_TYPES.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="block text-[11px] text-slate-400 mb-1">Sort By</span>
            <select
              value={sort}
              onChange={(e) => updateFilter({ sort: e.target.value })}
              className="w-full px-2.5 py-2 text-xs rounded-md bg-[#080d18] border border-slate-700/80 text-slate-100"
            >
              <option value="date_desc">Newest First</option>
              <option value="date_asc">Oldest First</option>
              <option value="relevance">Relevance</option>
            </select>
          </label>
        </div>

        {/* Interactive Claim Status Segmented Filter */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/70">
          <span className="text-[11px] text-slate-400 mr-1">Claim distinction:</span>
          <button
            type="button"
            onClick={() => updateFilter({ claimStatus: '' })}
            className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
              !claimStatus
                ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-500/35'
                : 'text-slate-400 border border-slate-800 hover:text-slate-200'
            }`}
          >
            All
          </button>
          {CLAIM_STATUSES.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => updateFilter({ claimStatus: s.key })}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap ${
                claimStatus === s.key
                  ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-500/35'
                  : 'text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </section>

      {/* Result Count Bar */}
      {data && !loading && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <div>
            Showing <span className="font-mono text-slate-200">{data.items.length}</span> of{' '}
            <span className="font-mono text-slate-200">{formatNumber(data.total)}</span> approved
            public records (synthetic test rows excluded)
          </div>
          <div className="font-mono text-slate-500">
            Page {data.page} of {data.totalPages}
          </div>
        </div>
      )}

      {/* Results List */}
      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingRows count={5} />
      ) : data && data.items.length === 0 ? (
        <EmptyState
          title="No matching records found"
          description="Try broadening your search terms or clearing one of the active filters."
          actionLabel="Reset Filters"
          onAction={resetAll}
        />
      ) : (
        <div className="rounded-lg border border-slate-800/80 bg-[#0d1526] divide-y divide-slate-800/75">
          {data?.items.map((item) => (
            <article
              key={item.recordId}
              className="p-5 hover:bg-[#101a2e]/70 transition-colors"
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 mb-1.5">
                <span className="font-mono text-slate-400">{item.recordId}</span>
                <span aria-hidden="true">·</span>
                <span>{formatRecordType(item.recordType)}</span>
                <span aria-hidden="true">·</span>
                <span className={claimStatusColor(item.claimStatus)}>
                  {formatClaimStatus(item.claimStatus)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{item.countryName || item.region}</span>
                <span aria-hidden="true">·</span>
                <span>{formatCategory(item.category)}</span>
              </div>

              <button
                type="button"
                onClick={() => navigate(`/cases/${item.recordId}`)}
                className="text-left font-display text-base font-semibold text-slate-100 hover:text-cyan-200 transition-colors leading-snug"
              >
                {item.title}
              </button>

              <p className="mt-1.5 text-sm text-slate-400 leading-relaxed max-w-4xl">
                {item.summary}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span className="text-slate-300">{item.sourceName}</span>
                <span aria-hidden="true">·</span>
                <span>Published {formatDate(item.publicationDate)}</span>
                {item.sourceLastCheckedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Checked {formatDate(item.sourceLastCheckedAt)}</span>
                  </>
                )}
                {isSafeHttpUrl(item.sourceUrl) && (
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
                  >
                    Original Source
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Server-side Pagination */}
      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={data.page <= 1}
            onClick={() => updateFilter({ page: data.page - 1 })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800/70 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Previous
          </button>
          <span className="text-xs font-mono text-slate-400">
            Page {data.page} / {data.totalPages}
          </span>
          <button
            type="button"
            disabled={data.page >= data.totalPages}
            onClick={() => updateFilter({ page: data.page + 1 })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800/70 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
