import { useSyncExternalStore } from 'react';

/** Ekran telefonu: minigry pokazują wtedy układ na jedno stuknięcie, bez przeciągania i przewijania (styles/phone.css). */
export const PHONE_QUERY = '(max-width: 640px)';
const mq = typeof matchMedia !== 'undefined' ? matchMedia(PHONE_QUERY) : null;
export const isNarrow = () => !!mq?.matches;
export const useNarrow = () => useSyncExternalStore((f) => { mq?.addEventListener?.('change', f); return () => mq?.removeEventListener?.('change', f); }, isNarrow);
