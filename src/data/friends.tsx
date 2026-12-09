import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useAccount } from './account';
import { acceptRequest, fetchFriendships, removeFriendship, sendRequest, type Friendship } from './social';

interface Friends {
  me: string;
  list: Friendship[];
  friends: Friendship[];
  incoming: Friendship[];
  outgoing: Friendship[];
  loading: boolean;
  error: Error | null;
  reload: () => Promise<void>;
  add: (id: string) => Promise<void>;
  accept: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

const Ctx = createContext<Friends | null>(null);
/** null when there is no account (web demo). */
export const useFriends = () => useContext(Ctx);

export function FriendsProvider({ children }: { children: React.ReactNode }) {
  const account = useAccount();
  if (!account) return <>{children}</>;
  return <Inner me={account.userId}>{children}</Inner>;
}

function Inner({ me, children }: { me: string; children: React.ReactNode }) {
  const [list, setList] = useState<Friendship[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const reload = useCallback(async () => {
    try {
      setList(await fetchFriendships(me));
      setError(null);
    } catch (e) {
      console.error('fetchFriendships failed', e);
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setLoading(false);
    }
  }, [me]);

  useEffect(() => {
    reload();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && reload());
    return () => sub.remove();
  }, [reload]);

  // Each action reloads afterwards so both sides of the list stay in step with the server.
  const act = useCallback(
    (fn: (id: string) => Promise<void>) => async (id: string) => {
      try {
        await fn(id);
      } finally {
        await reload();
      }
    },
    [reload],
  );

  const value = useMemo<Friends>(
    () => ({
      me,
      list,
      friends: list.filter((f) => f.relation === 'friend'),
      incoming: list.filter((f) => f.relation === 'incoming'),
      outgoing: list.filter((f) => f.relation === 'outgoing'),
      loading,
      error,
      reload,
      add: act((id) => sendRequest(id)),
      accept: act((id) => acceptRequest(id, me)),
      remove: act((id) => removeFriendship(id, me)),
    }),
    [me, list, loading, error, reload, act],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
