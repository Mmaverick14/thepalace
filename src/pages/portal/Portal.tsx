import { Navigate } from "react-router-dom";
import { useAuth } from "../../lib/auth";
import { supabase } from "../../lib/supabase";

export default function Portal() {
  const { loading, session, profile } = useAuth();
  if (loading) return <p className="p-8">Načítám…</p>;
  if (!session) return <Navigate to="/prihlaseni" replace />;

  return (
    <main className="mx-auto max-w-xl px-5 py-16">
      <h1 className="text-4xl">{profile?.full_name ?? "Účet bez profilu"}</h1>
      <p className="mt-4 text-smoke">
        {profile?.active
          ? `Pozice: ${profile.positions?.name ?? "nepřidělena"}. Sekce portálu přibudou v další části.`
          : "Váš účet zatím není aktivní. Požádejte vedení o schválení."}
      </p>
      <button onClick={() => supabase.auth.signOut()} className="btn-line mt-8">
        Odhlásit se
      </button>
    </main>
  );
}