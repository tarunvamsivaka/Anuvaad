"use client";

export function WavyUnderline() {
  return (
    <svg
      viewBox="0 0 180 14"
      fill="none"
      aria-hidden="true"
      className="absolute -bottom-1.5 left-0 w-full h-3 pointer-events-none"
      preserveAspectRatio="none"
    >
      <path
        d="M3 9C28 3 48 12 75 6C102 1 124 11 151 5C163 2.5 172 6 177 8"
        stroke="#C25934"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function HeroLearnerDoodle() {
  return (
    <div className="hidden lg:flex flex-col items-center select-none pointer-events-none">
      <div className="doodle-float">
        <svg width="150" height="145" viewBox="0 0 150 145" fill="none" aria-hidden="true">
          {/* Bobbing Lightbulb */}
          <g className="doodle-sparkle">
            <path
              d="M112 28C112 20.5 106 15 99 15C92 15 86 20.5 86 28C86 33 89 36.5 92 39.5V44H106V39.5C109 36.5 112 33 112 28Z"
              fill="#FEF3C7"
              stroke="#18181B"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M94 48H104" stroke="#18181B" strokeWidth="1.9" strokeLinecap="round" />
            <path d="M99 6V10M119 16L116 19M79 16L82 19M124 29H120" stroke="#C25934" strokeWidth="1.9" strokeLinecap="round" />
          </g>

          {/* Smiling minimalist learner */}
          <circle cx="58" cy="54" r="21" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
          {/* Hair */}
          <path
            d="M39 48C42 35 55 30 68 34C75 36 78 42 79 47"
            stroke="#18181B"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Eyes & Smile */}
          <circle cx="51" cy="53" r="1.8" fill="#18181B" />
          <circle cx="65" cy="53" r="1.8" fill="#18181B" />
          <path d="M52 61C55 64.5 61 64.5 64 61" stroke="#18181B" strokeWidth="1.9" strokeLinecap="round" />

          {/* Shoulders */}
          <path
            d="M32 104C34 86 44 79 58 79C72 79 82 86 84 104"
            fill="#F3EFE7"
            stroke="#18181B"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Open Notebook */}
          <rect
            x="38"
            y="95"
            width="56"
            height="34"
            rx="5"
            fill="#FFFFFF"
            stroke="#18181B"
            strokeWidth="1.9"
          />
          <path d="M66 96V128" stroke="#18181B" strokeWidth="1.6" />
          <path d="M45 106H59M45 113H57M73 106H86M73 113H84" stroke="#2D4BFF" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </div>
      <span
        className="mt-1 -rotate-3 text-xl text-[#2E6F5E]"
        style={{ fontFamily: "var(--font-hand)" }}
      >
        oh! now I get it
      </span>
    </div>
  );
}

export function HeroCodeStoryDoodle() {
  return (
    <div className="hidden lg:flex flex-col items-center select-none pointer-events-none">
      <div className="doodle-float-reverse">
        <svg width="165" height="145" viewBox="0 0 165 145" fill="none" aria-hidden="true">
          {/* Paper Airplane */}
          <path
            d="M116 18L146 10L132 38L125 27L116 18Z"
            fill="#FFFFFF"
            stroke="#18181B"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M125 27L146 10" stroke="#2D4BFF" strokeWidth="1.6" strokeLinecap="round" />

          {/* Code card </> */}
          <rect
            x="16"
            y="42"
            width="56"
            height="42"
            rx="8"
            fill="#FFFFFF"
            stroke="#18181B"
            strokeWidth="1.9"
          />
          <path
            d="M34 57L27 63L34 69M54 57L61 63L54 69M47 54L41 72"
            stroke="#2D4BFF"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Curved arrow */}
          <path
            d="M76 62C87 56 96 58 103 65"
            stroke="#C25934"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="4 4"
          />
          <path
            d="M99 66L105 66L104 60"
            stroke="#C25934"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Plain-English Speech Bubble */}
          <path
            d="M84 78C84 73.6 87.6 70 92 70H140C144.4 70 148 73.6 148 78V106C148 110.4 144.4 114 140 114H106L94 124V114H92C87.6 114 84 110.4 84 106V78Z"
            fill="#F3EFE7"
            stroke="#18181B"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M96 85H136M96 94H130M96 103H120" stroke="#18181B" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      </div>
      <span
        className="mt-1 rotate-2 text-xl text-[#C25934]"
        style={{ fontFamily: "var(--font-hand)" }}
      >
        code ↔ story!
      </span>
    </div>
  );
}

export function DirectionalArrowDoodle() {
  return (
    <div className="mt-5 flex flex-col items-center gap-1 select-none">
      <span
        className="text-lg sm:text-xl text-[#4B5563]"
        style={{ fontFamily: "var(--font-hand)" }}
      >
        try clicking an example or editing the English!
      </span>
      <svg
        width="36"
        height="34"
        viewBox="0 0 36 34"
        fill="none"
        aria-hidden="true"
        className="doodle-bounce-arrow"
      >
        <path
          d="M17 3C16 11 19 19 18 28"
          stroke="#18181B"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M11 22L18 30L25 22"
          stroke="#2D4BFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function FlowingCurvedPath() {
  return (
    <div className="w-full overflow-hidden py-6 select-none pointer-events-none" aria-hidden="true">
      <svg viewBox="0 0 1200 110" className="w-full h-24 sm:h-28">
        <path
          id="anuvaad-flow-curve"
          d="M -40 72 Q 300 14 600 62 T 1240 48"
          fill="none"
          stroke="#D7D0C3"
          strokeWidth="1.6"
          strokeDasharray="6 6"
          className="flow-dash"
        />
        <text
          fill="#4B5563"
          fontSize="14.5"
          fontWeight="500"
          letterSpacing="0.02em"
          style={{ fontFamily: "var(--font-sans)" }}
        >
          <textPath href="#anuvaad-flow-curve" startOffset="50%" textAnchor="middle">
            Paste AI code ✦ Read in plain English ✦ Change a sentence ✦ Watch code update ✦ Saved automatically ✦ Built for curious minds
          </textPath>
        </text>
      </svg>
    </div>
  );
}

export function WithoutAnuvaadDoodle() {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="34" r="20" fill="#F3EFE7" stroke="#18181B" strokeWidth="2" />
      {/* Squiggly confused eyes */}
      <path d="M22 29L27 33M27 29L22 33" stroke="#18181B" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M37 29L42 33M42 29L37 33" stroke="#18181B" strokeWidth="1.9" strokeLinecap="round" />
      {/* Wavy uncertain mouth */}
      <path d="M24 43C26.5 40 29 45 32 42C35 39 37.5 44 40 41" stroke="#C25934" strokeWidth="2" strokeLinecap="round" />
      {/* Question mark */}
      <path d="M51 14C51 11.5 55 11.5 55 14C55 16 52.5 16.5 52.5 18.5" stroke="#18181B" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="52.5" cy="21.5" r="1" fill="#18181B" />
    </svg>
  );
}

export function WithAnuvaadDoodle() {
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="34" r="20" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
      <circle cx="25" cy="31" r="2" fill="#18181B" />
      <circle cx="39" cy="31" r="2" fill="#18181B" />
      <path d="M25 39C28 43 36 43 39 39" stroke="#2E6F5E" strokeWidth="2.1" strokeLinecap="round" />
      {/* Sparkle rays */}
      <path d="M32 6V10M48 12L45 15M16 12L19 15" stroke="#2D4BFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function StepClipboardDoodle() {
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true" className="doodle-float">
      <rect x="13" y="12" width="30" height="36" rx="5" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.9" />
      <rect x="21" y="8" width="14" height="7" rx="3" fill="#F3EFE7" stroke="#18181B" strokeWidth="1.9" />
      <path d="M20 25H36M20 32H33M20 39H28" stroke="#2D4BFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function StepStorybookDoodle() {
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true" className="doodle-wiggle">
      <path
        d="M8 14C8 12.3 9.3 11 11 11H26C27.1 11 28 11.9 28 13V43C28 43 22 40 11 41C9.3 41.2 8 39.8 8 38.2V14Z"
        fill="#FFFFFF"
        stroke="#18181B"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M48 14C48 12.3 46.7 11 45 11H30C28.9 11 28 11.9 28 13V43C28 43 34 40 45 41C46.7 41.2 48 39.8 48 38.2V14Z"
        fill="#F3EFE7"
        stroke="#18181B"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M14 20H22M14 27H21M34 20H42M34 27H40" stroke="#2E6F5E" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function StepMagicPencilDoodle() {
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true" className="doodle-pencil">
      <path
        d="M14 38L36 16L42 22L20 44L12 46L14 38Z"
        fill="#FFFFFF"
        stroke="#18181B"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M32 20L38 26" stroke="#C25934" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M43 11V15M47 13H43M19 14L21 17" stroke="#2D4BFF" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function EmptySavedDoodle() {
  return (
    <svg width="88" height="88" viewBox="0 0 88 88" fill="none" aria-hidden="true" className="doodle-float">
      <rect x="20" y="18" width="48" height="54" rx="8" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
      <path d="M31 33H57M31 43H53M31 53H45" stroke="#D7D0C3" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="64" cy="22" r="9" fill="#F3EFE7" stroke="#2D4BFF" strokeWidth="2" />
      <path d="M64 18V26M60 22H68" stroke="#2D4BFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
