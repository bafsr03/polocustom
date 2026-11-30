"use client";

import { useActionState } from "react";
import { btn, field } from "@/components/ui";
import { signIn } from "./actions";

export default function SignIn() {
  const [state, action, pending] = useActionState(signIn, {});
  return (
    <form action={action} className="space-y-3">
      <label className="block">
        <span className="mb-1 block text-[13px] font-medium">Código de partner</span>
        <input name="code" placeholder="TAL-XXXX" autoCapitalize="characters" autoComplete="username" className={`${field} font-mono uppercase`} />
      </label>
      <label className="block">
        <span className="mb-1 block text-[13px] font-medium">Clave de acceso</span>
        <input name="key" type="password" placeholder="XXXX-XXXX" autoComplete="current-password" className={`${field} font-mono`} />
      </label>
      {state.error && <p className="text-[13px] text-bad">{state.error}</p>}
      <button disabled={pending} className={`${btn.dark} w-full`}>
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
