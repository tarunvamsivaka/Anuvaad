import { ImageResponse } from "next/og";

export const alt = "Anuvaad — Understand any code in plain English";
export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "#FAF8F4",
          color: "#18181B",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "sans-serif",
          borderTop: "12px solid #C25934",
          padding: "48px 72px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            marginBottom: 28,
            gap: 24,
          }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 64 64"
            width="96"
            height="96"
            fill="none"
          >
            <rect width="64" height="64" rx="15" fill="#C25934" />
            <path
              d="M12.5 17.5C12.5 16.2 13.7 15.3 15 15.6L29.2 19.2C30.1 19.4 30.7 20.2 30.7 21.1V47.6C30.7 48.8 29.6 49.6 28.4 49.3L14.2 45.7C13.2 45.5 12.5 44.6 12.5 43.6V17.5Z"
              fill="#FAF8F4"
            />
            <path
              d="M51.5 17.5C51.5 16.2 50.3 15.3 49 15.6L34.8 19.2C33.9 19.4 33.3 20.2 33.3 21.1V47.6C33.3 48.8 34.4 49.6 35.6 49.3L49.8 45.7C50.8 45.5 51.5 44.6 51.5 43.6V17.5Z"
              fill="#FAF8F4"
            />
            <path
              d="M24.8 26.8L18.4 32.5L24.8 38.2"
              stroke="#18181B"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="42.4" cy="30.2" r="4.3" fill="#C25934" />
            <path
              d="M46.6 30.5C46.6 35.1 44.2 38.6 39.8 39.9"
              stroke="#C25934"
              strokeWidth="3.6"
              strokeLinecap="round"
            />
          </svg>
          <span
            style={{
              fontSize: 88,
              fontWeight: 700,
              letterSpacing: "-0.03em",
              color: "#18181B",
            }}
          >
            Anuvaad
          </span>
        </div>

        <p
          style={{
            fontSize: 42,
            fontWeight: 600,
            color: "#18181B",
            margin: "0 0 12px 0",
            textAlign: "center",
          }}
        >
          Understand any code.
        </p>

        <p
          style={{
            fontSize: 28,
            color: "#4B5563",
            maxWidth: "82%",
            textAlign: "center",
            lineHeight: 1.4,
            margin: "0 0 28px 0",
          }}
        >
          Read code like a story. Edit plain English to update the code.
        </p>

        <div
          style={{
            display: "flex",
            background: "#F3EFE7",
            color: "#C25934",
            border: "1px solid #E6E1D8",
            borderRadius: 999,
            padding: "10px 24px",
            fontSize: 22,
            fontWeight: 600,
          }}
        >
          Free for kids, students &amp; beginners
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
