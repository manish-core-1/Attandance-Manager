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
    // Record attendance directly into IndexedDB without opening the app
    event.waitUntil(
      new Promise((resolve, reject) => {
        const request = indexedDB.open('SmartAttendanceDB')
        request.onsuccess = (e: any) => {
          const db = e.target.result
          const tx = db.transaction('attendance', 'readwrite')
          const store = tx.objectStore('attendance')
          store.add({
            subjectId: data.subjectId,
            date: new Date().toISOString().split('T')[0],
            status: status,
            timestamp: Date.now()
          })
          tx.oncomplete = () => {
            self.clients.matchAll().then(clients => {
              clients.forEach(client => client.postMessage({ type: 'ATTENDANCE_UPDATED' }))
            })
            resolve(true)
          }
          tx.onerror = () => reject()
        }
      })
    )
  } else if (action && action.startsWith('custom_')) {
    const responseOpt = action.replace('custom_', '')
    event.waitUntil(
      new Promise((resolve, reject) => {
        const request = indexedDB.open('SmartAttendanceDB')
        request.onsuccess = (e: any) => {
          const db = e.target.result
          const tx = db.transaction('chatMessages', 'readwrite')
          const store = tx.objectStore('chatMessages')
          store.add({
            text: `(Responded via Notification): ${responseOpt}`,
            sender: 'user',
            timestamp: Date.now()
          })
          tx.oncomplete = () => {
            self.clients.matchAll().then(clients => {
              clients.forEach(client => client.postMessage({ type: 'CHAT_UPDATED' }))
            })
            resolve(true)
          }
          tx.onerror = () => reject()
        }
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
