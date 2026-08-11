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

  autoEveningEnabled: boolean;
  setAutoEveningEnabled: (enabled: boolean) => void;
  eveningTime: string;
  setEveningTime: (time: string) => void;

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
      user: null,
      setUser: (user) => set({ user }),

      autoMorningEnabled: true,
      setAutoMorningEnabled: (enabled) => set({ autoMorningEnabled: enabled }),
      morningTime: '08:00',
      setMorningTime: (time) => set({ morningTime: time }),

      autoEveningEnabled: true,
      setAutoEveningEnabled: (enabled) => set({ autoEveningEnabled: enabled }),
      eveningTime: '20:00',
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
