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
