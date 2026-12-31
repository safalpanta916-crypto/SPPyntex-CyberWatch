import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ExternalLink } from 'lucide-react';
import type { StatisticsResponse } from '../types/api.ts';
import {
  formatCategory,
  formatClaimStatus,
  formatDate,
  formatNumber,
  formatStatValue,
} from '../lib/format.ts';
import { isSafeHttpUrl } from '../shared/constants.ts';
import { fetchApiJson } from '../lib/api.ts';
import { ErrorBanner, LoadingRows } from '../components/StateViews.tsx';

export function StatisticsPage() {
  const [data, setData] = useState<StatisticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    fetchApiJson<StatisticsResponse>(
      '/api/statistics',
      'The statistics service is temporarily unavailable. Please try again in a moment.',
    )
      .then((json) => setData(json))
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : 'The statistics service is temporarily unavailable. Please try again in a moment.',
        ),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingRows count={4} />;
  if (error || !data) {
    return (
      <ErrorBanner
        message={error ?? 'The statistics service is temporarily unavailable. Please try again in a moment.'}
        onRetry={load}
      />
    );
  }

  const claimChartData = data.archiveCounts.byClaimStatus.map((c) => ({
    label: formatClaimStatus(c.claimStatus),
    count: c.count,
  }));

  const categoryChartData = data.archiveCounts.byCategory.slice(0, 10).map((c) => ({
    label: formatCategory(c.category),
    count: c.count,
  }));

  return (
    <div className="space-y-8">
      <section className="pb-5 border-b border-slate-800/80 space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50">
          Statistics &amp; Trends
        </h1>
        <p className="text-sm text-slate-400 max-w-3xl leading-relaxed">
          CyberWatch strictly separates counts of <strong className="text-slate-200 font-medium">archived records</strong> from{' '}
          <strong className="text-slate-200 font-medium">official annual aggregate complaint statistics</strong>.
          Aggregate totals are never expanded into fictional individual cases, and differences in
          published counts across countries reflect reporting availability rather than underlying
          fraud prevalence.
        </p>
      </section>

      {/* SECTION A: Official Aggregate Complaint Statistics (Separate Dataset) */}
      <section className="space-y-4">
        <div>
          <div className="text-xs font-medium text-cyan-300">Dataset C · Separate from Case Archive</div>
          <h2 className="font-display text-xl font-semibold text-slate-100 mt-1">
            Official Annual Aggregate Complaint &amp; Loss Reports
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Figures below come directly from published annual reports issued by official public
            agencies. Values reflect self-reported complaints in each agency’s native currency.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.aggregateStatistics.map((st) => (
            <article
              key={st.statKey}
              className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                  <span>{st.countryName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{st.reportYear}</span>
                  <span aria-hidden="true">·</span>
                  <span>{st.sourceName}</span>
                </div>
                <div className="font-mono text-2xl sm:text-3xl font-semibold text-slate-50 tabular-nums pt-1">
                  {formatStatValue(st.metricValue, st.unit, st.currency)}
                </div>
                <h3 className="text-sm font-medium text-slate-200">{st.metricName}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{st.notes}</p>
              </div>
              <div className="pt-3 border-t border-slate-800/70 flex items-center justify-between gap-3 text-xs text-slate-500">
                <span>{st.reportTitle} · {formatDate(st.publishedDate)}</span>
                {isSafeHttpUrl(st.sourceUrl) && (
                  <a
                    href={st.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0"
                  >
                    Report
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* SECTION B: CyberWatch Published Archive Breakdown */}
      <section className="space-y-4 pt-4 border-t border-slate-800/80">
        <div>
          <div className="text-xs font-medium text-cyan-300">Datasets A &amp; B · Published Archive Records</div>
          <h2 className="font-display text-xl font-semibold text-slate-100 mt-1">
            CyberWatch Archive Composition
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Derived strictly from approved, published records currently stored in PostgreSQL
            (synthetic test rows excluded).
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Archive Records by Year &amp; Record Type
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 mb-4">
              Official warnings vs. documented individual cases
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.archiveCounts.byYear} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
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
                  <Legend wrapperStyle={{ fontSize: '12px', color: '#94a3b8' }} />
                  <Bar
                    dataKey="officialWarnings"
                    name="Official Warnings"
                    stackId="a"
                    fill="#22d3ee"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="documentedCases"
                    name="Documented Cases"
                    stackId="a"
                    fill="#818cf8"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Archive Records by Verification / Claim Status
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 mb-4">
              Distinguishing official warnings, confirmed findings, reported incidents, and allegations
            </p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={claimChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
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
                  <Bar dataKey="count" name="Records" fill="#34d399" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5">
          <h3 className="font-display text-sm font-semibold text-slate-100 mb-3">
            Archive Category Distribution (Top 10)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {categoryChartData.map((row) => (
              <div
                key={row.label}
                className="rounded-md border border-slate-800/70 bg-[#0a1120] p-3 flex items-center justify-between gap-2"
              >
                <span className="text-xs text-slate-300 truncate">{row.label}</span>
                <span className="font-mono text-sm font-semibold text-cyan-300 tabular-nums shrink-0">
                  {formatNumber(row.count)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
