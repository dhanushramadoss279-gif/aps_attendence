import { ShieldCheck, CalendarCheck2, Clock4 } from 'lucide-react';
import Logo from './Logo';

/** Split-screen auth layout echoing the reference hero: light gradient + navy panel */
export default function AuthShell({ eyebrow, title, highlight, subtitle, children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative flex flex-col bg-hero px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <span className="eyebrow">{eyebrow}</span>
          <h1 className="mt-2 text-[30px] leading-tight sm:text-4xl">
            {title}
            <br />
            <span className="text-gradient">{highlight}</span>
          </h1>
          {subtitle && <p className="mt-3 text-sm text-ink-soft">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
        <p className="text-center text-xs text-ink-mute">© {new Date().getFullYear()} SiteAttend · Secure attendance for construction sites</p>
      </div>
      <div className="relative hidden overflow-hidden bg-navy-900 lg:block">
        <div className="absolute inset-0 bg-blueprint bg-[size:36px_36px]" />
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand/30 blur-3xl" />
        <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-brand-400/20 blur-3xl" />
        <div className="relative flex h-full flex-col justify-end p-12 text-white">
          <div className="mb-10 grid max-w-md grid-cols-3 gap-3">
            {[
              ['Daily marking', 'Bulk sheet per site', 'bg-emerald-400'],
              ['Overtime', 'Kept separate', 'bg-brand-400'],
              ['History', 'Every month kept', 'bg-amber-400'],
            ].map(([k, v, c]) => (
              <div key={k} className="rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur">
                <span className={`block h-1.5 w-8 rounded-full ${c}`} />
                <p className="mt-3 text-sm font-semibold">{k}</p>
                <p className="text-xs text-blue-100/80">{v}</p>
              </div>
            ))}
          </div>
          <h2 className="max-w-md text-3xl font-bold leading-tight text-white">Every worker, every site, every hour — recorded with precision.</h2>
          <div className="mt-8 flex flex-wrap gap-6 text-sm text-blue-100/90">
            <span className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-brand-300" /> Role-based access</span>
            <span className="flex items-center gap-2"><CalendarCheck2 className="h-5 w-5 text-brand-300" /> Monthly history</span>
            <span className="flex items-center gap-2"><Clock4 className="h-5 w-5 text-brand-300" /> Overtime tracking</span>
          </div>
        </div>
      </div>
    </div>
  );
}
