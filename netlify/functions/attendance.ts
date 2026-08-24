import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

// Initialize Firebase Admin (Only once)
if (!getApps().length) {
  try {
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
      }),
    });
  } catch (error) {
    console.error('Firebase Admin initialization error', error);
  }
}

const db = getFirestore();

export default async function handler(req: Request) {
  // Support CORS for preflight or cross-origin calls
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
    });
  }

  try {
    // 1. Submit/Update Attendance Response (from Service Worker or In-App)
    if (req.method === 'POST') {
      const body = await req.json();
      const { pollId, userId, subjectId, date, status } = body;

      if (!subjectId || !status) {
        return new Response(JSON.stringify({ error: 'Missing required parameters: subjectId and status' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        });
      }

      const attendanceDate = date || new Date().toISOString().split('T')[0];
      const validStatus: 'present' | 'absent' | 'cancelled' = 
        status === 'present' || status === 'absent' || status === 'cancelled'
          ? status
          : (status === 'yes' ? 'present' : 'absent');

      const targetPollId = pollId || `poll_${subjectId}_${attendanceDate}`;

      console.log(`[attendance API] Processing action: ${validStatus}, pollId: ${targetPollId}, subjectId: ${subjectId}, date: ${attendanceDate}`);

      // Idempotency: Check if record for this pollId or (userId + subjectId + date) already exists
      let existingDocRef: FirebaseFirestore.DocumentReference | null = null;
      let existingUserId = userId;

      if (targetPollId) {
        const pollQuery = await db.collection('attendance').where('pollId', '==', targetPollId).get();
        if (!pollQuery.empty) {
          existingDocRef = pollQuery.docs[0].ref;
          existingUserId = pollQuery.docs[0].data().userId || existingUserId;
        }
      }

      if (!existingDocRef && userId) {
        const userQuery = await db.collection('attendance')
          .where('userId', '==', userId)
          .where('subjectId', '==', subjectId)
          .where('date', '==', attendanceDate)
          .get();
        if (!userQuery.empty) {
          existingDocRef = userQuery.docs[0].ref;
        }
      }

      if (existingDocRef) {
        // Update existing record idempotently
        await existingDocRef.update({
          status: validStatus,
          timestamp: Date.now(),
          pollId: targetPollId,
        });
        console.log(`[attendance API] Successfully updated existing record for pollId: ${targetPollId} -> status: ${validStatus}`);
      } else {
        // Create new record
        const newDoc = await db.collection('attendance').add({
          pollId: targetPollId,
          userId: existingUserId || 'anonymous',
          subjectId,
          date: attendanceDate,
          status: validStatus,
          timestamp: Date.now(),
        });
        console.log(`[attendance API] Successfully created new record ${newDoc.id} for pollId: ${targetPollId} -> status: ${validStatus}`);
      }

      return new Response(JSON.stringify({ 
        success: true, 
        pollId: targetPollId, 
        status: validStatus, 
        date: attendanceDate 
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    // 2. Fetch Poll State
    if (req.method === 'GET') {
      const url = new URL(req.url);
      const pollId = url.searchParams.get('pollId');
      const subjectId = url.searchParams.get('subjectId');
      const date = url.searchParams.get('date') || new Date().toISOString().split('T')[0];
      const userId = url.searchParams.get('userId');

      if (!pollId && (!subjectId || !userId)) {
        return new Response(JSON.stringify({ error: 'Provide pollId or subjectId + userId' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        });
      }

      let record: any = null;

      if (pollId) {
        const pollQuery = await db.collection('attendance').where('pollId', '==', pollId).get();
        if (!pollQuery.empty) {
          record = { id: pollQuery.docs[0].id, ...pollQuery.docs[0].data() };
        }
      }

      if (!record && subjectId && userId) {
        const userQuery = await db.collection('attendance')
          .where('userId', '==', userId)
          .where('subjectId', '==', subjectId)
          .where('date', '==', date)
          .get();
        if (!userQuery.empty) {
          record = { id: userQuery.docs[0].id, ...userQuery.docs[0].data() };
        }
      }

      return new Response(JSON.stringify({ record }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    return new Response('Method Not Allowed', { status: 405 });
  } catch (error: any) {
    console.error('[attendance API error]', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }
}
