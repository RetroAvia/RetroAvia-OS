"use client"

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { ChartTooltip } from "@/components/shared/chart-tooltip"

export interface SitePulseDailyPoint {
  day: string
  pageviews: number
  sessions: number
}

export function SitePulseTrafficChart({ data }: { data: SitePulseDailyPoint[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" />
          <XAxis dataKey="day" stroke="var(--chart-axis)" fontSize={11} />
          <YAxis stroke="var(--chart-axis)" fontSize={11} />
          <Tooltip content={<ChartTooltip />} />
          <Area type="monotone" dataKey="pageviews" name="Pagine viste" stroke="#f2bc52" fill="#f2bc52" fillOpacity={0.18} />
          <Area type="monotone" dataKey="sessions" name="Sessioni" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.12} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
