import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface MovementDayPoint {
  date: string;
  inQty: number;
  outQty: number;
}

export function MovementsBarChart({ data }: { data: MovementDayPoint[] }) {
  if (data.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center text-sm text-[var(--text-tertiary)]">
        No daily movement data available.
      </div>
    );
  }

  return (
    <div className="h-56 w-full" aria-label="Daily inbound and outbound stock quantities">
      <ResponsiveContainer width="100%" height={220} minWidth={0}>
        <BarChart data={data} barGap={6}>
          <XAxis
            dataKey="date"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 12, fill: 'var(--text-tertiary)' }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            width={36}
            tick={{ fontSize: 12, fill: 'var(--text-tertiary)' }}
          />
          <Tooltip
            cursor={{ fill: 'var(--bg-muted)', opacity: 0.45 }}
            contentStyle={{
              backgroundColor: 'var(--bg-card-raised)',
              borderRadius: '16px',
              border: '1px solid var(--border-hairline)',
              boxShadow: 'var(--shadow-float)',
              fontSize: '12px',
            }}
          />
          <Bar
            dataKey="inQty"
            name="Inbound"
            fill="var(--healthy)"
            radius={[8, 8, 4, 4]}
          />
          <Bar
            dataKey="outQty"
            name="Outbound"
            fill="var(--brand-500)"
            radius={[8, 8, 4, 4]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
