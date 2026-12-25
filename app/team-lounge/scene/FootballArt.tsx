import { memo, useState } from "react";
import "./football.css";

export type BallMotion = Readonly<{
  vx: number;
  vy: number;
  spin: number;
}>;

export function BallWake({ vx, vy, spin }: BallMotion) {
  const speed = Math.hypot(vx, vy);
  if (!Number.isFinite(speed) || speed <= 16) return null;
  const strength = Math.min(1, (speed - 16) / 32);
  // Undo the ball's interpolated spin so the wake points along its flight.
  const direction = Math.atan2(vy, vx) - spin;
  return (
    <svg
      className="lounge-football-wake"
      aria-hidden="true"
      viewBox="-50 -50 100 100"
      style={{
        transform: `translate(-50%, -50%) rotate(${direction}rad)`,
        opacity: Math.min(1, strength * 2),
      }}
    >
      <g transform={`translate(-37 0) scale(${0.35 + strength * 0.75} 1)`}>
        <path
          d="M0 -27 -83 -25 -5 -15 -62 -11 -6 2 -116 4 -1 20Z"
          fill="#07546a"
          opacity=".64"
        />
        <path d="M3 -29 -80 -25 0 -17Z M-6 6 -125 4 0 15Z" fill="#fffad3" />
        <path d="M-6 -13 -53 -9 -2 -4Z M0 19 -65 22 3 27Z" fill="#ffb624" />
      </g>
    </svg>
  );
}

export const MiniGoal = memo(function MiniGoal({ score }: { score: number }) {
  const [last, setLast] = useState({ score, scored: false });
  if (last.score !== score) {
    // A restored room already has a score. Only play a new goal, including 99 → 00.
    setLast({ score, scored: score === (last.score + 1) % 100 });
  }
  return (
    <>
      <path
        d="M16 99 34 66H146L165 99 157 106H27Z"
        fill="#07384e"
        opacity=".25"
      />
      <path
        d="M16 95 34 64H146L165 95"
        stroke="#11354f"
        strokeWidth="10"
        fill="none"
      />
      <path
        d="M16 95 34 64H146L165 95"
        stroke="#28beba"
        strokeWidth="5"
        fill="none"
      />
      <g
        key={score}
        className={`lounge-football-net${last.scored ? " lounge-football-net--scored" : ""}`}
      >
        <path
          d="M15 12H165V92L146 64Q90 72 34 64L15 92Z"
          fill="#052e46"
          opacity=".75"
        />
        <path
          d="M16 26Q90 32 164 26M16 43Q90 51 164 43M16 61 34 64Q90 72 146 64L164 61M16 76 33 64M164 76 147 64M27 14 34 64M45 14 50 66M63 14 66 67M81 14 82 68M99 14 98 68M117 14 114 67M135 14 130 66M153 14 146 64"
          fill="none"
          strokeWidth="4"
          stroke="#dcfa67"
        />
        <path
          className="lounge-football-rays"
          d="M-5 28 -26 21 -7 38Z M-8 51 -23 59 -6 61Z M185 28 206 21 187 38Z M188 51 203 59 186 61Z"
          fill="#ffd13d"
          stroke="#153451"
          strokeWidth="3"
        />
      </g>
      <g fill="none">
        <path
          d="M15 97V20Q15 10 25 10H155Q165 10 165 20V97"
          stroke="#092b46"
          strokeWidth="20"
        />
        <path
          d="M15 97V20Q15 10 25 10H155Q165 10 165 20V97"
          stroke="#23629d"
          strokeWidth="13"
        />
        <path
          d="M12 89V19Q12 7 25 7H155Q162 7 162 19V89"
          stroke="#88ddea"
          strokeWidth="4"
        />
        <path
          d="M15 34V43M15 66V75M165 34V43M165 66V75M38 10H49M131 10H142"
          strokeLinecap="butt"
          strokeWidth="15"
          stroke="#ff8051"
        />
      </g>
      <g fill="#38dece" stroke="#092b46" strokeWidth="4">
        <rect x="2" y="91" width="26" height="15" rx="7" />
        <rect x="152" y="91" width="26" height="15" rx="7" />
      </g>
    </>
  );
});

function Glove({ side }: { side: number }) {
  return (
    <g transform={`translate(90 74) scale(${side} 1)`}>
      <g className="lounge-keeper-arm" data-side={side}>
        <path
          d="M13 0 35 9 54 -7"
          fill="none"
          stroke="#122949"
          strokeWidth="19"
        />
        <path
          d="M14 -2 35 7 54 -9"
          fill="none"
          stroke="#e2f4fe"
          strokeWidth="10"
        />
        <circle
          cx="36"
          cy="9"
          r="7"
          fill="#4386c0"
          stroke="#122949"
          strokeWidth="4"
        />
        <g transform="translate(61 -13) rotate(24)">
          <path
            d="M-14 16 -24 -3Q-26 -15 -14 -8L-13 -20Q-11 -26 -5 -21Q0 -29 5 -21Q14 -24 14 -13Q24 -13 17 7L13 17Z"
            fill="#ff7c47"
            stroke="#112744"
            strokeWidth="5"
          />
          <path
            d="M-6 -17 -6 -8M4 -17 4 -8M13 -12 12 -6"
            fill="none"
            stroke="#bc3026"
            strokeWidth="3"
          />
          <path d="M-8 3Q0 -7 9 4L8 10H-6Z" fill="#cb322a" />
          <path d="M-13 17H12" stroke="#112744" strokeWidth="11" />
          <path d="M-10 17H10" stroke="#27dacc" strokeWidth="5" />
        </g>
      </g>
    </g>
  );
}

export const RobotGoalie = memo(function RobotGoalie({
  lean,
}: {
  lean: number;
}) {
  return (
    <g className="lounge-football-keeper" data-lean={lean}>
      <rect
        x="20"
        y="112"
        width="140"
        height="19"
        rx="8"
        fill="#35678e"
        stroke="#132747"
        strokeWidth="6"
      />
      <path d="M30 118H150" stroke="#61d1ec" strokeWidth="4" />
      <path
        d="M58 114 68 93 90 89 112 93 122 114"
        stroke="#132747"
        strokeWidth="22"
        fill="none"
      />
      <path
        d="M58 111 68 93 90 89 112 93 122 111"
        stroke="#d7e9ef"
        strokeWidth="10"
        fill="none"
      />
      <path d="M46 116H65M115 116H134" stroke="#132747" strokeWidth="17" />
      <path d="M46 113H65M115 113H134" stroke="#ffad41" strokeWidth="8" />
      <g className="lounge-keeper-torso">
        <Glove side={-1} />
        <Glove side={1} />
        <path
          d="M68 67H112L105 94Q90 101 75 94Z"
          fill="#38caba"
          stroke="#132747"
          strokeWidth="6"
        />
        <path
          d="M81 77 90 85 99 77"
          fill="none"
          stroke="#fffac9"
          strokeWidth="6"
        />
        <rect
          x="45"
          y="27"
          width="90"
          height="29"
          rx="10"
          fill="#ffab3f"
          stroke="#132747"
          strokeWidth="5"
        />
        <path
          d="M55 38Q55 6 90 6T125 38V50Q125 70 90 70T55 50Z"
          fill="#d5ecf2"
          stroke="#132747"
          strokeWidth="6"
        />
        <path d="M63 30Q67 13 90 13T117 30Z" fill="white" />
        <rect x="62" y="30" width="56" height="29" rx="13" fill="#112747" />
        <path
          className="lounge-keeper-eyes"
          d="M73 48Q78 35 84 48M96 48Q102 35 107 48"
          fill="none"
          stroke="#38ffff"
          strokeWidth="5"
        />
      </g>
    </g>
  );
});
