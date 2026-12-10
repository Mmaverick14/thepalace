import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";

export default function Login() {
  const { session } = useAuth();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (session) return <Navigate to="/portal" replace />;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({
      email: String(f.get("email")),
      password: String(f.get("password")),
    });
    setBusy(false);
    if (error) setError("Přihlášení se nezdařilo. Zkontrolujte e-mail a heslo.");
  }

  return (
    <main className="grid min-h-screen place-items-center px-5 py-10">
      <form onSubmit={submit} className="arch w-full max-w-sm space-y-4 px-8 pt-28 pb-10">
        <h1 className="text-center text-3xl">Vstup pro personál</h1>
        <label className="block">E-mail
          <input name="email" type="email" autoComplete="username" required className="field" />
        </label>
        <label className="block">Heslo
          <input name="password" type="password" autoComplete="current-password" required className="field" />
        </label>
        {error && <p role="alert" className="text-red-400">{error}</p>}
        <button disabled={busy} className="btn w-full">{busy ? "Přihlašuji…" : "Přihlásit se"}</button>
        <Link to="/" className="block text-center text-smoke">Zpět na web</Link>
      </form>
    </main>
  );
}
