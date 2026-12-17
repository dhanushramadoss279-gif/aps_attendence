import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, PieChart, Pie, Cell, AreaChart, Area,
} from 'recharts';
import { STATUS } from '../utils/format';

const axis = { fontSize: 11, fill: '#7A8AA3' };
const tip = { contentStyle: { borderRadius: 12, border: '1px solid #E1EAF4', fontSize: 12, boxShadow: '0 8px 24px -12px rgba(11,42,91,.25)' } };

export function DailyTrendChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#EDF2F8" />
        <XAxis dataKey="day" tick={axis} tickLine={false} axisLine={false} />
        <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip {...tip} labelFormatter={(d) => `Day ${d}`} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="present" name="Present" stackId="a" fill="#0B2A5B" radius={[0, 0, 0, 0]} />
        <Bar dataKey="absent" name="Absent" stackId="a" fill="#EF4444" />
        <Bar dataKey="leave" name="Leave" stackId="a" fill="#7CC0F8" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function HoursTrendChart({ data, xKey = 'day' }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="gReg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1E88E5" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#1E88E5" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="gOt" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0B2A5B" stopOpacity={0.3} />
            <stop offset="100%" stopColor="#0B2A5B" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="#EDF2F8" />
        <XAxis dataKey={xKey} tick={axis} tickLine={false} axisLine={false} />
        <YAxis tick={axis} tickLine={false} axisLine={false} />
        <Tooltip {...tip} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Area type="monotone" dataKey="regularHours" name="Regular hrs" stroke="#1E88E5" strokeWidth={2} fill="url(#gReg)" />
        <Area type="monotone" dataKey="overtimeHours" name="Overtime hrs" stroke="#0B2A5B" strokeWidth={2} fill="url(#gOt)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function StatusPie({ data }) {
  const rows = (data || []).filter((d) => d.value > 0);
  if (!rows.length) return <p className="py-16 text-center text-sm text-ink-mute">No attendance recorded this month</p>;
  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie data={rows} dataKey="value" nameKey="label" innerRadius={62} outerRadius={95} paddingAngle={2} stroke="none">
          {rows.map((d) => (
            <Cell key={d.status} fill={STATUS[d.status]?.color} />
          ))}
        </Pie>
        <Tooltip {...tip} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function MonthlyBars({ data }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#EDF2F8" />
        <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} />
        <YAxis tick={axis} tickLine={false} axisLine={false} />
        <Tooltip {...tip} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="regularHours" name="Regular hrs" fill="#1E88E5" radius={[6, 6, 0, 0]} />
        <Bar dataKey="overtimeHours" name="Overtime hrs" fill="#0B2A5B" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
