/// <reference lib="webworker" />
import { precacheAndRoute } from 'workbox-precaching'

declare let self: ServiceWorkerGlobalScope

precacheAndRoute(self.__WB_MANIFEST)

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  
  const action = event.action
  const data = event.notification.data || {}
  const todayISO = data.date || new Date().toISOString().split('T')[0]
  const pollId = data.pollId || (data.subjectId ? `poll_${data.subjectId}_${todayISO}` : '')
  
  // 1. User clicked Present or Absent action button -> Do NOT open window, update backend directly
  if (action === 'present' || action === 'absent' || action === 'mark_present' || action === 'mark_absent' || action === 'mark_cancelled') {
    const status = action.replace('mark_', '')
    console.log(`[sw.ts] Action button clicked: ${status}, pollId: ${pollId}, subjectId: ${data.subjectId}`)

    event.waitUntil(
      fetch('/.netlify/functions/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pollId: pollId,
          userId: data.userId,
          subjectId: data.subjectId,
          date: todayISO,
          status: status
        })
      })
      .then(async (res) => {
        console.log(`[sw.ts] Attendance API response status: ${res.status}`)
        const clientList = await self.clients.matchAll({ type: 'window' })
        for (const client of clientList) {
          client.postMessage({
            type: 'ATTENDANCE_UPDATED',
            status: status,
            subjectId: data.subjectId,
            pollId: pollId
          })
        }
      })
      .catch(err => {
        console.error('[sw.ts] Failed to submit attendance via SW fetch:', err)
      })
    )
    // App remains CLOSED
    return
  }
  
  // 2. User clicked Reschedule
  if (action === 'reschedule' && data?.reminderId) {
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({ type: 'RESCHEDULE_REMINDER', reminderId: data.reminderId })
          if ('focus' in client) return client.focus()
        }
        if (self.clients.openWindow) return self.clients.openWindow(`/?action=reschedule_reminder&reminderId=${data.reminderId}`)
      })
    )
    return
  }
  
  // 3. User clicked Dismiss
  if (action === 'dismiss') {
    return
  }
  
  // 4. Custom chat options
  if (action && action.startsWith('custom_')) {
    const responseOpt = action.replace('custom_', '')
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({ type: 'CHAT_ACTION', response: responseOpt })
          return
        }
        if (self.clients.openWindow) return self.clients.openWindow(`/?chatAction=${responseOpt}`)
      })
    )
    return
  }
  
  // 5. User clicked Notification Body / Question -> OPEN APP and show in-app poll
  const subjectId = data.subjectId || ''
  const title = event.notification.title || 'Did you attend the class?'
  const body = event.notification.body || 'Did you attend your class today?'

  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((clientList) => {
      for (const client of clientList) {
        client.postMessage({ 
          type: 'SHOW_POLL', 
          pollId: pollId, 
          subjectId: subjectId, 
          date: todayISO, 
          title: title, 
          body: body 
        })
        if ('focus' in client) return client.focus()
      }
      if (self.clients.openWindow) {
        const params = new URLSearchParams({
          openPoll: 'true',
          pollId: pollId,
          subjectId: subjectId,
          date: todayISO,
          title: title,
          body: body
        })
        return self.clients.openWindow(`/?${params.toString()}`)
      }
    })
  )
})
