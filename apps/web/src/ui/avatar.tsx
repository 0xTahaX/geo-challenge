export const AVATAR_IDS = Array.from(
  { length: 10 },
  (_, index) => `avatar-${String(index + 1).padStart(2, "0")}`,
);

const COLORS = [
  "#087e74",
  "#345d8d",
  "#a45136",
  "#76529a",
  "#237a59",
  "#93621a",
  "#176d8b",
  "#8a4663",
  "#536c31",
  "#50549a",
];

export function Avatar({
  avatarId,
  label,
  size = 64,
}: {
  avatarId: string;
  label?: string;
  size?: number;
}) {
  const parsed = Number(avatarId.replace("avatar-", ""));
  const index = Number.isFinite(parsed)
    ? Math.max(0, parsed - 1) % COLORS.length
    : 0;
  const variant = index % 5;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      className="avatar-art"
    >
      <circle cx="40" cy="40" r="38" fill={COLORS[index]} />
      {variant === 0 ? (
        <path
          d="M20 34 22 16l14 9m8 0 14-9 2 18"
          fill="#f4cda8"
          stroke="#12314a"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      ) : null}
      {variant === 1 ? (
        <path
          d="M23 28 18 13l17 10m7 0 17-10-5 15"
          fill="#f4cda8"
          stroke="#12314a"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      ) : null}
      {variant === 2 ? (
        <path
          d="M22 34c0-18 9-26 18-26s18 8 18 26v12H22z"
          fill="#f4cda8"
          stroke="#12314a"
          strokeWidth="3"
        />
      ) : null}
      {variant === 3 ? (
        <path
          d="M18 36c0-17 10-25 22-25 9 0 18 8 21 23l-9 4-9-12-9 12-12-2z"
          fill="#f4cda8"
          stroke="#12314a"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      ) : null}
      {variant === 4 ? (
        <path
          d="m25 24 15-12 15 12-4 10H29z"
          fill="#f4cda8"
          stroke="#12314a"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      ) : null}
      <ellipse
        cx="40"
        cy="42"
        rx="22"
        ry="24"
        fill="#f4cda8"
        stroke="#12314a"
        strokeWidth="3"
      />
      <ellipse cx="32" cy="40" rx="2.5" ry="3.5" fill="#12314a" />
      <ellipse cx="48" cy="40" rx="2.5" ry="3.5" fill="#12314a" />
      <path
        d="M33 51c4 4 10 4 14 0"
        fill="none"
        stroke="#a45136"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {variant === 0 ? (
        <path d="M20 61c8-8 32-8 40 0v13H20z" fill="#fff" opacity=".9" />
      ) : null}
      {variant === 1 ? (
        <circle
          cx="56"
          cy="24"
          r="5"
          fill="#ffc43d"
          stroke="#12314a"
          strokeWidth="2"
        />
      ) : null}
      {variant === 2 ? (
        <path
          d="M25 30c7-9 23-9 30 0"
          fill="none"
          stroke="#12314a"
          strokeWidth="4"
          strokeLinecap="round"
        />
      ) : null}
      {variant === 3 ? (
        <path
          d="M34 38h-5m27 0h-5"
          stroke="#12314a"
          strokeWidth="2"
          strokeLinecap="round"
        />
      ) : null}
      {variant === 4 ? <circle cx="40" cy="31" r="3" fill="#087e74" /> : null}
    </svg>
  );
}
