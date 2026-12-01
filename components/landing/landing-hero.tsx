import Image from "next/image";
import Link from "next/link";
import { repositoryUrl } from "./landing-links";

export function LandingHero() {
  return (
    <section
      className="landing-hero landing-width"
      aria-labelledby="landing-title"
    >
      <div className="landing-copy">
        <p className="landing-eyebrow">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M4 20C4 10 10 5 21 3c-2 10-7 16-15 15m-3 3L15 10" />
          </svg>
          AI-powered pet care
        </p>
        <h1 id="landing-title">
          <span className="landing-title-first">
            A cozy home for
            <svg viewBox="0 0 40 42" fill="none" aria-hidden="true">
              <path
                d="m5 14 6-11m5 18 14-8m-13 20 14 2"
                stroke="currentColor"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            </svg>
          </span>{" "}
          <span>your guinea pig</span> <span>memories.</span>
        </h1>
        <p className="landing-intro">
          Organize memories with AI, track daily care, and keep every little
          moment in one private place.
        </p>
        <div className="landing-actions">
          <Link
            prefetch={false}
            className="landing-button landing-button-primary"
            href="/demo"
            aria-describedby="interactive-demo-note"
          >
            Explore Interactive Demo <span aria-hidden="true">→</span>
          </Link>
          <a className="landing-button" href={repositoryUrl}>
            <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38l-.01-1.49c-2.23.49-2.7-.95-2.7-.95-.36-.92-.89-1.17-.89-1.17-.72-.49.06-.48.06-.48.8.06 1.22.82 1.22.82.7 1.23 1.86.87 2.32.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.58.82-2.14-.08-.2-.35-1.02.08-2.12 0 0 .67-.21 2.2.82a7.7 7.7 0 0 1 4 0c1.53-1.03 2.2-.82 2.2-.82.43 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.14 0 3.07-1.87 3.75-3.65 3.95.29.25.54.74.54 1.49l-.01 2.2c0 .21.14.45.55.38A8 8 0 0 0 8 0Z" />
            </svg>
            View on GitHub
          </a>
        </div>
        <p id="interactive-demo-note" className="landing-demo-support">
          No account required. Explore with sample data.
        </p>
      </div>
      <div className="landing-photo">
        <Image
          src="/landing/cozy-guinea-pig-cuddle.jpg"
          alt="Two guinea pigs nestled together on a cream knit blanket"
          fill
          sizes="(max-width: 799px) 130vw, (max-width: 1360px) 73vw, 1000px"
          preload
        />
        <svg
          className="landing-heart"
          viewBox="0 0 55 58"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M14 52C10 41 5 17 13 8c6-7 16-2 17 10 11-9 23-1 20 9-3 11-23 20-36 25Z"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </section>
  );
}
