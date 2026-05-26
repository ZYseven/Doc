/// <reference types="vite/client" />

interface DocApi {
  invoke(channel: string, ...args: unknown[]): Promise<unknown>;
  on(channel: string, callback: (...args: unknown[]) => void): () => void;
}

declare global {
  interface Window {
    docApi: DocApi;
  }
}

export {};
