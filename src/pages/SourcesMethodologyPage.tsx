import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { SourceRecord } from '../types/api.ts';
import { collectionStatusLabel, formatDateTime, formatNumber } from '../lib/format.ts';
import { isSafeHttpUrl } from '../shared/constants.ts';
import { fetchApiJson } from '../lib/api.ts';
import { ErrorBanner, LoadingRows } from '../components/StateViews.tsx';

export function SourcesMethodologyPage() {
  const [sources, setSources] = useState<SourceRecord[]>([]);
  const [archiveTarget, setArchiveTarget] = useState(100000);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [caseRecordId, setCaseRecordId] = useState('');
  const [requestType, setRequestType] = useState<'correction' | 'removal' | 'source_update'>('correction');
  const [reason, setReason] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    fetchApiJson<{ sources: SourceRecord[]; archiveTarget: number }>(
      '/api/sources',
      'The source registry is temporarily unavailable. Please try again in a moment.',
    )
      .then((json) => {
        setSources(json.sources);
        setArchiveTarget(json.archiveTarget);
      })
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : 'The source registry is temporarily unavailable. Please try again in a moment.',
        ),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitMsg(null);
    try {
      const r = await fetch('/api/correction-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseRecordId: caseRecordId.trim() || undefined,
          requestType,
          reason,
          evidenceUrl: evidenceUrl.trim() || undefined,
          contactEmail: contactEmail.trim() || undefined,
        }),
      });
      const json = await r.json();
      if (!r.ok) throw new Error(json.error || 'Submission failed.');
      setSubmitMsg(`Request #${json.referenceId} logged privately for editorial review.`);
      setCaseRecordId('');
      setReason('');
      setEvidenceUrl('');
      setContactEmail('');
    } catch (err) {
      setSubmitMsg(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const totalPublished = sources.reduce((sum, s) => sum + (s.publishedCount ?? 0), 0);
  const totalEstimated = sources.reduce((sum, s) => sum + (s.estimatedAvailableRecords ?? 0), 0);

  return (
    <div className="space-y-8">
      <section className="pb-5 border-b border-slate-800/80 space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50">
          Sources &amp; Methodology
        </h1>
        <p className="text-sm text-slate-400 max-w-3xl leading-relaxed">
          Every record in SPPyntex CyberWatch traces back to a documented public source, retains
          direct attribution, and passes editorial review prior to publication. Reuse terms and
          data formats are evaluated before importing any source.
        </p>
      </section>

      {/* Record Type Separation */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            code: 'Group A',
            title: 'Documented Individual Cases',
            desc: 'Specific publicly documented incidents or enforcement findings with verifiable official URLs and zero victim PII.',
          },
          {
            code: 'Group B',
            title: 'Official Warnings & Advisories',
            desc: 'Public awareness notices and scam alerts issued by regulators, central banks, and cybercrime bureaus.',
          },
          {
            code: 'Group C',
            title: 'Aggregate Complaint Statistics',
            desc: 'Annual totals stored in a separate database table. Never fabricated into individual case entries.',
          },
          {
            code: 'Group D',
            title: 'Unverified Leads (Private Queue)',
            desc: 'Unverified submissions remain isolated in the administrator review queue and are never published unreviewed.',
          },
        ].map((g) => (
          <div key={g.code} className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-4 space-y-1.5">
            <div className="text-[11px] font-mono text-cyan-300">{g.code}</div>
            <h2 className="text-sm font-semibold text-slate-100">{g.title}</h2>
            <p className="text-xs text-slate-400 leading-relaxed">{g.desc}</p>
          </div>
        ))}
      </section>

      {/* Long-Term Target Gap Assessment */}
      <section className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5 space-y-2">
        <h2 className="font-display text-base font-semibold text-slate-100">
          Assessment of the {formatNumber(archiveTarget)}+ Record Target
        </h2>
        <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-4xl">
          Across the {sources.length} evaluated official sources currently registered, we estimate
          roughly <span className="font-mono text-slate-200">{formatNumber(totalEstimated)}</span>{' '}
          eligible public advisories, notices, and press releases exist—while{' '}
          <span className="font-mono text-slate-200">{formatNumber(totalPublished)}</span> records
          have been reviewed and published so far. Reaching {formatNumber(archiveTarget)}+ records
          requires adding additional permitted open-data repositories over time. CyberWatch will
          never fabricate records or split aggregate complaint totals to inflate archive size.
          Benchmark testing of 100,000 indexed PostgreSQL rows is performed strictly in an isolated
          test environment using rows flagged synthetic and excluded from all public queries.
        </p>
      </section>

      {/* Source Registry Table */}
      <section className="rounded-lg border border-slate-800/80 bg-[#0d1526] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Approved Public Source Registry
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Direct attribution and reuse assessment for each evaluated agency
          </p>
        </div>
        {error && <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>}
        {loading ? (
          <div className="p-5"><LoadingRows count={3} /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800/80 text-slate-400 bg-[#0a1120]">
                <tr>
                  <th className="py-3 px-4 font-medium">Source Organization</th>
                  <th className="py-3 px-4 font-medium">Country</th>
                  <th className="py-3 px-4 font-medium">Format &amp; Method</th>
                  <th className="py-3 px-4 font-medium">Reuse &amp; Attribution</th>
                  <th className="py-3 px-4 font-medium">Status &amp; Last Check</th>
                  <th className="py-3 px-4 font-medium text-right">Published / Est.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 align-top">
                {sources.map((s) => (
                  <tr key={s.slug} className="hover:bg-[#101a2e]/50">
                    <td className="py-3.5 px-4 min-w-[200px]">
                      <div className="font-semibold text-slate-100 text-sm">{s.name}</div>
                      {isSafeHttpUrl(s.officialUrl) && (
                        <a
                          href={s.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-0.5 inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 break-all"
                        >
                          {s.officialUrl.replace(/^https?:\/\//, '')}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      )}
                      {s.hasAutomatedFeed && (
                        <div className="mt-1 text-[11px] text-cyan-200/80">
                          HTTPS feed intake enabled (review-queue gated)
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                      {s.countryName}
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 min-w-[200px]">
                      <div className="text-slate-200">{s.dataFormat}</div>
                      <div className="mt-1">{s.collectionMethod}</div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 min-w-[240px]">
                      <div>{s.reuseTerms}</div>
                      <div className="mt-1 text-slate-500">{s.attributionRequired}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-slate-300">
                      <div>{collectionStatusLabel(s.collectionStatus)}</div>
                      <div className="mt-1 text-[11px] text-slate-500 font-mono">
                        {formatDateTime(s.lastSuccessfulCheckAt)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="text-cyan-300 font-semibold">{formatNumber(s.publishedCount ?? 0)}</span>
                      <span className="text-slate-600"> / </span>
                      <span className="text-slate-400">
                        {s.estimatedAvailableRecords ? formatNumber(s.estimatedAvailableRecords) : 'TBD'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Editorial Workflow */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-slate-100">
          Editorial Collection &amp; Review Workflow
        </h2>
        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          {[
            '01. Dry-run preview against approved official feeds or structured CSV/JSON',
            '02. SHA-256 duplicate detection preserving alternate official URLs',
            '03. New items enter the private review queue (never auto-published)',
            '04. Administrator verifies claims, writes original summary, checks source date',
            '05. Approved items publish with audit history and dated corrections log',
          ].map((step) => (
            <li
              key={step}
              className="rounded-md border border-slate-800/80 bg-[#0d1526] p-3.5 text-slate-300 leading-relaxed"
            >
              {step}
            </li>
          ))}
        </ol>
      </section>

      {/* Private Correction & Removal Request Form */}
      <section className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-5 sm:p-6 max-w-2xl">
        <h2 className="font-display text-base font-semibold text-slate-100">
          Submit a Correction, Source Update, or Removal Request
        </h2>
        <p className="mt-1 text-xs text-slate-400 leading-relaxed">
          Requests are stored privately for administrator review. They are never displayed publicly,
          and contact emails are never shared.
        </p>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs">
              <span className="text-slate-400 block mb-1">Request Type</span>
              <select
                value={requestType}
                onChange={(e) => setRequestType(e.target.value as 'correction' | 'removal' | 'source_update')}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              >
                <option value="correction">Factual Correction</option>
                <option value="source_update">Updated Source Link</option>
                <option value="removal">Removal Request</option>
              </select>
            </label>
            <label className="block text-xs">
              <span className="text-slate-400 block mb-1">Record ID (Optional)</span>
              <input
                type="text"
                value={caseRecordId}
                onChange={(e) => setCaseRecordId(e.target.value)}
                placeholder="e.g., CW-NP-2025-0001"
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100 font-mono"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs">
              <span className="text-slate-400 block mb-1">Evidence URL (Optional)</span>
              <input
                type="url"
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </label>
            <label className="block text-xs">
              <span className="text-slate-400 block mb-1">Contact Email (Optional, Private)</span>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </label>
          </div>
          <label className="block text-xs">
            <span className="text-slate-400 block mb-1">Explanation (Minimum 15 characters)</span>
            <textarea
              required
              minLength={15}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe the requested update or correction with verifiable references."
              className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-cyan-400 text-[#080d18] hover:bg-cyan-300 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Private Request'}
            </button>
            {submitMsg && <span className="text-xs text-cyan-200">{submitMsg}</span>}
          </div>
        </form>
      </section>
    </div>
  );
}
