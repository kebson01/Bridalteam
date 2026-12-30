"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { track } from "@/lib/events";
import { gaEvent } from "@/lib/google-analytics";
import { CATERING_PER_GUEST } from "@/lib/home-start";

/** The guest slider: what the food alone costs for a guest list this size. */
export default function HomeGuestCost() {
  const id = useId();
  const [guests, setGuests] = useState(75);
  const counted = useRef(false);
  return (
    <>
      <div className="mt-6 max-w-[460px]">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={id} className="text-base font-medium text-ink">
            Guests
          </label>
          <span className="font-display text-[25px] font-medium leading-none text-ink">{guests}</span>
        </div>
        <input
          id={id}
          type="range"
          min={10}
          max={250}
          step={5}
          value={guests}
          onChange={(e) => {
            setGuests(Number(e.target.value));
            if (counted.current) return;
            counted.current = true;
            track("guest_cost", "/");
            gaEvent({ name: "guest_cost", params: {} });
          }}
          className="guest-range mt-1 h-9 w-full cursor-pointer"
        />
      </div>
      <div aria-live="polite" className="mt-3">
        <p className="font-display text-[52px] font-medium leading-none text-ink lg:text-[68px]">
          ${(guests * CATERING_PER_GUEST).toLocaleString("en-US")}
        </p>
        <p className="mt-2 max-w-[440px] text-lg text-ink-soft">
          That&rsquo;s food alone, at about ${CATERING_PER_GUEST} a guest. The venue, the photos and the dress come
          after that.
        </p>
      </div>
      <Link
        href={`/wedding-budget-calculator?guests=${guests}`}
        className="mt-3 inline-flex min-h-11 items-center text-lg font-semibold text-ink underline underline-offset-4"
      >
        See the rest of the budget
      </Link>
    </>
  );
}
