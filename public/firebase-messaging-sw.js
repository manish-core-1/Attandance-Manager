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
  const data = event.notification.data || {};
  const todayISO = data.date || new Date().toISOString().split('T')[0];
  const pollId = data.pollId || (data.subjectId ? `poll_${data.subjectId}_${todayISO}` : '');
  const subjectId = data.subjectId || '';

  // 1. Reschedule action (for custom reminders)
  if (action === 'reschedule' && data.reminderId) {
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({ type: 'RESCHEDULE_REMINDER', reminderId: data.reminderId });
          if ('focus' in client) return client.focus();
        }
        if (self.clients.openWindow) return self.clients.openWindow(`/?action=reschedule_reminder&reminderId=${data.reminderId}`);
      })
    );
    return;
  }
  
  if (action === 'dismiss') {
    return;
  }

  // 2. Shift Wrap-Up Tap
  if (data.type === 'SHIFT_WRAPUP' || data.shift) {
    const shift = data.shift || '1';
    event.waitUntil(
      self.clients.matchAll({ type: 'window' }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({ type: 'SHOW_SHIFT_POLL', shift, date: todayISO });
          if ('focus' in client) return client.focus();
        }
        if (self.clients.openWindow) return self.clients.openWindow(`/?openShift=${shift}&date=${todayISO}`);
      })
    );
    return;
  }

  // 3. Default tap on notification -> Open app directly to poll/subject
  const title = event.notification.title || 'Did you attend the class?';
  const body = event.notification.body || 'Tap to mark your attendance.';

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
        });
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) {
        const params = new URLSearchParams({
          openPoll: 'true',
          pollId: pollId,
          subjectId: subjectId,
          date: todayISO,
          title: title,
          body: body
        });
        return self.clients.openWindow(`/?${params.toString()}`);
      }
    })
  );
});
