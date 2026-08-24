import { useState, useEffect } from 'react'
import { useLiveQuery, type CustomNotification, type TimetableEntry, type AttendanceRecord, type Subject } from '../lib/db'
import { db } from '../lib/db'
import { useSettingsStore } from '../lib/store'
import { Card, CardContent } from '../components/ui/card'
import { Button } from '../components/ui/button'
import { Bell, Plus, Trash2, Clock, Sun, Moon, CheckCircle, CalendarIcon, BookOpen, Edit2 } from 'lucide-react'
import { Dialog } from '../components/ui/dialog'
import { useSearchParams } from 'react-router-dom'

export default function Reminders() {
  const reminders = useLiveQuery<CustomNotification>('customNotifications')
  const subjects = useLiveQuery<Subject>('subjects')
  const timetable = useLiveQuery<TimetableEntry>('timetable')
  const attendance = useLiveQuery<AttendanceRecord>('attendance')
  
  const [searchParams, setSearchParams] = useSearchParams()
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  
  const [subjectId, setSubjectId] = useState<string>('')
  const [title, setTitle] = useState('') // Type (Quiz, Assignment, etc)
  const [body, setBody] = useState('') // Description
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')

  const {
    notificationsEnabled,
    autoMorningEnabled, setAutoMorningEnabled, morningTime, setMorningTime,
    autoEveningEnabled, setAutoEveningEnabled, eveningTime, setEveningTime,
    autoAfterClassEnabled, setAutoAfterClassEnabled
  } = useSettingsStore()

  useEffect(() => {
    const editId = searchParams.get('edit');
    if (editId && reminders && reminders.length > 0) {
      const reminderToEdit = reminders.find(r => r.id === editId);
      if (reminderToEdit && !isAddOpen) {
        setEditingId(reminderToEdit.id!)
        setSubjectId(reminderToEdit.subjectId || '')
        setTitle(reminderToEdit.title)
        setBody(reminderToEdit.body)
        setDate(reminderToEdit.scheduledDate)
        setTime(reminderToEdit.scheduledTime)
        setIsAddOpen(true)
        setSearchParams(new URLSearchParams());
      }
    }
  }, [searchParams, reminders, isAddOpen, setSearchParams]);

  const handleOpenAdd = () => {
    setEditingId(null)
    setSubjectId('')
    setTitle('')
    setBody('')
    setDate('')
    setTime('')
    setIsAddOpen(true)
  }

  const handleOpenEdit = (reminder: CustomNotification) => {
    setEditingId(reminder.id!)
    setSubjectId(reminder.subjectId || '')
    setTitle(reminder.title)
    setBody(reminder.body)
    setDate(reminder.scheduledDate)
    setTime(reminder.scheduledTime)
    setIsAddOpen(true)
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !date || !time.trim()) return

    const data = {
      subjectId: subjectId === '' ? undefined : subjectId,
      title,
      body,
      scheduledDate: date,
      scheduledTime: time,
      options: ['Dismiss'],
      status: 'pending' as const
    }

    if (editingId) {
      await db.customNotifications.update(editingId, data)
    } else {
      await db.customNotifications.add(data)
    }

    setIsAddOpen(false)
  }

  const handleDelete = async (id: string) => {
    await db.customNotifications.delete(id)
  }

  const handleTest = (type: string) => {
    if (!notificationsEnabled) {
      alert("Please enable global notifications in Settings first!")
      return
    }

    const trigger = (window as any).triggerTestNotification
    if (!trigger) return

    if (type === 'morning') {
      const currentDay = new Date().getDay()
      const todayClasses = timetable?.filter(t => t.dayOfWeek === currentDay) || []
      
      if (todayClasses.length > 0) {
        const classDetails = todayClasses.map(c => {
          const s = subjects?.find(sub => sub.id === c.subjectId)
          return `${s?.name || 'Unknown'} at ${c.startTime}`
        }).join(', ')
        trigger('Good Morning!', `You have ${todayClasses.length} class${todayClasses.length > 1 ? 'es' : ''} today: ${classDetails}.`)
      } else {
        trigger('Good Morning!', `You have 0 classes today. Enjoy your day off!`)
      }
    } else if (type === 'evening') {
      const currentDay = new Date().getDay()
      const todayClasses = timetable?.filter(t => t.dayOfWeek === currentDay) || []
      const todayISO = new Date().toISOString().split('T')[0]
      const scheduledCount = todayClasses.length
      const attendedRecords = attendance?.filter(a => a.date === todayISO && a.status === 'present') || []
      const attendedCount = attendedRecords.length
      
      let message = `You attended 0 out of ${scheduledCount} scheduled classes today.`
      if (attendedCount > 0) {
        const attendedNames = attendedRecords.map(r => {
          const s = subjects?.find(sub => sub.id === r.subjectId)
          return s?.name || 'Unknown'
        })
        const uniqueNames = Array.from(new Set(attendedNames)).join(', ')
        message = `You attended ${attendedCount} out of ${scheduledCount} scheduled class${scheduledCount !== 1 ? 'es' : ''} today (${uniqueNames}).`
      }
      trigger('Daily Wrap-Up', message)
      const subjectId = subjects && subjects.length > 0 ? subjects[0].id : 'mock_subject_id'
      const subjectName = subjects && subjects.length > 0 ? subjects[0].name : 'Example Subject'
      trigger(`Class Ended: ${subjectName}`, `Did you attend your ${subjectName} class today?`, 'AFTER_CLASS', { subjectId, type: 'AFTER_CLASS' })
    }
  }

  return (
    <div className="space-y-6 pb-10 max-w-md mx-auto">
      <div className="flex items-center justify-between pt-2 px-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reminders</h1>
          <p className="text-sm text-muted-foreground mt-1">Manage all your notifications.</p>
        </div>
      </div>

      {/* Auto Notifications Section */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold">Auto Notifications</h2>
        
        {/* Morning Notification */}
        <Card className="border-l-4 border-l-yellow-500 shadow-sm">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Sun className="w-5 h-5 text-yellow-500" />
                <h3 className="font-bold">Morning Summary</h3>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" className="sr-only peer" checked={autoMorningEnabled} onChange={(e) => setAutoMorningEnabled(e.target.checked)} />
                <div className="w-11 h-6 bg-muted border border-input peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>
            <p className="text-sm text-muted-foreground">Receive a daily breakdown of today's schedule.</p>
            <div className="flex items-center gap-3">
              <input type="time" value={morningTime} onChange={(e) => setMorningTime(e.target.value)} className="bg-transparent border border-input rounded-md px-2 py-1 text-sm flex-1 outline-none focus:border-primary" />
              <Button variant="outline" size="sm" onClick={() => handleTest('morning')}>Test</Button>
            </div>
          </CardContent>
        </Card>

        {/* After Class Poll Notification */}
        <Card className="border-l-4 border-l-green-500 shadow-sm">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-green-500" />
                <h3 className="font-bold">After-Class Poll</h3>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" className="sr-only peer" checked={autoAfterClassEnabled} onChange={(e) => setAutoAfterClassEnabled(e.target.checked)} />
                <div className="w-11 h-6 bg-muted border border-input peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>
            <p className="text-sm text-muted-foreground">Automatically asks if you attended right when a class ends.</p>
            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={() => handleTest('after-class')}>Test</Button>
            </div>
          </CardContent>
        </Card>

        {/* Evening Wrap-up Notification */}
        <Card className="border-l-4 border-l-indigo-500 shadow-sm">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Moon className="w-5 h-5 text-indigo-500" />
                <h3 className="font-bold">Evening Wrap-Up</h3>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" className="sr-only peer" checked={autoEveningEnabled} onChange={(e) => setAutoEveningEnabled(e.target.checked)} />
                <div className="w-11 h-6 bg-muted border border-input peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>
            <p className="text-sm text-muted-foreground">Receive a summary of how many classes you attended today.</p>
            <div className="flex items-center gap-3">
              <input type="time" value={eveningTime} onChange={(e) => setEveningTime(e.target.value)} className="bg-transparent border border-input rounded-md px-2 py-1 text-sm flex-1 outline-none focus:border-primary" />
              <Button variant="outline" size="sm" onClick={() => handleTest('evening')}>Test</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Custom Reminders Section */}
      <div className="space-y-4 pt-4 border-t border-border">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-primary" /> Custom Reminders
          </h2>
          <Button onClick={handleOpenAdd} size="sm" className="gap-1 rounded-full">
            <Plus className="w-4 h-4" /> Add
          </Button>
        </div>
        
        {!reminders || reminders.length === 0 ? (
          <div className="text-center py-6 text-muted-foreground text-sm flex flex-col items-center border border-dashed border-border rounded-lg">
            <Bell className="w-8 h-8 text-muted-foreground/30 mb-2" />
            No custom reminders.
          </div>
        ) : (
          reminders.map(reminder => {
            const subject = subjects?.find(s => s.id === reminder.subjectId)
            
            return (
              <Card key={reminder.id} className="relative overflow-hidden group border-l-4 border-l-blue-500 shadow-sm">
                <CardContent className="p-3 flex items-start justify-between">
                  <div className="pr-4 w-full">
                    <div className="flex items-center justify-between w-full">
                      <h3 className="font-bold text-sm flex items-center gap-2">
                        {reminder.title}
                      </h3>
                      <div className="flex items-center gap-1">
                        <button 
                          onClick={() => handleOpenEdit(reminder)}
                          className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-full transition-colors flex-shrink-0"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => handleDelete(reminder.id!)}
                          className="p-1.5 text-muted-foreground hover:text-red-500 hover:bg-red-500/10 rounded-full transition-colors flex-shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {subject && (
                      <p className="text-xs font-semibold text-primary mt-1 flex items-center gap-1">
                        <BookOpen className="w-3 h-3" /> {subject.name}
                      </p>
                    )}
                    {reminder.body && <p className="text-xs text-muted-foreground mt-0.5">{reminder.body}</p>}
                    
                    <div className="flex items-center gap-2 mt-2">
                      <div className="flex items-center gap-1 text-[10px] font-medium text-slate-500 bg-slate-500/10 w-fit px-2 py-0.5 rounded">
                        <CalendarIcon className="w-3 h-3" />
                        {reminder.scheduledDate}
                      </div>
                      <div className="flex items-center gap-1 text-[10px] font-medium text-blue-500 bg-blue-500/10 w-fit px-2 py-0.5 rounded">
                        <Clock className="w-3 h-3" />
                        {reminder.scheduledTime}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })
        )}
      </div>

      <Dialog open={isAddOpen} onClose={() => setIsAddOpen(false)}>
        <h2 className="text-xl font-bold flex items-center gap-2">
          {editingId ? <Edit2 className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
          {editingId ? 'Edit Reminder' : 'New Reminder'}
        </h2>
        <form onSubmit={handleAdd} className="space-y-4 mt-4 max-h-[70vh] overflow-y-auto px-1">
          <div className="space-y-2">
            <label className="text-sm font-semibold">Subject (Optional)</label>
            <select
              value={subjectId}
              onChange={e => setSubjectId(e.target.value)}
              className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:border-primary outline-none"
            >
              <option value="">No Subject</option>
              {subjects?.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold">Reminder Type</label>
            <input 
              value={title} 
              onChange={e => setTitle(e.target.value)} 
              className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
              placeholder="e.g. Quiz, Assignment, Test..." 
              required
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold">Description (Optional)</label>
            <input 
              value={body} 
              onChange={e => setBody(e.target.value)} 
              className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
              placeholder="e.g. Chapter 3 and 4" 
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <label className="text-sm font-semibold">Date</label>
              <input 
                type="date" 
                value={date} 
                onChange={e => setDate(e.target.value)} 
                className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
                required
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-semibold">Time</label>
              <input 
                type="time" 
                value={time} 
                onChange={e => setTime(e.target.value)} 
                className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:border-primary outline-none" 
                required
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
            <Button type="submit">Schedule</Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
