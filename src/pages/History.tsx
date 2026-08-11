import { useLiveQuery, type AttendanceRecord, type Subject } from '../lib/db'
import { db } from '../lib/db'
import { Card } from '../components/ui/card'
import { Trash2, Check, X, MinusCircle } from 'lucide-react'

export default function History() {
  const subjects = useLiveQuery<Subject>('subjects')
  const attendance = useLiveQuery<AttendanceRecord>('attendance')

  if (!subjects || !attendance) return null

  // Sort by newest first
  const sorted = [...attendance].sort((a, b) => b.timestamp - a.timestamp)

  const handleDelete = async (id: string) => {
    if (confirm('Delete this record?')) {
      await db.attendance.delete(id)
    }
  }

  const getStatusIcon = (status: string) => {
    if (status === 'present') return <Check className="w-5 h-5 text-green-500" />
    if (status === 'absent') return <X className="w-5 h-5 text-red-500" />
    return <MinusCircle className="w-5 h-5 text-muted-foreground" />
  }

  return (
    <div className="space-y-8 pb-10">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">History</h1>
        <p className="text-muted-foreground mt-1">Your recent attendance records.</p>
      </div>

      <div className="space-y-4">
        {sorted.length === 0 ? (
          <div className="text-center py-20 text-muted-foreground glass rounded-2xl border-dashed">No records found.</div>
        ) : (
          sorted.map(record => {
            const subject = subjects.find(s => s.id === record.subjectId)
            return (
              <Card key={record.id} className="p-4 flex items-center justify-between group">
                <div className="flex items-center gap-4">
                  <div className={`p-2 rounded-full border shadow-sm ${
                    record.status === 'present' ? 'bg-green-500/10 border-green-500/20' : 
                    record.status === 'absent' ? 'bg-red-500/10 border-red-500/20' : 'bg-muted'
                  }`}>
                    {getStatusIcon(record.status)}
                  </div>
                  <div>
                    <h3 className="font-bold">{subject?.name || 'Unknown Subject'}</h3>
                    <p className="text-xs text-muted-foreground font-medium">{new Date(record.timestamp).toLocaleString()}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span className={`font-semibold capitalize tracking-wide text-sm ${
                    record.status === 'present' ? 'text-green-500' : 
                    record.status === 'absent' ? 'text-red-500' : 'text-muted-foreground'
                  }`}>
                    {record.status}
                  </span>
                  <button onClick={() => handleDelete(record.id!)} className="p-2 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-destructive/10 text-muted-foreground hover:text-destructive rounded-full transition-all">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </Card>
            )
          })
        )}
      </div>
    </div>
  )
}
