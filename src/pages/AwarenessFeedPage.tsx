import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { CasesListResponse } from '../types/api.ts';
import {
  claimStatusColor,
  formatCategory,
  formatClaimStatus,
  formatDate,
  formatDateTime,
} from '../lib/format.ts';
import { isSafeHttpUrl } from '../shared/constants.ts';
import { fetchApiJson } from '../lib/api.ts';
import { EmptyState, ErrorBanner, LoadingRows } from '../components/StateViews.tsx';

export function AwarenessFeedPage({ navigate }: { navigate: (to: string) => void }) {
  const [scope, setScope] = useState<'all' | 'nepal' | 'international'>('all');
  const [data, setData] = useState<CasesListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams({ sort: 'date_desc', page: '1', pageSize: '30' });
    if (scope !== 'all') qs.set('scope', scope);
    fetchApiJson<CasesListResponse>(
      `/api/cases?${qs.toString()}`,
      'The awareness feed is temporarily unavailable. Please try again in a moment.',
    )
      .then((json) => setData(json))
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : 'The awareness feed is temporarily unavailable. Please try again in a moment.',
        ),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [scope]);

  return (
    <div className="space-y-6">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-800/80">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50">
            Awareness Feed
          </h1>
          <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
            Editorial summaries of publicly issued fraud warnings and annual reports. Coverage is
            periodically reviewed—not real-time. Every item clearly separates source claims from
            CyberWatch summaries.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0d1526] border border-slate-800 shrink-0"
          role="tablist"
          aria-label="Filter feed by region"
        >
          {[
            { key: 'all', label: 'All Regions' },
            { key: 'nepal', label: 'Nepal' },
            { key: 'international', label: 'International' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={scope === tab.key}
              onClick={() => setScope(tab.key as 'all' | 'nepal' | 'international')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                scope === tab.key
                  ? 'bg-cyan-400 text-[#080d18] font-semibold'
                  : 'text-slate-300 hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingRows count={4} />
      ) : data && data.items.length === 0 ? (
        <EmptyState
          title="No awareness items for this filter"
          description="Try switching between Nepal, International, or All Regions."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {data?.items.map((item) => (
            <article
              key={item.recordId}
              className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5 flex flex-col justify-between gap-4 hover:border-slate-700 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                  <span>{item.countryName || item.region}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatCategory(item.category)}</span>
                  <span aria-hidden="true">·</span>
                  <span className={claimStatusColor(item.claimStatus)}>
                    {formatClaimStatus(item.claimStatus)}
                  </span>
                </div>

                <h2 className="font-display text-lg font-semibold text-slate-50 leading-snug">
                  <button
                    type="button"
                    onClick={() => navigate(`/cases/${item.recordId}`)}
                    className="text-left hover:text-cyan-200 transition-colors"
                  >
                    {item.title}
                  </button>
                </h2>

                <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                  <span className="text-slate-500 font-medium">CyberWatch summary: </span>
                  {item.summary}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <div>
                  <div className="text-slate-300 font-medium">{item.sourceName}</div>
                  <div className="text-[11px] text-slate-500">
                    Published {formatDate(item.publicationDate)} · Last checked{' '}
                    {formatDateTime(item.sourceLastCheckedAt)}
                  </div>
                </div>
                {isSafeHttpUrl(item.sourceUrl) && (
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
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
    </div>
  );
}
