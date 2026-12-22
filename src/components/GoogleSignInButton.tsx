import { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (opts: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
          }) => void;
          renderButton: (
            el: HTMLElement,
            opts: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'small' | 'medium' | 'large';
              text?: 'signin_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill';
            }
          ) => void;
        };
      };
    };
  }
}

export function GoogleSignInButton({
  clientId,
  onCredential,
  size = 'medium',
  text = 'signin_with',
}: {
  clientId: string;
  onCredential: (credential: string) => void;
  size?: 'small' | 'medium' | 'large';
  text?: 'signin_with' | 'continue_with' | 'signin';
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;

    const tryRender = () => {
      if (cancelled || !containerRef.current) return false;
      const gsi = window.google?.accounts?.id;
      if (!gsi) return false;
      gsi.initialize({
        client_id: clientId,
        callback: (res) => {
          if (res.credential) callbackRef.current(res.credential);
        },
      });
      containerRef.current.innerHTML = '';
      gsi.renderButton(containerRef.current, {
        theme: 'outline',
        size,
        text,
        shape: 'pill',
      });
      setReady(true);
      return true;
    };

    if (tryRender()) return;
    const interval = setInterval(() => {
      if (tryRender()) clearInterval(interval);
    }, 250);
    const timeout = setTimeout(() => clearInterval(interval), 10000);

    return () => {
      cancelled = true;
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [clientId, size, text]);

  if (!clientId) return null;

  return (
    <div className="inline-flex items-center">
      <div ref={containerRef} />
      {!ready && (
        <span className="text-xs px-2 py-1" style={{ color: 'var(--text-muted)' }}>
          Loading Google Sign-In...
        </span>
      )}
    </div>
  );
}
