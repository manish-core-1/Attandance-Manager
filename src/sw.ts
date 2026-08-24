/// <reference lib="webworker" />
import { precacheAndRoute } from 'workbox-precaching'

declare let self: ServiceWorkerGlobalScope

precacheAndRoute(self.__WB_MANIFEST)

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  
  const action = event.action
  const data = event.notification.data
  
  if (action === 'mark_present' || action === 'mark_absent' || action === 'mark_cancelled') {
    const status = action.replace('mark_', '')
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clientList) => {
        // Try to find an open window and send a message
        for (const client of clientList) {
          client.postMessage({ type: 'ATTENDANCE_ACTION', status, subjectId: data.subjectId })
          return; // Don't focus automatically unless they click the main body
        }
        // If no window is open, open one with query params so the app can process it
        if (self.clients.openWindow) return self.clients.openWindow(`/?action=${status}&subjectId=${data.subjectId}`)
      })
    )
  } else if (action === 'reschedule' && data?.reminderId) {
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({ type: 'RESCHEDULE_REMINDER', reminderId: data.reminderId });
          if ('focus' in client) return client.focus();
        }
        if (self.clients.openWindow) return self.clients.openWindow(`/?action=reschedule_reminder&reminderId=${data.reminderId}`);
      })
    );
  } else if (action === 'dismiss') {
    // Dismiss action: simply closed
  } else if (action && action.startsWith('custom_')) {
    const responseOpt = action.replace('custom_', '')
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({ type: 'CHAT_ACTION', response: responseOpt })
          return;
        }
        if (self.clients.openWindow) return self.clients.openWindow(`/?chatAction=${responseOpt}`)
      })
    )
  } else {
    // Focus or open the app
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) return client.focus()
        }
        if (self.clients.openWindow) return self.clients.openWindow('/')
      })
    )
  }
})
