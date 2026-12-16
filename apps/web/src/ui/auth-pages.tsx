"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  createProfile,
  deleteProfile,
  listProfiles,
  verifyProfilePin,
} from "@/application/profile";
import { createSeededRng } from "@/domain/game/rng";
import { normalizePin } from "@/domain/auth/pin-policy";
import { nicknameSchema, type Profile } from "@/domain/storage/records";
import type { Tier } from "@/domain/game/model";
import { AVATAR_IDS, Avatar } from "./avatar";
import { useStores } from "./stores-context";
import { messages } from "./messages";
import { suggestNickname } from "@/domain/auth/suggest-nickname";
import { useGameContent } from "./game-content-context";
import { selectJourney } from "@/application/game/level-view";
import { progressToNextTitle, type ProfileStats } from "@/domain/rewards";

function LoadingState() {
  return (
    <p className="loading-copy" role="status">
      {messages.storage.loading}
    </p>
  );
}

function StorageError() {
  const { error } = useStores();
  return error ? (
    <p className="inline-error" role="alert">
      {error}
    </p>
  ) : null;
}

export function StudentProfilesPage() {
  const router = useRouter();
  const { stores, pinHasher, loading } = useStores();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [selected, setSelected] = useState<Profile | null>(null);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [sessionError, setSessionError] = useState("");
  const [deleting, setDeleting] = useState<Profile | null>(null);
  const [clockNow, setClockNow] = useState(0);
  const remainingSeconds =
    selected?.pinAttempts.lockedUntil && clockNow > 0
      ? Math.max(
          0,
          Math.ceil(
            (Date.parse(selected.pinAttempts.lockedUntil) - clockNow) / 1000,
          ),
        )
      : 0;

  async function refreshProfiles() {
    if (!stores) return;
    setProfiles(await listProfiles(stores.profiles));
  }

  useEffect(() => {
    if (loading || !stores) return;
    void listProfiles(stores.profiles).then(setProfiles);
  }, [loading, stores]);

  useEffect(() => {
    if (!selected?.pinAttempts.lockedUntil) return;
    const refresh = () => setClockNow(Date.now());
    const initial = window.setTimeout(refresh, 0);
    const timer = window.setInterval(refresh, 250);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [selected]);

  async function startSession(profileId: string) {
    setSessionError("");
    const response = await fetch("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ profileId }),
    });
    if (!response.ok) {
      setSessionError(messages.auth.sessionError);
      return;
    }
    router.replace("/home");
  }

  async function chooseProfile(profile: Profile) {
    setSelected(profile);
    setPin("");
    setPinError("");
    setSessionError("");
    if (profile.pin === null) await startSession(profile.id);
  }

  async function submitPin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stores || !selected || !pinHasher) return;
    const result = await verifyProfilePin(selected.id, pin, {
      profileStore: stores.profiles,
      pinHasher,
      clock: { now: () => Date.now() },
    });
    if (result.status === "verified" || result.status === "not-required") {
      await startSession(selected.id);
      return;
    }
    if (result.status === "locked") {
      setSelected(result.profile);
      setClockNow(Date.now());
      setPinError(messages.auth.pinLocked);
      return;
    }
    if (result.status === "invalid") {
      setSelected(result.profile);
      setPinError(messages.auth.pinWrong);
      return;
    }
    setPinError(messages.auth.profileMissing);
    await refreshProfiles();
  }

  async function confirmDelete() {
    if (!stores || !deleting) return;
    await deleteProfile(deleting.id, stores.profiles);
    if (selected?.id === deleting.id) setSelected(null);
    setDeleting(null);
    await refreshProfiles();
  }

  if (loading)
    return (
      <main className="page-frame">
        <LoadingState />
      </main>
    );

  return (
    <main className="page-frame">
      <section className="content-card" aria-labelledby="student-select-title">
        <Link className="back-link" href="/login">
          {messages.auth.backToLogin}
        </Link>
        <p className="eyebrow">{messages.auth.brand}</p>
        <h1 id="student-select-title" className="section-title">
          {messages.auth.studentSelectTitle}
        </h1>
        <p className="body-copy">{messages.auth.studentSelectDescription}</p>
        <StorageError />
        {profiles.length === 0 ? (
          <p className="empty-state">{messages.auth.noProfiles}</p>
        ) : null}
        <ul
          className="profile-list"
          aria-label={messages.auth.studentSelectTitle}
        >
          {profiles.map((profile) => (
            <li className="profile-row" key={profile.id}>
              <div className="profile-summary">
                <Avatar avatarId={profile.avatarId} size={56} />
                <span className="profile-name">{profile.nickname}</span>
              </div>
              <div className="profile-actions">
                <button
                  className="button-primary"
                  type="button"
                  onClick={() => void chooseProfile(profile)}
                >
                  {messages.auth.selectProfile}
                </button>
                <button
                  className="button-danger-outline"
                  type="button"
                  onClick={() => setDeleting(profile)}
                >
                  {messages.auth.deleteAction}
                </button>
              </div>
            </li>
          ))}
        </ul>
        <Link className="button-secondary new-profile-link" href="/profile/new">
          {messages.auth.newProfile}
        </Link>
        {selected?.pin ? (
          <form
            className="pin-panel"
            onSubmit={(event) => void submitPin(event)}
            aria-labelledby="pin-heading"
          >
            <h2 id="pin-heading" className="section-title">
              {messages.auth.pinTitle}
            </h2>
            <label className="field-label" htmlFor="profile-pin">
              {messages.profile.pinLabel}
            </label>
            <input
              id="profile-pin"
              className="text-field pin-field"
              autoComplete="off"
              inputMode="numeric"
              type="password"
              maxLength={4}
              pattern="[0-9۰-۹٠-٩]{4}"
              dir="ltr"
              value={pin}
              onChange={(event) => {
                setPin(event.target.value);
                setPinError("");
              }}
              aria-describedby="pin-feedback"
            />
            <p
              id="pin-feedback"
              className={pinError ? "inline-error" : "helper-copy"}
              role={pinError ? "alert" : undefined}
            >
              {remainingSeconds > 0
                ? messages.auth.pinCountdown(remainingSeconds)
                : pinError || " "}
            </p>
            <button
              className="button-primary"
              type="submit"
              disabled={remainingSeconds > 0}
            >
              {messages.auth.pinSubmit}
            </button>
          </form>
        ) : null}
        {sessionError ? (
          <p className="inline-error" role="alert">
            {sessionError}
          </p>
        ) : null}
      </section>
      {deleting ? (
        <section
          className="confirm-panel"
          role="alertdialog"
          aria-labelledby="delete-title"
          aria-describedby="delete-copy"
        >
          <h2 id="delete-title" className="section-title">
            {messages.auth.deletePromptTitle}
          </h2>
          <p id="delete-copy" className="body-copy">
            {messages.auth.deletePrompt}
          </p>
          <div className="button-row">
            <button
              className="button-secondary"
              type="button"
              autoFocus
              onClick={() => setDeleting(null)}
            >
              {messages.auth.cancel}
            </button>
            <button
              className="button-danger"
              type="button"
              onClick={() => void confirmDelete()}
            >
              {messages.auth.confirmDelete}
            </button>
          </div>
        </section>
      ) : null}
    </main>
  );
}

export function CreateProfilePage() {
  const { stores, pinHasher, loading } = useStores();
  const [step, setStep] = useState(0);
  const [avatarId, setAvatarId] = useState(AVATAR_IDS[0] ?? "avatar-01");
  const [nickname, setNickname] = useState(() =>
    suggestNickname(createSeededRng(431)),
  );
  const [suggestionRound, setSuggestionRound] = useState(0);
  const [tier, setTier] = useState<Tier>("junior");
  const [pin, setPin] = useState("");
  const [pinConfirmation, setPinConfirmation] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const sequence = useRef(0);
  const nicknameValid = useMemo(
    () => nicknameSchema.safeParse(nickname).success,
    [nickname],
  );

  function continueStep() {
    setError("");
    if (step === 1 && !nicknameValid) {
      setError(messages.profile.nicknameInvalid);
      return;
    }
    setStep((current) => Math.min(current + 1, 3));
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stores || !pinHasher) return;
    setError("");
    let normalizedPin: string | null = null;
    if (pin !== "" || pinConfirmation !== "") {
      const normalized = normalizePin(pin);
      const confirmation = normalizePin(pinConfirmation);
      if (normalized === null || confirmation === null) {
        setError(messages.profile.pinInvalid);
        return;
      }
      if (normalized !== confirmation) {
        setError(messages.profile.pinMismatch);
        return;
      }
      normalizedPin = normalized;
    }
    setSaving(true);
    try {
      await createProfile(
        { nickname, avatarId, tier, pin: normalizedPin },
        {
          profileStore: stores.profiles,
          progressStore: stores.progress,
          pinHasher,
          idGenerator: { generate: () => globalThis.crypto.randomUUID() },
        },
      );
      setDone(true);
    } catch {
      setError(messages.profile.creationError);
    } finally {
      setSaving(false);
    }
  }

  if (loading)
    return (
      <main className="page-frame">
        <LoadingState />
      </main>
    );
  if (done) {
    return (
      <main className="page-frame">
        <section className="content-card" aria-labelledby="profile-done-title">
          <Avatar avatarId={avatarId} size={88} />
          <h1 id="profile-done-title" className="section-title">
            {messages.profile.doneTitle}
          </h1>
          <p className="body-copy">{messages.profile.doneDescription}</p>
          <Link className="button-primary" href="/login/student">
            {messages.profile.chooseProfile}
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="page-frame">
      <section
        className="content-card wizard-card"
        aria-labelledby="profile-title"
      >
        <Link className="back-link" href="/login/student">
          {messages.auth.backToLogin}
        </Link>
        <p className="eyebrow">{messages.auth.brand}</p>
        <h1 id="profile-title" className="section-title">
          {messages.profile.pageTitle}
        </h1>
        <ol className="step-indicator" aria-label={messages.profile.pageTitle}>
          {messages.profile.steps.map((label, index) => (
            <li
              key={label}
              aria-current={step === index ? "step" : undefined}
              className={step === index ? "step-active" : ""}
            >
              {index + 1}. {label}
            </li>
          ))}
        </ol>
        {step === 0 ? (
          <section aria-labelledby="avatar-step-title">
            <h2 id="avatar-step-title" className="section-title">
              {messages.profile.chooseAvatar}
            </h2>
            <div className="avatar-grid">
              {AVATAR_IDS.map((id, index) => (
                <button
                  key={id}
                  className="avatar-choice"
                  type="button"
                  aria-label={messages.profile.avatarLabel(index + 1)}
                  aria-pressed={avatarId === id}
                  onClick={() => setAvatarId(id)}
                >
                  <Avatar avatarId={id} size={64} />
                </button>
              ))}
            </div>
            <div className="button-row">
              <button
                className="button-primary"
                type="button"
                onClick={continueStep}
              >
                {messages.profile.continue}
              </button>
            </div>
          </section>
        ) : null}
        {step === 1 ? (
          <section aria-labelledby="nickname-step-title">
            <h2 id="nickname-step-title" className="section-title">
              {messages.profile.chooseNickname}
            </h2>
            <p className="helper-copy">{messages.profile.nicknameHint}</p>
            <label className="field-label" htmlFor="profile-nickname">
              {messages.profile.nicknameLabel}
            </label>
            <input
              id="profile-nickname"
              className="text-field"
              maxLength={24}
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              aria-invalid={error ? true : undefined}
            />
            <button
              className="button-secondary suggestion-button"
              type="button"
              onClick={() => {
                const next = suggestNickname(
                  createSeededRng(431 + ++sequence.current),
                );
                setSuggestionRound((round) => round + 1);
                setNickname(next);
                setError("");
              }}
            >
              {messages.profile.anotherSuggestion}
              {suggestionRound > 0 ? ` (${suggestionRound})` : ""}
            </button>
            <div className="button-row">
              <button
                className="button-secondary"
                type="button"
                onClick={() => setStep(0)}
              >
                {messages.profile.back}
              </button>
              <button
                className="button-primary"
                type="button"
                onClick={continueStep}
              >
                {messages.profile.continue}
              </button>
            </div>
          </section>
        ) : null}
        {step === 2 ? (
          <section aria-labelledby="tier-step-title">
            <h2 id="tier-step-title" className="section-title">
              {messages.profile.chooseTier}
            </h2>
            <div className="tier-list">
              {(
                [
                  [
                    "junior",
                    messages.profile.tierJunior,
                    messages.profile.tierJuniorHint,
                  ],
                  [
                    "middle",
                    messages.profile.tierMiddle,
                    messages.profile.tierMiddleHint,
                  ],
                  [
                    "senior",
                    messages.profile.tierSenior,
                    messages.profile.tierSeniorHint,
                  ],
                ] as const
              ).map(([value, label, hint]) => (
                <label className="tier-choice" key={value}>
                  <input
                    type="radio"
                    name="tier"
                    value={value}
                    checked={tier === value}
                    onChange={() => setTier(value)}
                  />
                  <span>
                    <strong>{label}</strong>
                    <small>{hint}</small>
                  </span>
                </label>
              ))}
            </div>
            <div className="button-row">
              <button
                className="button-secondary"
                type="button"
                onClick={() => setStep(1)}
              >
                {messages.profile.back}
              </button>
              <button
                className="button-primary"
                type="button"
                onClick={continueStep}
              >
                {messages.profile.continue}
              </button>
            </div>
          </section>
        ) : null}
        {step === 3 ? (
          <form
            aria-labelledby="pin-step-title"
            onSubmit={(event) => void saveProfile(event)}
          >
            <h2 id="pin-step-title" className="section-title">
              {messages.profile.pinOptional}
            </h2>
            <p className="helper-copy">{messages.profile.pinHint}</p>
            <label className="field-label" htmlFor="new-pin">
              {messages.profile.pinLabel}
            </label>
            <input
              id="new-pin"
              className="text-field pin-field"
              inputMode="numeric"
              type="password"
              maxLength={4}
              autoComplete="new-password"
              dir="ltr"
              value={pin}
              onChange={(event) => setPin(event.target.value)}
            />
            <label className="field-label" htmlFor="confirm-pin">
              {messages.profile.pinConfirmLabel}
            </label>
            <input
              id="confirm-pin"
              className="text-field pin-field"
              inputMode="numeric"
              type="password"
              maxLength={4}
              autoComplete="new-password"
              dir="ltr"
              value={pinConfirmation}
              onChange={(event) => setPinConfirmation(event.target.value)}
            />
            {error ? (
              <p className="inline-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="button-row">
              <button
                className="button-secondary"
                type="button"
                onClick={() => setStep(2)}
              >
                {messages.profile.back}
              </button>
              <button
                className="button-primary"
                type="submit"
                disabled={saving || !nicknameValid}
              >
                {saving ? messages.storage.loading : messages.profile.save}
              </button>
            </div>
            <button className="text-action" type="submit" disabled={saving}>
              {messages.profile.noPin}
            </button>
          </form>
        ) : null}
        {error && step !== 3 ? (
          <p className="inline-error" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    </main>
  );
}

export function HomePage() {
  const router = useRouter();
  const { stores, loading } = useStores();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [wallet, setWallet] = useState<{ xp: number; coins: number } | null>(
    null,
  );
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const numberFormat = useMemo(() => new Intl.NumberFormat("fa"), []);
  const [journey, setJourney] = useState<ReturnType<typeof selectJourney>>([]);
  const { mode, content, isFictionalDemo } = useGameContent();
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
        const currentProfile = await stores.profiles.get(session.profileId);
        if (!currentProfile) {
          setFailed(true);
          return;
        }
        const [currentWallet, results, currentStats] = await Promise.all([
          stores.progress.getWallet(currentProfile.id),
          stores.progress.getLevelResults(currentProfile.id),
          stores.progress.getStats(currentProfile.id),
        ]);
        if (active) {
          setProfile(currentProfile);
          setWallet({ xp: currentWallet.xp, coins: currentWallet.coins });
          setStats(currentStats);
          setJourney(selectJourney(content, results));
        }
      } catch {
        if (active) setFailed(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [content, isFictionalDemo, loading, mode, router, stores]);

  async function switchProfile() {
    await fetch("/api/session", { method: "DELETE" });
    router.replace("/login/student");
  }

  if (loading)
    return (
      <main className="page-frame">
        <LoadingState />
      </main>
    );
  if (failed || !profile || !wallet || !stats)
    return (
      <main className="page-frame">
        <section className="content-card">
          <p className="inline-error" role="alert">
            {messages.home.loadError}
          </p>
          <Link className="button-primary" href="/login/student">
            {messages.auth.studentSelectTitle}
          </Link>
        </section>
      </main>
    );
  return (
    <main className="page-frame">
      {isFictionalDemo ? (
        <aside className="fixture-banner" role="note">
          {messages.home.fictionalDemoBanner}
        </aside>
      ) : null}
      <section className="content-card home-card" aria-labelledby="home-title">
        <header className="home-header">
          <div className="profile-summary">
            <Avatar avatarId={profile.avatarId} size={72} />
            <div>
              <p className="eyebrow">{messages.auth.brand}</p>
              <h1 id="home-title" className="section-title">
                {messages.home.welcome(profile.nickname)}
              </h1>
            </div>
          </div>
          <button
            className="button-secondary"
            type="button"
            onClick={() => void switchProfile()}
          >
            {messages.home.switchProfile}
          </button>
        </header>
        {mode === "verified" ? (
          <aside
            className="fictional-demo-entry"
            aria-labelledby="fictional-demo-title"
          >
            <div>
              <h2 id="fictional-demo-title" className="section-title">
                {messages.home.fictionalDemoTitle}
              </h2>
              <p>{messages.home.fictionalDemoDescription}</p>
            </div>
            <Link className="button-primary" href="/demo">
              {messages.home.fictionalDemoAction}
            </Link>
          </aside>
        ) : null}
        <dl className="wallet-grid">
          <div>
            <dt>{messages.home.xp}</dt>
            <dd>{numberFormat.format(wallet.xp)}</dd>
          </div>
          <div>
            <dt>{messages.home.coins}</dt>
            <dd>{numberFormat.format(wallet.coins)}</dd>
          </div>
        </dl>
        {(() => {
          const titleProgress = progressToNextTitle(wallet.xp);
          return (
            <section
              className="traveler-progress"
              aria-label={messages.home.titleLabel}
            >
              <h2 className="section-title">
                {messages.home.titleLabel}: {titleProgress.current}
              </h2>
              {titleProgress.next ? (
                <>
                  <p>
                    {messages.home.nextTitle}: {titleProgress.next} ·{" "}
                    {numberFormat.format(wallet.xp - titleProgress.currentXp)} /{" "}
                    {numberFormat.format(
                      (titleProgress.nextXp ?? titleProgress.currentXp) -
                        titleProgress.currentXp,
                    )}
                  </p>
                  <progress
                    className="title-progress"
                    max={100}
                    value={titleProgress.progress * 100}
                    aria-label={messages.home.nextTitle}
                  />
                </>
              ) : null}
              <dl className="streak-grid">
                <div>
                  <dt>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="streak-flame"
                    >
                      <path d="M12 2c1.2 4.2-2.8 5.1-1.6 8.3.5 1.3 1.7 1.8 2.7 1.3 1.1-.6 1.3-2.1.8-3.5 3.8 2.2 5.6 5.2 4.6 8.4-.9 3-3.4 5-6.7 5s-6.1-2.2-6.6-5.4C4.7 12.3 8.4 9.2 12 2Z" />
                    </svg>
                    {messages.home.streakCurrent}
                  </dt>
                  <dd>{numberFormat.format(stats.streakCurrent)}</dd>
                </div>
                <div>
                  <dt>{messages.home.streakBest}</dt>
                  <dd>{numberFormat.format(stats.streakBest)}</dd>
                </div>
              </dl>
              <Link className="button-secondary" href="/passport">
                {messages.home.passport}
              </Link>
            </section>
          );
        })()}
        <section aria-labelledby="journey-title">
          <h2 id="journey-title" className="section-title">
            {messages.home.journey}
          </h2>
          {mode === "fixture" ? (
            <Link className="button-secondary" href="/practice">
              {messages.home.mapPractice}
            </Link>
          ) : null}
          {mode === "verified" ? (
            <p className="empty-state">{messages.play.verifiedSoon}</p>
          ) : journey.length === 0 ? (
            <p className="empty-state">{messages.play.noLevels}</p>
          ) : (
            <ul className="journey-world-list">
              {journey.map((world) => (
                <li className="journey-world" key={world.id}>
                  <article aria-labelledby={`journey-world-${world.id}`}>
                    <h3
                      className="section-title"
                      id={`journey-world-${world.id}`}
                    >
                      {world.titleFa}
                    </h3>
                    <p>{world.descriptionFa}</p>
                    <ol className="journey-region-list">
                      {world.regions.map((region) => (
                        <li className="journey-region" key={region.id}>
                          <h4>{region.nameFa}</h4>
                          <ol className="journey-level-list">
                            {region.levels.map((level) => (
                              <li
                                className={`level-card journey-node journey-node-${level.access}`}
                                key={level.id}
                              >
                                <div className="journey-node-copy">
                                  <h5>{level.titleFa}</h5>
                                  <p>{level.descriptionFa}</p>
                                  <p>
                                    {messages.play.bestStars}:{" "}
                                    <span
                                      aria-label={`${messages.play.bestStars} ${numberFormat.format(level.bestStars)} ${messages.play.stars}`}
                                    >
                                      {"★".repeat(level.bestStars)}
                                      {"☆".repeat(3 - level.bestStars)}
                                    </span>
                                  </p>
                                  <p className="journey-node-state">
                                    {level.access === "locked"
                                      ? messages.home.journeyLocked
                                      : level.access === "completed"
                                        ? messages.home.journeyCompleted
                                        : messages.home.journeyAvailable}
                                  </p>
                                </div>
                                {level.access === "locked" ? (
                                  <span
                                    className="journey-lock-mark"
                                    aria-hidden="true"
                                  >
                                    ◇
                                  </span>
                                ) : (
                                  <Link
                                    className="button-primary"
                                    href={`${isFictionalDemo ? "/demo/play" : "/play"}/${level.id}`}
                                  >
                                    {messages.play.start}
                                  </Link>
                                )}
                              </li>
                            ))}
                          </ol>
                        </li>
                      ))}
                    </ol>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </section>
      </section>
    </main>
  );
}
