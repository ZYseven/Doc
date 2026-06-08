import { create } from 'zustand';

let nextId = 1;

export interface Notification {
  id: string;
  kind: 'success' | 'error' | 'warning' | 'info';
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface NotificationStore {
  notifications: Notification[];
  add: (n: Omit<Notification, 'id'> & { id?: string }) => string;
  dismiss: (id: string) => void;
}

export const useNotificationStore = create<NotificationStore>((set) => ({
  notifications: [],
  add: (n) => {
    const id = n.id ?? `notif_${nextId++}`;
    set((s) => ({ notifications: [...s.notifications, { ...n, id }] }));
    return id;
  },
  dismiss: (id) => set((s) => ({ notifications: s.notifications.filter((x) => x.id !== id) })),
}));
