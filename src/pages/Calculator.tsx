import { useState } from 'react'
import { useLiveQuery, type AttendanceRecord, type Subject } from '../lib/db'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card'
import { Calculator as CalcIcon, AlertCircle, CheckCircle2 } from 'lucide-react'

export default function Calculator() {
  const subjects = useLiveQuery<Subject>('subjects')
  const attendance = useLiveQuery<AttendanceRecord>('attendance')
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('')

  if (!subjects || !attendance) return null

  const subject = subjects.find(s => s.id === selectedSubjectId)
  const records = attendance.filter(a => a.subjectId === selectedSubjectId && a.status !== 'cancelled')
  
  const present = records.filter(a => a.status === 'present').length
  const total = records.length
  const currentPercentage = total === 0 ? 0 : (present / total) * 100
  
  let requiredClasses = 0
  let bunkableClasses = 0
  
  if (subject) {
    const target = subject.targetPercentage / 100
    if (currentPercentage >= subject.targetPercentage) {
      bunkableClasses = Math.floor(present / target - total)
      if (bunkableClasses < 0) bunkableClasses = 0
    } else {
      requiredClasses = Math.ceil((target * total - present) / (1 - target))
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Can I Bunk?</h1>
        <p className="text-muted-foreground mt-1">Calculate how many classes you can safely skip.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Select a Subject</CardTitle>
        </CardHeader>
        <CardContent>
          <select 
            value={selectedSubjectId} 
            onChange={e => setSelectedSubjectId(e.target.value)} 
            className="flex h-11 w-full rounded-md border border-input bg-background text-foreground px-3 py-2 text-sm focus:border-primary outline-none" 
          >
            <option value="" disabled className="bg-background text-foreground">Select a subject...</option>
            {subjects.map(s => <option key={s.id} value={s.id} className="bg-background text-foreground">{s.name}</option>)}
          </select>
        </CardContent>
      </Card>

      {subject && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <Card className="bg-gradient-to-br from-background to-secondary/20">
            <CardHeader>
              <CardTitle className="text-xl">Current Status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center border-b pb-2">
                <span className="text-muted-foreground">Target Percentage</span>
                <span className="font-bold text-lg">{subject.targetPercentage}%</span>
              </div>
              <div className="flex justify-between items-center border-b pb-2">
                <span className="text-muted-foreground">Current Percentage</span>
                <span className={`font-bold text-lg ${currentPercentage >= subject.targetPercentage ? 'text-green-500' : 'text-destructive'}`}>
                  {currentPercentage.toFixed(1)}%
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Classes Attended</span>
                <span className="font-bold text-lg">{present} / {total}</span>
              </div>
            </CardContent>
          </Card>

          <Card className={`border-2 ${currentPercentage >= subject.targetPercentage ? 'border-green-500/50 bg-green-500/5' : 'border-destructive/50 bg-destructive/5'}`}>
            <CardHeader>
              <CardTitle className="text-xl flex items-center gap-2">
                <CalcIcon className="w-5 h-5" /> The Verdict
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center py-6 text-center">
              {total === 0 ? (
                <p className="text-muted-foreground">No classes recorded yet for this subject.</p>
              ) : currentPercentage >= subject.targetPercentage ? (
                <>
                  <CheckCircle2 className="w-16 h-16 text-green-500 mb-4" />
                  <h3 className="text-2xl font-black text-green-500 mb-2">You can bunk!</h3>
                  <p className="text-lg">You can safely skip <span className="font-bold text-2xl mx-1">{bunkableClasses}</span> more classes while staying on target.</p>
                </>
              ) : (
                <>
                  <AlertCircle className="w-16 h-16 text-destructive mb-4" />
                  <h3 className="text-2xl font-black text-destructive mb-2">Don't Bunk!</h3>
                  <p className="text-lg">You need to attend <span className="font-bold text-2xl mx-1">{requiredClasses}</span> more classes in a row to reach your target.</p>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
