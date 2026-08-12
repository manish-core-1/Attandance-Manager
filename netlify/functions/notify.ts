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

      const now = new Date();
      const currentDay = now.getDay();
      const todayISO = now.toISOString().split('T')[0];
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      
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
      
      // TODO: Implement similar logic for morning/evening summaries using Firebase data
      // For morning/evening summary, you would need to store the user's Settings in Firestore as well.
      // Currently settings (like morningTime) are only in localstorage (Zustand).
    }

    return new Response(`Cron completed. Sent ${sentCount} notifications.`, { status: 200 });
  } catch (error: any) {
    console.error("Cron Error: ", error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}

// Temporarily commented out for debugging so the button works
// export const config: Config = {
//   schedule: "*/5 * * * *",
// };
