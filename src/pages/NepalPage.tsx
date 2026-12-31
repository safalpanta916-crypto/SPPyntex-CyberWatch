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
import { ArrowRight, ExternalLink, PhoneCall } from 'lucide-react';
import type { NepalResponse } from '../types/api.ts';
import {
  collectionStatusLabel,
  formatCategory,
  formatDate,
  formatNumber,
  formatRecordType,
} from '../lib/format.ts';
import { buildArchiveUrl } from '../lib/router.ts';
import { isSafeHttpUrl } from '../shared/constants.ts';
import { fetchApiJson } from '../lib/api.ts';
import { EmptyState, ErrorBanner, LoadingRows } from '../components/StateViews.tsx';

export function NepalPage({ navigate }: { navigate: (to: string) => void }) {
  const [data, setData] = useState<NepalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    fetchApiJson<NepalResponse>(
      '/api/nepal',
      'The Nepal advisory service is temporarily unavailable. Please try again in a moment.',
    )
      .then((json) => setData(json))
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : 'The Nepal advisory service is temporarily unavailable. Please try again in a moment.',
        ),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingRows count={4} />;
  if (error || !data) {
    return <ErrorBanner message={error ?? 'Nepal data unavailable.'} onRetry={load} />;
  }

  const categoryData = data.byCategory.map((c) => ({
    key: c.category,
    label: formatCategory(c.category),
    count: c.count,
  }));

  return (
    <div className="space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-800/80">
        <div className="max-w-2xl space-y-2">
          <div className="text-xs font-medium text-cyan-300">Dedicated Regional Coverage</div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50">
            Nepal Cyber Fraud Watch
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Publicly documented advisories and awareness resources relevant to Nepal, sourced from
            Nepal Police Cyber Bureau and Nepal Rastra Bank. District or province details are only
            listed when explicitly verified in the source publication.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate(buildArchiveUrl({ country: 'NP' }))}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md border border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/10 transition-colors whitespace-nowrap shrink-0"
        >
          Open Filtered Nepal Archive
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* Official Nepal Reporting Channels */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-100">
            Official Reporting Resources in Nepal
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            If you or someone you know experiences online financial fraud in Nepal, use official
            government and banking channels directly. SPPyntex CyberWatch cannot receive crime
            reports or freeze funds.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {data.reportingResources.map((res) => (
            <div
              key={res.name}
              className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-mono text-cyan-300">
                  <PhoneCall className="h-3.5 w-3.5 shrink-0" />
                  <span>{res.channel}</span>
                </div>
                <h3 className="text-sm font-semibold text-slate-100 leading-snug">{res.name}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{res.purpose}</p>
              </div>
              {isSafeHttpUrl(res.url) && (
                <a
                  href={res.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200"
                >
                  Official Site
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Summary & Category Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5 space-y-5">
          <div>
            <div className="text-xs text-slate-400">Published Nepal Records</div>
            <div className="mt-1 font-mono text-3xl font-semibold text-slate-50 tabular-nums">
              {formatNumber(data.totalRecords)}
            </div>
            <p className="mt-2 text-xs text-slate-400 leading-relaxed">
              Verified public notices only. No province or district is inferred when omitted by the
              issuing authority.
            </p>
          </div>

          <div className="pt-4 border-t border-slate-800/70 space-y-3">
            <h3 className="text-xs font-semibold text-slate-200">Monitored Nepal Sources</h3>
            {data.sources.map((s) => (
              <div key={s.slug} className="text-xs space-y-0.5">
                {isSafeHttpUrl(s.officialUrl) ? (
                  <a
                    href={s.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1"
                  >
                    {s.name}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span className="font-medium text-slate-200">{s.name}</span>
                )}
                <div className="text-slate-500">
                  {collectionStatusLabel(s.collectionStatus)} · Checked{' '}
                  {formatDate(s.lastSuccessfulCheckAt)}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 rounded-lg border border-slate-800/80 bg-[#0d1526] p-5">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Nepal Advisories by Fraud Category
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Published official warnings · Click a bar to filter archive records
          </p>
          {categoryData.length === 0 ? (
            <EmptyState
              title="No categorized Nepal notices"
              description="Notices appear after editorial review."
            />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryData}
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
                    name="Nepal Records"
                    fill="#22d3ee"
                    radius={[0, 4, 4, 0]}
                    onClick={(entry) => {
                      const key = (entry as unknown as { payload?: { key?: string } })?.payload?.key;
                      if (key) navigate(buildArchiveUrl({ country: 'NP', category: key }));
                    }}
                    className="cursor-pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Published Nepal Advisories */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-100">
          Published Nepal Advisories &amp; Notices
        </h2>
        <div className="rounded-lg border border-slate-800/80 bg-[#0d1526] divide-y divide-slate-800/75">
          {data.items.map((item) => (
            <article key={item.recordId} className="p-5 hover:bg-[#101a2e]/70 transition-colors">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 mb-1.5">
                <span className="font-mono text-slate-400">{item.recordId}</span>
                <span aria-hidden="true">·</span>
                <span>{formatCategory(item.category)}</span>
                <span aria-hidden="true">·</span>
                <span>{formatRecordType(item.recordType)}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {item.provinceDistrict
                    ? item.provinceDistrict
                    : 'National / Location unspecified in source'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/cases/${item.recordId}`)}
                className="text-left font-display text-base font-semibold text-slate-100 hover:text-cyan-200 transition-colors"
              >
                {item.title}
              </button>
              <p className="mt-1.5 text-sm text-slate-400 leading-relaxed max-w-4xl">
                {item.summary}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span className="text-slate-300">{item.sourceName}</span>
                <span aria-hidden="true">·</span>
                <span>{formatDate(item.publicationDate)}</span>
                {isSafeHttpUrl(item.sourceUrl) && (
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
                  >
                    Original Notice
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Nepal Trend by Year & Nepal-Specific Safety Guides */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Nepal Published Notices by Year
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Official warnings only · Reflects published archive counts, not total complaints
          </p>
          {data.byYear.length === 0 ? (
            <EmptyState
              title="No dated Nepal notices"
              description="Approved notices with publication dates appear here."
            />
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.byYear} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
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
                    name="Nepal Advisories"
                    fill="#38bdf8"
                    radius={[4, 4, 0, 0]}
                    onClick={(entry) => {
                      const yr = (entry as unknown as { payload?: { year?: number } })?.payload?.year;
                      if (yr) navigate(buildArchiveUrl({ country: 'NP', year: yr }));
                    }}
                    className="cursor-pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Nepal Safety Guidance
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Practical steps tailored to digital wallets and mobile banking in Nepal
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/guides')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
            >
              All Guides
            </button>
          </div>
          {data.guides.length === 0 ? (
            <EmptyState
              title="No Nepal guides available"
              description="See the Safety Guides page for general protection steps."
            />
          ) : (
            <div className="space-y-4">
              {data.guides.map((g) => (
                <div key={g.slug} className="space-y-2 border-t border-slate-800/70 pt-3 first:border-t-0 first:pt-0">
                  <h3 className="text-sm font-semibold text-slate-100">{g.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{g.summary}</p>
                  <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                    {g.preventionSteps.slice(0, 3).map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
