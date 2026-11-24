import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Legend,
} from 'recharts'

type MonthlyCounts = {
  month: string
  Buyers: number
  Offers: number
  Groups: number
}

export type ChartProps = {
  months: MonthlyCounts[]
  buyersOnly?: boolean
}

export default function MonthlyChart({ months, buyersOnly }: ChartProps) {
  if (buyersOnly)
    return (
      <ResponsiveContainer width="100%" height={205} minWidth={0}>
        <BarChart
          data={months}
          margin={{ top: 10, left: -20, right: 8, bottom: 0 }}
        >
          <CartesianGrid stroke="#e3ebec" vertical={false} />
          <XAxis
            dataKey="month"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11 }}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11 }}
            axisLine={false}
          />
          <Tooltip />
          <Bar
            dataKey="Buyers"
            fill="#375e74"
            radius={[5, 5, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    )

  return (
    <ResponsiveContainer width="100%" height={220} minWidth={0}>
      <AreaChart
        data={months}
        margin={{ top: 8, left: -20, right: 8, bottom: 0 }}
      >
        <CartesianGrid
          stroke="#e3ebec"
          strokeDasharray="3 4"
          vertical={false}
        />
        <XAxis
          dataKey="month"
          axisLine={false}
          tickLine={false}
          tick={{ fontSize: 11 }}
        />
        <YAxis
          allowDecimals={false}
          axisLine={false}
          tickLine={false}
          tick={{ fontSize: 11 }}
        />
        <Tooltip />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Area
          type="monotone"
          dataKey="Offers"
          stroke="#2864dc"
          fill="#dce9ff"
          strokeWidth={2}
          isAnimationActive={false}
        />
        <Area
          type="monotone"
          dataKey="Groups"
          stroke="#138778"
          fill="#d5f0e8"
          strokeWidth={2}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
