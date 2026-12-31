export const FRAUD_CATEGORIES = [
  { key: 'job_scams', label: 'Job Scams' },
  { key: 'shopping_fraud', label: 'Shopping Fraud' },
  { key: 'investment_fraud', label: 'Investment Fraud' },
  { key: 'payment_fraud', label: 'Payment Fraud' },
  { key: 'impersonation', label: 'Impersonation' },
  { key: 'identity_theft', label: 'Identity Theft' },
  { key: 'romance_scams', label: 'Romance Scams' },
  { key: 'rental_fraud', label: 'Rental Fraud' },
  { key: 'lottery_scams', label: 'Lottery Scams' },
  { key: 'tech_support_scams', label: 'Tech-Support Scams' },
  { key: 'charity_scams', label: 'Charity Scams' },
  { key: 'loan_fraud', label: 'Loan Fraud' },
  { key: 'other_online_fraud', label: 'Other Online Fraud' },
] as const;

export type FraudCategoryKey = (typeof FRAUD_CATEGORIES)[number]['key'];

export const CATEGORY_LABEL_MAP: Record<string, string> = Object.fromEntries(
  FRAUD_CATEGORIES.map((c) => [c.key, c.label]),
);

export const RECORD_TYPES = [
  { key: 'documented_case', label: 'Documented Case', shortLabel: 'Case' },
  { key: 'official_warning', label: 'Official Warning', shortLabel: 'Warning' },
  { key: 'unverified_lead', label: 'Unverified Lead', shortLabel: 'Lead' },
] as const;

export type RecordTypeKey = (typeof RECORD_TYPES)[number]['key'];

export const RECORD_TYPE_LABEL_MAP: Record<string, string> = Object.fromEntries(
  RECORD_TYPES.map((r) => [r.key, r.label]),
);

export const CLAIM_STATUSES = [
  { key: 'official_warning', label: 'Official Warning' },
  { key: 'reported_incident', label: 'Reported Incident' },
  { key: 'allegation', label: 'Allegation' },
  { key: 'confirmed_finding', label: 'Confirmed Finding' },
] as const;

export type ClaimStatusKey = (typeof CLAIM_STATUSES)[number]['key'];

export const CLAIM_STATUS_LABEL_MAP: Record<string, string> = Object.fromEntries(
  CLAIM_STATUSES.map((s) => [s.key, s.label]),
);

export const REVIEW_STATUSES = [
  { key: 'approved', label: 'Approved' },
  { key: 'pending_review', label: 'Pending Review' },
  { key: 'needs_info', label: 'Needs Info' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'draft', label: 'Draft' },
] as const;

export type ReviewStatusKey = (typeof REVIEW_STATUSES)[number]['key'];

export const REVIEW_STATUS_LABEL_MAP: Record<string, string> = Object.fromEntries(
  REVIEW_STATUSES.map((s) => [s.key, s.label]),
);

export const COLLECTION_STATUSES = [
  { key: 'active', label: 'Active' },
  { key: 'manual_only', label: 'Manual Review Only' },
  { key: 'evaluating', label: 'Evaluating Terms' },
  { key: 'paused', label: 'Paused' },
] as const;

export const OFFICIAL_LINKS = {
  founderName: 'Safal Panta',
  founderRole: 'Founder, SPPyntex | Cybersecurity Student',
  linkedin: 'https://www.linkedin.com/in/safal-panta-a69958415/',
  github: 'https://github.com/safalpanta916-crypto',
  sppyntexLinks: [
    { label: 'SPPyntex Main Platform', url: 'https://sppyntex.vercel.app/' },
    { label: 'SPPyntex Web Portal', url: 'https://sppy.lovable.app/' },
    { label: 'SPPyntex Mirror Archive', url: 'https://sppyntex.netlify.app/' },
    { label: 'SPPyntex Security Hub', url: 'https://sppyntexsecurity.netlify.app/' },
  ],
} as const;

export const ARCHIVE_TARGET_RECORDS = 100000;

export const NEPAL_REPORTING_RESOURCES = [
  {
    name: 'Integrated Anti-Cyber Scam Centre (NRB & Nepal Police)',
    channel: '24/7 Hotline: 1247',
    purpose: 'Immediate reporting of online financial fraud, digital wallet scams, unauthorized transfers, and phishing links.',
    url: 'https://www.nrb.org.np',
  },
  {
    name: 'Nepal Police Cyber Bureau',
    channel: 'Toll-Free: 16600141516',
    purpose: 'Formal cybercrime complaints covering online financial fraud, account hijacking, impersonation, and social media abuse.',
    url: 'https://cyberbureau.nepalpolice.gov.np',
  },
  {
    name: 'Nepal Police Emergency Control',
    channel: 'Emergency: 100',
    purpose: 'Urgent assistance when active fraud, coercion, or physical safety threats are underway.',
    url: 'https://nepalpolice.gov.np',
  },
  {
    name: 'Your Bank or Digital Wallet Provider',
    channel: 'Official App / Support Line',
    purpose: 'Immediately freeze compromised accounts, reset PINs/passwords, and dispute unauthorized transactions.',
    url: 'https://www.nrb.org.np',
  },
] as const;

export const COUNTRY_NUMERIC_TO_ISO2: Record<string, { iso2: string; name: string }> = {
  '524': { iso2: 'NP', name: 'Nepal' },
  '840': { iso2: 'US', name: 'United States' },
  '036': { iso2: 'AU', name: 'Australia' },
  '826': { iso2: 'GB', name: 'United Kingdom' },
  '702': { iso2: 'SG', name: 'Singapore' },
  '356': { iso2: 'IN', name: 'India' },
  '124': { iso2: 'CA', name: 'Canada' },
  '276': { iso2: 'DE', name: 'Germany' },
  '250': { iso2: 'FR', name: 'France' },
  '392': { iso2: 'JP', name: 'Japan' },
  '410': { iso2: 'KR', name: 'South Korea' },
  '076': { iso2: 'BR', name: 'Brazil' },
  '566': { iso2: 'NG', name: 'Nigeria' },
  '710': { iso2: 'ZA', name: 'South Africa' },
  '784': { iso2: 'AE', name: 'United Arab Emirates' },
  '458': { iso2: 'MY', name: 'Malaysia' },
  '608': { iso2: 'PH', name: 'Philippines' },
  '360': { iso2: 'ID', name: 'Indonesia' },
  '764': { iso2: 'TH', name: 'Thailand' },
  '554': { iso2: 'NZ', name: 'New Zealand' },
  '528': { iso2: 'NL', name: 'Netherlands' },
  '372': { iso2: 'IE', name: 'Ireland' },
  '756': { iso2: 'CH', name: 'Switzerland' },
  '752': { iso2: 'SE', name: 'Sweden' },
  '578': { iso2: 'NO', name: 'Norway' },
  '156': { iso2: 'CN', name: 'China' },
  '050': { iso2: 'BD', name: 'Bangladesh' },
  '586': { iso2: 'PK', name: 'Pakistan' },
  '144': { iso2: 'LK', name: 'Sri Lanka' },
};

export function isSafeHttpUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
