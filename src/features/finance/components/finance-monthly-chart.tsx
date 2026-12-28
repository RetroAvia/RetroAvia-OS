"use client"

import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { ChartTooltip } from "@/components/shared/chart-tooltip"

export interface FinanceMonthlyPoint {
  label: string
  entrate: number
  uscite: number
  netto: number
}

export function FinanceMonthlyChart({ data }: { data: FinanceMonthlyPoint[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data}>
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" />
          <XAxis dataKey="label" stroke="var(--chart-axis)" fontSize={12} />
          <YAxis stroke="var(--chart-axis)" fontSize={12} />
          <Tooltip content={<ChartTooltip currency />} />
          <Bar dataKey="entrate" name="Entrate" fill="#f2bc52" radius={[6, 6, 0, 0]} />
          <Bar dataKey="uscite" name="Spese" fill="#d92d34" radius={[6, 6, 0, 0]} />
          <Line type="monotone" dataKey="netto" name="Guadagno netto" stroke="#22d3ee" strokeWidth={2.5} dot={{ r: 3 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
