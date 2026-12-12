import Link from "next/link";
import { Brand } from "@/components/ui";
import { CommunityDemo } from "@/components/community-demo";

export default function CommunityDemoPage() {
  return <div className="theme-surface"><header className="site-header"><div className="page-width topbar">
    <Brand /><Link className="button secondary" href="/demo">Demo roles</Link>
  </div></header><main id="main" className="page-width demo-page workspace-stack">
    <header className="workspace-heading"><p className="eyebrow">FICTIONAL PREVIEW</p><h1>School community demo</h1>
      <p>Switch between fictional learners in Divisions A and B to see their shared Science community and separate division groups. Changes are local to this page and reset on reload.</p><Link className="button primary" href="/demo/messenger">School Messenger</Link></header>
    <CommunityDemo />
  </main></div>;
}
