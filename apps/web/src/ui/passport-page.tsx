"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ACHIEVEMENTS } from "@/domain/rewards";
import type { AchievementUnlock } from "@/domain/storage/records";
import { messages } from "./messages";
import { useStores } from "./stores-context";

const persianNumber = new Intl.NumberFormat("fa");
const persianDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  dateStyle: "long",
});

export function PassportPage() {
  const router = useRouter();
  const { stores, loading } = useStores();
  const [unlocks, setUnlocks] = useState<AchievementUnlock[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (loading || !stores) return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/session", { cache: "no-store" });
        if (!response.ok) {
          router.replace("/login");
          return;
        }
        const session = (await response.json()) as {
          profileId?: unknown;
          role?: unknown;
        };
        if (
          typeof session.profileId !== "string" ||
          session.role !== "student"
        ) {
          router.replace("/login");
          return;
        }
        const profile = await stores.profiles.get(session.profileId);
        if (!profile) {
          if (active) setFailed(true);
          return;
        }
        const earned = await stores.progress.getUnlockedAchievements(
          profile.id,
        );
        if (active) setUnlocks(earned);
      } catch {
        if (active) setFailed(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [loading, router, stores]);

  if (loading)
    return (
      <main className="page-frame">
        <p className="loading-copy" role="status">
          {messages.storage.loading}
        </p>
      </main>
    );
  if (failed)
    return (
      <main className="page-frame">
        <section className="content-card">
          <p className="inline-error" role="alert">
            {messages.home.loadError}
          </p>
          <Link className="button-primary" href="/home">
            {messages.home.backHome}
          </Link>
        </section>
      </main>
    );

  const unlocked = new Map(
    unlocks.map((entry) => [entry.achievementId, entry]),
  );
  return (
    <main className="page-frame">
      <section
        className="content-card passport-card"
        aria-labelledby="passport-title"
      >
        <Link className="back-link" href="/home">
          {messages.home.backHome}
        </Link>
        <p className="eyebrow">{messages.auth.brand}</p>
        <h1 id="passport-title" className="section-title">
          {messages.home.passportTitle}
        </h1>
        <p className="body-copy">{messages.home.passportIntro}</p>
        <p className="passport-count">
          {persianNumber.format(unlocked.size)} /{" "}
          {persianNumber.format(ACHIEVEMENTS.length)} ·{" "}
          {messages.home.achievements}
        </p>
        <ul
          className="achievement-grid"
          aria-label={messages.home.achievements}
        >
          {ACHIEVEMENTS.map((achievement) => {
            const record = unlocked.get(achievement.id);
            const secretLocked = achievement.secret && !record;
            return (
              <li
                className={`achievement-tile ${record ? "is-unlocked" : "is-locked"}`}
                key={achievement.id}
              >
                <span className="achievement-mark" aria-hidden="true">
                  {secretLocked
                    ? messages.home.lockedSecretMark
                    : record
                      ? "✓"
                      : "◇"}
                </span>
                <h2>
                  {secretLocked
                    ? messages.home.lockedSecretMark
                    : messages.achievements[achievement.id].title}
                </h2>
                <p>
                  {secretLocked
                    ? messages.home.lockedHint
                    : messages.achievements[achievement.id].description}
                </p>
                <p className="achievement-state">
                  {record
                    ? messages.home.unlockedAt(
                        persianDate.format(new Date(record.unlockedAt)),
                      )
                    : messages.home.passportLocked}
                </p>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
