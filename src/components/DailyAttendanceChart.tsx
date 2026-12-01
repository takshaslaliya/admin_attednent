import React from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

export interface DailyAttendancePoint {
  date: string; // YYYY-MM-DD
  present: number;
  absent: number;
  late: number;
  leave?: number; // missing = 0
}

export type DailySeriesKey = 'present' | 'late' | 'leave' | 'absent';

/**
 * The order matters: red (absent) and orange (late) are hard to tell apart side by side, so
 * leave sits between them. Colours match the rest of the reports page.
 */
export const DAILY_SERIES: Array<{ key: DailySeriesKey; label: string; pill: string; color: string }> = [
  { key: 'present', label: 'Present', pill: 'Present', color: '#2A9D8F' },
  { key: 'late', label: 'Late Arrivals', pill: 'Late', color: '#E09F3E' },
  { key: 'leave', label: 'On Leave', pill: 'Leave', color: '#7B73D1' },
  { key: 'absent', label: 'Absent', pill: 'Absent', color: '#E76F51' }
];

const CHART_HEIGHT = 280;
const MIN_DAY_WIDTH = 26; // below this the bars are too thin to read: the chart scrolls instead

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-11-21" -> "21 Nov". Reads the text itself, so no time zone can move the day. */
function shortDate(date: string, withYear = false): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date));
  if (!m) return String(date);
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}${withYear ? ` ${m[1]}` : ''}`;
}

function DayTooltip({ active, payload, series }: any) {
  const point: DailyAttendancePoint | undefined = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div style={{ background: '#fff', borderRadius: 10, border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.08)', padding: '10px 12px', fontSize: 13 }}>
      <div style={{ color: '#64748b', marginBottom: 6 }}>{shortDate(point.date, true)}</div>
      {series.map((s: (typeof DAILY_SERIES)[number]) => (
        <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 8, lineHeight: 1.7 }}>
          <span style={{ width: 12, height: 3, borderRadius: 2, background: s.color }} />
          <strong style={{ color: '#0f172a', minWidth: 28 }}>{point[s.key] ?? 0}</strong>
          <span style={{ color: '#64748b' }}>{s.label}</span>
        </div>
      ))}
    </div>
  );
}

interface Props {
  data: DailyAttendancePoint[];
  visible: Record<DailySeriesKey, boolean>;
}

/**
 * One group of bars per day, side by side. Never stacked: late students are also counted in
 * Present (and one student late in two sessions counts twice), so a stack would be wrong.
 */
export const DailyAttendanceChart: React.FC<Props> = ({ data, visible }) => {
  const series = DAILY_SERIES.filter(s => visible[s.key]);

  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ overflowX: 'auto' }} role="img" aria-label="Bar chart of students present, late, on leave and absent each day. The numbers are in the table below.">
        <div style={{ height: CHART_HEIGHT, minWidth: data.length * MIN_DAY_WIDTH + 50 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barGap={1} barCategoryGap="18%" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="date" tickFormatter={(d: string) => shortDate(d)} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} minTickGap={14} />
              <YAxis width={40} allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip cursor={{ fill: '#f1f5f9' }} content={<DayTooltip series={series} />} />
              {series.map(s => (
                <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} maxBarSize={20} radius={[3, 3, 0, 0]} isAnimationActive={false} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '6px 18px', marginTop: 8, fontSize: 13, color: '#475569' }}>
        {series.length === 0 && <span>Choose at least one item above to show its bars.</span>}
        {series.map(s => (
          <span key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>

      <details style={{ marginTop: 8, fontSize: 13, color: '#475569' }}>
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Show numbers</summary>
        <div style={{ maxHeight: 240, overflow: 'auto', marginTop: 8 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontVariantNumeric: 'tabular-nums' }}>
            <thead>
              <tr>
                <th scope="col" style={{ textAlign: 'left', padding: '4px 8px' }}>Date</th>
                {DAILY_SERIES.map(s => (
                  <th key={s.key} scope="col" style={{ textAlign: 'right', padding: '4px 8px' }}>{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map(d => (
                <tr key={d.date} style={{ borderTop: '1px solid #e2e8f0' }}>
                  <th scope="row" style={{ textAlign: 'left', padding: '4px 8px', fontWeight: 500 }}>{shortDate(d.date, true)}</th>
                  {DAILY_SERIES.map(s => (
                    <td key={s.key} style={{ textAlign: 'right', padding: '4px 8px' }}>{d[s.key] ?? 0}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
};

export default DailyAttendanceChart;
