import { useEffect, useRef, useState } from 'react'
import { useLiveQuery, type TimetableEntry, type AttendanceRecord, type Subject } from '../lib/db'
import { db } from '../lib/db'
import { useSettingsStore } from '../lib/store'
import { soundManager } from '../lib/sound'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { PushNotifications } from '@capacitor/push-notifications'
import { messaging } from '../lib/firebase'
import { getToken } from 'firebase/messaging'
import { Dialog } from '../components/ui/dialog'
import { Button } from '../components/ui/button'
import { Check, X, BellRing, Volume2 } from 'lucide-react'

export function NotificationScheduler() {
  const timetable = useLiveQuery<TimetableEntry>('timetable')
  const subjects = useLiveQuery<Subject>('subjects')
  const attendance = useLiveQuery<AttendanceRecord>('attendance')
  const { 
    notificationsEnabled,
    alarmSoundEnabled,
    autoMorningEnabled, morningTime,
    autoPreClassEnabled,
    autoShift1Enabled, shift1Time,
    autoShift2Enabled, shift2Time,
    autoEveningEnabled, eveningTime,
  } = useSettingsStore()
  const user = useSettingsStore(state => state.user)
  
  const listenersAttached = useRef(false)
  const processedParams = useRef(false)
  
  // Capture search immediately before React Router has a chance to redirect
  const [initialSearch] = useState(() => window.location.search)
  
  // Shift wrap-up modal state
  const [shiftModal, setShiftModal] = useState<{ shift: '1' | '2', date: string } | null>(null)
  const [shiftSelections, setShiftSelections] = useState<Record<string, 'present' | 'absent'>>({})

  // Generic in-app notification state for testing or foreground alerts
  const [inAppNotice, setInAppNotice] = useState<{ 
    title: string, 
    body: string, 
    actionTypeId?: string, 
    subjectId?: string,
    reminderId?: string,
    pollId?: string,
    date?: string
  } | null>(null)

  useEffect(() => {
    // Check URL for actions opened by Service Worker
    if (!processedParams.current) {
      processedParams.current = true;
      const urlParams = new URLSearchParams(initialSearch);
      const action = urlParams.get('action');
      const subjectId = urlParams.get('subjectId');
      const showPrompt = urlParams.get('showPrompt');
      const openPoll = urlParams.get('openPoll');
      const openShift = urlParams.get('openShift');
      const pollId = urlParams.get('pollId');
      const date = urlParams.get('date') || new Date().toISOString().split('T')[0];
      
      if (openShift === '1' || openShift === '2') {
        setShiftModal({ shift: openShift as '1' | '2', date });
        window.history.replaceState({}, document.title, window.location.pathname);
      } else if ((openPoll === 'true' || showPrompt === 'true') && subjectId) {
         setInAppNotice({
           title: urlParams.get('title') || 'Did you attend the class?',
           body: urlParams.get('body') || 'Did you attend your class today?',
           actionTypeId: 'AFTER_CLASS',
           subjectId: subjectId,
           pollId: pollId || `poll_${subjectId}_${date}`,
           date: date
         });
         window.history.replaceState({}, document.title, window.location.pathname);
      } else if (action && subjectId && user) {
        // Record attendance
        const status = action.replace('mark_', '');
        db.attendance.add({
          subjectId: subjectId,
          date: date,
          status: status as any,
          timestamp: Date.now(),
          pollId: pollId || `poll_${subjectId}_${date}`
        }).then(() => {
          // Clear URL
          window.history.replaceState({}, document.title, window.location.pathname);
        });
      } else if (action === 'reschedule_reminder' && user && urlParams.get('reminderId')) {
        window.history.replaceState({}, document.title, window.location.pathname);
        window.location.href = `/reminders?edit=${urlParams.get('reminderId')}`;
      }
      
      const chatAction = urlParams.get('chatAction');
      if (chatAction && user) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, [user]);

  useEffect(() => {
    // Listen for Service Worker messages
    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (!user) return;
      const data = event.data;
      if (data && (data.type === 'SHOW_SHIFT_POLL' || data.type === 'SHIFT_WRAPUP')) {
        setShiftModal({ shift: data.shift || '1', date: data.date || new Date().toISOString().split('T')[0] });
      } else if (data && (data.type === 'SHOW_POLL' || data.type === 'SHOW_PROMPT')) {
        setInAppNotice({
          title: data.title || 'Did you attend the class?',
          body: data.body || 'Did you attend your class today?',
          actionTypeId: 'AFTER_CLASS',
          subjectId: data.subjectId,
          pollId: data.pollId,
          date: data.date || new Date().toISOString().split('T')[0]
        });
      } else if (data && data.type === 'RESCHEDULE_REMINDER') {
        window.history.replaceState({}, document.title, window.location.pathname);
        window.location.href = `/reminders?edit=${data.reminderId}`;
      }
    };
    
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
    }
    
    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
      }
    }
  }, [user]);

  const handlePollResponse = async (status: 'present' | 'absent' | 'cancelled') => {
    if (inAppNotice && inAppNotice.subjectId !== undefined) {
      const todayISO = inAppNotice.date || new Date().toISOString().split('T')[0];
      const pollId = inAppNotice.pollId || `poll_${inAppNotice.subjectId}_${todayISO}`;
      
      await db.attendance.add({
        subjectId: inAppNotice.subjectId,
        date: todayISO,
        status: status,
        timestamp: Date.now(),
        pollId: pollId
      });
      setInAppNotice(null);
    }
  }

  // Handle batch shift attendance submit
  const handleSaveShiftAttendance = async () => {
    if (!shiftModal) return;
    const date = shiftModal.date || new Date().toISOString().split('T')[0];
    
    for (const [subjectId, status] of Object.entries(shiftSelections)) {
      if (status) {
        await db.attendance.add({
          subjectId: subjectId,
          date: date,
          status: status,
          timestamp: Date.now(),
          pollId: `poll_${subjectId}_${date}`
        });
      }
    }
    setShiftModal(null);
    setShiftSelections({});
  }

  // This exposes a global function to allow testing notifications from the UI
  useEffect(() => {
    (window as any).triggerTestNotification = async (title: string, body: string, actionTypeId?: string, extraData?: any) => {
      
      // Play alarm ring sound if enabled
      if (useSettingsStore.getState().alarmSoundEnabled) {
        soundManager.playAlarm();
      }

      // ALWAYS show in-app modal if the app is open so users can see exactly what it says without OS interference
      setInAppNotice({ 
        title, 
        body, 
        actionTypeId, 
        subjectId: extraData?.subjectId,
        reminderId: extraData?.reminderId
      })

      if (Capacitor.isNativePlatform()) {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: Math.floor(Math.random() * 100000),
              title,
              body,
              actionTypeId,
              extra: extraData,
              schedule: { at: new Date() } // Trigger immediately
            }
          ]
        });
      } else {
        if (!('Notification' in window) || Notification.permission !== 'granted') {
          console.warn('Notification permission not granted in browser!')
          return
        }

        if ('serviceWorker' in navigator) {
          try {
            const registration = await Promise.race([
              navigator.serviceWorker.ready,
              new Promise((_, reject) => setTimeout(() => reject(new Error('SW Timeout')), 1000))
            ]) as ServiceWorkerRegistration;
            
            let actions = undefined;
            if (actionTypeId === 'AFTER_CLASS') {
              actions = [
                { action: 'mark_present', title: '✅ Present' },
                { action: 'mark_absent', title: '❌ Absent' },
                { action: 'mark_cancelled', title: '🚫 Cancelled' }
              ];
            } else if (actionTypeId === 'CUSTOM_REMINDER') {
              actions = [
                { action: 'dismiss', title: 'Dismiss' },
                { action: 'reschedule', title: 'Reschedule' }
              ];
            }

            await registration.showNotification(title, {
              body,
              icon: '/pwa-192x192.png',
              badge: '/pwa-192x192.png',
              data: extraData,
              actions: actions as any
            } as any)
            return;
          } catch (e) {
            console.warn('Service worker notification failed, falling back to basic notification', e)
          }
        }
        
        // Fallback if no SW or SW timed out
        new Notification(title, { body, icon: '/pwa-192x192.png' })
      }
    }
  }, [])

  useEffect(() => {
    const setupNativeNotifications = async () => {
      if (!Capacitor.isNativePlatform()) return;
      
      const perm = await LocalNotifications.requestPermissions();
      if (perm.display !== 'granted') return;

      await LocalNotifications.registerActionTypes({
        types: [
          {
            id: 'AFTER_CLASS',
            actions: [
              { id: 'mark_present', title: '✅ Present' },
              { id: 'mark_absent', title: '❌ Absent' },
              { id: 'mark_cancelled', title: '🚫 Cancelled' }
            ]
          },
          {
            id: 'CUSTOM_REMINDER',
            actions: [
              { id: 'dismiss', title: 'Dismiss' },
              { id: 'reschedule', title: 'Reschedule' }
            ]
          }
        ]
      });

      if (!listenersAttached.current) {
        listenersAttached.current = true;
        LocalNotifications.addListener('localNotificationActionPerformed', async (notificationAction) => {
          const { actionId, notification } = notificationAction;
          const data = notification.extra;
          
          if (actionId === 'mark_present' || actionId === 'mark_absent' || actionId === 'mark_cancelled') {
            const status = actionId.replace('mark_', '');
            await db.attendance.add({
              subjectId: data.subjectId as string,
              date: new Date().toISOString().split('T')[0],
              status: status as any,
              timestamp: Date.now()
            });
          } else if (actionId === 'reschedule' && data?.reminderId) {
            window.location.href = `/reminders?edit=${data.reminderId}`;
          }
        });
        
        // FCM Native Registration
        PushNotifications.addListener('registration', (token) => {
          db.users.savePushToken(token.value, Capacitor.getPlatform() as any);
        });

        PushNotifications.addListener('registrationError', (error) => {
          console.error('Error on registration: ' + JSON.stringify(error));
        });

        await PushNotifications.register();
      }
    };

    const setupWebPush = async () => {
      if (Capacitor.isNativePlatform() || !messaging) return;
      try {
        if ('Notification' in window) {
          let permission = Notification.permission;
          if (permission !== 'granted' && notificationsEnabled) {
            permission = await Notification.requestPermission();
          }
          if (permission === 'granted') {
            const serviceWorkerRegistration = await navigator.serviceWorker.ready;
            const currentToken = await getToken(messaging, { 
              vapidKey: 'BP8FU95-CTnnFZuKhAe7ZgdLdGYJdIMt1-wAk-Fqh_tprp9o6sWeqN7jcf5rPp08PWqgAo1ucdZVEriZaR-kfL8',
              serviceWorkerRegistration: serviceWorkerRegistration
            });
            if (currentToken) {
              console.log('[FCM] Registered push token:', currentToken.substring(0, 15) + '...');
              await db.users.savePushToken(currentToken, 'web');
            }
          }
        }
      } catch (err) {
        console.error('An error occurred while retrieving token: ', err);
      }
    };

    setupNativeNotifications();
    setupWebPush();
  }, [user, notificationsEnabled]);

  useEffect(() => {
    if (!notificationsEnabled || !timetable || !subjects) return

    const triggerNotification = (window as any).triggerTestNotification

    const checkNotifications = async () => {
      const now = new Date()
      const currentDay = now.getDay()
      const todayISO = now.toISOString().split('T')[0]
      const currentMinutes = now.getHours() * 60 + now.getMinutes()
      const timeToMinutes = (timeStr: string) => {
        if (!timeStr) return -1
        const [h, m] = timeStr.split(':').map(Number)
        return h * 60 + m
      }
      
      const todayClasses = timetable.filter(t => t.dayOfWeek === currentDay)
      
      // 1. Morning Notification (08:00 AM)
      if (autoMorningEnabled && currentMinutes >= timeToMinutes(morningTime)) {
        const lastMorningNotification = localStorage.getItem('lastMorningNotification')
        if (lastMorningNotification !== todayISO) {
          if (todayClasses.length > 0) {
            const classDetails = todayClasses.map(c => {
              const s = subjects.find(sub => sub.id === c.subjectId)
              return `${s?.name || 'Unknown'} at ${c.startTime}`
            }).join(', ')
            
            triggerNotification(
              'Good Morning! 🌅',
              `You have ${todayClasses.length} class${todayClasses.length > 1 ? 'es' : ''} today: ${classDetails}.`,
              'MORNING_SUMMARY'
            )
          }
          localStorage.setItem('lastMorningNotification', todayISO)
        }
      }

      // 2. 5-Minute Before Class Reminder
      if (autoPreClassEnabled) {
        todayClasses.forEach(entry => {
          const subject = subjects.find(s => s.id === entry.subjectId)
          if (!subject) return

          const beforeKey = `before_${entry.id}_${todayISO}`
          const startMinutes = timeToMinutes(entry.startTime)
          const remindMinutes = startMinutes - 5

          // If current time is 5 minutes before class and we haven't asked today
          if (currentMinutes >= remindMinutes && currentMinutes < startMinutes && !localStorage.getItem(beforeKey)) {
            const roomText = entry.room ? ` in Room ${entry.room}` : ''
            triggerNotification(
              `Upcoming Class: ${subject.name} ⏰`,
              `Your ${subject.name} class starts in 5 minutes (${entry.startTime})${roomText}!`,
              'BEFORE_CLASS',
              { 
                userId: user?.uid,
                subjectId: subject.id, 
                date: todayISO,
                type: 'BEFORE_CLASS' 
              }
            )
            localStorage.setItem(beforeKey, 'true')
          }
        })
      }

      // 3. Shift 1 Wrap-Up (01:00 PM / 13:00)
      const shift1Classes = todayClasses.filter(c => timeToMinutes(c.startTime) < 13 * 60)
      if (autoShift1Enabled && shift1Classes.length > 0 && currentMinutes >= timeToMinutes(shift1Time)) {
        const lastShift1Key = `lastShift1_${todayISO}`
        if (!localStorage.getItem(lastShift1Key)) {
          triggerNotification(
            'Shift 1 Completed! ☀️',
            `Your morning classes (${shift1Classes.length}) have ended. Tap to mark your attendance.`,
            'SHIFT_WRAPUP',
            { shift: '1', date: todayISO }
          )
          localStorage.setItem(lastShift1Key, 'true')
        }
      }

      // 4. Shift 2 Wrap-Up (06:00 PM / 18:00)
      const shift2Classes = todayClasses.filter(c => {
        const start = timeToMinutes(c.startTime)
        return start >= 13 * 60 && start <= 18 * 60
      })
      if (autoShift2Enabled && shift2Classes.length > 0 && currentMinutes >= timeToMinutes(shift2Time)) {
        const lastShift2Key = `lastShift2_${todayISO}`
        if (!localStorage.getItem(lastShift2Key)) {
          triggerNotification(
            'Shift 2 Completed! 🌤️',
            `Your afternoon classes (${shift2Classes.length}) have ended. Tap to mark your attendance.`,
            'SHIFT_WRAPUP',
            { shift: '2', date: todayISO }
          )
          localStorage.setItem(lastShift2Key, 'true')
        }
      }

      // 5. Evening Wrap-Up Notification (09:00 PM / 21:00)
      if (autoEveningEnabled && currentMinutes >= timeToMinutes(eveningTime)) {
        const lastEveningNotification = localStorage.getItem('lastEveningNotification')
        if (lastEveningNotification !== todayISO) {
          const scheduledCount = todayClasses.length
          const attendedRecords = attendance?.filter(a => a.date === todayISO && a.status === 'present') || []
          const attendedCount = attendedRecords.length
          let message = `You attended 0 out of ${scheduledCount} scheduled classes today.`
          
          if (attendedCount > 0) {
            const attendedNames = attendedRecords.map(r => {
              const s = subjects.find(sub => sub.id === r.subjectId)
              return s?.name || 'Unknown'
            })
            const uniqueNames = Array.from(new Set(attendedNames)).join(', ')
            message = `You attended ${attendedCount} out of ${scheduledCount} scheduled class${scheduledCount !== 1 ? 'es' : ''} today (${uniqueNames}).`
          }

          triggerNotification('Daily Wrap-Up 🌙', message, 'DAILY_WRAPUP')
          localStorage.setItem('lastEveningNotification', todayISO)
        }
      }

      // 6. Custom Reminders
      const customNotes = await (db.customNotifications.where('status') as any).equals('pending').toArray()
      for (const note of customNotes) {
        if (note.scheduledDate === todayISO && currentMinutes >= timeToMinutes(note.scheduledTime)) {
          let body = note.body;
          if (note.subjectId) {
            const subj = subjects.find(s => s.id === note.subjectId);
            if (subj) body = `[${subj.name}] ${body}`;
          }
          triggerNotification(note.title, body, 'CUSTOM_REMINDER', { reminderId: note.id })
          await db.customNotifications.update(note.id!, { status: 'sent' })
        } else if (note.scheduledDate < todayISO) {
          await db.customNotifications.update(note.id!, { status: 'sent' })
        }
      }
    }

    const interval = setInterval(checkNotifications, 60000) // Check every minute
    checkNotifications() // Initial check

    return () => clearInterval(interval)
  }, [notificationsEnabled, timetable, subjects, autoMorningEnabled, morningTime, autoPreClassEnabled, autoShift1Enabled, shift1Time, autoShift2Enabled, shift2Time, autoEveningEnabled, eveningTime, attendance])

  const existingRecord = inAppNotice?.subjectId && attendance
    ? attendance.find(a => a.subjectId === inAppNotice.subjectId && a.date === (inAppNotice.date || new Date().toISOString().split('T')[0]))
    : null;

  // Filter classes for currently active shift modal
  const targetShiftClasses = timetable && shiftModal ? timetable.filter(t => {
    const currentDay = new Date().getDay();
    if (t.dayOfWeek !== currentDay) return false;
    const [h, m] = t.startTime.split(':').map(Number);
    const startMins = h * 60 + m;
    if (shiftModal.shift === '1') return startMins < 13 * 60;
    return startMins >= 13 * 60 && startMins <= 18 * 60;
  }) : [];

  return (
    <>
      {/* Shift Wrap-up Batch Attendance Modal */}
      <Dialog open={!!shiftModal} onClose={() => setShiftModal(null)}>
        {shiftModal && (
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <h2 className="text-xl font-bold tracking-tight text-foreground">
                Shift {shiftModal.shift} Attendance {shiftModal.shift === '1' ? '☀️' : '🌤️'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {shiftModal.shift === '1' ? 'Morning Shift (09:00 AM - 01:00 PM)' : 'Afternoon Shift (02:00 PM - 06:00 PM)'}
              </p>
            </div>

            {targetShiftClasses.length === 0 ? (
              <div className="text-center py-6 text-sm text-muted-foreground">
                No classes found for this shift today.
              </div>
            ) : (
              <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
                {targetShiftClasses.map(entry => {
                  const subject = subjects?.find(s => s.id === entry.subjectId);
                  const existing = attendance?.find(a => a.subjectId === entry.subjectId && a.date === shiftModal.date);
                  const selected = shiftSelections[entry.subjectId] || existing?.status;

                  return (
                    <div key={entry.id} className="p-3 rounded-xl border border-border bg-card flex flex-col gap-2.5 shadow-sm">
                      <div className="flex justify-between items-center">
                        <div>
                          <h4 className="font-bold text-sm text-foreground">{subject?.name || 'Class'}</h4>
                          <span className="text-xs text-muted-foreground">{entry.startTime} - {entry.endTime}</span>
                        </div>
                        {existing && (
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                            existing.status === 'present' ? 'bg-green-500/20 text-green-500' : 'bg-red-500/20 text-red-500'
                          }`}>
                            Saved: {existing.status}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Button 
                          type="button"
                          size="sm"
                          onClick={() => setShiftSelections(prev => ({ ...prev, [entry.subjectId]: 'present' }))}
                          className={`h-9 font-bold text-xs transition-all ${
                            selected === 'present' 
                              ? 'bg-[#17c92b] text-white hover:bg-[#17c92b]/90 shadow-sm' 
                              : 'bg-transparent text-green-500 hover:bg-green-500/10 border border-green-500/30'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 mr-1" /> Present
                        </Button>
                        <Button 
                          type="button"
                          size="sm"
                          onClick={() => setShiftSelections(prev => ({ ...prev, [entry.subjectId]: 'absent' }))}
                          className={`h-9 font-bold text-xs transition-all ${
                            selected === 'absent' 
                              ? 'bg-[#e84141] text-white hover:bg-[#e84141]/90 shadow-sm' 
                              : 'bg-transparent text-red-500 hover:bg-red-500/10 border border-red-500/30'
                          }`}
                        >
                          <X className="w-3.5 h-3.5 mr-1" /> Absent
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={() => setShiftModal(null)} className="flex-1 h-11 border-border font-medium">
                Close
              </Button>
              {targetShiftClasses.length > 0 && (
                <Button onClick={handleSaveShiftAttendance} className="flex-1 h-11 font-bold bg-[#17c92b] hover:bg-[#17c92b]/90 text-white shadow-sm">
                  Save All
                </Button>
              )}
            </div>
          </div>
        )}
      </Dialog>

      {/* Single Prompt / Test Notice Dialog */}
      <Dialog open={!!inAppNotice} onClose={() => setInAppNotice(null)}>
        {inAppNotice && (
          <div className="flex flex-col items-center text-center space-y-4">
            
            {inAppNotice.actionTypeId === 'AFTER_CLASS' ? (
              <div className="bg-primary/10 p-4 rounded-full text-primary mb-2">
                <Check className="w-8 h-8" />
              </div>
            ) : (
              <div className="bg-blue-500/10 p-4 rounded-full text-blue-500 mb-2">
                <BellRing className="w-8 h-8 animate-pulse" />
              </div>
            )}
            
            <h2 className="text-2xl font-bold tracking-tight">{inAppNotice.title}</h2>
            <p className="text-muted-foreground">{inAppNotice.body}</p>

            {existingRecord && inAppNotice.actionTypeId === 'AFTER_CLASS' && (
              <div className="w-full p-2.5 bg-muted/60 border border-border/50 rounded-xl text-sm text-foreground flex items-center justify-center gap-2">
                <span>Your answer:</span>
                <span className={`font-bold uppercase px-2 py-0.5 rounded text-xs ${
                  existingRecord.status === 'present' ? 'bg-green-500/20 text-green-500' :
                  existingRecord.status === 'absent' ? 'bg-red-500/20 text-red-500' :
                  'bg-muted text-muted-foreground'
                }`}>
                  {existingRecord.status}
                </span>
              </div>
            )}
            
            {inAppNotice.actionTypeId === 'AFTER_CLASS' ? (
              <div className="flex flex-col w-full gap-3 mt-4">
                <Button 
                  onClick={() => handlePollResponse('present')} 
                  variant="outline" 
                  className={`w-full h-12 font-bold text-lg border-border transition-all ${
                    existingRecord?.status === 'present' 
                      ? 'bg-green-500 text-white hover:bg-green-600 border-green-500 shadow-md' 
                      : 'bg-transparent hover:bg-green-500/10 text-green-500'
                  }`}
                >
                  <Check className="w-5 h-5 mr-2" /> Present
                </Button>
                <Button 
                  onClick={() => handlePollResponse('absent')} 
                  variant="outline" 
                  className={`w-full h-12 font-bold text-lg border-border transition-all ${
                    existingRecord?.status === 'absent' 
                      ? 'bg-red-500 text-white hover:bg-red-600 border-red-500 shadow-md' 
                      : 'bg-transparent hover:bg-red-500/10 text-red-500'
                  }`}
                >
                  <X className="w-5 h-5 mr-2" /> Absent
                </Button>
                <Button onClick={() => handlePollResponse('cancelled')} variant="outline" className="w-full h-10 bg-transparent hover:bg-accent text-muted-foreground hover:text-foreground text-sm border-border">
                  Class Cancelled
                </Button>
              </div>
            ) : inAppNotice.actionTypeId === 'CUSTOM_REMINDER' ? (
              <div className="flex w-full gap-3 mt-6">
                <Button onClick={() => setInAppNotice(null)} variant="outline" className="flex-1 h-12 font-bold border-border">
                  Dismiss
                </Button>
                <Button 
                  onClick={() => {
                    const id = inAppNotice.reminderId;
                    setInAppNotice(null);
                    if (id) {
                      window.location.href = `/reminders?edit=${id}`;
                    }
                  }} 
                  className="flex-1 h-12 font-bold bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  Reschedule
                </Button>
              </div>
            ) : (
              <div className="w-full mt-6">
                <Button onClick={() => setInAppNotice(null)} className="w-full h-12 font-bold text-lg">
                  Dismiss
                </Button>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </>
  )
}
