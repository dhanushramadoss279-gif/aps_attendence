import dayjs from 'dayjs';
import { STATUS } from '../utils/format';

/** Month grid showing each day's status, hours and overtime */
export default function AttendanceCalendar({ month, records = [], today, onDayClick }) {
  const first = dayjs(`${month}-01`);
  const days = first.daysInMonth();
  const lead = (first.day() + 6) % 7; // Monday first
  const byDate = Object.fromEntries(records.map((r) => [r.dateKey, r]));
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => first.date(i + 1).format('YYYY-MM-DD'))];

  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-ink-mute">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1.5">
        {cells.map((d, i) => {
          if (!d) return <div key={`x${i}`} />;
          const r = byDate[d];
          const s = r && STATUS[r.status];
          const isToday = d === today;
          const future = today && d > today;
          return (
            <button
              type="button"
              key={d}
              disabled={!r || !onDayClick}
              onClick={() => r && onDayClick?.(r)}
              className={`relative flex min-h-[58px] flex-col items-start rounded-xl border p-1.5 text-left transition sm:min-h-[76px] sm:p-2 ${
                s ? `${s.cls} ring-0 border-transparent` : future ? 'border-dashed border-line bg-white/50 text-ink-mute' : 'border-line bg-white'
              } ${isToday ? 'outline outline-2 outline-brand' : ''} ${r && onDayClick ? 'hover:shadow-card' : ''}`}
            >
              <span className="text-xs font-semibold">{Number(d.slice(8))}</span>
              {s && (
                <>
                  <span className="mt-auto text-[10px] font-semibold sm:hidden">{s.short}</span>
                  <span className="mt-auto hidden text-[11px] font-semibold sm:block">{s.label}</span>
                  {(r.status === 'present' || r.status === 'half_day') && (
                    <span className="hidden text-[10px] opacity-80 sm:block">
                      {r.regularHours}h{r.overtimeHours ? ` + ${r.overtimeHours} OT` : ''}
                    </span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-ink-soft">
        {Object.entries(STATUS).map(([k, s]) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${s.dot}`} /> {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}
