import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#C25934",
          borderRadius: 40,
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 64 64"
          width="180"
          height="180"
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
      </div>
    ),
    { ...size }
  );
}
