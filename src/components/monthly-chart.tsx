"use client";

import {
  ResponsiveContainer,
  BarChart as ReBarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  Cell,
  ReferenceLine,
} from "recharts";
import { formatCents, monthLabel } from "@/lib/utils";

interface MonthlyPoint {
  month: string;
  planCents: number;
  actualCents: number;
  varianceCents: number;
}

export default function MonthlyChart({ data }: { data: MonthlyPoint[] }) {
  const chartData = data.map((d) => ({
    month: monthLabel(d.month).replace(" ", "\n"),
    plan: Math.round(d.planCents / 100),
    actual: Math.round(d.actualCents / 100),
    variance: Math.round(d.varianceCents / 100),
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ReBarChart data={chartData} barGap={2}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(157,116,72,0.15)" vertical={false} />
          <XAxis
            dataKey="month"
            tick={{ fill: "#7d5c3a", fontSize: 11, fontWeight: 700 }}
            axisLine={{ stroke: "rgba(157,116,72,0.3)" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "#9c7448", fontSize: 11, fontWeight: 600 }}
            axisLine={false}
            tickLine={false}
            width={50}
          />
          <Tooltip
            cursor={{ fill: "rgba(224,143,110,0.08)" }}
            formatter={(value, name) => {
              const label =
                name === "plan" ? "Plan" : name === "actual" ? "Actual" : "Variance";
              return [`${formatCents(Number(value ?? 0) * 100)}`, label];
            }}
            contentStyle={{
              background: "#fbf7ef",
              border: "1px solid rgba(201,172,132,0.4)",
              borderRadius: 14,
              boxShadow: "0 6px 18px rgba(93,72,48,0.16)",
              fontWeight: 700,
              fontSize: 12,
            }}
          />
          <Legend
            wrapperStyle={{ fontSize: 12, fontWeight: 700, color: "#6b5d4e" }}
            iconType="circle"
          />
          <ReferenceLine y={0} stroke="rgba(93,72,48,0.4)" />
          <Bar dataKey="plan" fill="#c9ac84" radius={[6, 6, 0, 0]} maxBarSize={28} />
          <Bar dataKey="actual" fill="#cf7350" radius={[6, 6, 0, 0]} maxBarSize={28} />
          <Bar dataKey="variance" radius={[5, 5, 0, 0]} maxBarSize={28}>
            {chartData.map((entry, i) => (
              <Cell key={i} fill={entry.variance <= 0 ? "#7fa468" : "#d47b66"} />
            ))}
          </Bar>
        </ReBarChart>
      </ResponsiveContainer>
    </div>
  );
}
