import type { Config } from "@netlify/functions";
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

// Initialize Firebase Admin (Only once)
if (!getApps().length) {
  try {
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        // Replace escaped newlines from environment variable
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      }),
    });
  } catch (error) {
    console.error('Firebase Admin initialization error', error);
  }
}

const db = getFirestore();
const messaging = getMessaging();

export default async function handler(req: Request) {
  console.log("Starting notification cron job...");
  
  try {
    const usersSnapshot = await db.collection("users").get();
    let sentCount = 0;

    // Iterate through all users
    for (const userDoc of usersSnapshot.docs) {
      const userData = userDoc.data();
      const userId = userDoc.id;
      
      // Get all active push tokens for this user
      const tokens = Object.keys(userData.pushTokens || {});
      if (tokens.length === 0) continue;

      // Fix Server Timezone: Netlify runs in UTC, user is in IST (UTC+5:30)
      const now = new Date();
      // Add 5.5 hours to UTC time
      const istTime = new Date(now.getTime() + (5.5 * 60 * 60 * 1000));
      const currentDay = istTime.getDay();
      const todayISO = istTime.toISOString().split('T')[0];
      const currentMinutes = istTime.getHours() * 60 + istTime.getMinutes();
      
      // Helper time converter
      const timeToMinutes = (timeStr: string) => {
        if (!timeStr) return -1;
        const [h, m] = timeStr.split(':').map(Number);
        return h * 60 + m;
      };

      // 1. Fetch user's custom notifications
      const pendingNotesSnapshot = await db.collection("customNotifications")
        .where("userId", "==", userId)
        .where("status", "==", "pending")
        .get();

      for (const noteDoc of pendingNotesSnapshot.docs) {
        const note = noteDoc.data();
        if (note.scheduledDate === todayISO && currentMinutes >= timeToMinutes(note.scheduledTime)) {
          let body = note.body;
          if (note.subjectId) {
            const subjectDoc = await db.collection("subjects").doc(note.subjectId).get();
            if (subjectDoc.exists) {
              body = `[${subjectDoc.data()?.name}] ${body}`;
            }
          }

          const message = {
            notification: {
              title: note.title,
              body: body,
            },
            data: {
              type: 'CUSTOM_REMINDER',
              reminderId: noteDoc.id,
              actions: JSON.stringify([
                { action: 'dismiss', title: 'Dismiss' },
                { action: 'reschedule', title: 'Reschedule' }
              ])
            },
            webpush: {
              notification: {
                title: note.title,
                body: body,
                icon: '/pwa-192x192.png',
                badge: '/pwa-192x192.png',
                data: {
                  type: 'CUSTOM_REMINDER',
                  reminderId: noteDoc.id
                },
                actions: [
                  { action: 'dismiss', title: 'Dismiss' },
                  { action: 'reschedule', title: 'Reschedule' }
                ]
              }
            },
            tokens: tokens,
          };
          
          await messaging.sendEachForMulticast(message);
          sentCount++;
          await noteDoc.ref.update({ status: 'sent' });
        } else if (note.scheduledDate < todayISO) {
          await noteDoc.ref.update({ status: 'sent' });
        }
      }

      // Fetch user's timetable for today
      const timetableSnapshot = await db.collection("timetable")
        .where("userId", "==", userId)
        .where("dayOfWeek", "==", currentDay)
        .get();

      const todayClasses = timetableSnapshot.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data() })) as any[];

      // 2. Morning Summary at 08:00 AM
      if (currentMinutes >= 8 * 60 && userData.lastMorningNotification !== todayISO) {
        if (todayClasses.length > 0) {
          const subjectNames: string[] = [];
          for (const c of todayClasses) {
            const subjectDoc = await db.collection("subjects").doc(c.subjectId).get();
            const sName = subjectDoc.exists ? subjectDoc.data()?.name : 'Class';
            subjectNames.push(`${sName} at ${c.startTime}`);
          }

          const message = {
            notification: {
              title: 'Good Morning! 🌅',
              body: `You have ${todayClasses.length} class${todayClasses.length > 1 ? 'es' : ''} today: ${subjectNames.join(', ')}.`,
            },
            data: { type: 'MORNING_SUMMARY', date: todayISO },
            webpush: {
              notification: {
                title: 'Good Morning! 🌅',
                body: `You have ${todayClasses.length} class${todayClasses.length > 1 ? 'es' : ''} today: ${subjectNames.join(', ')}.`,
                icon: '/pwa-192x192.png',
                badge: '/pwa-192x192.png',
                data: { type: 'MORNING_SUMMARY', date: todayISO }
              }
            },
            tokens: tokens,
          };
          await messaging.sendEachForMulticast(message);
          sentCount++;
        }
        await userDoc.ref.update({ lastMorningNotification: todayISO });
      }

      // 3. 5-Minute Pre-Class Alert
      for (const entry of todayClasses) {
        const startMinutes = timeToMinutes(entry.startTime);
        const remindMinutes = startMinutes - 5;

        if (currentMinutes >= remindMinutes && currentMinutes < startMinutes && entry.lastPreClassNotifiedAt !== todayISO) {
          const subjectDoc = await db.collection("subjects").doc(entry.subjectId).get();
          const subjectName = subjectDoc.exists ? subjectDoc.data()?.name : 'Class';
          const roomText = entry.room ? ` in Room ${entry.room}` : '';

          const message = {
            notification: {
              title: `Upcoming Class: ${subjectName} ⏰`,
              body: `Your ${subjectName} class starts in 5 minutes (${entry.startTime})${roomText}!`,
            },
            data: {
              userId: userId,
              subjectId: entry.subjectId,
              date: todayISO,
              type: 'BEFORE_CLASS'
            },
            webpush: {
              notification: {
                title: `Upcoming Class: ${subjectName} ⏰`,
                body: `Your ${subjectName} class starts in 5 minutes (${entry.startTime})${roomText}!`,
                icon: '/pwa-192x192.png',
                badge: '/pwa-192x192.png',
                data: {
                  userId: userId,
                  subjectId: entry.subjectId,
                  date: todayISO,
                  type: 'BEFORE_CLASS'
                }
              }
            },
            tokens: tokens,
          };
          await messaging.sendEachForMulticast(message);
          sentCount++;
          await entry.ref.update({ lastPreClassNotifiedAt: todayISO });
        }
      }

      // 4. Shift 1 Wrap-up (01:00 PM / 13:00) for morning classes (09:00 AM - 01:00 PM)
      const shift1Classes = todayClasses.filter(c => timeToMinutes(c.startTime) < 13 * 60);
      if (shift1Classes.length > 0 && currentMinutes >= 13 * 60 && userData.lastShift1NotifiedAt !== todayISO) {
        const message = {
          notification: {
            title: 'Shift 1 Completed! ☀️',
            body: `Your morning classes (${shift1Classes.length}) have ended. Tap to mark your attendance.`,
          },
          data: { type: 'SHIFT_WRAPUP', shift: '1', date: todayISO },
          webpush: {
            notification: {
              title: 'Shift 1 Completed! ☀️',
              body: `Your morning classes (${shift1Classes.length}) have ended. Tap to mark your attendance.`,
              icon: '/pwa-192x192.png',
              badge: '/pwa-192x192.png',
              data: { type: 'SHIFT_WRAPUP', shift: '1', date: todayISO }
            }
          },
          tokens: tokens,
        };
        await messaging.sendEachForMulticast(message);
        sentCount++;
        await userDoc.ref.update({ lastShift1NotifiedAt: todayISO });
      }

      // 5. Shift 2 Wrap-up (06:00 PM / 18:00) for afternoon classes (02:00 PM - 06:00 PM)
      const shift2Classes = todayClasses.filter(c => {
        const start = timeToMinutes(c.startTime);
        return start >= 13 * 60 && start <= 18 * 60;
      });
      if (shift2Classes.length > 0 && currentMinutes >= 18 * 60 && userData.lastShift2NotifiedAt !== todayISO) {
        const message = {
          notification: {
            title: 'Shift 2 Completed! 🌤️',
            body: `Your afternoon classes (${shift2Classes.length}) have ended. Tap to mark your attendance.`,
          },
          data: { type: 'SHIFT_WRAPUP', shift: '2', date: todayISO },
          webpush: {
            notification: {
              title: 'Shift 2 Completed! 🌤️',
              body: `Your afternoon classes (${shift2Classes.length}) have ended. Tap to mark your attendance.`,
              icon: '/pwa-192x192.png',
              badge: '/pwa-192x192.png',
              data: { type: 'SHIFT_WRAPUP', shift: '2', date: todayISO }
            }
          },
          tokens: tokens,
        };
        await messaging.sendEachForMulticast(message);
        sentCount++;
        await userDoc.ref.update({ lastShift2NotifiedAt: todayISO });
      }

      // 6. Night Daily Wrap-up (09:00 PM / 21:00)
      if (todayClasses.length > 0 && currentMinutes >= 21 * 60 && userData.lastEveningNotifiedAt !== todayISO) {
        const attendanceSnapshot = await db.collection("attendance")
          .where("userId", "==", userId)
          .where("date", "==", todayISO)
          .get();
        
        const attendedRecords = attendanceSnapshot.docs.filter(d => d.data().status === 'present');
        const attendedCount = attendedRecords.length;
        const totalScheduled = todayClasses.length;

        const message = {
          notification: {
            title: 'Daily Wrap-Up 🌙',
            body: `You attended ${attendedCount} out of ${totalScheduled} scheduled class${totalScheduled !== 1 ? 'es' : ''} today.`,
          },
          data: { type: 'DAILY_WRAPUP', date: todayISO },
          webpush: {
            notification: {
              title: 'Daily Wrap-Up 🌙',
              body: `You attended ${attendedCount} out of ${totalScheduled} scheduled class${totalScheduled !== 1 ? 'es' : ''} today.`,
              icon: '/pwa-192x192.png',
              badge: '/pwa-192x192.png',
              data: { type: 'DAILY_WRAPUP', date: todayISO }
            }
          },
          tokens: tokens,
        };
        await messaging.sendEachForMulticast(message);
        sentCount++;
        await userDoc.ref.update({ lastEveningNotifiedAt: todayISO });
      }
    }

    return new Response(`Cron completed. Sent ${sentCount} notifications.`, { status: 200 });
  } catch (error: any) {
    console.error("Cron Error: ", error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}

// Schedule this function to run every 5 minutes
export const config: Config = {
  schedule: "*/5 * * * *",
};
