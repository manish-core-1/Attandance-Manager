import { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, addDoc, updateDoc, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { db as firestore } from './firebase';
import { useSettingsStore } from './store';

export interface Subject {
  id?: string;
  userId: string;
  name: string;
  targetPercentage: number;
  createdAt: number;
}

export interface AttendanceRecord {
  id?: string;
  userId: string;
  subjectId: string;
  date: string;
  status: 'present' | 'absent' | 'cancelled';
  timestamp: number;
  pollId?: string;
}

export interface TimetableEntry {
  id?: string;
  userId: string;
  subjectId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room?: string;
}

export interface CustomNotification {
  id?: string;
  userId: string;
  title: string;
  body: string;
  scheduledTime: string;
  scheduledDate: string;
  subjectId?: string;
  status: 'pending' | 'sent';
  options?: string[];
}

export interface ChatMessage {
  id?: string;
  userId: string;
  text: string;
  sender: 'user' | 'bot';
  timestamp: number;
}

// Custom hook to replace useLiveQuery from dexie-react-hooks
export function useLiveQuery<T>(collectionName: string) {
  const [data, setData] = useState<T[] | undefined>(undefined);
  const user = useSettingsStore(state => state.user);

  useEffect(() => {
    if (!user) {
      setData(undefined);
      return;
    }

    const q = query(collection(firestore, collectionName), where("userId", "==", user.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const results = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as unknown as T[];
      setData(results);
    });

    return () => unsubscribe();
  }, [collectionName, user]);

  return data;
}

// Helper DB object to mock Dexie's API for easy migration
export const db = {
  subjects: {
    add: async (data: Omit<Subject, 'id' | 'userId'>) => {
      const user = useSettingsStore.getState().user;
      if (!user) throw new Error("Must be logged in");
      const docRef = await addDoc(collection(firestore, 'subjects'), { ...data, userId: user.uid });
      return docRef.id;
    },
    update: async (id: string, data: Partial<Subject>) => {
      await updateDoc(doc(firestore, 'subjects', id), data);
    },
    delete: async (id: string) => {
      await deleteDoc(doc(firestore, 'subjects', id));
    },
    toArray: async () => {
      const user = useSettingsStore.getState().user;
      if (!user) return [];
      const q = query(collection(firestore, 'subjects'), where("userId", "==", user.uid));
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as Subject));
    }
  },
  attendance: {
    add: async (data: Omit<AttendanceRecord, 'id' | 'userId'>) => {
      const user = useSettingsStore.getState().user;
      if (!user) throw new Error("Must be logged in");

      // Idempotent upsert: check if record already exists for this date and subject
      const q = query(
        collection(firestore, 'attendance'),
        where("userId", "==", user.uid),
        where("subjectId", "==", data.subjectId),
        where("date", "==", data.date)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const existingDoc = snap.docs[0];
        await updateDoc(existingDoc.ref, {
          status: data.status,
          timestamp: data.timestamp || Date.now(),
          ...(data.pollId ? { pollId: data.pollId } : {})
        });
        return existingDoc.id;
      }

      const docRef = await addDoc(collection(firestore, 'attendance'), { ...data, userId: user.uid });
      return docRef.id;
    },
    bulkAdd: async (dataArray: Omit<AttendanceRecord, 'id' | 'userId'>[]) => {
      const user = useSettingsStore.getState().user;
      if (!user) throw new Error("Must be logged in");
      for (const data of dataArray) {
        await addDoc(collection(firestore, 'attendance'), { ...data, userId: user.uid });
      }
    },
    delete: async (id: string) => {
      await deleteDoc(doc(firestore, 'attendance', id));
    },
    toArray: async () => {
      const user = useSettingsStore.getState().user;
      if (!user) return [];
      const q = query(collection(firestore, 'attendance'), where("userId", "==", user.uid));
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as AttendanceRecord));
    },
    where: (conditions: { subjectId: string }) => ({
      delete: async () => {
        const user = useSettingsStore.getState().user;
        if (!user) return;
        const q = query(collection(firestore, 'attendance'), where("userId", "==", user.uid), where("subjectId", "==", conditions.subjectId));
        const snap = await getDocs(q);
        for (const d of snap.docs) {
          await deleteDoc(d.ref);
        }
      }
    })
  },
  timetable: {
    add: async (data: Omit<TimetableEntry, 'id' | 'userId'>) => {
      const user = useSettingsStore.getState().user;
      if (!user) throw new Error("Must be logged in");
      const docRef = await addDoc(collection(firestore, 'timetable'), { ...data, userId: user.uid });
      return docRef.id;
    },
    update: async (id: string, data: Partial<TimetableEntry>) => {
      await updateDoc(doc(firestore, 'timetable', id), data);
    },
    delete: async (id: string) => {
      await deleteDoc(doc(firestore, 'timetable', id));
    },
    toArray: async () => {
      const user = useSettingsStore.getState().user;
      if (!user) return [];
      const q = query(collection(firestore, 'timetable'), where("userId", "==", user.uid));
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as TimetableEntry));
    },
    where: (conditions: { subjectId: string }) => ({
      delete: async () => {
        const user = useSettingsStore.getState().user;
        if (!user) return;
        const q = query(collection(firestore, 'timetable'), where("userId", "==", user.uid), where("subjectId", "==", conditions.subjectId));
        const snap = await getDocs(q);
        for (const d of snap.docs) {
          await deleteDoc(d.ref);
        }
      }
    })
  },
  customNotifications: {
    add: async (data: Omit<CustomNotification, 'id' | 'userId'>) => {
      const user = useSettingsStore.getState().user;
      if (!user) throw new Error("Must be logged in");
      const docRef = await addDoc(collection(firestore, 'customNotifications'), { ...data, userId: user.uid });
      return docRef.id;
    },
    update: async (id: string, data: Partial<CustomNotification>) => {
      await updateDoc(doc(firestore, 'customNotifications', id), data);
    },
    delete: async (id: string) => {
      await deleteDoc(doc(firestore, 'customNotifications', id));
    },
    toArray: async () => {
      const user = useSettingsStore.getState().user;
      if (!user) return [];
      const q = query(collection(firestore, 'customNotifications'), where("userId", "==", user.uid));
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ id: d.id, ...d.data() } as CustomNotification));
    },
    where: (fieldOrCondition: string | { subjectId: string }) => {
      if (typeof fieldOrCondition === 'string') {
        return {
          equals: (value: any) => ({
            toArray: async () => {
              const user = useSettingsStore.getState().user;
              if (!user) return [];
              const q = query(collection(firestore, 'customNotifications'), where("userId", "==", user.uid), where(fieldOrCondition, "==", value));
              const snap = await getDocs(q);
              return snap.docs.map(d => ({ id: d.id, ...d.data() } as CustomNotification));
            }
          })
        };
      } else {
        return {
          delete: async () => {
            const user = useSettingsStore.getState().user;
            if (!user) return;
            const q = query(collection(firestore, 'customNotifications'), where("userId", "==", user.uid), where("subjectId", "==", fieldOrCondition.subjectId));
            const snap = await getDocs(q);
            for (const d of snap.docs) {
              await deleteDoc(d.ref);
            }
          }
        };
      }
    }
  },
  chatMessages: {
    add: async (data: Omit<ChatMessage, 'id' | 'userId'>) => {
      const user = useSettingsStore.getState().user;
      if (!user) throw new Error("Must be logged in");
      const docRef = await addDoc(collection(firestore, 'chatMessages'), { ...data, userId: user.uid });
      return docRef.id;
    },
    orderBy: (field: string) => ({
      toArray: async () => {
        const user = useSettingsStore.getState().user;
        if (!user) return [];
        // Note: Firestore requires an index for ordering with equality filters, but we can do it client side for mock Dexie
        const q = query(collection(firestore, 'chatMessages'), where("userId", "==", user.uid));
        const snap = await getDocs(q);
        const docs = snap.docs.map(d => ({ id: d.id, ...d.data() } as ChatMessage));
        return docs.sort((a: any, b: any) => a[field] - b[field]);
      }
    })
  },
  users: {
    savePushToken: async (token: string, platform: 'web' | 'android' | 'ios') => {
      const user = useSettingsStore.getState().user;
      if (!user) return;
      
      const docRef = doc(firestore, 'users', user.uid);
      
      // Use merge: true to avoid overwriting existing pushTokens
      await setDoc(docRef, {
        pushTokens: {
          [token]: {
            platform,
            updatedAt: Date.now()
          }
        }
      }, { merge: true });
    }
  }
};
