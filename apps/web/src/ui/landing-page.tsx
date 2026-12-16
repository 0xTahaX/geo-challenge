import { messages } from "@/ui/messages";

export function LandingPage() {
  return (
    <main className="bg-geo-background flex min-h-svh items-center px-5 py-12 sm:px-8">
      <section
        aria-labelledby="page-title"
        className="border-geo-ink/10 bg-geo-paper shadow-geo-ink/5 mx-auto w-full max-w-3xl rounded-3xl border p-6 shadow-xl sm:p-10 md:p-14"
      >
        <p className="bg-geo-sea text-geo-ink mb-5 inline-flex rounded-full px-4 py-2 text-sm font-semibold">
          {messages.landing.phase}
        </p>
        <h1
          id="page-title"
          dir="ltr"
          className="text-geo-teal text-4xl font-extrabold tracking-tight sm:text-5xl"
        >
          {messages.screen.brand}
        </h1>
        <h2 className="mt-6 text-2xl leading-relaxed font-bold sm:text-3xl">
          {messages.landing.heading}
        </h2>
        <p className="text-geo-ink/75 mt-4 max-w-2xl text-base leading-8 sm:text-lg">
          {messages.landing.introduction}
        </p>

        <ul
          className="mt-8 grid gap-3 sm:grid-cols-2"
          aria-label={messages.landing.checksLabel}
        >
          {messages.landing.foundationChecks.map((check) => (
            <li
              key={check}
              className="bg-geo-background flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold sm:text-base"
            >
              <span
                aria-hidden="true"
                className="bg-geo-teal size-2.5 shrink-0 rounded-full"
              />
              {check}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
