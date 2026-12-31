import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, ExternalLink } from 'lucide-react';
import type { OverviewResponse } from '../types/api.ts';
import {
  claimStatusColor,
  formatCategory,
  formatClaimStatus,
  formatDate,
  formatNumber,
  formatRecordType,
} from '../lib/format.ts';
import { buildArchiveUrl } from '../lib/router.ts';
import { isSafeHttpUrl } from '../shared/constants.ts';
import { fetchApiJson } from '../lib/api.ts';
import { EmptyState, ErrorBanner, LoadingRows } from '../components/StateViews.tsx';

export function OverviewPage({ navigate }: { navigate: (to: string) => void }) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    fetchApiJson<OverviewResponse>(
      '/api/overview',
      'The overview service is temporarily unavailable. Please try again in a moment.',
    )
      .then((json) => setData(json))
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : 'The overview service is temporarily unavailable. Please try again in a moment.',
        ),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-28 rounded-lg border border-slate-800/70 bg-[#0d1526] animate-pulse" />
        <LoadingRows count={4} />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorBanner message={error ?? 'Overview data unavailable.'} onRetry={load} />;
  }

  const { metrics, byYear, byCategory, recentAlerts, featuredNepal } = data;
  const categoryChartData = byCategory.slice(0, 8).map((c) => ({
    key: c.category,
    label: formatCategory(c.category),
    count: c.count,
  }));

  const yearMin = byYear.length ? byYear[0].year : null;
  const yearMax = byYear.length ? byYear[byYear.length - 1].year : null;
  const yearRangeLabel =
    yearMin && yearMax ? (yearMin === yearMax ? String(yearMin) : `${yearMin}–${yearMax}`) : 'All years';

  const gapRemaining = Math.max(0, metrics.archiveTarget - metrics.publishedCases);
  const progressPct = Math.min(100, (metrics.publishedCases / metrics.archiveTarget) * 100);

  return (
    <div className="space-y-8">
      {/* Editorial Intro Header */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-slate-800/80">
        <div className="max-w-2xl space-y-2.5">
          <p className="text-xs font-medium text-cyan-300 tracking-wide">
            Global Cyber Fraud Intelligence &amp; Awareness Platform
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-50 leading-tight">
            Discover. Understand. Prevent.
          </h1>
          <p className="text-sm sm:text-[15px] text-slate-400 leading-relaxed">
            A source-linked historical archive of publicly documented online fraud advisories,
            country-level statistics, and prevention guides—with dedicated coverage for Nepal.
            Built by SPPyntex · Developed by Safal Panta.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/archive')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-cyan-400 text-[#080d18] hover:bg-cyan-300 transition-colors whitespace-nowrap"
          >
            Explore Archive
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/nepal')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200 transition-colors whitespace-nowrap"
          >
            Nepal Section
          </button>
        </div>
      </section>

      {/* Primary KPI Row (All clickable to matching filtered archive) */}
      <section aria-label="Archive summary metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => navigate('/archive')}
            className="text-left rounded-lg border border-slate-800/80 bg-[#0d1526] hover:border-cyan-500/40 hover:bg-[#111b30] transition-colors p-5 group"
          >
            <div className="text-xs text-slate-400 font-medium">Published Records</div>
            <div className="mt-2 font-mono text-3xl font-semibold text-slate-50 tabular-nums">
              {formatNumber(metrics.publishedCases)}
            </div>
            <div className="mt-2 text-xs text-slate-400 flex items-center justify-between gap-2">
              <span className="truncate">
                {metrics.officialWarnings} warnings · {metrics.documentedCases} cases
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-cyan-300 shrink-0" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/map')}
            className="text-left rounded-lg border border-slate-800/80 bg-[#0d1526] hover:border-cyan-500/40 hover:bg-[#111b30] transition-colors p-5 group"
          >
            <div className="text-xs text-slate-400 font-medium">Countries Represented</div>
            <div className="mt-2 font-mono text-3xl font-semibold text-slate-50 tabular-nums">
              {formatNumber(metrics.countriesRepresented)}
            </div>
            <div className="mt-2 text-xs text-slate-400 flex items-center justify-between gap-2">
              <span className="truncate">View country coverage map</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-cyan-300 shrink-0" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/statistics')}
            className="text-left rounded-lg border border-slate-800/80 bg-[#0d1526] hover:border-cyan-500/40 hover:bg-[#111b30] transition-colors p-5 group"
          >
            <div className="text-xs text-slate-400 font-medium">Fraud Categories Active</div>
            <div className="mt-2 font-mono text-3xl font-semibold text-slate-50 tabular-nums">
              {formatNumber(metrics.categoriesRepresented)}
            </div>
            <div className="mt-2 text-xs text-slate-400 flex items-center justify-between gap-2">
              <span className="truncate">{metrics.aggregateMetricsCount} aggregate reports tracked</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-cyan-300 shrink-0" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/sources')}
            className="text-left rounded-lg border border-slate-800/80 bg-[#0d1526] hover:border-cyan-500/40 hover:bg-[#111b30] transition-colors p-5 group"
          >
            <div className="text-xs text-slate-400 font-medium">Latest Source Check</div>
            <div className="mt-2 font-mono text-xl sm:text-2xl font-semibold text-slate-50 tabular-nums leading-9">
              {metrics.latestSourceUpdate ? formatDate(metrics.latestSourceUpdate) : 'Not checked'}
            </div>
            <div className="mt-2 text-xs text-slate-400 flex items-center justify-between gap-2">
              <span className="truncate">{metrics.sourceCount} approved public sources</span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-cyan-300 shrink-0" />
            </div>
          </button>
        </div>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Historical Records by Year
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {yearRangeLabel} · Published warnings and documented cases only
              </p>
            </div>
          </div>
          {byYear.length === 0 ? (
            <EmptyState
              title="No dated records yet"
              description="Approved records with publication or incident dates will appear here."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byYear} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                  <XAxis
                    dataKey="year"
                    tick={{ fill: '#94a3b8', fontSize: 12 }}
                    axisLine={{ stroke: 'rgba(148,163,184,0.2)' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#94a3b8', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(34,211,238,0.08)' }}
                    contentStyle={{
                      backgroundColor: '#0a1120',
                      border: '1px solid rgba(148,163,184,0.25)',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#e6edf5',
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Published Records"
                    fill="#22d3ee"
                    radius={[4, 4, 0, 0]}
                    onClick={(entry) => {
                      const yr = (entry as unknown as { payload?: { year?: number } })?.payload?.year;
                      if (yr) {
                        navigate(buildArchiveUrl({ year: yr }));
                      }
                    }}
                    className="cursor-pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Records by Fraud Category
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                All published records · Click a bar to filter the archive
              </p>
            </div>
          </div>
          {categoryChartData.length === 0 ? (
            <EmptyState
              title="No categorized records"
              description="Categories populate once records are reviewed and approved."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: '#94a3b8', fontSize: 12 }}
                    axisLine={{ stroke: 'rgba(148,163,184,0.2)' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={130}
                    tick={{ fill: '#cbd5e1', fontSize: 11.5 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(34,211,238,0.08)' }}
                    contentStyle={{
                      backgroundColor: '#0a1120',
                      border: '1px solid rgba(148,163,184,0.25)',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#e6edf5',
                    }}
                  />
                  <Bar
                    dataKey="count"
                    name="Published Records"
                    fill="#38bdf8"
                    radius={[0, 4, 4, 0]}
                    onClick={(entry) => {
                      const key = (entry as unknown as { payload?: { key?: string } })?.payload?.key;
                      if (key) {
                        navigate(buildArchiveUrl({ category: key }));
                      }
                    }}
                    className="cursor-pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Recent Awareness Alerts & Featured Nepal Reports */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-lg border border-slate-800/80 bg-[#0d1526] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800/70">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Recent Awareness Alerts
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Latest approved advisories ordered by source publication date
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/feed')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
            >
              View Feed
            </button>
          </div>
          {recentAlerts.length === 0 ? (
            <div className="pt-6">
              <EmptyState
                title="No published awareness alerts yet"
                description="Approved public advisories from official sources will appear here."
              />
            </div>
          ) : (
            <ul className="divide-y divide-slate-800/70">
              {recentAlerts.map((item) => (
                <li key={item.recordId} className="py-4 first:pt-4 last:pb-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 mb-1.5">
                    <span className="font-mono text-slate-500">{item.recordId}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.countryName || item.region}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatCategory(item.category)}</span>
                    <span aria-hidden="true">·</span>
                    <span className={claimStatusColor(item.claimStatus)}>
                      {formatClaimStatus(item.claimStatus)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/cases/${item.recordId}`)}
                    className="text-left font-display text-[15px] font-semibold text-slate-100 hover:text-cyan-200 transition-colors leading-snug"
                  >
                    {item.title}
                  </button>
                  <p className="mt-1.5 text-xs sm:text-[13px] text-slate-400 line-clamp-2 leading-relaxed">
                    {item.summary}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>{item.sourceName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(item.publicationDate)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRecordType(item.recordType)}</span>
                    {isSafeHttpUrl(item.sourceUrl) && (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-cyan-300/90 hover:text-cyan-200"
                      >
                        Source
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800/70">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Featured Nepal Reports
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Verified notices for Nepal
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/nepal')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
            >
              Nepal Hub
            </button>
          </div>
          {featuredNepal.length === 0 ? (
            <div className="pt-6">
              <EmptyState
                title="No Nepal records yet"
                description="Official Nepal Police Cyber Bureau and NRB notices appear here once reviewed."
              />
            </div>
          ) : (
            <ul className="divide-y divide-slate-800/70 flex-1">
              {featuredNepal.map((n) => (
                <li key={n.recordId} className="py-3.5">
                  <div className="text-[11px] text-slate-400 mb-1">
                    {formatCategory(n.category)} · {formatDate(n.publicationDate)}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/cases/${n.recordId}`)}
                    className="text-left text-sm font-semibold text-slate-100 hover:text-cyan-200 transition-colors leading-snug"
                  >
                    {n.title}
                  </button>
                  <div className="mt-1 text-[11px] text-slate-500">{n.sourceName}</div>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 pt-4 border-t border-slate-800/70 text-xs text-slate-400">
            Emergency in Nepal: <span className="font-mono text-slate-200">1247</span> (Anti-Cyber Scam Centre) ·{' '}
            <span className="font-mono text-slate-200">100</span> (Police Control)
          </div>
        </div>
      </section>

      {/* Honest Archive Coverage vs Long-Term Target */}
      <section className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Archive Coverage Transparency (Long-Term Target: {formatNumber(metrics.archiveTarget)} Records)
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              This archive currently contains{' '}
              <span className="font-mono text-slate-200">{formatNumber(metrics.publishedCases)}</span>{' '}
              legitimately sourced, approved public records ({formatNumber(gapRemaining)} below the
              long-term {formatNumber(metrics.archiveTarget)} target). Currently connected official
              public sources expose an estimated{' '}
              <span className="font-mono text-slate-200">
                {formatNumber(metrics.estimatedEligibleFromCurrentSources)}
              </span>{' '}
              eligible publications; aggregate complaint counts are intentionally kept separate and
              are never fabricated into individual cases.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/sources')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0"
          >
            Source Registry
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="mt-4 h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden" aria-hidden="true">
          <div
            className="h-full bg-cyan-400 rounded-full"
            style={{ width: `${Math.max(progressPct, metrics.publishedCases > 0 ? 0.6 : 0)}%` }}
          />
        </div>
      </section>
    </div>
  );
}
