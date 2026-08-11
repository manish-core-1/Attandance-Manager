import { useLiveQuery, type AttendanceRecord, type Subject } from '../lib/db'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, ReferenceLine } from 'recharts'

export default function Statistics() {
  const subjects = useLiveQuery<Subject>('subjects')
  const attendance = useLiveQuery<AttendanceRecord>('attendance')

  if (!subjects || !attendance) return null

  const subjectData = subjects.map(s => {
    const records = attendance.filter(a => a.subjectId === s.id && a.status !== 'cancelled')
    const present = records.filter(a => a.status === 'present').length
    const total = records.length
    const percentage = total === 0 ? 0 : (present / total) * 100
    return {
      name: s.name,
      percentage: Number(percentage.toFixed(1)),
      target: s.targetPercentage,
      isDanger: percentage < s.targetPercentage && total > 0
    }
  })

  // Use dynamic colors based on theme if possible, but hex works well enough for recharts if we use CSS vars
  // Recharts handles CSS vars poorly inside elements sometimes, so we'll use literal colors or context
  const getFillColor = (isDanger: boolean) => isDanger ? '#ef4444' : '#8b5cf6'

  // Calculate average target from subjects for the reference line
  const averageTarget = subjects && subjects.length > 0
    ? Math.round(subjects.reduce((sum, s) => sum + s.targetPercentage, 0) / subjects.length)
    : 75;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Statistics</h1>
        <p className="text-muted-foreground mt-1">Visualize your attendance trends.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Subject-wise Attendance</CardTitle>
        </CardHeader>
        <CardContent>
          {subjectData.length === 0 ? (
            <div className="h-[300px] flex items-center justify-center text-muted-foreground">No data available</div>
          ) : (
            <div className="h-[400px] w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectData} margin={{ top: 20, right: 30, left: -20, bottom: 60 }}>
                  <XAxis 
                    dataKey="name" 
                    angle={-45} 
                    textAnchor="end" 
                    tick={{ fill: '#888888', fontSize: 12 }} 
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis 
                    tick={{ fill: '#888888', fontSize: 12 }} 
                    axisLine={false}
                    tickLine={false}
                    domain={[0, 100]}
                  />
                  <Tooltip 
                    cursor={{ fill: 'transparent' }}
                    contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', borderColor: 'transparent', borderRadius: '8px', color: 'white' }}
                    itemStyle={{ color: 'white' }}
                    formatter={(value: any) => [`${value}%`, 'Attendance']}
                  />
                  <ReferenceLine y={averageTarget} stroke="#888888" strokeDasharray="3 3" label={{ position: 'top', value: `${averageTarget}%`, fill: '#888888', fontSize: 12 }} />
                  <Bar dataKey="percentage" radius={[4, 4, 0, 0]} maxBarSize={50}>
                    {subjectData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={getFillColor(entry.isDanger)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
