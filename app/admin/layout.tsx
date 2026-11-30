import type { Metadata } from "next";
import Link from "next/link";
import { isAdmin } from "@/lib/admin";
import { usingPostgres } from "@/lib/db";
import { signIn, signOut } from "./actions";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  if (!process.env.ADMIN_KEY) {
    return <Notice>Define ADMIN_KEY en .env.local (o en Vercel) para abrir el admin.</Notice>;
  }
  if (!(await isAdmin())) {
    return (
      <form action={signIn} className="mx-auto max-w-[360px] px-5 pt-[16svh]">
        <p className="label">PoloCustom</p>
        <h1 className="mt-2 text-[30px] font-display tracking-tight">Admin</h1>
        <input
          name="key"
          type="password"
          autoComplete="current-password"
          aria-label="Clave de admin"
          placeholder="Clave de admin"
          className="mt-6 h-12 w-full rounded-xl border border-line bg-paper px-3.5 text-[15px] outline-none focus:border-ink"
        />
        <button className="mt-3 h-12 w-full rounded-md bg-ink text-[14px] font-semibold text-paper">Entrar</button>
      </form>
    );
  }
  return (
    <div className="min-h-[calc(100svh-56px)]">
      <div className="no-print border-b border-line bg-paper">
        <div className="mx-auto flex max-w-[1300px] items-center gap-6 px-4 py-2.5 text-[14px] md:px-6">
          <span className="label">Admin</span>
          <Link href="/admin" className="font-semibold hover:text-accent-ink">
            Pedidos
          </Link>
          <Link href="/admin/talleres" className="font-semibold hover:text-accent-ink">
            Talleres y partners
          </Link>
          <span className="ml-auto hidden font-mono text-[11.5px] text-mute sm:inline">{usingPostgres() ? "Neon Postgres" : "Datos locales (.data)"}</span>
          <form action={signOut}>
            <button className="text-mute hover:text-ink">Salir</button>
          </form>
        </div>
      </div>
      <div className="mx-auto max-w-[1300px] px-4 pb-24 pt-8 md:px-6">{children}</div>
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="mx-auto max-w-[440px] px-5 pt-[20svh] text-[15px] text-ink/70">{children}</p>;
}
