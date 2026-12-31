import { ExternalLink } from 'lucide-react';
import { OFFICIAL_LINKS } from '../shared/constants.ts';
import { SafeImage } from '../components/SafeImage.tsx';

export function AboutPage({ navigate }: { navigate: (to: string) => void }) {
  return (
    <div className="space-y-8 max-w-5xl">
      <section className="pb-6 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center gap-5">
        <SafeImage
          src="/assets/sppyntex-logo.png"
          alt="SPPyntex official logo"
          fallbackLabel="SPPyntex"
          className="h-24 w-auto object-contain shrink-0"
          fallbackClassName="h-24 w-24 rounded-lg shrink-0"
        />
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-cyan-300">About the Platform</div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-50">
            SPPyntex CyberWatch
          </h1>
          <p className="text-sm text-slate-400">
            Global Cyber Fraud Intelligence &amp; Awareness Platform · Discover. Understand. Prevent.
          </p>
          <p className="text-xs text-slate-300 font-medium pt-1">
            Built by SPPyntex · Developed by Safal Panta
          </p>
        </div>
      </section>

      {/* Founder Profile with Studio-Background-Edited Portrait */}
      <section className="rounded-lg border border-slate-800/80 bg-[#0d1526] overflow-hidden grid grid-cols-1 md:grid-cols-5 items-stretch">
        <div className="md:col-span-2 bg-[#0b1120] relative min-h-[320px]">
          <SafeImage
            src="/src/assets/images/safal_founder_studio_1798704504424.jpg"
            alt="Safal Panta, Founder of SPPyntex and Cybersecurity Student"
            fallbackLabel="Safal Panta"
            className="w-full h-full object-cover object-top"
            fallbackClassName="w-full h-full min-h-[320px]"
          />
        </div>

        <div className="md:col-span-3 p-6 sm:p-8 flex flex-col justify-center space-y-4">
          <div>
            <div className="text-xs text-cyan-300 font-medium">Founder &amp; Developer</div>
            <h2 className="font-display text-2xl font-semibold text-slate-50 mt-1">
              {OFFICIAL_LINKS.founderName}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">{OFFICIAL_LINKS.founderRole}</p>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            SPPyntex CyberWatch is an independent cybersecurity awareness and research initiative
            created to help citizens, researchers, and students discover verified public fraud
            advisories, understand recurring scam patterns, and find official reporting channels—
            with a dedicated focus on Nepal alongside international authorities.
          </p>

          <p className="text-xs text-slate-400 leading-relaxed">
            Independence Statement: SPPyntex CyberWatch is not a government agency, law enforcement
            service, or official partner of any cited source unless such a relationship is
            explicitly verified. All records link directly to their original public publications and
            never publish private victim information.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <a
              href={OFFICIAL_LINKS.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-cyan-400 text-[#080d18] hover:bg-cyan-300 transition-colors"
            >
              LinkedIn Profile
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={OFFICIAL_LINKS.github}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200 transition-colors"
            >
              GitHub Profile
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>

      {/* Official SPPyntex Links */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-slate-100">
          Official SPPyntex Websites &amp; Properties
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {OFFICIAL_LINKS.sppyntexLinks.map((link) => (
            <a
              key={link.url}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-slate-800/80 bg-[#0d1526] hover:border-cyan-500/40 p-4 flex items-center justify-between gap-3 transition-colors group"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-100 group-hover:text-cyan-200 truncate">
                  {link.label}
                </div>
                <div className="text-xs font-mono text-slate-500 mt-0.5 truncate">{link.url}</div>
              </div>
              <ExternalLink className="h-4 w-4 text-slate-500 group-hover:text-cyan-300 shrink-0" />
            </a>
          ))}
        </div>
      </section>

      {/* Explore Actions */}
      <section className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/sources')}
          className="px-4 py-2 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200"
        >
          Read Sources &amp; Methodology
        </button>
        <button
          type="button"
          onClick={() => navigate('/guides')}
          className="px-4 py-2 text-xs font-medium rounded-md border border-slate-700 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200"
        >
          Browse Safety Guides
        </button>
      </section>
    </div>
  );
}
