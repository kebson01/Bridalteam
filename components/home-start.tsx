"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { track } from "@/lib/events";
import { gaEvent } from "@/lib/google-analytics";
import { homeTimeline, localToday, longDate, usableWeddingDate, yearFrom } from "@/lib/home-start";

/** White on the brand orange passes contrast only as large text, so this stays 19px bold. */
export const MAIN_BUTTON =
  "inline-flex h-[52px] shrink-0 items-center justify-center rounded-full bg-brand-btn px-7 text-[19px] font-bold text-white transition-transform hover:-translate-y-0.5";

/** The top of the homepage: pick a date, and the timeline shows up under it. */
export default function HomeStart() {
  const id = useId();
  const [date, setDate] = useState("");
  // Set after mount, so the server render and the first client render agree.
  const [today, setToday] = useState("");
  const [asked, setAsked] = useState(0);
  const [problem, setProblem] = useState(false);
  const timeline = useRef<HTMLElement>(null);
  const counted = useRef(false);

  useEffect(() => setToday(localToday()), []);

  const ready = usableWeddingDate(date, today);

  // Only the button moves the page; typing a date never does.
  useEffect(() => {
    if (!asked || !timeline.current) return;
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    timeline.current.scrollIntoView?.({ behavior: calm ? "auto" : "smooth", block: "start" });
  }, [asked]);

  function start(e: FormEvent) {
    e.preventDefault();
    const now = today || localToday();
    if (date && !usableWeddingDate(date, now)) {
      setProblem(true);
      return;
    }
    setProblem(false);
    if (!date) {
      setDate(yearFrom(now));
      track("date_guessed", "/");
    }
    setAsked((n) => n + 1);
  }

  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-x-14 gap-y-9 overflow-x-clip px-5 pb-11 pt-7 lg:grid-cols-[1fr_1.18fr] lg:pb-16 lg:pt-10">
        <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <h1 className="text-[44px] font-medium leading-[1.05] tracking-[-0.015em] text-ink lg:text-[60px]">
            You&rsquo;re getting married.
            <br />
            What&rsquo;s next?
          </h1>
          <p className="mt-4 max-w-[430px] text-balance text-lg leading-normal text-ink-soft lg:text-xl">
            Pick your date, and we&rsquo;ll show you what to do and when.
          </p>
          <form
            onSubmit={start}
            noValidate
            className="mt-6 flex w-full max-w-[470px] flex-col gap-3 text-left sm:flex-row sm:items-end"
          >
            <div className="min-w-0 flex-1">
              <label htmlFor={`${id}-date`} className="mb-1.5 block text-base font-semibold text-ink">
                Wedding date
              </label>
              <input
                id={`${id}-date`}
                type="date"
                min={today || undefined}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setProblem(false);
                  if (!counted.current && usableWeddingDate(e.target.value, today || localToday())) {
                    counted.current = true;
                    track("date_picked", "/");
                    gaEvent({ name: "date_picked", params: {} });
                  }
                }}
                aria-invalid={problem || undefined}
                aria-describedby={`${id}-note`}
                className="h-[52px] w-full rounded-full border-[1.5px] border-[#8a8f94] bg-white px-4 text-[17px] font-medium text-ink focus:border-brand"
              />
            </div>
            <button type="submit" className={MAIN_BUTTON}>
              See what&rsquo;s first
            </button>
          </form>
          <p id={`${id}-note`} role={problem ? "alert" : undefined} className="mt-3 text-balance text-base text-[#595959]">
            {problem
              ? "Pick a date from today on, up to ten years out."
              : "No date yet? Take a guess. You can change it later."}
          </p>
        </div>

        <div className="relative mx-auto h-[400px] w-full max-w-[560px] lg:h-[540px] lg:max-w-none">
          <div
            aria-hidden="true"
            className="absolute -right-5 top-9 h-[290px] w-[72%] rounded-l-[150px] bg-brand sm:rounded-r-[32px] lg:h-[450px] lg:rounded-l-[230px] lg:rounded-r-[40px]"
          />
          <div className="absolute left-0 top-0 h-[285px] w-[94%] overflow-hidden rounded-3xl lg:h-[400px] lg:w-[88%] lg:rounded-[32px]">
            <Image
              src="/media/home/couple-couch.webp"
              alt="A smiling couple sits on the couch looking at a laptop"
              fill
              preload
              sizes="(max-width: 1024px) 94vw, 540px"
              className="object-cover object-[60%_30%]"
            />
          </div>
          <div className="absolute bottom-0 right-0 h-[180px] w-[42%] overflow-hidden rounded-[22px] border-[5px] border-white lg:h-[285px] lg:rounded-[28px]">
            <Image
              src="/media/home/friends-phone.webp"
              alt="Three friends laugh at something on a phone"
              fill
              loading="eager"
              sizes="(max-width: 1024px) 42vw, 260px"
              className="object-cover object-[50%_25%]"
            />
          </div>
          <p className="absolute bottom-0 left-0 max-w-[54%] rounded-[20px] bg-white px-[18px] py-4 font-display text-2xl font-medium leading-[1.15] text-brand shadow-[0_16px_40px_-14px_rgba(34,34,34,0.45)] lg:bottom-4 lg:px-6 lg:py-5 lg:text-[28px]">
            Plan with your friends.
            <br />
            Always free.
          </p>
        </div>
      </section>

      {ready && (
        <section ref={timeline} aria-labelledby={`${id}-when`} className="scroll-mt-20 pb-14 pt-2 lg:pb-20">
          <div className="mx-auto max-w-6xl px-5" aria-live="polite">
            <h2 id={`${id}-when`} className="text-[32px] font-medium leading-tight text-ink lg:text-[42px]">
              {longDate(date)}
            </h2>
            <p className="mt-2 text-lg text-ink-soft">
              Here&rsquo;s what to do and when.<span className="lg:hidden"> Swipe to see more.</span>
            </p>
          </div>
          <ul
            tabIndex={0}
            aria-label="Wedding steps by date"
            className="mt-6 flex snap-x snap-proximity gap-[18px] overflow-x-auto px-[max(1.25rem,calc((100%-72rem)/2+1.25rem))] pb-4 [scroll-padding-left:max(1.25rem,calc((100%-72rem)/2+1.25rem))]"
          >
            {homeTimeline(date, today).map((card) => (
              <li key={card.label} className="w-[226px] shrink-0 snap-start lg:w-[262px]">
                <div className="relative h-[270px] overflow-hidden rounded-3xl lg:h-[310px]">
                  <Image src={card.src} alt={card.alt} fill sizes="262px" className="object-cover" />
                </div>
                <p className="mt-3.5 text-base font-semibold text-[#595959]">{card.when}</p>
                <h3 className="mt-0.5 text-[23px] font-medium leading-tight text-ink">{card.label}</h3>
              </li>
            ))}
          </ul>
          <div className="mx-auto mt-5 flex max-w-6xl flex-wrap items-center gap-x-7 gap-y-3 px-5">
            <Link
              href={`/auth/signup?next=${encodeURIComponent(`/onboarding?date=${date}`)}`}
              onClick={() => {
                track("timeline_save", "/");
                gaEvent({ name: "timeline_save", params: {} });
              }}
              className={MAIN_BUTTON}
            >
              Save your timeline
            </Link>
            <Link
              href={`/wedding-checklist?date=${date}`}
              className="inline-flex min-h-11 items-center text-lg font-semibold text-ink underline underline-offset-4"
            >
              See every step
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
