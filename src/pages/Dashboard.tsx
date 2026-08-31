import { useState } from 'react'
import { useLiveQuery } from '../lib/db'
import { db, type Subject, type AttendanceRecord, type TimetableEntry } from '../lib/db'
import { Card, CardContent } from '../components/ui/card'
import { CircularProgress } from '../components/ui/progress'
import { Button } from '../components/ui/button'
import { MoreVertical, Check, X, Edit2, RotateCcw, Trash2, Share2, Target, Clock, BellRing } from 'lucide-react'
import { Dialog } from '../components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu'
import { DropdownMenuSeparator } from '@radix-ui/react-dropdown-menu'

export default function Dashboard() {
  const subjects = useLiveQuery<Subject>('subjects')
  const attendance = useLiveQuery<AttendanceRecord>('attendance')
  const timetable = useLiveQuery<TimetableEntry>('timetable')

  const [isAddOpen, setIsAddOpen] = useState(false)
  const [name, setName] = useState('')
  const [target, setTarget] = useState(75)
  const [initialTotal, setInitialTotal] = useState<number | ''>('')
  const [initialPresent, setInitialPresent] = useState<number | ''>('')

  const [isGlobalTargetOpen, setIsGlobalTargetOpen] = useState(false)
  const [globalTarget, setGlobalTarget] = useState(75)

  const totalClasses = attendance?.filter(a => a.status !== 'cancelled').length || 0
  const totalPresent = attendance?.filter(a => a.status === 'present').length || 0
  const overallPercentage = totalClasses === 0 ? 0 : (totalPresent / totalClasses) * 100

  const averageTarget = subjects && subjects.length > 0
    ? Math.round(subjects.reduce((sum, s) => sum + s.targetPercentage, 0) / subjects.length)
    : 75;

  const now = new Date()
  const todayISO = now.toISOString().split('T')[0]
  const currentDay = now.getDay()
  const currentMinutes = now.getHours() * 60 + now.getMinutes()

  const timeToMinutes = (timeStr: string) => {
    if (!timeStr) return -1
    const [h, m] = timeStr.split(':').map(Number)
    return h * 60 + m
  }

  // Pending unmarked classes by shift
  const pendingShift1Classes = timetable?.filter(t => {
    if (t.dayOfWeek !== currentDay) return false
    const startMins = timeToMinutes(t.startTime)
    if (startMins >= 13 * 60) return false
    const endMinutes = timeToMinutes(t.endTime)
    if (currentMinutes < endMinutes) return false
    const alreadyMarked = attendance?.some(a => a.subjectId === t.subjectId && a.date === todayISO)
    return !alreadyMarked
  }) || []

  const pendingShift2Classes = timetable?.filter(t => {
    if (t.dayOfWeek !== currentDay) return false
    const startMins = timeToMinutes(t.startTime)
    if (startMins < 13 * 60 || startMins > 18 * 60) return false
    const endMinutes = timeToMinutes(t.endTime)
    if (currentMinutes < endMinutes) return false
    const alreadyMarked = attendance?.some(a => a.subjectId === t.subjectId && a.date === todayISO)
    return !alreadyMarked
  }) || []

  const pendingClasses = [...pendingShift1Classes, ...pendingShift2Classes]

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const subjectId = await db.subjects.add({ name, targetPercentage: target, createdAt: Date.now() })
    
    // Create initial records if they specified prior attendance
    if (typeof initialTotal === 'number' && initialTotal > 0) {
      const newRecords: Omit<AttendanceRecord, 'id' | 'userId'>[] = []
      const now = Date.now()
      const dateStr = new Date().toISOString().split('T')[0]
      const presentCount = typeof initialPresent === 'number' ? initialPresent : 0;
      
      for(let i=0; i<presentCount; i++) {
        newRecords.push({ subjectId: subjectId as string, date: dateStr, status: 'present', timestamp: now - i*1000 })
      }
      const absents = initialTotal - presentCount
      for(let i=0; i<absents; i++) {
        newRecords.push({ subjectId: subjectId as string, date: dateStr, status: 'absent', timestamp: now - (presentCount + i)*1000 })
      }
      
      if (newRecords.length > 0) {
        await db.attendance.bulkAdd(newRecords)
      }
    }

    setIsAddOpen(false)
    setName('')
    setTarget(75)
    setInitialTotal('')
    setInitialPresent('')
  }

  const handleGlobalTargetSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (subjects && subjects.length > 0) {
      await Promise.all(
        subjects.map(subject => db.subjects.update(subject.id!, { targetPercentage: globalTarget }))
      )
    }
    setIsGlobalTargetOpen(false)
  }

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Attandance Manager',
          text: 'Check out this awesome Attandance Manager app!',
          url: window.location.href,
        })
      } catch (err) {
        console.error('Share failed', err)
      }
    } else {
      alert("Sharing is not supported on this browser.")
    }
  }

  const currentDate = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

  return (
    <div className="space-y-4 pb-10 max-w-md mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between pt-2 px-1">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="Logo" className="w-8 h-8 rounded-lg shadow-sm" />
          <h1 className="text-xl font-bold tracking-tight">Attandance Manager</h1>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full outline-none">
              <MoreVertical className="w-5 h-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 shadow-xl">
            <DropdownMenuItem onClick={() => setIsGlobalTargetOpen(true)} className="cursor-pointer gap-2">
              <Target className="w-4 h-4" /> Global Target
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleShare} className="cursor-pointer gap-2">
              <Share2 className="w-4 h-4" /> Share Dashboard
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Pending Attendance Prompt Banner for ended classes */}
      {pendingClasses.length > 0 && (
        <Card className="border-2 border-primary/40 bg-primary/5 shadow-md animate-in slide-in-from-top-2 duration-300">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-primary animate-ping" />
                <span className="text-xs font-bold uppercase tracking-wider text-primary">Class Finished</span>
              </div>
              <span className="text-xs font-semibold text-muted-foreground">{pendingClasses[0].startTime} - {pendingClasses[0].endTime}</span>
            </div>
            <div>
              <h3 className="font-bold text-lg leading-tight text-foreground">
                {subjects?.find(s => s.id === pendingClasses[0].subjectId)?.name || 'Class'}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">Did you attend this class today?</p>
            </div>
            <div className="flex gap-2 pt-1">
              <Button 
                onClick={() => db.attendance.add({
                  subjectId: pendingClasses[0].subjectId,
                  date: todayISO,
                  status: 'present',
                  timestamp: Date.now()
                })}
                className="flex-1 bg-[#17c92b] hover:bg-[#17c92b]/90 text-white font-bold h-10 shadow-sm text-sm"
              >
                <Check className="w-4 h-4 mr-1.5" /> Present
              </Button>
              <Button 
                onClick={() => db.attendance.add({
                  subjectId: pendingClasses[0].subjectId,
                  date: todayISO,
                  status: 'absent',
                  timestamp: Date.now()
                })}
                className="flex-1 bg-[#e84141] hover:bg-[#e84141]/90 text-white font-bold h-10 shadow-sm text-sm"
              >
                <X className="w-4 h-4 mr-1.5" /> Absent
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Summary Card */}
      <Card className="shadow-md">
        <CardContent className="p-4 flex flex-col gap-4">
          <div className="flex justify-between items-start">
            <div className="space-y-1">
              <div className="text-sm font-medium text-foreground">Target: {averageTarget}%</div>
              <div className="text-sm font-medium text-foreground">Total Attandance: {overallPercentage.toFixed(2)}%</div>
              <div className="text-sm text-muted-foreground mt-2">{currentDate}</div>
            </div>
            <Button 
              className="bg-[#17c92b] hover:bg-[#17c92b]/90 text-white font-bold text-xs px-4 h-9 shadow-sm" 
              onClick={() => setIsAddOpen(true)}
            >
              ADD SUBJECT
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Subject Cards */}
      <div className="space-y-4 mt-6">
        {!subjects || subjects.length === 0 ? (
          <div className="text-center py-10 text-muted-foreground text-sm">
            No subjects yet. Click "Add Subject" to begin.
          </div>
        ) : (
          [...subjects].sort((a, b) => a.name.localeCompare(b.name)).map(subject => (
            <SubjectCard 
              key={subject.id} 
              subject={subject} 
              records={attendance?.filter(a => a.subjectId === subject.id) || []} 
            />
          ))
        )}
      </div>

      {/* Add Subject Modal */}
      <Dialog open={isAddOpen} onClose={() => setIsAddOpen(false)}>
        <h2 className="text-xl font-bold">Add New Subject</h2>
        <form onSubmit={handleAdd} className="space-y-4 mt-4">
          <div className="space-y-2">
            <label className="text-sm font-semibold">Subject Name</label>
            <input 
              value={name} 
              onChange={e => setName(e.target.value)} 
              className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
              placeholder="e.g. Bioinformatics" 
              required
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold">Target Percentage (%)</label>
            <input 
              type="number" 
              min="1" 
              max="100"
              value={target} 
              onChange={e => setTarget(Number(e.target.value))} 
              className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
            />
          </div>
          <div className="space-y-2 pt-2 border-t border-border">
            <label className="text-sm font-semibold text-muted-foreground block mb-2">Previous Attendance (Optional)</label>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Total Classes</label>
                <input 
                  type="number" 
                  min="0" 
                  value={initialTotal === '' ? '' : initialTotal} 
                  onChange={e => {
                    const val = e.target.value;
                    const newTotal = val === '' ? '' : Number(val);
                    setInitialTotal(newTotal);
                    if (typeof newTotal === 'number' && typeof initialPresent === 'number' && initialPresent > newTotal) {
                      setInitialPresent(newTotal);
                    }
                  }} 
                  className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Classes Present</label>
                <input 
                  type="number" 
                  min="0" 
                  max={initialTotal === '' ? undefined : initialTotal}
                  value={initialPresent === '' ? '' : initialPresent} 
                  onChange={e => {
                    const val = e.target.value;
                    setInitialPresent(val === '' ? '' : Number(val));
                  }} 
                  className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
                />
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
            <Button type="submit" className="bg-[#17c92b] hover:bg-[#17c92b]/90 text-white">Save Subject</Button>
          </div>
        </form>
      </Dialog>

      {/* Set Global Target Modal */}
      <Dialog open={isGlobalTargetOpen} onClose={() => setIsGlobalTargetOpen(false)}>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Target className="w-5 h-5 text-primary" /> Set Global Target
        </h2>
        <p className="text-sm text-muted-foreground mt-2">
          This will update the required attendance target for <strong>all existing subjects</strong>.
        </p>
        <form onSubmit={handleGlobalTargetSave} className="space-y-4 mt-4">
          <div className="space-y-2">
            <label className="text-sm font-semibold">New Target Percentage (%)</label>
            <input 
              type="number" 
              min="1" 
              max="100"
              value={globalTarget} 
              onChange={e => setGlobalTarget(Number(e.target.value))} 
              className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
              required
            />
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => setIsGlobalTargetOpen(false)}>Cancel</Button>
            <Button type="submit" className="bg-primary hover:bg-primary/90 text-white">Update All Subjects</Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}

function SubjectCard({ subject, records }: { subject: Subject, records: AttendanceRecord[] }) {
  const present = records.filter(r => r.status === 'present').length
  const total = records.filter(r => r.status !== 'cancelled').length
  const percentage = total === 0 ? 0 : (present / total) * 100
  
  const isDanger = total > 0 && percentage < subject.targetPercentage

  // Modals state
  const [isResetOpen, setIsResetOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isEditSubjectOpen, setIsEditSubjectOpen] = useState(false)
  
  // Edit Attendance state
  const [editPresent, setEditPresent] = useState(present)
  const [editTotal, setEditTotal] = useState(total)

  // Edit Subject state
  const [editSubjectName, setEditSubjectName] = useState(subject.name)
  const [editSubjectTarget, setEditSubjectTarget] = useState(subject.targetPercentage)

  // Verdict calculation
  let verdictMessage = "Status: No classes tracked yet."
  if (total > 0) {
    const target = subject.targetPercentage / 100
    if (percentage >= subject.targetPercentage) {
      let bunkable = Math.floor(present / target - total)
      if (bunkable < 0) bunkable = 0
      verdictMessage = `Status: You can safely skip ${bunkable} class${bunkable !== 1 ? 'es' : ''}`
    } else {
      const required = Math.ceil((target * total - present) / (1 - target))
      verdictMessage = `Status: Attend next ${required} classes to get back on track`
    }
  }

  const handleQuickAction = async (status: 'present' | 'absent') => {
    await db.attendance.add({
      subjectId: subject.id!,
      date: new Date().toISOString().split('T')[0],
      status,
      timestamp: Date.now()
    })
  }

  const handleReset = async () => {
    await db.attendance.where({ subjectId: subject.id! }).delete()
    setIsResetOpen(false)
  }

  const handleEditSubjectSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editSubjectName.trim()) return
    await db.subjects.update(subject.id!, {
      name: editSubjectName,
      targetPercentage: editSubjectTarget
    })
    setIsEditSubjectOpen(false)
  }

  const handleDelete = async () => {
    if (confirm("Are you sure you want to delete this subject?")) {
      await db.subjects.delete(subject.id!)
      db.attendance.where({ subjectId: subject.id! }).delete()
      db.timetable.where({ subjectId: subject.id! }).delete()
    }
  }

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault()
    await db.attendance.where({ subjectId: subject.id! }).delete()
    
    const newRecords: Omit<AttendanceRecord, 'id' | 'userId'>[] = []
    const now = Date.now()
    const dateStr = new Date().toISOString().split('T')[0]
    
    for(let i=0; i<editPresent; i++) {
      newRecords.push({ subjectId: subject.id!, date: dateStr, status: 'present', timestamp: now - i*1000 })
    }
    const absents = editTotal - editPresent
    for(let i=0; i<absents; i++) {
      newRecords.push({ subjectId: subject.id!, date: dateStr, status: 'absent', timestamp: now - (editPresent + i)*1000 })
    }
    
    if (newRecords.length > 0) {
      await db.attendance.bulkAdd(newRecords)
    }
    setIsEditOpen(false)
  }

  const openEdit = () => {
    setEditPresent(present)
    setEditTotal(total)
    setIsEditOpen(true)
  }

  return (
    <>
      <Card className="shadow-sm overflow-hidden flex flex-row items-stretch min-h-[140px]">
        {/* Left Content Area */}
        <div className="flex-1 p-4 pr-2 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-1 h-4 bg-red-500 rounded-sm"></div>
              <h3 className="font-bold text-lg leading-tight">{subject.name}</h3>
            </div>
            <div className="text-sm font-medium text-muted-foreground mb-2">
              Attandance: {present}/{total}
            </div>
            <div className="text-sm text-muted-foreground/80 leading-snug">
              {verdictMessage}
            </div>
          </div>
        </div>
        
        {/* Right Actions Area */}
        <div className="w-28 flex flex-col items-center justify-between p-4 pl-0 shrink-0">
          <div className="mb-4">
            <CircularProgress 
              value={percentage} 
              size={60} 
              strokeWidth={5} 
              className={isDanger ? '[&_circle.stroke-primary]:stroke-red-500' : '[&_circle.stroke-primary]:stroke-emerald-400'} 
            />
            <style>{`
              .stroke-emerald-400 { stroke: #10b981 !important; }
              .stroke-red-500 { stroke: #ef4444 !important; }
            `}</style>
          </div>
          <div className="flex gap-2 items-center justify-end w-full">
            <button 
              onClick={() => handleQuickAction('present')} 
              className="w-7 h-7 bg-[#17c92b] hover:bg-[#17c92b]/80 flex items-center justify-center rounded text-white transition-colors shadow-sm"
            >
              <Check className="w-4 h-4" strokeWidth={3} />
            </button>
            <button 
              onClick={() => handleQuickAction('absent')} 
              className="w-7 h-7 bg-[#e84141] hover:bg-[#e84141]/80 flex items-center justify-center rounded text-white transition-colors shadow-sm"
            >
              <X className="w-4 h-4" strokeWidth={3} />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="w-6 h-6 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors">
                  <MoreVertical className="w-4 h-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => {
                  setEditSubjectName(subject.name)
                  setEditSubjectTarget(subject.targetPercentage)
                  setIsEditSubjectOpen(true)
                }} className="cursor-pointer gap-2">
                  <Edit2 className="w-4 h-4" /> Edit Subject Details
                </DropdownMenuItem>
                <DropdownMenuItem onClick={openEdit} className="cursor-pointer gap-2">
                  <Edit2 className="w-4 h-4" /> Edit Attandance
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setIsResetOpen(true)} className="cursor-pointer gap-2 text-orange-500 focus:text-orange-500">
                  <RotateCcw className="w-4 h-4" /> Reset Attandance
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleDelete} className="cursor-pointer gap-2 text-destructive focus:text-destructive">
                  <Trash2 className="w-4 h-4" /> Delete Subject
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </Card>

      {/* Edit Subject Modal */}
      <Dialog open={isEditSubjectOpen} onClose={() => setIsEditSubjectOpen(false)}>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Edit2 className="w-5 h-5" /> Edit Subject Details
        </h2>
        <form onSubmit={handleEditSubjectSave} className="space-y-4 mt-4">
          <div className="space-y-2">
            <label className="text-sm font-semibold">Subject Name</label>
            <input 
              value={editSubjectName} 
              onChange={e => setEditSubjectName(e.target.value)} 
              className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
              required
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold">Target Percentage (%)</label>
            <input 
              type="number" min="1" max="100" 
              value={editSubjectTarget} 
              onChange={e => setEditSubjectTarget(Number(e.target.value))} 
              className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
              required
            />
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => setIsEditSubjectOpen(false)}>Cancel</Button>
            <Button type="submit">Save Changes</Button>
          </div>
        </form>
      </Dialog>

      {/* Edit Modal */}
      <Dialog open={isEditOpen} onClose={() => setIsEditOpen(false)}>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Edit2 className="w-5 h-5" /> Edit Attandance
        </h2>
        <form onSubmit={handleEditSave} className="space-y-4 mt-4">
          <div className="space-y-2">
            <label className="text-sm font-semibold">Total Classes</label>
            <input 
              type="number" min="0" value={editTotal} 
              onChange={e => {
                const newTotal = Number(e.target.value)
                setEditTotal(newTotal)
                if (editPresent > newTotal) setEditPresent(newTotal)
              }} 
              className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
              required
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold">Classes Present</label>
            <input 
              type="number" min="0" max={editTotal} value={editPresent} 
              onChange={e => setEditPresent(Number(e.target.value))} 
              className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
              required
            />
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => setIsEditOpen(false)}>Cancel</Button>
            <Button type="submit">Save Changes</Button>
          </div>
        </form>
      </Dialog>

      {/* Reset Modal */}
      <Dialog open={isResetOpen} onClose={() => setIsResetOpen(false)}>
        <h2 className="text-xl font-bold text-orange-500">Reset Attandance</h2>
        <p className="text-sm text-muted-foreground mt-2">Are you sure you want to reset {subject.name} to 0/0?</p>
        <div className="flex justify-end gap-3 pt-6">
          <Button variant="outline" onClick={() => setIsResetOpen(false)}>Cancel</Button>
          <Button onClick={handleReset} className="bg-orange-500 hover:bg-orange-600 text-white">Reset</Button>
        </div>
      </Dialog>
    </>
  )
}
