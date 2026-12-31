import React, { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, Share2 } from 'lucide-react';
import type { CaseDetailResponse } from '../types/api.ts';
import {
  claimStatusColor,
  formatCategory,
  formatClaimStatus,
  formatDate,
  formatDateTime,
  formatRecordType,
  formatReviewStatus,
} from '../lib/format.ts';
import { isSafeHttpUrl } from '../shared/constants.ts';
import { fetchApiJson } from '../lib/api.ts';
import { ErrorBanner, LoadingRows } from '../components/StateViews.tsx';

export function CaseDetailPage({
  recordId,
  navigate,
}: {
  recordId: string;
  navigate: (to: string) => void;
}) {
  const [data, setData] = useState<CaseDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [showCorrectionForm, setShowCorrectionForm] = useState(false);
  const [reqType, setReqType] = useState<'correction' | 'removal' | 'source_update'>('correction');
  const [reqReason, setReqReason] = useState('');
  const [reqEvidence, setReqEvidence] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqStatus, setReqStatus] = useState<string | null>(null);
  const [reqSubmitting, setReqSubmitting] = useState(false);

  const load = () => {
    setLoading(true);
    setError(null);
    fetchApiJson<CaseDetailResponse>(
      `/api/cases/${encodeURIComponent(recordId)}`,
      'This record is temporarily unavailable. Please try again in a moment.',
    )
      .then((json) => setData(json))
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : 'This record is temporarily unavailable. Please try again in a moment.',
        ),
      )
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [recordId]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const submitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqSubmitting(true);
    setReqStatus(null);
    try {
      const resp = await fetch('/api/correction-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseRecordId: recordId,
          requestType: reqType,
          reason: reqReason,
          evidenceUrl: reqEvidence.trim() || undefined,
          contactEmail: reqEmail.trim() || undefined,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Could not submit request.');
      setReqStatus(`Request #${json.referenceId} received privately for editorial review.`);
      setReqReason('');
      setReqEvidence('');
      setReqEmail('');
    } catch (err) {
      setReqStatus(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setReqSubmitting(false);
    }
  };

  if (loading) return <LoadingRows count={3} />;
  if (error || !data) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate('/archive')}
          className="inline-flex items-center gap-1.5 text-xs text-cyan-300 hover:text-cyan-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Archive
        </button>
        <ErrorBanner
          message={error ?? 'This record is temporarily unavailable. Please try again in a moment.'}
          onRetry={load}
        />
      </div>
    );
  }

  const { record, related } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/archive')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-cyan-200 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Global Case Archive
        </button>
        <button
          type="button"
          onClick={copyLink}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200 transition-colors"
        >
          <Share2 className="h-3.5 w-3.5" />
          {copied ? 'Link Copied' : 'Copy Shareable Link'}
        </button>
      </div>

      <article className="rounded-lg border border-slate-800/80 bg-[#0d1526] p-6 sm:p-8 space-y-6">
        <header className="pb-5 border-b border-slate-800/80 space-y-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
            <span className="font-mono text-cyan-300">{record.recordId}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRecordType(record.recordType)}</span>
            <span aria-hidden="true">·</span>
            <span className={claimStatusColor(record.claimStatus)}>
              {formatClaimStatus(record.claimStatus)}
            </span>
            <span aria-hidden="true">·</span>
            <span>Review: {formatReviewStatus(record.reviewStatus ?? 'approved')}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50 leading-tight">
            {record.title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
            <span>
              Location: <strong className="text-slate-200 font-medium">{record.countryName || record.region}</strong>
              {record.provinceDistrict ? ` (${record.provinceDistrict})` : ''}
            </span>
            <span>
              Category: <strong className="text-slate-200 font-medium">{formatCategory(record.category)}</strong>
            </span>
            <span>
              Published: <strong className="text-slate-200 font-medium">{formatDate(record.publicationDate)}</strong>
            </span>
            {record.incidentDate && (
              <span>
                Incident Date: <strong className="text-slate-200 font-medium">{formatDate(record.incidentDate)}</strong>
              </span>
            )}
          </div>
        </header>

        <section className="space-y-2">
          <h2 className="font-display text-sm font-semibold text-slate-200">
            Editorial Summary (CyberWatch)
          </h2>
          <p className="text-sm sm:text-[15px] text-slate-300 leading-relaxed max-w-3xl">
            {record.summary}
          </p>
        </section>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <section className="space-y-2 pt-4 border-t border-slate-800/70">
            <h2 className="font-display text-sm font-semibold text-slate-200">
              What the Source Reports
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">{record.sourceReports}</p>
          </section>

          <section className="space-y-2 pt-4 border-t border-slate-800/70">
            <h2 className="font-display text-sm font-semibold text-slate-200">
              What Remains Unknown or Unverified
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">{record.remainsUnknown}</p>
          </section>
        </div>

        {/* Source Attribution Block */}
        <section className="pt-5 border-t border-slate-800/80 space-y-3">
          <h2 className="font-display text-sm font-semibold text-slate-200">
            Primary Source &amp; Verification Trail
          </h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-xs">
            <div>
              <dt className="text-slate-500">Source Organization</dt>
              <dd className="text-slate-200 mt-0.5 font-medium">{record.sourceName}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Source Publication Date</dt>
              <dd className="text-slate-200 mt-0.5 font-mono">
                {formatDate(record.sourcePublishedAt || record.publicationDate)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Record Last Checked</dt>
              <dd className="text-slate-200 mt-0.5 font-mono">
                {formatDateTime(record.lastCheckedAt || record.sourceLastSuccessfulCheck)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Attribution &amp; Reuse Note</dt>
              <dd className="text-slate-400 mt-0.5">{record.sourceAttribution}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            {isSafeHttpUrl(record.sourceUrl) && (
              <a
                href={record.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-cyan-400 text-[#080d18] hover:bg-cyan-300 transition-colors"
              >
                Open Original Publication
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={() => setShowCorrectionForm((v) => !v)}
              className="text-xs font-medium text-slate-300 hover:text-cyan-200 underline underline-offset-4"
            >
              {showCorrectionForm ? 'Close Correction Form' : 'Request Correction or Removal'}
            </button>
          </div>
          {record.alternateSourceUrls.length > 0 && (
            <div className="pt-2 text-xs text-slate-400">
              <div className="text-slate-500 mb-1">Additional Linked Source References</div>
              <ul className="space-y-1">
                {record.alternateSourceUrls.filter(isSafeHttpUrl).map((u) => (
                  <li key={u}>
                    <a
                      href={u}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cyan-300 hover:text-cyan-200 break-all"
                    >
                      {u}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Dated Corrections Log */}
        {record.corrections.length > 0 && (
          <section className="pt-5 border-t border-slate-800/80 space-y-2">
            <h2 className="font-display text-sm font-semibold text-slate-200">
              Dated Editorial Corrections
            </h2>
            <ul className="space-y-2 text-xs text-slate-300">
              {record.corrections.map((c, idx) => (
                <li key={idx}>
                  <span className="font-mono text-slate-500 mr-2">{c.date}</span>
                  <span>{c.note}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Legal / Non-Criminal Attribution Disclaimer */}
        <p className="text-xs text-slate-500 pt-4 border-t border-slate-800/70">
          Notice: Official warnings, reported incidents, and allegations do not establish legal guilt
          or criminal convictions. Private victim details are excluded. SPPyntex CyberWatch is an
          independent public awareness project and is not affiliated with or endorsed by the cited
          agency.
        </p>

        {/* Private Correction Request Form */}
        {showCorrectionForm && (
          <form
            onSubmit={submitCorrection}
            className="pt-5 border-t border-slate-800/80 space-y-4 max-w-xl"
          >
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Private Correction or Removal Request
            </h3>
            <p className="text-xs text-slate-400">
              Submitted privately to the editorial administrator. Contact emails are never published.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="text-slate-400 block mb-1">Request Type</span>
                <select
                  value={reqType}
                  onChange={(e) => setReqType(e.target.value as 'correction' | 'removal' | 'source_update')}
                  className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
                >
                  <option value="correction">Factual Correction</option>
                  <option value="source_update">Updated Source Link</option>
                  <option value="removal">Removal Request</option>
                </select>
              </label>
              <label className="block text-xs">
                <span className="text-slate-400 block mb-1">Contact Email (Optional, Private)</span>
                <input
                  type="email"
                  value={reqEmail}
                  onChange={(e) => setReqEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
                />
              </label>
            </div>
            <label className="block text-xs">
              <span className="text-slate-400 block mb-1">Official Evidence URL (Optional)</span>
              <input
                type="url"
                value={reqEvidence}
                onChange={(e) => setReqEvidence(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </label>
            <label className="block text-xs">
              <span className="text-slate-400 block mb-1">Details (Required)</span>
              <textarea
                required
                minLength={15}
                rows={3}
                value={reqReason}
                onChange={(e) => setReqReason(e.target.value)}
                placeholder="Explain the inaccuracy, updated source, or removal basis."
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </label>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={reqSubmitting}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-cyan-400 text-[#080d18] hover:bg-cyan-300 disabled:opacity-50"
              >
                {reqSubmitting ? 'Submitting...' : 'Submit Request'}
              </button>
              {reqStatus && <span className="text-xs text-cyan-200">{reqStatus}</span>}
            </div>
          </form>
        )}
      </article>

      {/* Related Records */}
      {related.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-100">Related Records</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {related.map((r) => (
              <button
                key={r.recordId}
                type="button"
                onClick={() => navigate(`/cases/${r.recordId}`)}
                className="text-left rounded-lg border border-slate-800/80 bg-[#0d1526] hover:border-cyan-500/40 p-4 transition-colors"
              >
                <div className="text-[11px] text-slate-400 mb-1">
                  <span className="font-mono">{r.recordId}</span> · {formatCategory(r.category)} ·{' '}
                  {formatDate(r.publicationDate)}
                </div>
                <div className="text-sm font-semibold text-slate-100 leading-snug">{r.title}</div>
                <div className="mt-1 text-xs text-slate-500">{r.sourceName}</div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
