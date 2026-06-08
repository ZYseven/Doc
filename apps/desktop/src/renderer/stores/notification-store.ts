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

export function notifySuccess(title: string) {
  const id = useNotificationStore.getState().add({ kind: 'success', title });
  setTimeout(() => useNotificationStore.getState().dismiss(id), 5000);
  return id;
}

export function notifyError(title: string) {
  const id = useNotificationStore.getState().add({ kind: 'error', title });
  setTimeout(() => useNotificationStore.getState().dismiss(id), 20000);
  return id;
}

export function notifyWarning(title: string, actionLabel?: string, onAction?: () => void) {
  return useNotificationStore.getState().add({ kind: 'warning', title, actionLabel, onAction });
}

export function notifyInfo(title: string) {
  const id = useNotificationStore.getState().add({ kind: 'info', title });
  setTimeout(() => useNotificationStore.getState().dismiss(id), 5000);
  return id;
}
