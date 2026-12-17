/**
 * APS Fabrication logo, used across the app.
 * - default: on light backgrounds (login, setup, password pages)
 * - light:   on the navy sidebar; the logo sits on a white card so its navy text stays readable
 * - compact: small, logo only (mobile header)
 */
export default function Logo({ light = false, compact = false }) {
  const img = (cls) => <img src="/aps-logo.png" alt="APS Fabrication" className={`w-auto shrink-0 object-contain ${cls}`} />;

  if (compact) return img('h-10');

  return (
    <div className="flex items-center gap-3">
      {light ? <span className="rounded-2xl bg-white px-2.5 py-1.5 shadow-card">{img('h-12')}</span> : img('h-20')}
      <div className={`leading-tight border-l pl-3 ${light ? 'border-white/20' : 'border-line'}`}>
        <p className={`text-[14px] font-extrabold tracking-tight ${light ? 'text-white' : 'text-navy-900'}`}>SiteAttend</p>
        <p className={`text-[10px] font-medium ${light ? 'text-brand-300' : 'text-brand'}`}>Attendance for every site</p>
      </div>
    </div>
  );
}
