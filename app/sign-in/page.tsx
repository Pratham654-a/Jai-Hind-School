import Link from "next/link";
import type { Metadata } from "next";
import { Brand } from "@/components/ui";
import { signIn } from "./actions";
import { supabaseConfig } from "@/lib/supabase";

export const metadata: Metadata = {
  title: "School sign-in",
  robots: { index: false, follow: false, noarchive: true },
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const configured = Boolean(supabaseConfig());
  return <div className="theme-surface"><header className="site-header"><div className="page-width topbar"><Brand /><Link href="/demo" className="button secondary">Explore fictional demo</Link></div></header>
    <main id="main" className="page-width demo-page">
      <p className="eyebrow">SCHOOL WORKSPACE</p><h1>School sign-in</h1>
      <p>Use an account issued by your school administrator.</p>
      {configured ? <section className="panel workspace-card sign-in-card">
        {status === "invalid" && <p role="alert">Sign-in failed. Check your credentials and try again.</p>}
        <form className="editor-form" action={signIn}>
          <label className="wide">Email<input name="email" type="email" maxLength={254} autoComplete="username" required /></label>
          <label className="wide">Password<input name="password" type="password" maxLength={256} autoComplete="current-password" required /></label>
          <div className="wide"><button className="button primary">Sign in</button></div>
        </form>
      </section> : <p className="chapter-path">School sign-in is unavailable until Supabase is configured. The fictional demo is available above.</p>}
    </main>
  </div>;
}
