import React, { useEffect, useState } from 'react';
import { Download, Lock, RefreshCw, Upload } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { parseCsvToRecords } from '../lib/csv.ts';
import {
  CLAIM_STATUSES,
  COLLECTION_STATUSES,
  FRAUD_CATEGORIES,
  RECORD_TYPES,
  REVIEW_STATUSES,
  isSafeHttpUrl,
} from '../shared/constants.ts';
import type {
  AdminCaseRecord,
  AuditLogRecord,
  AuthUserProfile,
  CorrectionRequestRecord,
  ImportJobRecord,
  SourceRecord,
} from '../types/api.ts';
import {
  collectionStatusLabel,
  formatCategory,
  formatDate,
  formatDateTime,
  formatReviewStatus,
} from '../lib/format.ts';
import { EmptyState, ErrorBanner, LoadingRows } from '../components/StateViews.tsx';

type AdminTab = 'queue' | 'create' | 'imports' | 'sources' | 'corrections' | 'audit';

interface AdminOverview {
  cases: {
    approved: number;
    pendingReview: number;
    needsInfo: number;
    draft: number;
    rejected: number;
  };
  openCorrections: number;
  syntheticRecordsExcluded: number;
}

interface PreviewItem {
  title: string;
  sourceUrl: string;
  publicationDate: string | null;
  category: string;
  status: 'accepted' | 'duplicate' | 'rejected';
  reason?: string;
}

async function fetchJsonChecked<T>(input: string, init?: RequestInit): Promise<T> {
  const resp = await authFetch(input, init);
  const body = (await resp.json().catch(() => ({}))) as { error?: string } & T;
  if (!resp.ok) {
    throw new Error(body?.error || `Request failed (HTTP ${resp.status}).`);
  }
  return body;
}

export function AdminPage({
  user,
  onSignIn,
}: {
  user: AuthUserProfile | null;
  onSignIn: () => void;
}) {
  const [tab, setTab] = useState<AdminTab>('queue');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [casesList, setCasesList] = useState<AdminCaseRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [sources, setSources] = useState<SourceRecord[]>([]);
  const [imports, setImports] = useState<ImportJobRecord[]>([]);
  const [corrections, setCorrections] = useState<CorrectionRequestRecord[]>([]);
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Manual Entry State
  const [formTitle, setFormTitle] = useState('');
  const [formSourceId, setFormSourceId] = useState<number>(0);
  const [formSourceUrl, setFormSourceUrl] = useState('');
  const [formCountryCode, setFormCountryCode] = useState('NP');
  const [formCountryName, setFormCountryName] = useState('Nepal');
  const [formRegion, setFormRegion] = useState('South Asia');
  const [formProvince, setFormProvince] = useState('');
  const [formPubDate, setFormPubDate] = useState('');
  const [formCategory, setFormCategory] = useState<string>('payment_fraud');
  const [formRecordType, setFormRecordType] = useState<'official_warning' | 'documented_case' | 'unverified_lead'>('official_warning');
  const [formClaimStatus, setFormClaimStatus] = useState<'official_warning' | 'reported_incident' | 'allegation' | 'confirmed_finding'>('official_warning');
  const [formSummary, setFormSummary] = useState('');
  const [formReports, setFormReports] = useState('');
  const [formUnknown, setFormUnknown] = useState('');
  const [formApproveNow, setFormApproveNow] = useState(false);

  // Correction modal state
  const [correctingCase, setCorrectingCase] = useState<AdminCaseRecord | null>(null);
  const [correctionText, setCorrectionText] = useState('');

  // Full Edit Record state
  const [editingCase, setEditingCase] = useState<AdminCaseRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editReports, setEditReports] = useState('');
  const [editUnknown, setEditUnknown] = useState('');
  const [editCategory, setEditCategory] = useState('payment_fraud');
  const [editRecordType, setEditRecordType] = useState<'official_warning' | 'documented_case' | 'unverified_lead'>('official_warning');
  const [editClaimStatus, setEditClaimStatus] = useState<'official_warning' | 'reported_incident' | 'allegation' | 'confirmed_finding'>('official_warning');
  const [editProvince, setEditProvince] = useState('');
  const [editNepalFeatured, setEditNepalFeatured] = useState(false);

  // Delete inline confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Importer state
  const [importSourceId, setImportSourceId] = useState<number>(0);
  const [previewItems, setPreviewItems] = useState<PreviewItem[]>([]);
  const [batchText, setBatchText] = useState('');
  const [batchFormat, setBatchFormat] = useState<'json' | 'csv'>('json');
  const [importing, setImporting] = useState(false);

  // New source state
  const [newSourceSlug, setNewSourceSlug] = useState('');
  const [newSourceName, setNewSourceName] = useState('');
  const [newSourceUrl, setNewSourceUrl] = useState('');
  const [newSourceCountry, setNewSourceCountry] = useState('');
  const [newSourceFormat, setNewSourceFormat] = useState('HTML/PDF Advisories');
  const [newSourceMethod, setNewSourceMethod] = useState('Manual editorial review');
  const [newSourceTerms, setNewSourceTerms] = useState('');
  const [newSourceAttrib, setNewSourceAttrib] = useState('');

  const loadAll = async () => {
    if (!user || user.role !== 'admin') return;
    setLoading(true);
    setError(null);
    try {
      const [ov, cs, sr, im, cr, al] = await Promise.all([
        fetchJsonChecked<AdminOverview>('/api/admin/overview'),
        fetchJsonChecked<{ items: AdminCaseRecord[] }>(
          `/api/admin/cases?status=${encodeURIComponent(statusFilter)}`,
        ),
        fetchJsonChecked<{ sources: SourceRecord[] }>('/api/admin/sources'),
        fetchJsonChecked<{ jobs: ImportJobRecord[] }>('/api/admin/imports'),
        fetchJsonChecked<{ requests: CorrectionRequestRecord[] }>('/api/admin/corrections'),
        fetchJsonChecked<{ logs: AuditLogRecord[] }>('/api/admin/audit-logs'),
      ]);
      setOverview(ov);
      setCasesList(cs.items ?? []);
      const sList: SourceRecord[] = sr.sources ?? [];
      setSources(sList);
      if (sList.length && !formSourceId) setFormSourceId(sList[0].id);
      const ftc = sList.find((s) => Boolean(s.feedUrl));
      if (!importSourceId && (ftc || sList[0])) {
        setImportSourceId((ftc ?? sList[0]).id);
      }
      setImports(im.jobs ?? []);
      setCorrections(cr.requests ?? []);
      setLogs(al.logs ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin workspace.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [user?.uid, user?.role, statusFilter]);

  if (!user) {
    return (
      <div className="max-w-lg mx-auto rounded-lg border border-slate-800 bg-[#0d1526] p-8 text-center space-y-4 my-10">
        <Lock className="h-8 w-8 text-cyan-300 mx-auto" />
        <h1 className="font-display text-xl font-semibold text-slate-50">
          Private Administrator Workspace
        </h1>
        <p className="text-sm text-slate-400 leading-relaxed">
          Public browsing does not require an account. Sign in with an authorized administrator
          Google account to manage records, imports, review queues, and audit logs.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-5 py-2.5 text-xs font-semibold rounded-md bg-cyan-400 text-[#080d18] hover:bg-cyan-300 transition-colors"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  if (user.role !== 'admin') {
    return (
      <div className="max-w-lg mx-auto rounded-lg border border-amber-500/30 bg-[#0d1526] p-8 text-center space-y-3 my-10">
        <Lock className="h-7 w-7 text-amber-300 mx-auto" />
        <h1 className="font-display text-xl font-semibold text-slate-50">
          Administrator Access Required
        </h1>
        <p className="text-sm text-slate-400 leading-relaxed">
          You are signed in as <span className="text-slate-200 font-mono">{user.email}</span> (visitor
          account). Only authorized administrators can access the editorial review queue, source
          imports, or publishing controls.
        </p>
      </div>
    );
  }

  const updateCaseStatus = async (id: number, reviewStatus: string) => {
    setError(null);
    setFeedback(null);
    try {
      await fetchJsonChecked(`/api/admin/cases/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ reviewStatus }),
      });
      setFeedback(`Updated record status to ${formatReviewStatus(reviewStatus)}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const openFullEditor = (item: AdminCaseRecord) => {
    setCorrectingCase(null);
    setEditingCase(item);
    setEditTitle(item.title);
    setEditSummary(item.summary);
    setEditReports(item.sourceReports);
    setEditUnknown(item.remainsUnknown);
    setEditCategory(item.category);
    setEditRecordType(item.recordType as 'official_warning' | 'documented_case' | 'unverified_lead');
    setEditClaimStatus(item.claimStatus as 'official_warning' | 'reported_incident' | 'allegation' | 'confirmed_finding');
    setEditProvince(item.provinceDistrict ?? '');
    setEditNepalFeatured(Boolean(item.isNepalFeatured));
  };

  const saveFullEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCase) return;
    setError(null);
    setFeedback(null);
    try {
      await fetchJsonChecked(`/api/admin/cases/${editingCase.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle,
          summary: editSummary,
          sourceReports: editReports,
          remainsUnknown: editUnknown,
          category: editCategory,
          recordType: editRecordType,
          claimStatus: editClaimStatus,
          provinceDistrict: editProvince.trim() || null,
          isNepalFeatured: editNepalFeatured,
        }),
      });
      setFeedback(`Saved edits to ${editingCase.recordId}.`);
      setEditingCase(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save edits.');
    }
  };

  const deleteCaseRecord = async (item: AdminCaseRecord) => {
    setError(null);
    setFeedback(null);
    try {
      await fetchJsonChecked(`/api/admin/cases/${item.id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      setFeedback(`Deleted record ${item.recordId}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete record.');
    }
  };

  const addDatedCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctingCase || correctionText.trim().length < 4) return;
    setError(null);
    setFeedback(null);
    try {
      await fetchJsonChecked(`/api/admin/cases/${correctingCase.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ correctionNote: correctionText.trim() }),
      });
      setFeedback(`Added dated correction to ${correctingCase.recordId}.`);
      setCorrectingCase(null);
      setCorrectionText('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save correction.');
    }
  };

  const handleManualCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const json = await fetchJsonChecked<{ case: { recordId: string } }>('/api/admin/cases', {
        method: 'POST',
        body: JSON.stringify({
          title: formTitle,
          sourceId: formSourceId,
          sourceUrl: formSourceUrl,
          countryCode: formCountryCode,
          countryName: formCountryName,
          region: formRegion,
          provinceDistrict: formProvince.trim() || null,
          publicationDate: formPubDate || null,
          category: formCategory,
          recordType: formRecordType,
          claimStatus: formClaimStatus,
          summary: formSummary,
          sourceReports: formReports,
          remainsUnknown: formUnknown,
          approveAndPublish: formApproveNow,
        }),
      });
      setFeedback(
        `Created ${json.case.recordId} (${formApproveNow ? 'published live' : 'placed in review queue'}).`,
      );
      setFormTitle('');
      setFormSourceUrl('');
      setFormSummary('');
      setFormReports('');
      setFormUnknown('');
      setFormProvince('');
      setTab('queue');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create record.');
    }
  };

  const runFeedImport = async (mode: 'dry_run' | 'live') => {
    setImporting(true);
    setError(null);
    setFeedback(null);
    setPreviewItems([]);
    try {
      const json = await fetchJsonChecked<{
        job: ImportJobRecord;
        preview: PreviewItem[];
        error?: string;
      }>('/api/admin/imports/feed', {
        method: 'POST',
        body: JSON.stringify({ sourceId: importSourceId, mode }),
      });
      setPreviewItems(json.preview ?? []);
      if (json.error) {
        setError(`Import recorded as failed: ${json.error}`);
      } else {
        setFeedback(
          `${mode === 'dry_run' ? 'Dry-run preview' : 'Live intake to review queue'} finished: ${json.job.acceptedCount} accepted, ${json.job.duplicateCount} duplicates, ${json.job.rejectedCount} rejected.`,
        );
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Feed import error.');
    } finally {
      setImporting(false);
    }
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const text = await file.text();
      setBatchFormat(file.name.toLowerCase().endsWith('.json') ? 'json' : 'csv');
      setBatchText(text);
    } catch {
      setError('Unable to read the selected file.');
    } finally {
      e.target.value = '';
    }
  };

  const runBatchImport = async (mode: 'dry_run' | 'live') => {
    setImporting(true);
    setError(null);
    setFeedback(null);
    setPreviewItems([]);
    try {
      let items: unknown[];
      if (batchFormat === 'csv') {
        items = parseCsvToRecords(batchText);
      } else {
        const parsed = JSON.parse(batchText);
        if (!Array.isArray(parsed)) {
          throw new Error('JSON batch input must be an array of records.');
        }
        items = parsed;
      }

      const json = await fetchJsonChecked<{ job: ImportJobRecord; preview: PreviewItem[] }>(
        '/api/admin/imports/batch',
        {
          method: 'POST',
          body: JSON.stringify({ sourceId: importSourceId, mode, items }),
        },
      );
      setPreviewItems(json.preview ?? []);
      setFeedback(
        `${batchFormat.toUpperCase()} batch ${mode === 'dry_run' ? 'preview' : 'intake'} completed: ${json.job.acceptedCount} accepted, ${json.job.duplicateCount} duplicates, ${json.job.rejectedCount} rejected.`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid batch payload.');
    } finally {
      setImporting(false);
    }
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      const json = await fetchJsonChecked<{ source: SourceRecord }>('/api/admin/sources', {
        method: 'POST',
        body: JSON.stringify({
          slug: newSourceSlug,
          name: newSourceName,
          officialUrl: newSourceUrl,
          countryCode: newSourceCountry.slice(0, 2).toUpperCase() || 'GLOBAL',
          countryName: newSourceCountry || 'International',
          dataFormat: newSourceFormat,
          collectionMethod: newSourceMethod,
          reuseTerms: newSourceTerms,
          attributionRequired: newSourceAttrib,
          collectionStatus: 'evaluating',
        }),
      });
      setFeedback(`Added source "${json.source.name}".`);
      setNewSourceSlug('');
      setNewSourceName('');
      setNewSourceUrl('');
      setNewSourceCountry('');
      setNewSourceTerms('');
      setNewSourceAttrib('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add source.');
    }
  };

  const updateSourceStatus = async (id: number, collectionStatus: string) => {
    setError(null);
    setFeedback(null);
    try {
      await fetchJsonChecked(`/api/admin/sources/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ collectionStatus }),
      });
      setFeedback('Updated source collection status.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update source status.');
    }
  };

  const updateCorrectionStatus = async (id: number, status: string) => {
    setError(null);
    setFeedback(null);
    try {
      await fetchJsonChecked(`/api/admin/corrections/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback(`Marked correction request #${id} as ${status.replace('_', ' ')}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update correction request.');
    }
  };

  const exportCsv = async () => {
    setError(null);
    try {
      const resp = await authFetch('/api/admin/export');
      if (!resp.ok) {
        throw new Error(`Failed to export CSV (HTTP ${resp.status}).`);
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sppyntex-cyberwatch-export.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export CSV.');
    }
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-800/80">
        <div>
          <div className="text-xs text-cyan-300 font-medium">Private Editorial Control</div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50 mt-0.5">
            Administrator Workspace
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Signed in as <span className="font-mono text-slate-200">{user.email}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800/70 whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </section>

      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Published', value: overview.cases.approved },
            { label: 'Pending Review', value: overview.cases.pendingReview },
            { label: 'Needs Info', value: overview.cases.needsInfo },
            { label: 'Drafts', value: overview.cases.draft },
            { label: 'Open Corrections', value: overview.openCorrections },
            { label: 'Synthetic Excluded', value: overview.syntheticRecordsExcluded },
          ].map((k) => (
            <div key={k.label} className="rounded-lg border border-slate-800 bg-[#0d1526] p-3.5">
              <div className="text-[11px] text-slate-400">{k.label}</div>
              <div className="mt-1 font-mono text-xl font-semibold text-slate-50 tabular-nums">
                {k.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {feedback && (
        <div className="rounded-md border border-cyan-500/30 bg-cyan-950/25 px-4 py-2.5 text-xs text-cyan-100">
          {feedback}
        </div>
      )}
      {error && <ErrorBanner message={error} onRetry={loadAll} />}

      {/* Admin Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0d1526] border border-slate-800">
        {[
          { key: 'queue', label: 'Review Queue' },
          { key: 'create', label: 'Manual Entry' },
          { key: 'imports', label: 'Source Imports' },
          { key: 'sources', label: 'Sources Manager' },
          { key: 'corrections', label: 'Corrections Queue' },
          { key: 'audit', label: 'Audit History' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as AdminTab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === t.key
                ? 'bg-cyan-400 text-[#080d18] font-semibold'
                : 'text-slate-300 hover:text-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && <LoadingRows count={3} />}

      {/* TAB: REVIEW QUEUE */}
      {!loading && tab === 'queue' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400">Filter review status:</span>
            {['all', ...REVIEW_STATUSES.map((r) => r.key)].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md border ${
                  statusFilter === st
                    ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {st === 'all' ? 'All' : formatReviewStatus(st)}
              </button>
            ))}
          </div>

          {editingCase && (
            <form
              onSubmit={saveFullEdit}
              className="rounded-lg border border-cyan-500/40 bg-[#0d1526] p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-slate-100">
                  Edit Record: <span className="font-mono text-cyan-300">{editingCase.recordId}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingCase(null)}
                  className="text-xs text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <label className="sm:col-span-2 lg:col-span-4 block">
                  <span className="text-slate-400 block mb-1">Title</span>
                  <input
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-400 block mb-1">Category</span>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
                  >
                    {FRAUD_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-slate-400 block mb-1">Record Type</span>
                  <select
                    value={editRecordType}
                    onChange={(e) => setEditRecordType(e.target.value as 'official_warning' | 'documented_case' | 'unverified_lead')}
                    className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
                  >
                    {RECORD_TYPES.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-slate-400 block mb-1">Claim Status</span>
                  <select
                    value={editClaimStatus}
                    onChange={(e) => setEditClaimStatus(e.target.value as 'official_warning' | 'reported_incident' | 'allegation' | 'confirmed_finding')}
                    className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
                  >
                    {CLAIM_STATUSES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-slate-400 block mb-1">Province/District</span>
                  <input
                    value={editProvince}
                    onChange={(e) => setEditProvince(e.target.value)}
                    placeholder="Only if verified"
                    className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
                  />
                </label>
                <label className="sm:col-span-2 lg:col-span-4 block">
                  <span className="text-slate-400 block mb-1">Original CyberWatch Summary</span>
                  <textarea
                    required
                    minLength={15}
                    rows={2}
                    value={editSummary}
                    onChange={(e) => setEditSummary(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
                  />
                </label>
                <label className="sm:col-span-2 block">
                  <span className="text-slate-400 block mb-1">What the Source Reports</span>
                  <textarea
                    required
                    minLength={10}
                    rows={2}
                    value={editReports}
                    onChange={(e) => setEditReports(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
                  />
                </label>
                <label className="sm:col-span-2 block">
                  <span className="text-slate-400 block mb-1">What Remains Unknown</span>
                  <textarea
                    required
                    minLength={6}
                    rows={2}
                    value={editUnknown}
                    onChange={(e) => setEditUnknown(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={editNepalFeatured}
                    onChange={(e) => setEditNepalFeatured(e.target.checked)}
                  />
                  Feature in Nepal reports
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCase(null)}
                    className="px-3 py-1.5 text-xs text-slate-300 hover:text-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-semibold rounded bg-cyan-400 text-[#080d18] hover:bg-cyan-300"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </form>
          )}

          {correctingCase && (
            <form
              onSubmit={addDatedCorrection}
              className="rounded-lg border border-cyan-500/30 bg-[#0d1526] p-4 space-y-3 max-w-xl"
            >
              <div className="text-xs font-semibold text-slate-100">
                Append Dated Correction to {correctingCase.recordId}
              </div>
              <textarea
                required
                rows={2}
                value={correctionText}
                onChange={(e) => setCorrectionText(e.target.value)}
                placeholder="Describe the factual correction made on today's date."
                className="w-full px-3 py-2 text-xs rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold rounded bg-cyan-400 text-[#080d18]"
                >
                  Save Correction
                </button>
                <button
                  type="button"
                  onClick={() => setCorrectingCase(null)}
                  className="px-3 py-1.5 text-xs text-slate-300 hover:text-slate-100"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {casesList.length === 0 ? (
            <EmptyState
              title="No records in this queue"
              description="Approved records, drafts, and newly imported items will appear here."
            />
          ) : (
            <div className="rounded-lg border border-slate-800 bg-[#0d1526] divide-y divide-slate-800/75">
              {casesList.map((item) => (
                <div key={item.id} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-slate-400">
                      <span className="font-mono text-cyan-300">{item.recordId}</span> ·{' '}
                      <span>{formatReviewStatus(item.reviewStatus)}</span> ·{' '}
                      <span>{item.isPublished ? 'Public' : 'Private'}</span> ·{' '}
                      <span>{formatCategory(item.category)}</span> ·{' '}
                      <span>{formatDate(item.publicationDate)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openFullEditor(item)}
                        className="px-2.5 py-1 text-[11px] font-medium rounded border border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/15"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCaseStatus(item.id, 'approved')}
                        className="px-2.5 py-1 text-[11px] font-medium rounded border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCaseStatus(item.id, 'needs_info')}
                        className="px-2.5 py-1 text-[11px] font-medium rounded border border-amber-500/40 text-amber-300 hover:bg-amber-500/15"
                      >
                        Needs Info
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCaseStatus(item.id, 'rejected')}
                        className="px-2.5 py-1 text-[11px] font-medium rounded border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCase(null);
                          setCorrectingCase(item);
                          setCorrectionText('');
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-700 text-slate-300 hover:bg-slate-800"
                      >
                        Correction
                      </button>
                      {confirmDeleteId === item.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => deleteCaseRecord(item)}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded bg-rose-500 text-white hover:bg-rose-400"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-[11px] text-slate-400 hover:text-slate-200"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-800 text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-slate-100">{item.title}</div>
                  <div className="text-xs text-slate-400 leading-relaxed">{item.summary}</div>
                  <div className="text-[11px] text-slate-500">
                    {item.sourceName}
                    {isSafeHttpUrl(item.sourceUrl) && (
                      <>
                        {' · '}
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-cyan-300 hover:underline"
                        >
                          {item.sourceUrl}
                        </a>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: MANUAL ENTRY */}
      {!loading && tab === 'create' && (
        <form
          onSubmit={handleManualCreate}
          className="rounded-lg border border-slate-800 bg-[#0d1526] p-5 sm:p-6 space-y-4 max-w-3xl"
        >
          <h2 className="font-display text-base font-semibold text-slate-100">
            Manual Case or Advisory Entry
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="sm:col-span-2 block">
              <span className="text-slate-400 block mb-1">Descriptive Title</span>
              <input
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Official Source</span>
              <select
                value={formSourceId}
                onChange={(e) => setFormSourceId(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              >
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Direct Publication URL</span>
              <input
                required
                type="url"
                value={formSourceUrl}
                onChange={(e) => setFormSourceUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Country Code (ISO-2)</span>
              <input
                maxLength={2}
                value={formCountryCode}
                onChange={(e) => setFormCountryCode(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100 font-mono"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Country Name</span>
              <input
                value={formCountryName}
                onChange={(e) => setFormCountryName(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Region</span>
              <input
                required
                value={formRegion}
                onChange={(e) => setFormRegion(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Province/District (Only if verified)</span>
              <input
                value={formProvince}
                onChange={(e) => setFormProvince(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Publication Date</span>
              <input
                type="date"
                value={formPubDate}
                onChange={(e) => setFormPubDate(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Fraud Category</span>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              >
                {FRAUD_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Record Type</span>
              <select
                value={formRecordType}
                onChange={(e) => setFormRecordType(e.target.value as 'official_warning' | 'documented_case' | 'unverified_lead')}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              >
                {RECORD_TYPES.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Claim Status</span>
              <select
                value={formClaimStatus}
                onChange={(e) => setFormClaimStatus(e.target.value as 'official_warning' | 'reported_incident' | 'allegation' | 'confirmed_finding')}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              >
                {CLAIM_STATUSES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="sm:col-span-2 block">
              <span className="text-slate-400 block mb-1">Original CyberWatch Summary</span>
              <textarea
                required
                minLength={15}
                rows={3}
                value={formSummary}
                onChange={(e) => setFormSummary(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </label>
            <label className="sm:col-span-2 block">
              <span className="text-slate-400 block mb-1">What the Source Explicitly Reports</span>
              <textarea
                required
                minLength={10}
                rows={2}
                value={formReports}
                onChange={(e) => setFormReports(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </label>
            <label className="sm:col-span-2 block">
              <span className="text-slate-400 block mb-1">What Remains Unknown / Unverified</span>
              <textarea
                required
                minLength={6}
                rows={2}
                value={formUnknown}
                onChange={(e) => setFormUnknown(e.target.value)}
                className="w-full px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </label>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={formApproveNow}
              onChange={(e) => setFormApproveNow(e.target.checked)}
            />
            Approve and publish immediately (otherwise saved to private review queue)
          </label>
          <div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-md bg-cyan-400 text-[#080d18] hover:bg-cyan-300"
            >
              {formApproveNow ? 'Create & Publish' : 'Save to Review Queue'}
            </button>
          </div>
        </form>
      )}

      {/* TAB: SOURCE IMPORTS */}
      {!loading && tab === 'imports' && (
        <div className="space-y-6">
          <div className="rounded-lg border border-slate-800 bg-[#0d1526] p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Permitted Feed Import (On-Demand · Review-Queue Gated)
            </h2>
            <p className="text-xs text-slate-400 max-w-3xl leading-relaxed">
              Fetch directly from an allowlisted official HTTPS feed with up to 3 allowlist-verified
              redirects. Imports are currently triggered on demand (automated cron scheduling requires
              an external scheduler such as Cloud Scheduler). Always run a dry-run preview first.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs">
                <span className="text-slate-400 block mb-1">Approved Source</span>
                <select
                  value={importSourceId}
                  onChange={(e) => setImportSourceId(Number(e.target.value))}
                  className="px-3 py-2 rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
                >
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.feedUrl ? '(RSS Feed Configured)' : '(Manual / Batch Only)'}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={importing}
                onClick={() => runFeedImport('dry_run')}
                className="px-4 py-2 text-xs font-medium rounded-md border border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/10 disabled:opacity-50"
              >
                {importing ? 'Running...' : 'Dry-Run Feed Preview'}
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => runFeedImport('live')}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-cyan-400 text-[#080d18] hover:bg-cyan-300 disabled:opacity-50"
              >
                Import Feed to Review Queue
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0d1526] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  CSV / JSON Batch Import (Dry-Run &amp; Queue)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Upload or paste 1–200 records from an approved public open dataset. Required columns:
                  <span className="font-mono text-slate-300"> title, sourceUrl, summary</span>.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-md border border-slate-700 p-0.5 bg-[#080d18]">
                  <button
                    type="button"
                    onClick={() => setBatchFormat('json')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded ${
                      batchFormat === 'json' ? 'bg-cyan-400 text-[#080d18]' : 'text-slate-300'
                    }`}
                  >
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchFormat('csv')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded ${
                      batchFormat === 'csv' ? 'bg-cyan-400 text-[#080d18]' : 'text-slate-300'
                    }`}
                  >
                    CSV
                  </button>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:border-cyan-500/40 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  Load File
                  <input
                    type="file"
                    accept=".csv,.json,text/csv,application/json"
                    onChange={handleCsvFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
            <textarea
              rows={5}
              value={batchText}
              onChange={(e) => setBatchText(e.target.value)}
              placeholder={
                batchFormat === 'csv'
                  ? 'title,sourceUrl,publicationDate,category,summary\n"Official Notice",https://www.ftc.gov/...,2025-05-01,payment_fraud,"Concise original summary text."'
                  : '[{"title": "Example Official Notice", "sourceUrl": "https://www.ftc.gov/...", "publicationDate": "2025-05-01", "summary": "Original summary text..."}]'
              }
              className="w-full px-3 py-2 text-xs font-mono rounded-md bg-[#080d18] border border-slate-700 text-slate-100"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={importing || !batchText.trim()}
                onClick={() => runBatchImport('dry_run')}
                className="px-3.5 py-2 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:border-cyan-500/40 disabled:opacity-50"
              >
                Preview {batchFormat.toUpperCase()} (Dry Run)
              </button>
              <button
                type="button"
                disabled={importing || !batchText.trim()}
                onClick={() => runBatchImport('live')}
                className="px-3.5 py-2 text-xs font-semibold rounded-md bg-cyan-400 text-[#080d18] disabled:opacity-50"
              >
                Queue Accepted Records
              </button>
            </div>
          </div>

          {previewItems.length > 0 && (
            <div className="rounded-lg border border-slate-800 bg-[#0d1526] p-4 space-y-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Latest Import Preview ({previewItems.length} items)
              </h3>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/70 text-xs">
                {previewItems.map((p, i) => (
                  <div key={i} className="py-2 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-slate-200 font-medium">{p.title}</div>
                      {p.reason && <div className="text-slate-500 mt-0.5">{p.reason}</div>}
                    </div>
                    <span
                      className={`shrink-0 font-mono ${
                        p.status === 'accepted'
                          ? 'text-emerald-300'
                          : p.status === 'duplicate'
                            ? 'text-amber-300'
                            : 'text-rose-300'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-lg border border-slate-800 bg-[#0d1526] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold text-slate-200">
              Recent Import Jobs
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0a1120] text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-4">Source</th>
                    <th className="py-2.5 px-4">Mode / Status</th>
                    <th className="py-2.5 px-4 text-right">Fetched</th>
                    <th className="py-2.5 px-4 text-right">Accepted</th>
                    <th className="py-2.5 px-4 text-right">Duplicates</th>
                    <th className="py-2.5 px-4 text-right">Rejected</th>
                    <th className="py-2.5 px-4">Started</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {imports.map((j) => (
                    <tr key={j.id}>
                      <td className="py-2.5 px-4 text-slate-200">{j.sourceName}</td>
                      <td className="py-2.5 px-4 text-slate-300">
                        {j.mode} · {j.status}
                        {j.errorSummary && (
                          <div className="text-[11px] text-rose-300 mt-0.5 max-w-xs">
                            {j.errorSummary}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono">{j.totalFetched}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-emerald-300">{j.acceptedCount}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-amber-300">{j.duplicateCount}</td>
                      <td className="py-2.5 px-4 text-right font-mono text-rose-300">{j.rejectedCount}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                        {formatDateTime(j.startedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: SOURCES MANAGER */}
      {!loading && tab === 'sources' && (
        <div className="space-y-6">
          <div className="rounded-lg border border-slate-800 bg-[#0d1526] divide-y divide-slate-800/75">
            {sources.map((s) => (
              <div key={s.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="text-sm font-semibold text-slate-100">{s.name}</div>
                  <div className="text-slate-400 mt-0.5">
                    {s.countryName} · {s.dataFormat} · {collectionStatusLabel(s.collectionStatus)}
                  </div>
                </div>
                <select
                  value={s.collectionStatus}
                  onChange={(e) => updateSourceStatus(s.id, e.target.value)}
                  className="px-2.5 py-1.5 rounded bg-[#080d18] border border-slate-700 text-slate-100"
                >
                  {COLLECTION_STATUSES.map((st) => (
                    <option key={st.key} value={st.key}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddSource}
            className="rounded-lg border border-slate-800 bg-[#0d1526] p-5 space-y-3 max-w-2xl text-xs"
          >
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Register New Approved Source
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Slug (e.g. europol-ec3)"
                value={newSourceSlug}
                onChange={(e) => setNewSourceSlug(e.target.value)}
                className="px-3 py-2 rounded bg-[#080d18] border border-slate-700 text-slate-100 font-mono"
              />
              <input
                required
                placeholder="Official Agency Name"
                value={newSourceName}
                onChange={(e) => setNewSourceName(e.target.value)}
                className="px-3 py-2 rounded bg-[#080d18] border border-slate-700 text-slate-100"
              />
              <input
                required
                type="url"
                placeholder="Official URL (https://...)"
                value={newSourceUrl}
                onChange={(e) => setNewSourceUrl(e.target.value)}
                className="px-3 py-2 rounded bg-[#080d18] border border-slate-700 text-slate-100"
              />
              <input
                required
                placeholder="Country (e.g. European Union)"
                value={newSourceCountry}
                onChange={(e) => setNewSourceCountry(e.target.value)}
                className="px-3 py-2 rounded bg-[#080d18] border border-slate-700 text-slate-100"
              />
              <input
                required
                placeholder="Data Format"
                value={newSourceFormat}
                onChange={(e) => setNewSourceFormat(e.target.value)}
                className="px-3 py-2 rounded bg-[#080d18] border border-slate-700 text-slate-100"
              />
              <input
                required
                placeholder="Collection Method"
                value={newSourceMethod}
                onChange={(e) => setNewSourceMethod(e.target.value)}
                className="px-3 py-2 rounded bg-[#080d18] border border-slate-700 text-slate-100"
              />
            </div>
            <input
              required
              placeholder="Reuse Terms Assessment"
              value={newSourceTerms}
              onChange={(e) => setNewSourceTerms(e.target.value)}
              className="w-full px-3 py-2 rounded bg-[#080d18] border border-slate-700 text-slate-100"
            />
            <input
              required
              placeholder="Attribution Requirement"
              value={newSourceAttrib}
              onChange={(e) => setNewSourceAttrib(e.target.value)}
              className="w-full px-3 py-2 rounded bg-[#080d18] border border-slate-700 text-slate-100"
            />
            <button
              type="submit"
              className="px-4 py-2 font-semibold rounded bg-cyan-400 text-[#080d18]"
            >
              Add Source
            </button>
          </form>
        </div>
      )}

      {/* TAB: CORRECTIONS QUEUE */}
      {!loading && tab === 'corrections' && (
        <div className="rounded-lg border border-slate-800 bg-[#0d1526] divide-y divide-slate-800/75">
          {corrections.length === 0 ? (
            <div className="p-6 text-xs text-slate-400 text-center">
              No correction or removal requests submitted.
            </div>
          ) : (
            corrections.map((c) => (
              <div key={c.id} className="p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-slate-300 font-medium">
                    #{c.id} · {c.requestType} · {c.caseRecordId || 'General'} ·{' '}
                    <span className="text-cyan-300">{c.status}</span>
                  </div>
                  <div className="flex gap-1.5">
                    {['under_review', 'resolved', 'dismissed'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => updateCorrectionStatus(c.id, st)}
                        className="px-2 py-1 rounded border border-slate-700 text-slate-300 hover:bg-slate-800"
                      >
                        Mark {st.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-slate-300">{c.reason}</p>
                <div className="text-[11px] text-slate-500">
                  Private contact: {c.contactEmail || 'Not provided'} ·{' '}
                  {formatDateTime(c.createdAt)}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: AUDIT LOGS */}
      {!loading && tab === 'audit' && (
        <div className="rounded-lg border border-slate-800 bg-[#0d1526] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0a1120] text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-4">Actor</th>
                <th className="py-2.5 px-4">Action</th>
                <th className="py-2.5 px-4">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                    {formatDateTime(l.createdAt)}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-300 whitespace-nowrap">
                    {l.actorEmail}
                  </td>
                  <td className="py-2.5 px-4 text-cyan-300 whitespace-nowrap">{l.action}</td>
                  <td className="py-2.5 px-4 text-slate-300">{l.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
