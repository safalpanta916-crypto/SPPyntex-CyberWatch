import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDedupeHash,
  inferCategoryFromText,
  parseDateToYear,
  parseRssOrAtomItems,
  safeCsvCell,
} from '../src/server/utils.ts';
import { isSafeHttpUrl } from '../src/shared/constants.ts';
import { parseCsvToRecords } from '../src/lib/csv.ts';

test('computeDedupeHash is deterministic and normalized', () => {
  const a = computeDedupeHash({
    sourceSlug: 'us-ftc',
    title: '  Example   Warning ',
    publicationDate: '2025-01-10',
    sourceUrl: 'https://www.ftc.gov/notice/',
  });
  const b = computeDedupeHash({
    sourceSlug: 'US-FTC',
    title: 'example warning',
    publicationDate: '2025-01-10',
    sourceUrl: 'https://www.ftc.gov/notice',
  });
  assert.equal(a, b);
  assert.equal(a.length, 64);
});

test('parseRssOrAtomItems parses valid RSS items and rejects javascript URLs', () => {
  const xml = `
    <rss version="2.0"><channel>
      <item>
        <title><![CDATA[FTC Warns About Impersonation Scams]]></title>
        <link>https://www.ftc.gov/news/example</link>
        <pubDate>Mon, 10 Mar 2025 12:00:00 GMT</pubDate>
        <description><![CDATA[<p>Official advisory excerpt.</p>]]></description>
      </item>
      <item>
        <title>Unsafe Link Item</title>
        <link>javascript:alert(1)</link>
        <description>Should be skipped</description>
      </item>
    </channel></rss>
  `;
  const items = parseRssOrAtomItems(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'FTC Warns About Impersonation Scams');
  assert.equal(items[0].pubDate, '2025-03-10');
  assert.equal(items[0].description, 'Official advisory excerpt.');
});

test('safeCsvCell neutralizes formula injection prefixes', () => {
  assert.equal(safeCsvCell('=CMD|calc'), '"\'=CMD|calc"');
  assert.equal(safeCsvCell('+123'), '"\'+123"');
  assert.equal(safeCsvCell('Safe "quoted" text'), '"Safe ""quoted"" text"');
});

test('inferCategoryFromText maps known keywords cleanly', () => {
  assert.equal(inferCategoryFromText('Fake work-from-home task scam'), 'job_scams');
  assert.equal(inferCategoryFromText('Cryptocurrency investment fraud'), 'investment_fraud');
  assert.equal(inferCategoryFromText('OTP phishing bank transfer alert'), 'payment_fraud');
});

test('isSafeHttpUrl permits only http and https', () => {
  assert.equal(isSafeHttpUrl('https://www.nrb.org.np'), true);
  assert.equal(isSafeHttpUrl('http://example.com'), true);
  assert.equal(isSafeHttpUrl('javascript:void(0)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,hi'), false);
  assert.equal(isSafeHttpUrl(''), false);
});

test('parseDateToYear extracts valid years only', () => {
  assert.equal(parseDateToYear('2025-04-23'), 2025);
  assert.equal(parseDateToYear('invalid'), null);
  assert.equal(parseDateToYear('1800-01-01'), null);
});

test('parseCsvToRecords handles quoted fields and escaped quotes', () => {
  const csv = `title,sourceUrl,summary\n"Alert, ""Fake Job""",https://example.org/a,"Line 1 summary text"`;
  const records = parseCsvToRecords(csv);
  assert.equal(records.length, 1);
  assert.equal(records[0].title, 'Alert, "Fake Job"');
  assert.equal(records[0].sourceUrl, 'https://example.org/a');
});
