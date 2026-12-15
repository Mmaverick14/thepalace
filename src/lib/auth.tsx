import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

type Profile = { full_name: string; active: boolean; positions: { name: string } | null };
type Auth = {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  can: (permission: string) => boolean;
};

const Ctx = createContext<Auth>({ loading: true, session: null, profile: null, can: () => false });
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<{ uid: string; profile: Profile | null; perms: string[] } | null>(null);
  const uid = session?.user.id;

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      setReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!uid) return setData(null);
    let alive = true;
    Promise.all([
      supabase.from("profiles").select("full_name, active, positions(name)").eq("id", uid).single(),
      supabase.rpc("my_permissions"),
    ]).then(([p, r]) => {
      if (alive) setData({ uid, profile: p.data as unknown as Profile | null, perms: (r.data as string[]) ?? [] });
    });
    return () => { alive = false; };
  }, [uid]);

  const current = data && data.uid === uid ? data : null;
  return (
    <Ctx.Provider value={{
      loading: !ready || (!!uid && !current),
      session,
      profile: current?.profile ?? null,
      can: (p) => current?.perms.includes(p) ?? false,
    }}>
      {children}
    </Ctx.Provider>
  );
}
