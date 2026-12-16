import Link from "next/link";
import { messages } from "@/ui/messages";

export default function LoginPage() {
  return (
    <main className="page-frame">
      <section className="content-card" aria-labelledby="login-title">
        <Link className="back-link" href="/">
          {messages.landing.loginAction}
        </Link>
        <p className="eyebrow">{messages.auth.brand}</p>
        <h1 id="login-title" className="section-title">
          {messages.auth.loginTitle}
        </h1>
        <p className="body-copy">{messages.auth.loginIntro}</p>
        <div className="entry-grid">
          <Link className="entry-card entry-card-active" href="/login/student">
            <span className="entry-card-title">
              {messages.auth.studentTitle}
            </span>
            <span className="entry-card-copy">
              {messages.auth.studentDescription}
            </span>
          </Link>
          <Link
            className="entry-card entry-card-disabled"
            href="/teacher/login"
          >
            <span className="entry-card-badge">{messages.auth.comingSoon}</span>
            <span className="entry-card-title">
              {messages.auth.teacherTitle}
            </span>
            <span className="entry-card-copy">
              {messages.auth.teacherDescription}
            </span>
          </Link>
        </div>
      </section>
    </main>
  );
}
