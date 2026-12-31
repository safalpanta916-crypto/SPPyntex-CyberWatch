import { useEffect, useMemo, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import worldAtlas from 'world-atlas/countries-110m.json';
import { ArrowRight } from 'lucide-react';
import { COUNTRY_NUMERIC_TO_ISO2 } from '../shared/constants.ts';
import type { StatisticsResponse } from '../types/api.ts';
import { buildArchiveUrl } from '../lib/router.ts';
import { formatNumber } from '../lib/format.ts';
import { fetchApiJson } from '../lib/api.ts';
import { ErrorBanner, LoadingRows } from '../components/StateViews.tsx';

export function GlobalMapPage({ navigate }: { navigate: (to: string) => void }) {
  const [data, setData] = useState<StatisticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hovered, setHovered] = useState<{ name: string; iso2: string | null; count: number } | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    fetchApiJson<StatisticsResponse>(
      '/api/statistics',
      'Geographic coverage data is temporarily unavailable. Please try again in a moment.',
    )
      .then((json) => setData(json))
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : 'Geographic coverage data is temporarily unavailable. Please try again in a moment.',
        ),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const countsByIso = useMemo(() => {
    const map = new Map<string, { name: string; archivedCount: number; officialWarnings: number; documentedCases: number }>();
    for (const c of data?.archiveCounts.byCountry ?? []) {
      map.set(c.countryCode, {
        name: c.countryName,
        archivedCount: c.archivedCount,
        officialWarnings: c.officialWarnings,
        documentedCases: c.documentedCases,
      });
    }
    return map;
  }, [data]);

  const maxCount = useMemo(() => {
    let max = 1;
    for (const v of countsByIso.values()) {
      if (v.archivedCount > max) max = v.archivedCount;
    }
    return max;
  }, [countsByIso]);

  const features = useMemo(() => {
    const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection }>;
    return feature(topo, topo.objects.countries).features;
  }, []);

  const pathGenerator = useMemo(() => {
    const projection = geoNaturalEarth1().scale(165).translate([470, 248]);
    return geoPath().projection(projection);
  }, []);

  const getFill = (iso2: string | null) => {
    if (!iso2) return '#111b2e';
    const entry = countsByIso.get(iso2);
    if (!entry || entry.archivedCount === 0) return '#121d33';
    const ratio = entry.archivedCount / maxCount;
    if (ratio >= 0.7) return '#06b6d4';
    if (ratio >= 0.4) return '#0891b2';
    return '#155e75';
  };

  if (loading) return <LoadingRows count={3} />;
  if (error || !data) {
    return (
      <ErrorBanner
        message={error ?? 'Geographic coverage data is temporarily unavailable. Please try again in a moment.'}
        onRetry={load}
      />
    );
  }

  return (
    <div className="space-y-6">
      <section className="pb-5 border-b border-slate-800/80 space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50">
          Global Fraud Coverage Map
        </h1>
        <p className="text-sm text-slate-400 max-w-3xl leading-relaxed">
          Interactive country-level view of <strong className="text-slate-200 font-medium">published CyberWatch archive records</strong>.
          Coverage differs significantly by country, reporting infrastructure, and data-sharing
          rules—higher record counts reflect source availability and editorial coverage, not higher
          actual fraud rates.
        </p>
      </section>

      <section className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 text-xs">
          <div className="text-slate-300 font-medium">
            {hovered
              ? `${hovered.name}: ${hovered.count} published ${hovered.count === 1 ? 'record' : 'records'}${hovered.iso2 && hovered.count > 0 ? ' (click to view archive)' : ''}`
              : 'Hover over any country to inspect coverage; click shaded countries to filter the archive.'}
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#121d33] border border-slate-700" />
              0 records
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#155e75]" />
              1–{Math.max(1, Math.floor(maxCount * 0.4))}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#06b6d4]" />
              Highest coverage ({maxCount})
            </span>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 940 480"
            className="w-full h-auto min-w-[640px]"
            role="img"
            aria-label="Interactive world map showing published CyberWatch records by country"
          >
            <rect width="940" height="480" fill="#080d18" rx="6" />
            <g>
              {features.map((feat) => {
                const numId = String(feat.id ?? '').padStart(3, '0');
                const meta = COUNTRY_NUMERIC_TO_ISO2[numId];
                const iso2 = meta?.iso2 ?? null;
                const fallbackName =
                  (feat.properties as { name?: string } | undefined)?.name ?? 'Unknown region';
                const entry = iso2 ? countsByIso.get(iso2) : undefined;
                const count = entry?.archivedCount ?? 0;
                const d = pathGenerator(feat);
                if (!d) return null;

                return (
                  <path
                    key={numId}
                    d={d}
                    fill={getFill(iso2)}
                    stroke="rgba(148,163,184,0.22)"
                    strokeWidth={0.5}
                    className={
                      iso2 && count > 0
                        ? 'cursor-pointer transition-opacity hover:opacity-85'
                        : 'transition-opacity'
                    }
                    onMouseEnter={() =>
                      setHovered({
                        name: meta?.name ?? fallbackName,
                        iso2,
                        count,
                      })
                    }
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => {
                      if (iso2 && count > 0) {
                        navigate(buildArchiveUrl({ country: iso2 }));
                      }
                    }}
                  />
                );
              })}
            </g>
          </svg>
        </div>
      </section>

      {/* Country Breakdown Table */}
      <section className="rounded-lg border border-slate-800/80 bg-[#0d1526] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Countries with Published Archive Records
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Archive record counts only—separate from national aggregate complaint totals.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800/80 text-xs text-slate-400 bg-[#0a1120]">
              <tr>
                <th className="py-3 px-5 font-medium">Country</th>
                <th className="py-3 px-5 font-medium text-right">Official Warnings</th>
                <th className="py-3 px-5 font-medium text-right">Documented Cases</th>
                <th className="py-3 px-5 font-medium text-right">Total Archived</th>
                <th className="py-3 px-5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.archiveCounts.byCountry.map((row) => (
                <tr key={row.countryCode} className="hover:bg-[#101a2e]/60">
                  <td className="py-3 px-5 text-slate-100 font-medium">
                    {row.countryName}{' '}
                    <span className="font-mono text-xs text-slate-500 ml-1">{row.countryCode}</span>
                  </td>
                  <td className="py-3 px-5 text-right font-mono text-slate-300 tabular-nums">
                    {formatNumber(row.officialWarnings)}
                  </td>
                  <td className="py-3 px-5 text-right font-mono text-slate-300 tabular-nums">
                    {formatNumber(row.documentedCases)}
                  </td>
                  <td className="py-3 px-5 text-right font-mono text-cyan-300 font-medium tabular-nums">
                    {formatNumber(row.archivedCount)}
                  </td>
                  <td className="py-3 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => navigate(buildArchiveUrl({ country: row.countryCode }))}
                      className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
                    >
                      View Records
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
