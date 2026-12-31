import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { db, pool } from '../src/db/index.ts';
import { aggregateStatistics, auditLogs, cases, safetyGuides, sources } from '../src/db/schema.ts';
import { computeDedupeHash } from '../src/server/utils.ts';

const CHECKED_AT = new Date('2026-12-30T12:00:00Z');

const SOURCE_SEEDS = [
  {
    slug: 'nepal-police-cyber-bureau',
    name: 'Nepal Police Cyber Bureau',
    countryCode: 'NP',
    countryName: 'Nepal',
    officialUrl: 'https://cyberbureau.nepalpolice.gov.np',
    feedUrl: null,
    dataFormat: 'HTML Notices & PDF Advisories',
    collectionMethod: 'Manual editorial review of official public notices',
    reuseTerms: 'Public official safety notices; summarize concisely in original wording and link directly to the official bureau publication.',
    attributionRequired: 'Attribute to Nepal Police Cyber Bureau with direct link to cyberbureau.nepalpolice.gov.np.',
    collectionStatus: 'manual_only',
    estimatedAvailableRecords: 350,
    coverageNotes: 'Does not currently publish a documented bulk open API or structured CSV archive. Advisories are reviewed manually to avoid republication errors.',
  },
  {
    slug: 'nepal-rastra-bank',
    name: 'Nepal Rastra Bank',
    countryCode: 'NP',
    countryName: 'Nepal',
    officialUrl: 'https://www.nrb.org.np',
    feedUrl: null,
    dataFormat: 'PDF Reports & Public Notices',
    collectionMethod: 'Manual editorial review of Payment Systems Department notices and financial awareness alerts',
    reuseTerms: 'Central bank public awareness publications; cite original notice title, publication year, and official link.',
    attributionRequired: 'Attribute to Nepal Rastra Bank (nrb.org.np).',
    collectionStatus: 'manual_only',
    estimatedAvailableRecords: 180,
    coverageNotes: 'Publishes periodic public notices and digital payment awareness advisories, including co-announcement of the 1247 Integrated Anti-Cyber Scam Centre.',
  },
  {
    slug: 'us-ftc',
    name: 'US Federal Trade Commission (FTC)',
    countryCode: 'US',
    countryName: 'United States',
    officialUrl: 'https://www.ftc.gov',
    feedUrl: 'https://www.ftc.gov/feeds/press-release-consumer-protection.xml',
    dataFormat: 'RSS/XML Feed, Web Alerts & Data Book PDF/CSV',
    collectionMethod: 'Permitted official RSS feed import to review queue + annual Data Book aggregate entry',
    reuseTerms: 'U.S. federal government public domain material (17 U.S.C. § 105); still summarized originally with full attribution and direct source link.',
    attributionRequired: 'Attribute to Federal Trade Commission with link to ftc.gov / reportfraud.ftc.gov.',
    collectionStatus: 'active',
    estimatedAvailableRecords: 12000,
    coverageNotes: 'Primary permitted automated source configured for dry-run preview and editorial queue intake. Aggregate Consumer Sentinel counts are stored separately from individual notices.',
  },
  {
    slug: 'fbi-ic3',
    name: 'FBI Internet Crime Complaint Center (IC3)',
    countryCode: 'US',
    countryName: 'United States',
    officialUrl: 'https://www.ic3.gov',
    feedUrl: null,
    dataFormat: 'Annual PDF Reports & Public Service Announcements',
    collectionMethod: 'Manual review of official IC3 annual reports and PSAs',
    reuseTerms: 'U.S. federal government public information; cite report year and note that IC3 counts reflect self-reported complaints, not adjudicated court findings.',
    attributionRequired: 'Attribute to FBI Internet Crime Complaint Center (ic3.gov).',
    collectionStatus: 'manual_only',
    estimatedAvailableRecords: 850,
    coverageNotes: 'Individual complaints are confidential and never published. Only aggregate annual statistics and official Public Service Announcements (PSAs) are eligible.',
  },
  {
    slug: 'accc-scamwatch',
    name: 'ACCC Scamwatch (National Anti-Scam Centre)',
    countryCode: 'AU',
    countryName: 'Australia',
    officialUrl: 'https://www.scamwatch.gov.au',
    feedUrl: null,
    dataFormat: 'Annual Report PDF & Public Scam Alerts',
    collectionMethod: 'Manual editorial intake of annual Targeting Scams report and published alerts',
    reuseTerms: 'Commonwealth public sector attribution requirements; cite original report and preserve link without implying endorsement.',
    attributionRequired: 'Attribute to National Anti-Scam Centre / ACCC Scamwatch (scamwatch.gov.au).',
    collectionStatus: 'evaluating',
    estimatedAvailableRecords: 600,
    coverageNotes: 'Publishes combined annual loss totals from Scamwatch, ReportCyber, AFCX, IDCARE, and ASIC. Aggregate figures are kept separate from case entries.',
  },
  {
    slug: 'singapore-police-force',
    name: 'Singapore Police Force (Anti-Scam Command)',
    countryCode: 'SG',
    countryName: 'Singapore',
    officialUrl: 'https://www.police.gov.sg',
    feedUrl: null,
    dataFormat: 'Annual Brief PDF & Press Advisories',
    collectionMethod: 'Manual review of Annual Scams and Cybercrime Brief publications',
    reuseTerms: 'Public official brief cited for educational research with clear attribution and original URL.',
    attributionRequired: 'Attribute to Singapore Police Force (police.gov.sg).',
    collectionStatus: 'manual_only',
    estimatedAvailableRecords: 500,
    coverageNotes: 'Annual brief offers rich aggregate statistics on e-commerce scams, social media contact vectors, and recoveries. Individual victim records remain private.',
  },
  {
    slug: 'uk-ncsc-report-fraud',
    name: 'UK NCSC & Report Fraud',
    countryCode: 'GB',
    countryName: 'United Kingdom',
    officialUrl: 'https://www.ncsc.gov.uk',
    feedUrl: null,
    dataFormat: 'Public Advisories & Guidance Pages',
    collectionMethod: 'Manual editorial review of published cyber fraud and phishing advisories',
    reuseTerms: 'Open Government Licence attribution rules apply where noted; CyberWatch provides original concise summaries with source links.',
    attributionRequired: 'Attribute to UK National Cyber Security Centre (ncsc.gov.uk) / Report Fraud (reportfraud.police.uk).',
    collectionStatus: 'evaluating',
    estimatedAvailableRecords: 900,
    coverageNotes: 'Report Fraud (reportfraud.police.uk) supersedes legacy Action Fraud reporting pathways for England, Wales, and Northern Ireland.',
  },
] as const;

interface SeedCase {
  recordId: string;
  sourceSlug: string;
  title: string;
  countryCode: string | null;
  countryName: string | null;
  region: string;
  provinceDistrict?: string | null;
  incidentDate?: string | null;
  publicationDate: string;
  category: string;
  recordType: 'official_warning' | 'documented_case';
  claimStatus: 'official_warning' | 'reported_incident' | 'confirmed_finding';
  summary: string;
  sourceReports: string;
  remainsUnknown: string;
  sourceUrl: string;
  isNepalFeatured?: boolean;
}

const CASE_SEEDS: SeedCase[] = [
  // NEPAL — Nepal Police Cyber Bureau & Nepal Rastra Bank verified public advisories
  {
    recordId: 'CW-NP-2025-0001',
    sourceSlug: 'nepal-rastra-bank',
    title: 'Integrated Anti-Cyber Scam Centre (1247) Operationalized for Rapid Fraud Reporting',
    countryCode: 'NP',
    countryName: 'Nepal',
    region: 'South Asia',
    provinceDistrict: null,
    publicationDate: '2025-01-15',
    category: 'payment_fraud',
    recordType: 'official_warning',
    claimStatus: 'official_warning',
    summary: 'Nepal Rastra Bank and the Nepal Police Cyber Bureau operationalized the centralized 24/7 hotline 1247 so victims of digital wallet fraud, phishing, and unauthorized bank transfers can trigger immediate reporting and fund-freeze coordination.',
    sourceReports: 'Public joint mechanism announced to accept 24/7 reports of online financial scams, unauthorized transactions, and fake links, advising victims to also alert their bank or wallet provider immediately.',
    remainsUnknown: 'Public recovery rates and monthly call volume handled by the 1247 centre are not specified in the referenced notice.',
    sourceUrl: 'https://www.nrb.org.np',
    isNepalFeatured: true,
  },
  {
    recordId: 'CW-NP-2024-0002',
    sourceSlug: 'nepal-police-cyber-bureau',
    title: 'Advisory on Fake Online Job and Sponsored Social Media Task Scams',
    countryCode: 'NP',
    countryName: 'Nepal',
    region: 'South Asia',
    provinceDistrict: null,
    publicationDate: '2024-11-10',
    category: 'job_scams',
    recordType: 'official_warning',
    claimStatus: 'official_warning',
    summary: 'Nepal Police Cyber Bureau warned the public against sponsored social media advertisements promising easy work-from-home income or paid tasks that require upfront deposits before releasing supposed earnings.',
    sourceReports: 'Official advisory flags recruitment messages and paid task schemes that solicit advance funds or personal documents through messaging apps and social platforms.',
    remainsUnknown: 'Exact count of complaints or total monetary losses tied specifically to this advisory are not disaggregated in the notice.',
    sourceUrl: 'https://cyberbureau.nepalpolice.gov.np',
    isNepalFeatured: true,
  },
  {
    recordId: 'CW-NP-2024-0003',
    sourceSlug: 'nepal-police-cyber-bureau',
    title: 'Warning Regarding Advance-Fee Foreign Lottery and Gift Parcel Scams',
    countryCode: 'NP',
    countryName: 'Nepal',
    region: 'South Asia',
    provinceDistrict: null,
    publicationDate: '2024-08-22',
    category: 'lottery_scams',
    recordType: 'official_warning',
    claimStatus: 'official_warning',
    summary: 'The Cyber Bureau cautioned residents not to pay purported customs duties, tax fees, or clearance charges demanded by strangers claiming to have sent luxury gifts or foreign lottery winnings.',
    sourceReports: 'Notice warns against unsolicited emails, messages, and calls claiming a user won a foreign lottery or high-value gift (such as smartphones) contingent on advance fee transfers.',
    remainsUnknown: 'Originating jurisdictions of specific scam operators and district-level victim counts are not disclosed.',
    sourceUrl: 'https://cyberbureau.nepalpolice.gov.np',
    isNepalFeatured: true,
  },
  {
    recordId: 'CW-NP-2024-0004',
    sourceSlug: 'nepal-police-cyber-bureau',
    title: 'Public Alert on Fraudulent Low-Cost Room and Flat Rental Listings',
    countryCode: 'NP',
    countryName: 'Nepal',
    region: 'South Asia',
    provinceDistrict: null,
    publicationDate: '2024-06-14',
    category: 'rental_fraud',
    recordType: 'official_warning',
    claimStatus: 'official_warning',
    summary: 'Nepal Police Cyber Bureau advised prospective tenants to verify rental properties in person before transferring advance deposits requested by online accounts advertising unusually cheap rooms or flats.',
    sourceReports: 'Advisory identifies a recurring pattern of fake rental postings collecting advance booking payments and cutting off contact.',
    remainsUnknown: 'Specific districts, platforms, or individual suspect identities are not published in this general public warning.',
    sourceUrl: 'https://cyberbureau.nepalpolice.gov.np',
    isNepalFeatured: true,
  },
  {
    recordId: 'CW-NP-2024-0005',
    sourceSlug: 'nepal-police-cyber-bureau',
    title: 'Alert on Online Shopping Advance Payments and Citizenship Document Harvesting',
    countryCode: 'NP',
    countryName: 'Nepal',
    region: 'South Asia',
    provinceDistrict: null,
    publicationDate: '2024-04-05',
    category: 'shopping_fraud',
    recordType: 'official_warning',
    claimStatus: 'official_warning',
    summary: 'Public notice warning shoppers against paying in advance to unverified online pages or submitting citizenship card photos under the pretext of customer verification.',
    sourceReports: 'Cyber Bureau notes cases combining non-delivery of prepaid merchandise with theft of identity documents later abused for secondary fraud.',
    remainsUnknown: 'Number of distinct fraudulent pages taken down and financial restitution figures are not provided.',
    sourceUrl: 'https://cyberbureau.nepalpolice.gov.np',
  },
  {
    recordId: 'CW-NP-2024-0006',
    sourceSlug: 'nepal-rastra-bank',
    title: 'Festive-Season Notice on Phishing Links, Fake KYC Prompts, and OTP Theft',
    countryCode: 'NP',
    countryName: 'Nepal',
    region: 'South Asia',
    provinceDistrict: null,
    publicationDate: '2024-10-02',
    category: 'identity_theft',
    recordType: 'official_warning',
    claimStatus: 'official_warning',
    summary: 'Nepal Rastra Bank cautioned digital banking users against SMS and social media links claiming urgent KYC renewal deadlines, festive prize offers, or free data bundles designed to steal OTPs and banking credentials.',
    sourceReports: 'NRB urges consumers never to share usernames, passwords, transaction PINs, or One-Time Passwords (OTPs) and to verify vendors before making online payments.',
    remainsUnknown: 'Exact number of phishing domains blocked or affected financial institutions are not enumerated in the awareness notice.',
    sourceUrl: 'https://www.nrb.org.np',
    isNepalFeatured: true,
  },
  {
    recordId: 'CW-NP-2023-0007',
    sourceSlug: 'nepal-police-cyber-bureau',
    title: 'Advisory on OTP Interception and Hijacked Social Media Friend Impersonation',
    countryCode: 'NP',
    countryName: 'Nepal',
    region: 'South Asia',
    provinceDistrict: null,
    publicationDate: '2023-11-19',
    category: 'impersonation',
    recordType: 'official_warning',
    claimStatus: 'official_warning',
    summary: 'Warning advising social media users to enable multi-factor authentication and confirm urgent money requests via a separate phone call, as compromised accounts are used to impersonate friends and relatives.',
    sourceReports: 'Official guidance instructs users never to share verification codes and to report hacked or fake profile IDs through Cyber Bureau complaint channels.',
    remainsUnknown: 'Platform-specific breakdown of compromised accounts is omitted from the notice.',
    sourceUrl: 'https://cyberbureau.nepalpolice.gov.np',
  },
  // INTERNATIONAL — US FTC, FBI IC3, ACCC Scamwatch, SPF, UK NCSC
  {
    recordId: 'CW-US-2025-0008',
    sourceSlug: 'us-ftc',
    title: 'FTC Consumer Sentinel 2024 Summary: $12.5 Billion in Reported Fraud Losses',
    countryCode: 'US',
    countryName: 'United States',
    region: 'North America',
    publicationDate: '2025-03-10',
    category: 'investment_fraud',
    recordType: 'official_warning',
    claimStatus: 'confirmed_finding',
    summary: 'The Federal Trade Commission published its 2024 Consumer Sentinel Network Data Book showing 6.5 million total reports across fraud, identity theft, and consumer protection, with $12.5 billion in self-reported fraud losses.',
    sourceReports: 'Reports indicate 38% of fraud submissions recorded a financial loss (median $497). Investment scams drove $5.7B in losses; business and job opportunities reached $750.6M; identity theft surpassed 1.1M reports.',
    remainsUnknown: 'Data reflects voluntary consumer reports submitted to Sentinel and partner networks, not a complete census of unreported U.S. fraud or final court adjudications.',
    sourceUrl: 'https://www.ftc.gov/news-events/events/consumer-sentinel-network-data-book-2024',
  },
  {
    recordId: 'CW-US-2025-0009',
    sourceSlug: 'us-ftc',
    title: 'FTC Alert Highlighting $470 Million in Losses Originating via Text Messages',
    countryCode: 'US',
    countryName: 'United States',
    region: 'North America',
    publicationDate: '2025-03-10',
    category: 'payment_fraud',
    recordType: 'official_warning',
    claimStatus: 'official_warning',
    summary: 'Analysis from the FTC Consumer Sentinel 2024 dataset shows scams beginning with SMS text messages accounted for $470 million in reported consumer losses during 2024.',
    sourceReports: 'Email remained the most frequent initial contact vector overall, followed by phone calls and text messages.',
    remainsUnknown: 'Carrier-level attribution and the share of automated versus human-operated text campaigns are not published in the high-level summary.',
    sourceUrl: 'https://www.ftc.gov/news-events/events/consumer-sentinel-network-data-book-2024',
  },
  {
    recordId: 'CW-US-2025-0010',
    sourceSlug: 'fbi-ic3',
    title: 'FBI IC3 2024 Annual Report: 859,532 Complaints and $16.6 Billion in Reported Losses',
    countryCode: 'US',
    countryName: 'United States',
    region: 'North America',
    publicationDate: '2025-04-23',
    category: 'investment_fraud',
    recordType: 'official_warning',
    claimStatus: 'confirmed_finding',
    summary: 'The FBI Internet Crime Complaint Center reported 859,532 processed complaints in 2024 totaling a record $16.6 billion in reported losses—up roughly 33% from 2023—led in dollar impact by investment fraud.',
    sourceReports: 'Top crimes by complaint volume included phishing/spoofing, extortion, personal data breach, non-payment/non-delivery, and investment fraud. Investment fraud exceeded $6.5B, BEC ~$2.77B, and tech-support scams ~$1.46B.',
    remainsUnknown: 'IC3 figures represent self-reported suspected internet crime complaints; not every complaint represents a verified criminal conviction.',
    sourceUrl: 'https://www.ic3.gov/AnnualReport/Reports/2024_IC3Report.pdf',
  },
  {
    recordId: 'CW-US-2025-0011',
    sourceSlug: 'fbi-ic3',
    title: 'IC3 2024 Highlight: Disproportionate Tech-Support and Investment Fraud Impact on Adults Over 60',
    countryCode: 'US',
    countryName: 'United States',
    region: 'North America',
    publicationDate: '2025-04-23',
    category: 'tech_support_scams',
    recordType: 'official_warning',
    claimStatus: 'confirmed_finding',
    summary: 'The 2024 IC3 report identified individuals aged 60 and older as submitting the highest number of complaints and experiencing nearly $5 billion in reported losses across online fraud categories.',
    sourceReports: 'Tech-support scams totaled approximately $1.46 billion in reported 2024 losses overall, frequently targeting older adults through fake security alerts and remote-access tools.',
    remainsUnknown: 'Detailed recovery percentages specifically for older victims after bank recalls are not fully broken out in the overview.',
    sourceUrl: 'https://www.ic3.gov/Home/AnnualReports',
  },
  {
    recordId: 'CW-AU-2025-0012',
    sourceSlug: 'accc-scamwatch',
    title: 'Targeting Scams 2024: Australia Records A$2.03 Billion in Combined Scam Losses',
    countryCode: 'AU',
    countryName: 'Australia',
    region: 'Oceania',
    publicationDate: '2025-03-03',
    category: 'romance_scams',
    recordType: 'official_warning',
    claimStatus: 'confirmed_finding',
    summary: 'The National Anti-Scam Centre (ACCC) reported combined 2024 losses of A$2.03 billion across 494,732 reports, down 25.9% from A$2.7 billion in 2023, led by investment, romance, and payment redirection scams.',
    sourceReports: 'Top 5 categories represented 71% of losses: investment scams (A$945M), romance scams (A$156.8M), payment redirection (A$152.6M), remote access (A$106M), and phishing (A$84.5M).',
    remainsUnknown: 'Individual entity enforcement actions and unreported losses outside partner agencies are not captured in the aggregate count.',
    sourceUrl: 'https://www.scamwatch.gov.au',
  },
  {
    recordId: 'CW-SG-2025-0013',
    sourceSlug: 'singapore-police-force',
    title: 'Singapore Annual Scams Brief 2024: High-Value Investment Losses Drive S$1.1B+ Total',
    countryCode: 'SG',
    countryName: 'Singapore',
    region: 'Southeast Asia',
    publicationDate: '2025-02-25',
    category: 'investment_fraud',
    recordType: 'official_warning',
    claimStatus: 'confirmed_finding',
    summary: 'Singapore Police Force documented 55,810 total scam and cybercrime cases in 2024 (+10.8%), with scam losses exceeding S$1.1 billion even as median loss per case fell to S$1,389.',
    sourceReports: 'Cases of S$100,000+ represented 3.3% of scam volume yet 70.8% of losses; four cases alone totaled S$237.9M. The Anti-Scam Command recovered over S$182M and averted at least S$483M in further losses.',
    remainsUnknown: '82.4% of victims executed transfers themselves through social engineering; criminal syndicate locations outside Singapore remain under active investigation.',
    sourceUrl: 'https://www.police.gov.sg',
  },
  {
    recordId: 'CW-SG-2025-0014',
    sourceSlug: 'singapore-police-force',
    title: 'Singapore E-Commerce and Concert Ticket Scam Volume Advisory (2024)',
    countryCode: 'SG',
    countryName: 'Singapore',
    region: 'Southeast Asia',
    publicationDate: '2025-02-25',
    category: 'shopping_fraud',
    recordType: 'official_warning',
    claimStatus: 'confirmed_finding',
    summary: 'E-commerce scams represented the highest case count among scam categories in Singapore during 2024 with 11,665 reported cases and at least S$17.5 million lost, heavily centered on concert ticket listings.',
    sourceReports: 'SPF reported 14,991 scam cases where initial contact occurred via social media platforms, including Facebook (59.8%), Instagram (18.0%), and TikTok (13.2%).',
    remainsUnknown: 'Individual listing platform moderation response times and cross-border seller identities are not included in the public brief.',
    sourceUrl: 'https://www.police.gov.sg',
  },
  {
    recordId: 'CW-GB-2025-0015',
    sourceSlug: 'uk-ncsc-report-fraud',
    title: 'UK NCSC Guidance: Reporting Phishing Emails and Securing Accounts with 2-Step Verification',
    countryCode: 'GB',
    countryName: 'United Kingdom',
    region: 'Europe',
    publicationDate: '2025-02-12',
    category: 'impersonation',
    recordType: 'official_warning',
    claimStatus: 'official_warning',
    summary: 'The UK National Cyber Security Centre reiterates guidance for citizens to forward suspicious emails to report@phishing.gov.uk, enable two-step verification, and report fraud via Report Fraud (reportfraud.police.uk).',
    sourceReports: 'Official guidance explains how Report Fraud replaces legacy Action Fraud pathways in England, Wales, and Northern Ireland (0300 123 2040), while Scotland reports go through Police Scotland on 101.',
    remainsUnknown: 'This advisory is preventive guidance and does not specify campaign-level takedown totals or financial loss figures.',
    sourceUrl: 'https://www.ncsc.gov.uk',
  },
  {
    recordId: 'CW-NP-2024-0016',
    sourceSlug: 'nepal-rastra-bank',
    title: 'Digital Loan and Unlicensed Lending App Caution Notice',
    countryCode: 'NP',
    countryName: 'Nepal',
    region: 'South Asia',
    provinceDistrict: null,
    publicationDate: '2024-03-18',
    category: 'loan_fraud',
    recordType: 'official_warning',
    claimStatus: 'official_warning',
    summary: 'Awareness guidance emphasizing that borrowers should use only licensed banks and financial institutions and avoid unverified online loan offers requesting upfront fees or excessive phone permissions.',
    sourceReports: 'Public financial literacy guidance encourages verifying institutional licensing before sharing personal identification, bank credentials, or advance processing fees.',
    remainsUnknown: 'Specific unlicensed app package names are not listed in this summary; consult official NRB licensing directories directly.',
    sourceUrl: 'https://www.nrb.org.np',
  },
];

const AGGREGATE_STATS_SEEDS = [
  {
    statKey: 'fbi-ic3-2024-complaints',
    sourceSlug: 'fbi-ic3',
    countryCode: 'US',
    countryName: 'United States',
    reportYear: 2024,
    reportTitle: 'FBI IC3 2024 Internet Crime Report',
    metricName: 'Total Suspected Internet Crime Complaints',
    metricValue: 859532,
    unit: 'complaints',
    currency: null,
    categoryBreakdownJson: JSON.stringify([
      { category: 'Investment Fraud', lossUsdBillions: 6.5 },
      { category: 'Business Email Compromise', lossUsdBillions: 2.77 },
      { category: 'Tech-Support Scams', lossUsdBillions: 1.46 },
    ]),
    sourceUrl: 'https://www.ic3.gov/AnnualReport/Reports/2024_IC3Report.pdf',
    notes: 'Self-reported suspected internet crime complaints processed by IC3 in calendar year 2024. Separate from CyberWatch archived records.',
    publishedDate: '2025-04-23',
  },
  {
    statKey: 'fbi-ic3-2024-losses-usd',
    sourceSlug: 'fbi-ic3',
    countryCode: 'US',
    countryName: 'United States',
    reportYear: 2024,
    reportTitle: 'FBI IC3 2024 Internet Crime Report',
    metricName: 'Total Reported Losses',
    metricValue: 16600000000,
    unit: 'currency',
    currency: 'USD',
    categoryBreakdownJson: null,
    sourceUrl: 'https://www.ic3.gov/AnnualReport/Reports/2024_IC3Report.pdf',
    notes: 'Approximately 33% increase over 2023 reported losses. Individuals aged 60+ accounted for nearly $5B.',
    publishedDate: '2025-04-23',
  },
  {
    statKey: 'ftc-sentinel-2024-reports',
    sourceSlug: 'us-ftc',
    countryCode: 'US',
    countryName: 'United States',
    reportYear: 2024,
    reportTitle: 'FTC Consumer Sentinel Network Data Book 2024',
    metricName: 'Total Consumer Reports (Fraud, Identity Theft & Other)',
    metricValue: 6500000,
    unit: 'reports',
    currency: null,
    categoryBreakdownJson: JSON.stringify([
      { category: 'Fraud Reports (incl. $5.7B investment)', count: 2600000 },
      { category: 'Identity Theft Reports', count: 1100000 },
    ]),
    sourceUrl: 'https://www.ftc.gov/news-events/events/consumer-sentinel-network-data-book-2024',
    notes: '38% of consumer fraud reports included a financial loss; overall median individual loss was $497.',
    publishedDate: '2025-03-10',
  },
  {
    statKey: 'ftc-sentinel-2024-losses-usd',
    sourceSlug: 'us-ftc',
    countryCode: 'US',
    countryName: 'United States',
    reportYear: 2024,
    reportTitle: 'FTC Consumer Sentinel Network Data Book 2024',
    metricName: 'Total Reported Fraud Losses',
    metricValue: 12500000000,
    unit: 'currency',
    currency: 'USD',
    categoryBreakdownJson: JSON.stringify([
      { category: 'Investment Scams', valueUsd: 5700000000 },
      { category: 'Business & Job Opportunities', valueUsd: 750600000 },
      { category: 'Text-Message Originated Scams', valueUsd: 470000000 },
    ]),
    sourceUrl: 'https://www.ftc.gov/news-events/events/consumer-sentinel-network-data-book-2024',
    notes: '25% increase in reported fraud losses compared to 2023.',
    publishedDate: '2025-03-10',
  },
  {
    statKey: 'accc-scamwatch-2024-reports',
    sourceSlug: 'accc-scamwatch',
    countryCode: 'AU',
    countryName: 'Australia',
    reportYear: 2024,
    reportTitle: 'Targeting Scams Report 2024',
    metricName: 'Combined Scam Reports',
    metricValue: 494732,
    unit: 'reports',
    currency: null,
    categoryBreakdownJson: null,
    sourceUrl: 'https://www.scamwatch.gov.au',
    notes: '17.8% decrease from 601,803 reports in 2023. Combines Scamwatch, ReportCyber, AFCX, IDCARE, and ASIC.',
    publishedDate: '2025-03-03',
  },
  {
    statKey: 'accc-scamwatch-2024-losses-aud',
    sourceSlug: 'accc-scamwatch',
    countryCode: 'AU',
    countryName: 'Australia',
    reportYear: 2024,
    reportTitle: 'Targeting Scams Report 2024',
    metricName: 'Combined Reported Scam Losses',
    metricValue: 2030000000,
    unit: 'currency',
    currency: 'AUD',
    categoryBreakdownJson: JSON.stringify([
      { category: 'Investment Scams', valueAud: 945000000 },
      { category: 'Romance Scams', valueAud: 156800000 },
      { category: 'Payment Redirection', valueAud: 152600000 },
      { category: 'Remote Access', valueAud: 106000000 },
      { category: 'Phishing', valueAud: 84500000 },
    ]),
    sourceUrl: 'https://www.scamwatch.gov.au',
    notes: '25.9% decrease from A$2.7 billion in 2023.',
    publishedDate: '2025-03-03',
  },
  {
    statKey: 'spf-2024-cases',
    sourceSlug: 'singapore-police-force',
    countryCode: 'SG',
    countryName: 'Singapore',
    reportYear: 2024,
    reportTitle: 'Annual Scams and Cybercrime Brief 2024',
    metricName: 'Total Scam & Cybercrime Cases',
    metricValue: 55810,
    unit: 'cases',
    currency: null,
    categoryBreakdownJson: JSON.stringify([
      { category: 'Scam Cases', count: 51501 },
      { category: 'E-Commerce Scams', count: 11665 },
      { category: 'Initial Social Media Contact', count: 14991 },
    ]),
    sourceUrl: 'https://www.police.gov.sg',
    notes: '10.8% increase from 50,376 cases in 2023. Scams accounted for 92.3% of total volume.',
    publishedDate: '2025-02-25',
  },
  {
    statKey: 'spf-2024-losses-sgd',
    sourceSlug: 'singapore-police-force',
    countryCode: 'SG',
    countryName: 'Singapore',
    reportYear: 2024,
    reportTitle: 'Annual Scams and Cybercrime Brief 2024',
    metricName: 'Total Reported Scam Losses (Minimum)',
    metricValue: 1100000000,
    unit: 'currency',
    currency: 'SGD',
    categoryBreakdownJson: null,
    sourceUrl: 'https://www.police.gov.sg',
    notes: 'Median loss per case fell to S$1,389; over S$182M recovered by Anti-Scam Command and S$483M averted.',
    publishedDate: '2025-02-25',
  },
];

const SAFETY_GUIDE_SEEDS = [
  {
    slug: 'nepal-digital-wallet-payment-safety',
    title: 'Protecting Digital Wallets & Mobile Banking in Nepal',
    category: 'payment_fraud',
    audience: 'Nepal',
    summary: 'Practical precautions against OTP theft, fake KYC SMS messages, QR substitution, and fraudulent wallet support calls in Nepal.',
    warningSigns: [
      'Urgent SMS or message claiming your bank account or wallet will be blocked unless you click a KYC link.',
      'Caller claiming to be from a bank, wallet provider, or police asking for an OTP, PIN, or password.',
      'QR code sent by a buyer claiming you must scan it to "receive" money.',
    ],
    preventionSteps: [
      'Never share OTPs, transaction PINs, or login passwords with anyone—including callers claiming authority.',
      'Open official banking or wallet apps directly rather than tapping links received in SMS or Messenger.',
      'Enable two-factor authentication (2FA) and transaction alerts on every financial account.',
    ],
    responseSteps: [
      'In Nepal, call the 24/7 Integrated Anti-Cyber Scam Centre hotline at 1247 immediately.',
      'Notify your bank or digital wallet provider to freeze compromised accounts and change passwords.',
      'Preserve screenshots, transaction IDs, phone numbers, and chat logs for a Nepal Police Cyber Bureau complaint (16600141516).',
    ],
    sortOrder: 1,
  },
  {
    slug: 'spotting-job-and-task-scams',
    title: 'Recognizing Online Job & Paid-Task Scams',
    category: 'job_scams',
    audience: 'General Public',
    summary: 'How fake recruiters use social media ads, Telegram groups, and small initial payouts to extract advance deposits.',
    warningSigns: [
      'High pay promised for simple tasks like liking posts, rating products, or minimal hours with no interview.',
      'Requirement to deposit your own money to "unlock" higher commission tiers or withdraw wages.',
      'Communication strictly via unofficial messaging apps instead of verified company email domains.',
    ],
    preventionSteps: [
      'Verify open positions directly on the employer’s official website using independently searched URLs.',
      'Never pay registration fees, equipment deposits, or task top-ups to receive employment.',
      'Avoid sending citizenship cards, passports, or bank details until employment is formally verified.',
    ],
    responseSteps: [
      'Stop sending funds immediately, even if scammers claim a final payment will unlock prior deposits.',
      'Save recruiter usernames, wallet/account details, and payment receipts for law enforcement.',
      'Beware follow-up "recovery agents" claiming they can retrieve lost funds for an extra fee.',
    ],
    sortOrder: 2,
  },
  {
    slug: 'investment-and-crypto-fraud-checks',
    title: 'Evaluating Online Investment & Cryptocurrency Offers',
    category: 'investment_fraud',
    audience: 'General Public',
    summary: 'Red flags behind guaranteed-return trading platforms and long-term social engineering investment schemes.',
    warningSigns: [
      'Guaranteed, risk-free, or unusually rapid daily/weekly returns.',
      'Pressure to invest quickly using cryptocurrency, wire transfers, or unverified third-party accounts.',
      'Unexpected messages from strangers on social media or dating apps steering conversations toward trading.',
    ],
    preventionSteps: [
      'Verify licensing status with your national financial regulator before transferring money.',
      'Search independent complaint advisories for the platform name alongside terms like "withdrawal fee" or "scam".',
      'Discuss large financial transfers with a trusted family member or licensed financial advisor first.',
    ],
    responseSteps: [
      'Document transaction hashes, bank account numbers, app URLs, and chat transcripts.',
      'Report immediately to your national cybercrime or financial authority (1247 in Nepal, ic3.gov / reportfraud.ftc.gov in the US, reportfraud.police.uk in the UK).',
    ],
    sortOrder: 3,
  },
  {
    slug: 'safe-online-shopping-and-rentals',
    title: 'Safer Online Shopping & Property Rentals',
    category: 'shopping_fraud',
    audience: 'General Public',
    summary: 'Preventing non-delivery scams, counterfeit listings, and fake low-cost rental deposit requests.',
    warningSigns: [
      'Prices dramatically below market value paired with claims of urgent sale or high demand.',
      'Sellers refusing cash-on-delivery, in-person inspection, or escrow-protected payment methods.',
      'Requests for ID document photos simply to reserve a room or confirm an order.',
    ],
    preventionSteps: [
      'Inspect rooms, flats, or vehicles in person—or have a trusted local contact verify them—before paying deposits.',
      'Use payment methods with buyer dispute protection rather than direct irreversible transfers to strangers.',
      'Check account creation age and independent reviews outside the seller’s own comment section.',
    ],
    responseSteps: [
      'Contact your bank or payment provider promptly with proof of non-delivery.',
      'Report fraudulent listings to the platform and preserve screenshots before the account disappears.',
    ],
    sortOrder: 4,
  },
  {
    slug: 'account-takeover-and-impersonation',
    title: 'Defending Against Impersonation & Hijacked Accounts',
    category: 'impersonation',
    audience: 'Families & Seniors',
    summary: 'How to verify urgent financial pleas from friends, family, banks, or government officials.',
    warningSigns: [
      'A friend or relative messages asking for urgent money transfers due to a sudden emergency.',
      'Caller claims to be police, immigration, or tax authorities threatening immediate arrest unless paid.',
      'Unexpected verification code arrives on your phone followed by a message asking you to forward it.',
    ],
    preventionSteps: [
      'Call the person directly using a previously saved phone number before sending any money.',
      'Use unique passwords managed in a password manager and enable app-based multi-factor authentication.',
      'Agree on a simple family verification question for urgent financial or travel requests.',
    ],
    responseSteps: [
      'If an account is hijacked, revoke active sessions, reset passwords from a clean device, and warn contacts.',
      'File a compromised-account report with the platform and relevant cybercrime portal.',
    ],
    sortOrder: 5,
  },
  {
    slug: 'tech-support-and-remote-access-scams',
    title: 'Stopping Fake Tech-Support & Remote-Access Scams',
    category: 'tech_support_scams',
    audience: 'Families & Seniors',
    summary: 'What to do when pop-up warnings or callers claim your computer is infected and request remote control.',
    warningSigns: [
      'Loud browser pop-up locking the screen and displaying a phone number to call for virus removal.',
      'Unsolicited call from "Microsoft," "Apple," or bank IT claiming suspicious activity requires installing remote software.',
      'Request to buy gift cards or log into online banking while someone controls your screen.',
    ],
    preventionSteps: [
      'Close suspicious browser tabs via Task Manager / Force Quit rather than clicking buttons inside the alert.',
      'Never install remote-access software (like AnyDesk or TeamViewer) at the request of an unsolicited caller.',
      'Keep operating systems and browsers updated automatically.',
    ],
    responseSteps: [
      'Disconnect the device from Wi-Fi/internet immediately if remote access was granted.',
      'Change banking and email passwords from a separate trusted device and alert your bank.',
    ],
    sortOrder: 6,
  },
];

async function seed() {
  console.log('Seeding SPPyntex CyberWatch legitimately sourced reference records...');

  const sourceIdBySlug = new Map<string, number>();

  for (const s of SOURCE_SEEDS) {
    const [row] = await db
      .insert(sources)
      .values({
        ...s,
        lastCheckedAt: CHECKED_AT,
        lastSuccessfulCheckAt: CHECKED_AT,
      })
      .onConflictDoUpdate({
        target: sources.slug,
        set: {
          name: s.name,
          officialUrl: s.officialUrl,
          feedUrl: s.feedUrl,
          dataFormat: s.dataFormat,
          collectionMethod: s.collectionMethod,
          reuseTerms: s.reuseTerms,
          attributionRequired: s.attributionRequired,
          collectionStatus: s.collectionStatus,
          estimatedAvailableRecords: s.estimatedAvailableRecords,
          coverageNotes: s.coverageNotes,
          updatedAt: new Date(),
        },
      })
      .returning({ id: sources.id, slug: sources.slug });
    sourceIdBySlug.set(row.slug, row.id);
  }

  let insertedCases = 0;
  for (const c of CASE_SEEDS) {
    const sourceId = sourceIdBySlug.get(c.sourceSlug);
    if (!sourceId) continue;

    const dedupeHash = computeDedupeHash({
      sourceSlug: c.sourceSlug,
      title: c.title,
      publicationDate: c.publicationDate,
      sourceUrl: c.sourceUrl,
    });
    const year = Number(c.publicationDate.slice(0, 4));

    const existing = await db
      .select({ id: cases.id })
      .from(cases)
      .where(eq(cases.dedupeHash, dedupeHash))
      .limit(1);

    if (existing.length > 0) continue;

    await db.insert(cases).values({
      recordId: c.recordId,
      title: c.title,
      countryCode: c.countryCode,
      countryName: c.countryName,
      region: c.region,
      provinceDistrict: c.provinceDistrict ?? null,
      incidentDate: c.incidentDate ?? null,
      publicationDate: c.publicationDate,
      year,
      category: c.category,
      recordType: c.recordType,
      claimStatus: c.claimStatus,
      reviewStatus: 'approved',
      summary: c.summary,
      sourceReports: c.sourceReports,
      remainsUnknown: c.remainsUnknown,
      sourceId,
      sourceUrl: c.sourceUrl,
      sourcePublishedAt: c.publicationDate,
      lastCheckedAt: CHECKED_AT,
      isNepalFeatured: Boolean(c.isNepalFeatured),
      isPublished: true,
      isSyntheticTest: false,
      dedupeHash,
      reviewedByUid: 'system-seed',
      reviewedAt: CHECKED_AT,
    });
    insertedCases += 1;
  }

  for (const st of AGGREGATE_STATS_SEEDS) {
    const sourceId = sourceIdBySlug.get(st.sourceSlug);
    if (!sourceId) continue;
    await db
      .insert(aggregateStatistics)
      .values({
        statKey: st.statKey,
        sourceId,
        countryCode: st.countryCode,
        countryName: st.countryName,
        reportYear: st.reportYear,
        reportTitle: st.reportTitle,
        metricName: st.metricName,
        metricValue: st.metricValue,
        unit: st.unit,
        currency: st.currency,
        categoryBreakdownJson: st.categoryBreakdownJson,
        sourceUrl: st.sourceUrl,
        notes: st.notes,
        isSyntheticTest: false,
        publishedDate: st.publishedDate,
      })
      .onConflictDoNothing({ target: aggregateStatistics.statKey });
  }

  for (const g of SAFETY_GUIDE_SEEDS) {
    await db
      .insert(safetyGuides)
      .values({
        slug: g.slug,
        title: g.title,
        category: g.category,
        audience: g.audience,
        summary: g.summary,
        warningSignsJson: JSON.stringify(g.warningSigns),
        preventionStepsJson: JSON.stringify(g.preventionSteps),
        responseStepsJson: JSON.stringify(g.responseSteps),
        sortOrder: g.sortOrder,
      })
      .onConflictDoNothing({ target: safetyGuides.slug });
  }

  if (insertedCases > 0) {
    await db.insert(auditLogs).values({
      actorUid: 'system-seed',
      actorEmail: 'seed@sppyntex-cyberwatch',
      action: 'initial_seed',
      entityType: 'system',
      entityId: 'public-archive',
      summary: `Seeded ${SOURCE_SEEDS.length} official source entries, ${insertedCases} verified public advisories, ${AGGREGATE_STATS_SEEDS.length} official aggregate statistics, and ${SAFETY_GUIDE_SEEDS.length} safety guides.`,
    });
  }

  console.log(`Seed complete: ${SOURCE_SEEDS.length} sources, ${insertedCases} new published advisories, ${AGGREGATE_STATS_SEEDS.length} aggregate metrics.`);
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
