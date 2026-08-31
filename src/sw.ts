/// <reference lib="webworker" />
import { precacheAndRoute } from 'workbox-precaching'

declare let self: ServiceWorkerGlobalScope

precacheAndRoute(self.__WB_MANIFEST)

// Listen for incoming background push events from Firebase Cloud Messaging
self.addEventListener('push', (event: PushEvent) => {
  console.log('[sw.ts] Received background push event', event);
  
  let payload: any = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    try {
      payload = { notification: { body: event.data ? event.data.text() : '' } };
    } catch(err) {}
  }

  const notificationTitle = payload.notification?.title || payload.data?.title || 'Attandance';
  const notificationBody = payload.notification?.body || payload.data?.body || '';
  
  let actions: any[] = [];
  if (payload.data?.actions) {
    try {
      actions = typeof payload.data.actions === 'string' ? JSON.parse(payload.data.actions) : payload.data.actions;
    } catch (e) {}
  }

  const options = {
    body: notificationBody,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    data: payload.data || {},
    actions: actions,
    tag: payload.data?.pollId || payload.data?.type || 'attendance-notification',
    renotify: true
  } as NotificationOptions & { actions: typeof actions };

  event.waitUntil(
    self.registration.showNotification(notificationTitle, options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  
  const action = event.action
  const data = event.notification.data || {}
  const todayISO = data.date || new Date().toISOString().split('T')[0]
  const pollId = data.pollId || (data.subjectId ? `poll_${data.subjectId}_${todayISO}` : '')
  const subjectId = data.subjectId || ''
  
  // 1. Reschedule action (for custom reminders)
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
  
  if (action === 'dismiss') {
    return
  }
  
  // 2. Shift Wrap-Up Tap
  if (data.type === 'SHIFT_WRAPUP' || data.shift) {
    const shift = data.shift || '1'
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({ type: 'SHOW_SHIFT_POLL', shift, date: todayISO })
          if ('focus' in client) return client.focus()
        }
        if (self.clients.openWindow) return self.clients.openWindow(`/?openShift=${shift}&date=${todayISO}`)
      })
    )
    return
  }
  
  // 3. Default tap on notification -> OPEN APP and show in-app poll modal
  const title = event.notification.title || 'Did you attend the class?'
  const body = event.notification.body || 'Tap to mark your attendance.'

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
