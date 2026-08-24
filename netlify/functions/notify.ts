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
      
      // 1. Fetch user's custom notifications
      const pendingNotesSnapshot = await db.collection("customNotifications")
        .where("userId", "==", userId)
        .where("status", "==", "pending")
        .get();

      // Process Custom Notifications
      for (const noteDoc of pendingNotesSnapshot.docs) {
        const note = noteDoc.data();
        const timeToMinutes = (timeStr: string) => {
          if (!timeStr) return -1;
          const [h, m] = timeStr.split(':').map(Number);
          return h * 60 + m;
        };

        if (note.scheduledDate === todayISO && currentMinutes >= timeToMinutes(note.scheduledTime)) {
          let body = note.body;
          if (note.subjectId) {
            const subjectDoc = await db.collection("subjects").doc(note.subjectId).get();
            if (subjectDoc.exists) {
              body = `[${subjectDoc.data()?.name}] ${body}`;
            }
          }

          // Send to all user tokens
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
            tokens: tokens,
          };
          
          await messaging.sendEachForMulticast(message);
          sentCount++;
          
          // Mark as sent
          await noteDoc.ref.update({ status: 'sent' });
        } else if (note.scheduledDate < todayISO) {
           await noteDoc.ref.update({ status: 'sent' });
        }
      }
      
      // 2. Fetch Timetable for automatic class completion notifications
      const timetableSnapshot = await db.collection("timetable")
        .where("userId", "==", userId)
        .where("dayOfWeek", "==", currentDay)
        .get();

      for (const entryDoc of timetableSnapshot.docs) {
        const entry = entryDoc.data();
        const timeToMinutes = (timeStr: string) => {
          if (!timeStr) return -1;
          const [h, m] = timeStr.split(':').map(Number);
          return h * 60 + m;
        };

        const endMinutes = timeToMinutes(entry.endTime);
        // If class ended, AND we haven't already notified them today
        if (currentMinutes >= endMinutes && entry.lastNotifiedAt !== todayISO) {
          
          const subjectDoc = await db.collection("subjects").doc(entry.subjectId).get();
          const subjectName = subjectDoc.exists ? subjectDoc.data()?.name : 'Class';

          const pollId = `poll_${entry.subjectId}_${todayISO}`;
          const message = {
            notification: {
              title: `Class Ended: ${subjectName}`,
              body: `Did you attend your ${subjectName} class today?`,
            },
            data: {
              pollId: pollId,
              userId: userId,
              subjectId: entry.subjectId,
              date: todayISO,
              type: 'AFTER_CLASS',
              actions: JSON.stringify([
                { action: 'present', title: '✅ Present' },
                { action: 'absent', title: '❌ Absent' }
              ])
            },
            tokens: tokens,
          };
          
          await messaging.sendEachForMulticast(message);
          sentCount++;
          
          // Mark as notified today so it doesn't spam them every 5 mins
          await entryDoc.ref.update({ lastNotifiedAt: todayISO });
        }
      }
      
      // TODO: Implement similar logic for morning/evening summaries using Firebase data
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
