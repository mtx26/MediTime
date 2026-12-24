declare module 'firebase/firestore' {
  export const getFirestore: (app?: unknown) => unknown;
}

declare module 'firebase/messaging' {
  export const getMessaging: (app?: unknown) => unknown;
  export const getToken: (messaging: unknown, options?: { vapidKey?: string }) => Promise<string>;
}

