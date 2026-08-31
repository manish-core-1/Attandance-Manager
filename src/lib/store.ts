import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User } from 'firebase/auth';

interface SettingsState {
  theme: 'light' | 'dark' | 'system';
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  notificationsEnabled: boolean;
  setNotificationsEnabled: (enabled: boolean) => void;
  
  user: User | null;
  setUser: (user: User | null) => void;

  autoMorningEnabled: boolean;
  setAutoMorningEnabled: (enabled: boolean) => void;
  morningTime: string;
  setMorningTime: (time: string) => void;

  autoPreClassEnabled: boolean;
  setAutoPreClassEnabled: (enabled: boolean) => void;

  autoShift1Enabled: boolean;
  setAutoShift1Enabled: (enabled: boolean) => void;
  shift1Time: string;
  setShift1Time: (time: string) => void;

  autoShift2Enabled: boolean;
  setAutoShift2Enabled: (enabled: boolean) => void;
  shift2Time: string;
  setShift2Time: (time: string) => void;

  autoEveningEnabled: boolean;
  setAutoEveningEnabled: (enabled: boolean) => void;
  eveningTime: string;
  setEveningTime: (time: string) => void;

  alarmSoundEnabled: boolean;
  setAlarmSoundEnabled: (enabled: boolean) => void;

  // Kept for backward compatibility
  autoAfterClassEnabled: boolean;
  setAutoAfterClassEnabled: (enabled: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'system',
      setTheme: (theme) => set({ theme }),
      notificationsEnabled: false,
      setNotificationsEnabled: (enabled) => set({ notificationsEnabled: enabled }),
      alarmSoundEnabled: true,
      setAlarmSoundEnabled: (enabled) => set({ alarmSoundEnabled: enabled }),
      user: null,
      setUser: (user) => set({ user }),

      autoMorningEnabled: true,
      setAutoMorningEnabled: (enabled) => set({ autoMorningEnabled: enabled }),
      morningTime: '08:00',
      setMorningTime: (time) => set({ morningTime: time }),

      autoPreClassEnabled: true,
      setAutoPreClassEnabled: (enabled) => set({ autoPreClassEnabled: enabled }),

      autoShift1Enabled: true,
      setAutoShift1Enabled: (enabled) => set({ autoShift1Enabled: enabled }),
      shift1Time: '13:00',
      setShift1Time: (time) => set({ shift1Time: time }),

      autoShift2Enabled: true,
      setAutoShift2Enabled: (enabled) => set({ autoShift2Enabled: enabled }),
      shift2Time: '18:00',
      setShift2Time: (time) => set({ shift2Time: time }),

      autoEveningEnabled: true,
      setAutoEveningEnabled: (enabled) => set({ autoEveningEnabled: enabled }),
      eveningTime: '21:00',
      setEveningTime: (time) => set({ eveningTime: time }),

      autoAfterClassEnabled: true,
      setAutoAfterClassEnabled: (enabled) => set({ autoAfterClassEnabled: enabled }),
    }),
    {
      name: 'attendance-settings',
      partialize: (state) => {
        const { user, ...rest } = state;
        return rest;
      },
    }
  )
);
