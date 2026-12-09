'use client';
import { Fragment, createContext, useCallback, useContext, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Contact settings: the Top bar card and the Contact details form both edit the phone list.
 * When the Top bar card saves, the page data is refreshed and, once the new data has arrived,
 * the Contact details form re-mounts so it shows the same numbers (and cannot later save old
 * ones back). The form's own saves do not re-mount it, so its messages stay as before.
 */
const Ctx = createContext<(() => void) | null>(null);
const VersionCtx = createContext(0);

export function PhoneSyncProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [version, setVersion] = useState(0);
  const [pending, start] = useTransition();
  const waiting = useRef(false);

  useEffect(() => {
    if (!pending && waiting.current) {
      waiting.current = false;
      setVersion((v) => v + 1);
    }
  }, [pending]);

  const saved = useCallback(() => {
    waiting.current = true;
    start(() => router.refresh());
  }, [router]);

  return (
    <Ctx.Provider value={saved}>
      <VersionCtx.Provider value={version}>{children}</VersionCtx.Provider>
    </Ctx.Provider>
  );
}

/** Re-mounts its children after the Top bar card has saved new numbers. */
export function PhoneSyncKey({ children }: { children: React.ReactNode }) {
  return <Fragment key={useContext(VersionCtx)}>{children}</Fragment>;
}

/** Call after saving numbers; falls back to a plain refresh outside the provider. */
export function usePhonesSaved(): () => void {
  const router = useRouter();
  const ctx = useContext(Ctx);
  return useCallback(() => (ctx ? ctx() : router.refresh()), [ctx, router]);
}
