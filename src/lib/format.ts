import {
  CATEGORY_LABEL_MAP,
  CLAIM_STATUS_LABEL_MAP,
  RECORD_TYPE_LABEL_MAP,
  REVIEW_STATUS_LABEL_MAP,
} from '../shared/constants.ts';

export function formatCategory(key: string): string {
  return CATEGORY_LABEL_MAP[key] ?? key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatRecordType(key: string): string {
  return RECORD_TYPE_LABEL_MAP[key] ?? key;
}

export function formatClaimStatus(key: string): string {
  return CLAIM_STATUS_LABEL_MAP[key] ?? key;
}

export function formatReviewStatus(key: string): string {
  return REVIEW_STATUS_LABEL_MAP[key] ?? key;
}

export function formatDate(raw: string | null | undefined): string {
  if (!raw) return 'Date unspecified';
  const d = new Date(raw.length === 10 ? `${raw}T00:00:00Z` : raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDateTime(raw: string | null | undefined): string {
  if (!raw) return 'Not checked yet';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }) + ' UTC';
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '0';
  return new Intl.NumberFormat('en-US').format(value);
}

export function formatStatValue(value: number, unit: string, currency: string | null): string {
  if (unit === 'currency' && currency) {
    if (value >= 1_000_000_000) {
      return `${currency} ${(value / 1_000_000_000).toFixed(2)}B`;
    }
    if (value >= 1_000_000) {
      return `${currency} ${(value / 1_000_000).toFixed(1)}M`;
    }
    return `${currency} ${formatNumber(value)}`;
  }
  return `${formatNumber(value)} ${unit}`;
}

export function collectionStatusLabel(status: string): string {
  switch (status) {
    case 'active':
      return 'Active Feed';
    case 'manual_only':
      return 'Manual Review';
    case 'evaluating':
      return 'Evaluating Terms';
    case 'paused':
      return 'Paused';
    default:
      return status;
  }
}

export function claimStatusColor(status: string): string {
  switch (status) {
    case 'confirmed_finding':
      return 'text-emerald-300';
    case 'official_warning':
      return 'text-cyan-300';
    case 'reported_incident':
      return 'text-amber-300';
    case 'allegation':
      return 'text-rose-300';
    default:
      return 'text-slate-300';
  }
}
