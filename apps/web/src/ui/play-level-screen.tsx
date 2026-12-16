"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { completeLevel } from "@/application/storage/complete-level";
import {
  entityForQuestion,
  entitiesForLevel,
  presentQuestion,
  selectJourney,
} from "@/application/game/level-view";
import {
  createGameContext,
  createSeededRng,
  currentQuestion,
  startSession,
  submitAnswer,
  transitionSession,
  useHint as consumeHint,
  matchesPersianAnswer,
  type GameQuestion,
  type LevelResult,
  type SessionState,
} from "@/domain/game";
import { useGameContent } from "./game-content-context";
import { FictionalPracticeMap } from "./fictional-practice-map";
import type { Profile } from "@/domain/storage/records";
import { useStores } from "./stores-context";
import { messages } from "./messages";
import { ACHIEVEMENTS } from "@/domain/rewards";

function randomSeed() {
  const seed = new Uint32Array(1);
  globalThis.crypto.getRandomValues(seed);
  return seed[0] ?? 0;
}

export function PlayLevelScreen() {
  const params = useParams<{ levelId: string }>();
  const pathname = usePathname();
  const homeHref = pathname.startsWith("/demo/") ? "/demo" : "/home";
  const router = useRouter();
  const { stores, loading, persistent } = useStores();
  const [profileId, setProfileId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [entities, setEntities] = useState<ReturnType<typeof entitiesForLevel>>(
    [],
  );
  const [feedback, setFeedback] = useState<{
    question: GameQuestion;
    correct: boolean;
  } | null>(null);
  const [answer, setAnswer] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [levelLocked, setLevelLocked] = useState(false);
  const [finalResult, setFinalResult] = useState<LevelResult | null>(null);
  const [completion, setCompletion] = useState<Awaited<
    ReturnType<typeof completeLevel>
  > | null>(null);
  const numberFormat = useMemo(() => new Intl.NumberFormat("fa"), []);
  const [commitStatus, setCommitStatus] = useState<
    "pending" | "saving" | "saved" | "error"
  >("pending");
  const saving = useRef(false);
  const { mode, content, isFictionalDemo } = useGameContent();
  const level = content.levels.find(({ id }) => id === params.levelId) ?? null;
  const fixtureNotice =
    mode === "fixture" ? (
      <aside className="fixture-banner" role="note">
        {messages.play.fixtureBanner}
      </aside>
    ) : null;
  const question = session ? currentQuestion(session) : null;
  const shown = useMemo(
    () => (question ? presentQuestion(question, entities) : null),
    [entities, question],
  );
  const target = question ? entityForQuestion(question, entities) : null;
  const mapItems = useMemo(
    () => entities.map(({ id, names }) => ({ id, label: names.fa })),
    [entities],
  );
  const isMapPlacement = isFictionalDemo && question?.skill === "locate";

  useEffect(() => {
    if (loading || !stores) return;
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/session", { cache: "no-store" });
        if (active) setLevelLocked(false);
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
        const currentProfile = await stores.profiles.get(identity.profileId);
        if (!currentProfile || !level) {
          if (active && !currentProfile) setLoadFailed(true);
          return;
        }
        const levelResults = await stores.progress.getLevelResults(
          currentProfile.id,
        );
        const route = selectJourney(content, levelResults);
        const routeNode = route
          .flatMap((world) => world.regions)
          .flatMap((region) => region.levels)
          .find((node) => node.id === level.id);
        if (!routeNode || routeNode.access === "locked") {
          if (active) setLevelLocked(true);
          return;
        }
        const levelEntities = entitiesForLevel(content, level);
        if (levelEntities.length !== level.entityIds.length) {
          if (active) setLoadFailed(true);
          return;
        }
        const stored = await stores.progress.getItemStates(currentProfile.id);
        const eligibleIds = new Set(level.entityIds);
        const states = stored
          .filter(({ state }) => eligibleIds.has(state.key.entityId))
          .map(({ state }) => state);
        const clock = { now: () => Date.now() };
        const engineEntities = levelEntities.map(
          ({ id, names, capital, region, difficulty }) => ({
            id,
            names,
            capital,
            region,
            difficulty,
          }),
        );
        const sessionInput = {
          entities: engineEntities,
          tier: currentProfile.tier,
          itemStates: states,
          count: level.entityIds.length,
        };
        let initial = startSession(
          sessionInput,
          createGameContext(createSeededRng(randomSeed()), clock),
        );
        for (
          let attempt = 0;
          isFictionalDemo &&
          !initial.queue.some(({ skill }) => skill === "locate") &&
          attempt < 32;
          attempt += 1
        ) {
          initial = startSession(
            sessionInput,
            createGameContext(createSeededRng(randomSeed()), clock),
          );
        }
        if (active) {
          setProfileId(currentProfile.id);
          setProfile(currentProfile);
          setEntities(levelEntities);
          setSession(initial);
        }
      } catch {
        if (active) setLoadFailed(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [content, isFictionalDemo, level, loading, router, stores]);

  async function commit(result: LevelResult) {
    if (!stores || !profileId || saving.current || commitStatus === "saved")
      return;
    saving.current = true;
    setCommitStatus("saving");
    try {
      const saved = await completeLevel(
        { profileId, levelId: params.levelId, result },
        { progressStore: stores.progress, clock: { now: () => Date.now() } },
      );
      setCompletion(saved);
      setCommitStatus("saved");
    } catch {
      setCommitStatus("error");
    } finally {
      saving.current = false;
    }
  }

  function finishAndSave(state: SessionState) {
    const completed = transitionSession(
      state,
      { type: "finish" },
      createGameContext(createSeededRng(randomSeed()), {
        now: () => Date.now(),
      }),
    );
    if (!completed.result) return;
    setSession(completed);
    setFinalResult(completed.result);
    void commit(completed.result);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !question || !answer.trim()) return;
    const correct =
      shown?.mode === "multiple-choice" || question.mode.includes("map-locate")
        ? answer === question.expectedAnswer
        : matchesPersianAnswer(answer, [
            question.expectedAnswer,
            ...question.acceptedAnswers,
          ]);
    const next = submitAnswer(
      session,
      answer,
      createGameContext(createSeededRng(randomSeed()), {
        now: () => Date.now(),
      }),
    );
    setSession(next);
    setFeedback({ question, correct });
    setAnswer("");
  }

  function continueAfterFeedback() {
    setFeedback(null);
    if (session?.status === "ready-to-finish") finishAndSave(session);
  }

  if (loading || !stores)
    return (
      <main className="page-frame">
        {fixtureNotice}
        <p role="status" className="loading-copy">
          {messages.play.loading}
        </p>
      </main>
    );
  if (mode === "verified")
    return (
      <main className="page-frame">
        {fixtureNotice}
        <section className="content-card">
          <p className="eyebrow">{messages.auth.brand}</p>
          <h1 className="section-title">{messages.play.verifiedSoon}</h1>
          <Link href={homeHref} className="button-primary">
            {messages.play.backHome}
          </Link>
        </section>
      </main>
    );
  if (!level)
    return (
      <main className="page-frame">
        {fixtureNotice}
        <section className="content-card">
          <h1 className="section-title">{messages.play.levelMissing}</h1>
          <Link href={homeHref} className="button-primary">
            {messages.play.backHome}
          </Link>
        </section>
      </main>
    );
  if (levelLocked)
    return (
      <main className="page-frame">
        {fixtureNotice}
        <section className="content-card" aria-labelledby="locked-level-title">
          <h1 id="locked-level-title" className="section-title">
            {messages.play.levelLockedTitle}
          </h1>
          <p>{messages.play.levelLockedDescription}</p>
          <Link href={homeHref} className="button-primary">
            {messages.play.backHome}
          </Link>
        </section>
      </main>
    );
  if (loadFailed)
    return (
      <main className="page-frame">
        {fixtureNotice}
        <section className="content-card">
          <p className="empty-state" role="alert">
            {messages.play.empty}
          </p>
          <Link href={homeHref} className="button-secondary">
            {messages.play.backHome}
          </Link>
        </section>
      </main>
    );
  if (!profile || !session || entities.length !== level.entityIds.length)
    return (
      <main className="page-frame">
        {fixtureNotice}
        <section className="content-card">
          <p className="loading-copy" role="status">
            {messages.play.loading}
          </p>
          <Link href={homeHref} className="button-secondary">
            {messages.play.backHome}
          </Link>
        </section>
      </main>
    );

  const hint =
    question &&
    session.hints.itemKey ===
      JSON.stringify([question.entityId, question.skill])
      ? session.hints
      : null;
  const feedbackEntity = feedback
    ? entityForQuestion(feedback.question, entities)
    : null;
  const feedbackAnswer = feedback
    ? feedback.question.skill === "country-to-capital"
      ? feedback.question.expectedAnswer
      : (feedbackEntity?.names.fa ?? feedback.question.expectedAnswer)
    : "";
  const prompt =
    question?.prompt.kind === "locate"
      ? messages.play.locatePrompt(question.prompt.targetName)
      : question?.prompt.kind === "identify"
        ? messages.play.identifyPrompt(target?.capital?.fa ?? "مرکز ساختگی")
        : question?.prompt.kind === "capital-to-country"
          ? messages.play.capitalPrompt(question.prompt.capitalName)
          : question?.prompt.kind === "country-to-capital"
            ? messages.play.countryCapitalPrompt(question.prompt.countryName)
            : "";

  return (
    <main
      className={`page-frame ${profile.tier === "junior" ? "play-junior" : ""}`}
    >
      <section className="content-card play-card" aria-labelledby="play-title">
        {fixtureNotice}
        {!persistent ? (
          <p className="storage-warning" role="status">
            {messages.storage.notPersistent}
          </p>
        ) : null}
        <header className="home-header">
          <div>
            <p className="eyebrow">{level.titleFa}</p>
            <h1 id="play-title" className="section-title">
              {feedback
                ? messages.play.feedbackTitle
                : finalResult
                  ? messages.play.resultTitle
                  : question
                    ? messages.play.questionPrompt(
                        numberFormat.format(session.cursor + 1),
                        numberFormat.format(session.queue.length),
                      )
                    : messages.play.resultTitle}
            </h1>
          </div>
          <button
            type="button"
            className="button-secondary"
            onClick={() => setLeaving(true)}
          >
            {messages.play.leave}
          </button>
        </header>

        {feedback && feedbackEntity ? (
          <section className="answer-feedback" role="status" aria-live="polite">
            <h2 className="section-title">
              {feedback.correct
                ? messages.play.correct
                : messages.play.incorrect}
            </h2>
            <p className="feedback-answer">
              {messages.play.correctAnswer} {feedbackAnswer}
            </p>
            <h3>{messages.play.fact}</h3>
            <p>{feedbackEntity.funFactFa}</p>
            <button
              type="button"
              className="button-primary"
              onClick={continueAfterFeedback}
            >
              {messages.play.continue}
            </button>
          </section>
        ) : null}

        {!feedback && !finalResult && question && shown ? (
          <section aria-label={messages.play.challenge}>
            <p className="body-copy">{prompt}</p>
            <p className="helper-copy">
              {messages.play.hintUsed(session.totalHintsUsed)}
            </p>
            {hint?.revealedValue ? (
              <p className="hint-reveal" role="status">
                {messages.play.clue}: {hint.revealedValue}
              </p>
            ) : null}
            <form onSubmit={submit}>
              {isMapPlacement ? (
                <FictionalPracticeMap
                  items={mapItems}
                  targetId={null}
                  selectedId={answer || null}
                  disabled={false}
                  onSelect={setAnswer}
                />
              ) : shown.mode === "multiple-choice" ? (
                <fieldset className="choice-list">
                  <legend className="field-label">
                    {messages.play.answerLabel}
                  </legend>
                  {shown.choices
                    .filter(
                      ({ value }) => !hint?.removedChoiceValues.includes(value),
                    )
                    .map((choice) => (
                      <label className="choice-option" key={choice.value}>
                        <input
                          type="radio"
                          name="choice"
                          value={choice.value}
                          checked={answer === choice.value}
                          onChange={(event) => setAnswer(event.target.value)}
                          required
                        />
                        <span>{choice.label}</span>
                      </label>
                    ))}
                </fieldset>
              ) : (
                <>
                  <label className="field-label" htmlFor="answer-input">
                    {messages.play.answerLabel}
                  </label>
                  <input
                    id="answer-input"
                    className="text-field"
                    value={answer}
                    onChange={(event) => setAnswer(event.target.value)}
                    autoComplete="off"
                    required
                  />
                </>
              )}
              <div className="button-row">
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() =>
                    setSession(
                      consumeHint(
                        session,
                        createGameContext(createSeededRng(randomSeed()), {
                          now: () => Date.now(),
                        }),
                      ),
                    )
                  }
                >
                  {messages.play.hint}
                </button>
                <button
                  type="submit"
                  className="button-primary"
                  disabled={!answer.trim()}
                >
                  {messages.play.submit}
                </button>
              </div>
            </form>
          </section>
        ) : null}

        {finalResult ? (
          <section
            className="result-panel"
            aria-label={messages.play.resultTitle}
          >
            <p
              className="result-stars"
              aria-label={`${numberFormat.format(finalResult.stars)} ${messages.play.stars}`}
            >
              {"★".repeat(finalResult.stars)}
              {"☆".repeat(3 - finalResult.stars)}
            </p>
            <dl className="result-grid">
              <div>
                <dt>{messages.play.accuracy}</dt>
                <dd>
                  {numberFormat.format(Math.round(finalResult.accuracy * 100))}٪
                </dd>
              </div>
              <div>
                <dt>{messages.play.xpEarned}</dt>
                <dd>{numberFormat.format(finalResult.xp)}</dd>
              </div>
            </dl>
            {completion ? (
              <section
                className="completion-rewards"
                aria-label={messages.home.achievements}
              >
                {completion.titleBefore !== completion.titleAfter ? (
                  <h2>{messages.home.titleUpgrade(completion.titleAfter)}</h2>
                ) : null}
                <p>
                  {messages.home.coinsEarned(
                    numberFormat.format(completion.coinsEarned),
                  )}
                </p>
                {completion.newAchievements.length ? (
                  <ul className="new-achievements">
                    {ACHIEVEMENTS.filter(({ id }) =>
                      completion.newAchievements.includes(id),
                    ).map((achievement) => (
                      <li key={achievement.id}>
                        {messages.achievements[achievement.id].title}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ) : null}
            <p role={commitStatus === "error" ? "alert" : "status"}>
              {commitStatus === "error"
                ? messages.play.commitError
                : commitStatus === "saved"
                  ? messages.play.committed
                  : messages.play.saving}
            </p>
            {commitStatus === "error" ? (
              <button
                type="button"
                className="button-secondary"
                onClick={() => {
                  saving.current = false;
                  setCommitStatus("pending");
                  void commit(finalResult);
                }}
              >
                {messages.play.commitRetry}
              </button>
            ) : null}
            <div className="button-row">
              <button
                type="button"
                className="button-primary"
                onClick={() => window.location.reload()}
              >
                {messages.play.retryLevel}
              </button>
              <Link className="button-secondary" href={homeHref}>
                {messages.play.backHome}
              </Link>
            </div>
          </section>
        ) : null}
      </section>
      {leaving ? (
        <section
          className="confirm-panel"
          role="alertdialog"
          aria-labelledby="leave-title"
          aria-describedby="leave-description"
        >
          <h2 id="leave-title" className="section-title">
            {messages.play.leaveTitle}
          </h2>
          <p id="leave-description">{messages.play.leaveDescription}</p>
          <div className="button-row">
            <button
              autoFocus
              type="button"
              className="button-secondary"
              onClick={() => setLeaving(false)}
            >
              {messages.play.stay}
            </button>
            <Link className="button-danger" href={homeHref}>
              {messages.play.confirmLeave}
            </Link>
          </div>
        </section>
      ) : null}
    </main>
  );
}
