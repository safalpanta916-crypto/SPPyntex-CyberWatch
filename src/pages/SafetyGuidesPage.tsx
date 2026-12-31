import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import type { SafetyGuide } from '../types/api.ts';
import { formatCategory } from '../lib/format.ts';
import { fetchApiJson } from '../lib/api.ts';
import { EmptyState, ErrorBanner, LoadingRows } from '../components/StateViews.tsx';

const AUDIENCES = ['All', 'Nepal', 'General Public', 'Families & Seniors'];

export function SafetyGuidesPage() {
  const [audience, setAudience] = useState('All');
  const [query, setQuery] = useState('');
  const [guides, setGuides] = useState<SafetyGuide[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams();
    if (audience !== 'All') qs.set('audience', audience);
    if (query.trim()) qs.set('q', query.trim());
    fetchApiJson<{ guides: SafetyGuide[] }>(
      `/api/safety-guides?${qs.toString()}`,
      'Safety guides are temporarily unavailable. Please try again in a moment.',
    )
      .then((json) => setGuides(json.guides))
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : 'Safety guides are temporarily unavailable. Please try again in a moment.',
        ),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [audience, query]);

  return (
    <div className="space-y-6">
      <section className="pb-5 border-b border-slate-800/80 space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50">
          Safety Guides
        </h1>
        <p className="text-sm text-slate-400 max-w-2xl leading-relaxed">
          Clear, practical guidance to recognize common online fraud patterns, prevent financial
          loss, and respond promptly using official reporting channels.
        </p>
      </section>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0d1526] border border-slate-800"
          role="tablist"
          aria-label="Filter guides by audience"
        >
          {AUDIENCES.map((aud) => (
            <button
              key={aud}
              type="button"
              role="tab"
              aria-selected={audience === aud}
              onClick={() => setAudience(aud)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                audience === aud
                  ? 'bg-cyan-400 text-[#080d18] font-semibold'
                  : 'text-slate-300 hover:text-slate-100'
              }`}
            >
              {aud}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search guides..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-md bg-[#0d1526] border border-slate-800 text-slate-100 placeholder:text-slate-500"
          />
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingRows count={3} />
      ) : guides.length === 0 ? (
        <EmptyState
          title="No guides match your filter"
          description="Clear the search query or switch back to All audiences."
          actionLabel="Show All Guides"
          onAction={() => {
            setAudience('All');
            setQuery('');
          }}
        />
      ) : (
        <div className="space-y-5">
          {guides.map((guide) => (
            <article
              key={guide.slug}
              className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5 sm:p-6 space-y-5"
            >
              <header className="space-y-1.5">
                <div className="text-xs text-slate-400">
                  {guide.audience} · {formatCategory(guide.category)}
                </div>
                <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-50">
                  {guide.title}
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed max-w-3xl">
                  {guide.summary}
                </p>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-slate-800/70">
                <div>
                  <h3 className="text-xs font-semibold text-amber-300 mb-2.5">Warning Signs</h3>
                  <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc pl-4">
                    {guide.warningSigns.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-cyan-300 mb-2.5">How to Prevent</h3>
                  <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc pl-4">
                    {guide.preventionSteps.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-emerald-300 mb-2.5">
                    If Targeted or Affected
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc pl-4">
                    {guide.responseSteps.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
