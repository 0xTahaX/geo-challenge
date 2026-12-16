"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  answerMapPractice,
  continueMapPractice,
  currentMapPracticeTarget,
  createSeededRng,
  startMapPractice,
  type MapPracticeSession,
} from "@/domain/game";
import { recordMapPracticeProgress } from "@/application/game/record-map-practice";
import { useGameContent } from "./game-content-context";
import { useStores } from "./stores-context";
import { messages } from "./messages";
import { FictionalPracticeMap } from "./fictional-practice-map";

function makeRandomSeed() {
  const seed = new Uint32Array(1);
  globalThis.crypto.getRandomValues(seed);
  return seed[0] ?? 0;
}

export function PracticeMapScreen() {
  const router = useRouter();
  const { stores, loading } = useStores();
  const { mode, content } = useGameContent();
  const [profileId, setProfileId] = useState<string | null>(null);
  const [session, setSession] = useState<MapPracticeSession | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saveStatus, setSaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const numberFormat = useMemo(() => new Intl.NumberFormat("fa"), []);
  const items = useMemo(
    () => content.entities.map(({ id, names }) => ({ id, label: names.fa })),
    [content.entities],
  );
  const itemById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );
  const targetId = session ? currentMapPracticeTarget(session) : null;
  const target = targetId ? (itemById.get(targetId) ?? null) : null;
  const lastAnswer = session?.answers.at(-1) ?? null;
  const selectedItem = lastAnswer
    ? (itemById.get(lastAnswer.selectedId) ?? null)
    : null;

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
        const identity = (await response.json()) as {
          profileId?: unknown;
          role?: unknown;
        };
        if (
          typeof identity.profileId !== "string" ||
          identity.role !== "student"
        ) {
          router.replace("/login");
          return;
        }
        const profile = await stores.profiles.get(identity.profileId);
        if (!profile) {
          router.replace("/login/student");
          return;
        }
        if (active) {
          setProfileId(profile.id);
          if (mode === "fixture" && items.length >= 2) {
            setSession(
              startMapPractice(items, createSeededRng(makeRandomSeed())),
            );
          }
        }
      } catch {
        if (active) setLoadFailed(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [items, loading, mode, router, stores]);

  const persistCompletedRound = useCallback(
    async (completed: MapPracticeSession) => {
      if (!stores || !profileId) {
        setSaveStatus("error");
        return;
      }
      setSaveStatus("saving");
      try {
        await recordMapPracticeProgress(profileId, completed, {
          progressStore: stores.progress,
          clock: { now: () => Date.now() },
        });
        setSaveStatus("saved");
      } catch {
        setSaveStatus("error");
      }
    },
    [profileId, stores],
  );

  function chooseLocation(itemId: string) {
    if (!session || session.status !== "answering") return;
    setSession(answerMapPractice(session, itemId));
  }

  async function advanceRound() {
    if (!session || session.status !== "feedback") return;
    const next = continueMapPractice(session);
    setSession(next);
    if (next.status === "complete") await persistCompletedRound(next);
  }

  function restart() {
    if (items.length < 2) return;
    setSession(startMapPractice(items, createSeededRng(makeRandomSeed())));
    setSaveStatus("idle");
  }

  if (loading || !stores || (!profileId && !loadFailed)) {
    return (
      <main className="page-frame">
        <section className="content-card" aria-labelledby="practice-title">
          <h1 id="practice-title" className="section-title">
            {messages.practice.title}
          </h1>
          <p className="loading-copy" role="status">
            {messages.practice.loading}
          </p>
        </section>
      </main>
    );
  }

  if (loadFailed) {
    return (
      <main className="page-frame">
        <section className="content-card">
          <p className="inline-error" role="alert">
            {messages.home.loadError}
          </p>
          <Link href="/login/student" className="button-primary">
            {messages.auth.studentSelectTitle}
          </Link>
        </section>
      </main>
    );
  }

  if (mode === "verified") {
    return (
      <main className="page-frame">
        <section className="content-card" aria-labelledby="practice-title">
          <h1 id="practice-title" className="section-title">
            {messages.home.mapPractice}
          </h1>
          <p className="empty-state">{messages.play.verifiedSoon}</p>
          <Link href="/home" className="button-primary">
            {messages.practice.backHome}
          </Link>
        </section>
      </main>
    );
  }

  if (items.length < 2) {
    return (
      <main className="page-frame">
        <section className="content-card" aria-labelledby="practice-title">
          <h1 id="practice-title" className="section-title">
            {messages.practice.title}
          </h1>
          <p className="empty-state">{messages.practice.noItems}</p>
          <Link href="/home" className="button-primary">
            {messages.practice.backHome}
          </Link>
        </section>
      </main>
    );
  }

  if (!session || (!target && session.status !== "complete")) {
    return (
      <main className="page-frame">
        <section className="content-card">
          <p className="loading-copy" role="status">
            {messages.practice.loading}
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="page-frame">
      <section
        className="content-card practice-card"
        aria-labelledby="practice-title"
      >
        <aside className="fixture-banner" role="note">
          {messages.practice.fixtureBanner}
        </aside>
        <p className="eyebrow">{messages.home.mapPractice}</p>
        <h1 id="practice-title" className="section-title">
          {messages.practice.title}
        </h1>
        <p className="body-copy">{messages.practice.introduction}</p>

        {session.status === "complete" ? (
          <section
            className="practice-result"
            aria-labelledby="practice-result-title"
          >
            <h2 id="practice-result-title" className="section-title">
              {messages.practice.resultTitle}
            </h2>
            <p className="practice-score">
              {messages.practice.score(
                numberFormat.format(session.correctCount),
                numberFormat.format(session.targetIds.length),
              )}
            </p>
            <p role={saveStatus === "error" ? "alert" : "status"}>
              {saveStatus === "saving"
                ? messages.play.saving
                : saveStatus === "saved"
                  ? messages.practice.saved
                  : saveStatus === "error"
                    ? messages.practice.saveError
                    : ""}
            </p>
            {saveStatus === "error" ? (
              <button
                className="button-secondary"
                type="button"
                onClick={() => void persistCompletedRound(session)}
              >
                {messages.practice.saveRetry}
              </button>
            ) : null}
            <div className="practice-actions">
              <button
                className="button-primary"
                type="button"
                disabled={saveStatus === "saving"}
                onClick={restart}
              >
                {messages.practice.restart}
              </button>
              <Link href="/home" className="button-secondary">
                {messages.practice.backHome}
              </Link>
            </div>
          </section>
        ) : (
          <>
            <p className="practice-progress" aria-live="polite">
              {messages.practice.questionProgress(
                numberFormat.format(session.currentIndex + 1),
                numberFormat.format(session.targetIds.length),
              )}
            </p>
            <h2 className="practice-prompt">
              {messages.practice.targetPrompt(target?.label ?? "")}
            </h2>
            <FictionalPracticeMap
              items={items}
              targetId={session.status === "feedback" ? targetId : null}
              selectedId={lastAnswer?.selectedId ?? null}
              disabled={session.status !== "answering"}
              onSelect={chooseLocation}
            />
            {session.status === "feedback" ? (
              <section className="practice-feedback" aria-live="polite">
                <h3 className="section-title">
                  {lastAnswer?.correct
                    ? messages.practice.correct
                    : messages.practice.incorrect}
                </h3>
                <p>{messages.practice.correctLocation(target?.label ?? "")}</p>
                {selectedItem ? (
                  <p className="practice-answer-summary">
                    {messages.practice.mapTile(selectedItem.label)}
                  </p>
                ) : null}
                <button
                  className="button-primary"
                  type="button"
                  onClick={() => void advanceRound()}
                >
                  {messages.practice.continue}
                </button>
              </section>
            ) : null}
          </>
        )}
      </section>
    </main>
  );
}
