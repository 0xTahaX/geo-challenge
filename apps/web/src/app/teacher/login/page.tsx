import Link from "next/link";
import { messages } from "@/ui/messages";

export default function TeacherLoginPlaceholder() {
  return (
    <main className="page-frame">
      <section className="content-card" aria-labelledby="teacher-login-title">
        <Link className="back-link" href="/login">
          {messages.auth.backToLogin}
        </Link>
        <p className="eyebrow">{messages.auth.comingSoon}</p>
        <h1 id="teacher-login-title" className="section-title">
          {messages.auth.teacherPlaceholderTitle}
        </h1>
        <p className="body-copy">{messages.auth.teacherPlaceholderBody}</p>
      </section>
    </main>
  );
}
