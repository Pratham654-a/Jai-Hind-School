import Link from "next/link";
import { Brand } from "@/components/ui";

export default function InstallPage() {
  return <div className="theme-surface">
    <header className="site-header"><div className="page-width topbar"><Brand /><Link className="button secondary" href="/">Home</Link></div></header>
    <main id="main" className="page-width demo-page">
      <p className="eyebrow">JAI HIND LEARNING</p>
      <h1>Install the learning app</h1>
      <p>Use an up-to-date browser and a secure HTTPS school link. Installation options vary by browser and device.</p>
      <section className="panel workspace-card">
        <h2>Android and desktop</h2>
        <ol>
          <li>Open the school link in Chrome, Edge, or another supported browser.</li>
          <li>Choose <strong>Install app</strong> from the browser menu, or use the install icon in the address bar when offered.</li>
          <li>Confirm the prompt to add Jai Hind Learning to your device.</li>
        </ol>
      </section>
      <section className="panel workspace-card" lang="mr">
        <h2>Android आणि डेस्कटॉप</h2>
        <ol>
          <li>Chrome, Edge किंवा समर्थित ब्राउझरमध्ये शाळेची HTTPS लिंक उघडा.</li>
          <li>ब्राउझर मेनूमधील <strong>Install app</strong> किंवा पत्त्याजवळ दिसणारे install चिन्ह निवडा.</li>
          <li>Jai Hind Learning स्थापित करण्याची पुष्टी करा.</li>
        </ol>
      </section>
      <section className="panel workspace-card" lang="hi">
        <h2>Android और डेस्कटॉप</h2>
        <ol>
          <li>Chrome, Edge या समर्थित ब्राउज़र में स्कूल का HTTPS लिंक खोलें।</li>
          <li>ब्राउज़र मेनू में <strong>Install app</strong> या पता-पट्टी में दिखने वाला इंस्टॉल आइकन चुनें।</li>
          <li>Jai Hind Learning इंस्टॉल करने की पुष्टि करें।</li>
        </ol>
      </section>
      <section className="panel workspace-card">
        <h2>iPhone and iPad</h2>
        <ol>
          <li>Open the school link in Safari.</li>
          <li>Tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</li>
          <li>Review the app name and tap <strong>Add</strong>.</li>
        </ol>
      </section>
      <section className="panel workspace-card" lang="mr">
        <h2>iPhone आणि iPad</h2>
        <ol>
          <li>Safari मध्ये शाळेची लिंक उघडा.</li>
          <li><strong>Share</strong> निवडा, नंतर <strong>Add to Home Screen</strong> निवडा.</li>
          <li>अॅपचे नाव तपासून <strong>Add</strong> निवडा.</li>
        </ol>
      </section>
      <section className="panel workspace-card" lang="hi">
        <h2>iPhone और iPad</h2>
        <ol>
          <li>Safari में स्कूल का लिंक खोलें।</li>
          <li><strong>Share</strong>, फिर <strong>Add to Home Screen</strong> चुनें।</li>
          <li>ऐप का नाम जाँचकर <strong>Add</strong> चुनें।</li>
        </ol>
      </section>
      <p>Offline mode shows only a generic connection notice. School pages and records require a connection and are never saved by the service worker.</p>
    </main>
  </div>;
}
