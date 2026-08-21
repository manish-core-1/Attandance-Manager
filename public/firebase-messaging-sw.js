importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyBvPQfcN2jSE4r5MvGv5CilHdlv3_L7QvI",
  authDomain: "attendance-c4b18.firebaseapp.com",
  projectId: "attendance-c4b18",
  storageBucket: "attendance-c4b18.firebasestorage.app",
  messagingSenderId: "87331668171",
  appId: "1:87331668171:web:484b50aa3e9f8832ae5b4e"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  
  const notificationTitle = payload.notification?.title || payload.data?.title || 'Notification';
  
  let actions = [];
  if (payload.data?.actions) {
    try {
      actions = JSON.parse(payload.data.actions);
    } catch(e) {}
  }

  const notificationOptions = {
    body: payload.notification?.body || payload.data?.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    data: payload.data, // Important so sw.ts can read data.subjectId
    actions: actions
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  
  const action = event.action;
  const data = event.notification.data;
  
  if (action === 'mark_present' || action === 'mark_absent' || action === 'mark_cancelled') {
    const status = action.replace('mark_', '');
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({ type: 'ATTENDANCE_ACTION', status, subjectId: data.subjectId });
          return;
        }
        if (self.clients.openWindow) return self.clients.openWindow(`/?action=${status}&subjectId=${data.subjectId}`);
      })
    );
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
    // Do nothing, already closed
  } else {
    // Clicked main body, open app and show modal
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({ type: 'SHOW_PROMPT', subjectId: data?.subjectId, title: event.notification.title, body: event.notification.body });
          if ('focus' in client) return client.focus();
        }
        if (self.clients.openWindow) {
           const subjectIdParam = data?.subjectId ? `&subjectId=${data.subjectId}` : '';
           return self.clients.openWindow(`/?showPrompt=true${subjectIdParam}&title=${encodeURIComponent(event.notification.title)}&body=${encodeURIComponent(event.notification.body)}`);
        }
      })
    );
  }
});
