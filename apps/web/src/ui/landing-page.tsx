import Link from "next/link";
import { messages } from "@/ui/messages";

export function LandingPage() {
  return (
    <main className="page-frame">
      <section className="hero-card" aria-labelledby="landing-title">
        <p className="eyebrow">{messages.landing.phase}</p>
        <h1 id="landing-title" className="page-title" dir="ltr">
          {messages.auth.brand}
        </h1>
        <h2 className="hero-copy">{messages.landing.heading}</h2>
        <p className="body-copy">{messages.landing.introduction}</p>
        <Link className="button-primary landing-cta" href="/login">
          {messages.landing.loginAction}
        </Link>
      </section>
    </main>
  );
}
