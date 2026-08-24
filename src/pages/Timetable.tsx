import { useState } from 'react'
import { useLiveQuery, type TimetableEntry, type Subject } from '../lib/db'
import { db } from '../lib/db'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Dialog } from '../components/ui/dialog'
import { Plus, Trash2, Clock, Edit2 } from 'lucide-react'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export default function Timetable() {
  const subjects = useLiveQuery<Subject>('subjects')
  const timetable = useLiveQuery<TimetableEntry>('timetable')
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  
  const [subjectId, setSubjectId] = useState<string>('')
  const [dayOfWeek, setDayOfWeek] = useState<number>(1)
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [room, setRoom] = useState('')

  const handleStartTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setStartTime(val);
    if (val) {
      const [h, m] = val.split(':').map(Number);
      const newH = (h + 1) % 24;
      setEndTime(`${newH.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`);
    }
  }

  const handleOpenAdd = () => {
    setEditingId(null)
    setSubjectId('')
    setDayOfWeek(1)
    setStartTime('')
    setEndTime('')
    setRoom('')
    setIsAddOpen(true)
  }

  const handleOpenEdit = (cls: TimetableEntry) => {
    setEditingId(cls.id!)
    setSubjectId(cls.subjectId)
    setDayOfWeek(cls.dayOfWeek)
    setStartTime(cls.startTime)
    setEndTime(cls.endTime)
    setRoom(cls.room || '')
    setIsAddOpen(true)
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (subjectId === '' || !startTime || !endTime) return
    
    if (editingId) {
      await db.timetable.update(editingId, {
        subjectId, dayOfWeek, startTime, endTime, room
      })
    } else {
      await db.timetable.add({
        subjectId, dayOfWeek, startTime, endTime, room
      })
    }
    setIsAddOpen(false)
  }

  const handleDelete = async (id: string) => {
    await db.timetable.delete(id)
  }

  return (
    <div className="space-y-8 pb-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Timetable</h1>
          <p className="text-muted-foreground mt-1">Schedule your classes to automate notifications.</p>
        </div>
        <Button onClick={handleOpenAdd} className="gap-2 rounded-full">
          <Plus className="w-4 h-4" /> Add Class
        </Button>
      </div>

      <div className="space-y-6">
        {DAYS.map((day, index) => {
          const dayClasses = timetable?.filter(t => t.dayOfWeek === index).sort((a,b) => a.startTime.localeCompare(b.startTime)) || []
          if (dayClasses.length === 0) return null

          return (
            <div key={day}>
              <h2 className="text-xl font-bold mb-3">{day}</h2>
              <div className="grid gap-3">
                {dayClasses.map(cls => {
                  const subject = subjects?.find(s => s.id === cls.subjectId)
                  return (
                    <Card key={cls.id} className="p-4 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                          <Clock className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="font-bold text-lg">{subject?.name || 'Unknown'}</h3>
                          <p className="text-muted-foreground text-sm font-medium">
                            {cls.startTime} - {cls.endTime}
                            {cls.room && <span className="ml-2 px-2 py-0.5 bg-secondary rounded-full text-xs">Room: {cls.room}</span>}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => handleOpenEdit(cls)} className="p-2 hover:bg-primary/10 text-muted-foreground hover:text-primary rounded-full transition-colors">
                          <Edit2 className="w-5 h-5" />
                        </button>
                        <button onClick={() => handleDelete(cls.id!)} className="p-2 hover:bg-destructive/10 text-muted-foreground hover:text-destructive rounded-full transition-colors">
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </div>
                    </Card>
                  )
                })}
              </div>
            </div>
          )
        })}
        {timetable?.length === 0 && (
          <div className="text-center py-20 text-muted-foreground">
            No classes scheduled yet.
          </div>
        )}
      </div>

      <Dialog open={isAddOpen} onClose={() => setIsAddOpen(false)}>
        <h2 className="text-xl font-bold">{editingId ? 'Edit Class Schedule' : 'Add Class to Schedule'}</h2>
        <form onSubmit={handleAdd} className="space-y-4 mt-4">
          <div className="space-y-2">
            <label className="text-sm font-semibold">Subject</label>
            <select 
              value={subjectId} 
              onChange={e => setSubjectId(e.target.value)} 
              className="flex h-11 w-full rounded-md border border-input bg-background text-foreground px-3 py-2 text-sm focus:border-primary outline-none" 
              required
            >
              <option value="" disabled className="bg-background text-foreground">Select a subject</option>
              {subjects?.map(s => <option key={s.id} value={s.id} className="bg-background text-foreground">{s.name}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold">Day of Week</label>
            <select 
              value={dayOfWeek} 
              onChange={e => setDayOfWeek(Number(e.target.value))} 
              className="flex h-11 w-full rounded-md border border-input bg-background text-foreground px-3 py-2 text-sm focus:border-primary outline-none" 
            >
              {DAYS.map((d, i) => <option key={i} value={i} className="bg-background text-foreground">{d}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-semibold">Start Time</label>
              <input 
                type="time" 
                value={startTime} 
                onChange={handleStartTimeChange} 
                className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
                required
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold">End Time</label>
              <input 
                type="time" 
                value={endTime} 
                onChange={e => setEndTime(e.target.value)} 
                className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
                required
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-semibold">Room Number (Optional)</label>
            <input 
              type="text" 
              value={room} 
              onChange={e => setRoom(e.target.value)} 
              placeholder="e.g. 101, Lab A"
              className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
            />
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
