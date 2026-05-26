import { create } from 'zustand';
import type { ModalType } from '@doc/core/types';

interface ModalStore {
  activeModal: ModalType | null;
  modalPayload: unknown;
  openModal: (type: ModalType, payload?: unknown) => void;
  closeModal: () => void;
}

export const useModalStore = create<ModalStore>((set) => ({
  activeModal: null,
  modalPayload: null,
  openModal: (type, payload) => set({ activeModal: type, modalPayload: payload }),
  closeModal: () => set({ activeModal: null, modalPayload: null }),
}));
