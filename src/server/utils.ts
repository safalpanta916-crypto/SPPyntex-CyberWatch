import crypto from 'node:crypto';
import { FRAUD_CATEGORIES, type FraudCategoryKey } from '../shared/constants.ts';

export function computeDedupeHash(input: {
  sourceSlug: string;
  title: string;
  publicationDate?: string | null;
  sourceUrl?: string | null;
}): string {
  const norm = [
    input.sourceSlug.trim().toLowerCase(),
    input.title.trim().toLowerCase().replace(/\s+/g, ' '),
    (input.publicationDate ?? '').trim(),
    (input.sourceUrl ?? '').trim().toLowerCase().replace(/\/+$/, ''),
  ].join('|');
  return crypto.createHash('sha256').update(norm).digest('hex');
}

export function generateRecordId(countryCode: string | null | undefined, year: number | null | undefined): string {
  const cc = (countryCode || 'GL').toUpperCase().slice(0, 2);
  const yr = year && year >= 1990 && year <= 2100 ? String(year) : String(new Date().getUTCFullYear());
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CW-${cc}-${yr}-${suffix}`;
}

export function stripHtmlAndDecode(raw: string): string {
  const withoutTags = raw.replace(/<[^>]*>/g, ' ');
  return withoutTags
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n >= 32 && n <= 126 ? String.fromCharCode(n) : ' ';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

export function inferCategoryFromText(text: string): FraudCategoryKey {
  const t = text.toLowerCase();
  if (/(job|employment|work.from.home|task scam|recruiter)/.test(t)) return 'job_scams';
  if (/(crypto|investment|trading|ponzi|pig butchering|securities|forex)/.test(t)) return 'investment_fraud';
  if (/(shopping|e-?commerce|merchandise|ticket scam|marketplace|non-delivery|fake store)/.test(t)) return 'shopping_fraud';
  if (/(impersonat|imposter|government official|police|irs|fbi|bank call|fake friend)/.test(t)) return 'impersonation';
  if (/(identity theft|ssn|citizenship|data breach|kyc|credential theft)/.test(t)) return 'identity_theft';
  if (/(romance|dating|sweetheart|relationship scam)/.test(t)) return 'romance_scams';
  if (/(rental|apartment|room rent|landlord|lease)/.test(t)) return 'rental_fraud';
  if (/(lottery|prize|sweepstakes|gift scam|customs fee)/.test(t)) return 'lottery_scams';
  if (/(tech support|remote access|microsoft|antivirus|malware)/.test(t)) return 'tech_support_scams';
  if (/(charity|donation|disaster relief)/.test(t)) return 'charity_scams';
  if (/(loan|payday|advance fee|debt relief)/.test(t)) return 'loan_fraud';
  if (/(payment|wire|bank transfer|wallet|otp|qr|phishing|smishing|bec)/.test(t)) return 'payment_fraud';

  const validKeys = new Set<string>(FRAUD_CATEGORIES.map((c) => c.key));
  return validKeys.has('other_online_fraud') ? 'other_online_fraud' : 'payment_fraud';
}

export interface ParsedFeedItem {
  title: string;
  link: string;
  pubDate: string | null; // YYYY-MM-DD
  description: string;
}

export function parseRssOrAtomItems(xml: string): ParsedFeedItem[] {
  const items: ParsedFeedItem[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const entryMatches = itemMatches.length ? [] : (xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? []);
  const blocks = itemMatches.length ? itemMatches : entryMatches;

  for (const block of blocks.slice(0, 40)) {
    const rawTitle = extractTag(block, 'title');
    const rawLink = extractTag(block, 'link') || extractAtomHref(block);
    const rawDesc = extractTag(block, 'description') || extractTag(block, 'summary') || extractTag(block, 'content');
    const rawDate = extractTag(block, 'pubDate') || extractTag(block, 'published') || extractTag(block, 'updated');

    const title = stripHtmlAndDecode(rawTitle);
    const link = stripHtmlAndDecode(rawLink);
    if (!title || !link) continue;

    let normalizedUrl: string;
    try {
      const parsed = new URL(link);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      normalizedUrl = parsed.toString();
    } catch {
      continue;
    }

    let pubDate: string | null = null;
    if (rawDate) {
      const parsedDate = new Date(stripHtmlAndDecode(rawDate));
      if (!Number.isNaN(parsedDate.getTime())) {
        pubDate = parsedDate.toISOString().slice(0, 10);
      }
    }

    const description = stripHtmlAndDecode(rawDesc).slice(0, 500);
    items.push({ title: title.slice(0, 240), link: normalizedUrl, pubDate, description });
  }

  return items;
}

function extractTag(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(regex);
  return match ? match[1].replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '') : '';
}

function extractAtomHref(block: string): string {
  const match = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  return match ? match[1] : '';
}

export function safeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function parseDateToYear(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const m = dateStr.match(/^(\d{4})/);
  if (!m) return null;
  const yr = Number(m[1]);
  return yr >= 1990 && yr <= 2100 ? yr : null;
}
