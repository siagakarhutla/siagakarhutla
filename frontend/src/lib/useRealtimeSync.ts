import { useEffect, useRef, useState } from 'react';
import { getStoredToken } from './api';

/**
 * Subscribe to the backend SSE stream (`/api/events/stream`) so any mutation by
 * another Admin, Regu TRC, or Warga immediately refreshes the active view.
 */
export function useRealtimeSync(onStateChanged: () => unknown): boolean {
  const [connected, setConnected] = useState(false);
  const callbackRef = useRef(onStateChanged);
  callbackRef.current = onStateChanged;

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;

    let debounceTimer: number | null = null;
    const source = new EventSource(`/api/events/stream?token=${encodeURIComponent(token)}`);

    const handleConnected = () => setConnected(true);
    const handleStateChanged = () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        void callbackRef.current();
      }, 150);
    };

    source.addEventListener('connected', handleConnected);
    source.addEventListener('state_changed', handleStateChanged);
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);

    return () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      source.removeEventListener('connected', handleConnected);
      source.removeEventListener('state_changed', handleStateChanged);
      source.close();
      setConnected(false);
    };
  }, []);

  return connected;
}
