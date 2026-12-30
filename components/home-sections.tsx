import Image from "next/image";
import Link from "next/link";
import HomeGuestCost from "@/components/home-guest-cost";

/**
 * The homepage below the date picker (components/home-start.tsx).
 *
 * Photos in public/media/home. From Unsplash (free license):
 *   camera.webp          Amrit Sangar      unsplash.com/photos/Vrwbwm-jvm0
 *   flowers.webp         Dan Edwards       unsplash.com/photos/8bhzvpM8PJ4
 *   long-table.webp      M F (@mfe1)       unsplash.com/photos/fb0_wj2MZk4
 *   cake.webp            Mads Eneqvist     unsplash.com/photos/Xb5c2x6wJPc
 *   candlelit-roses.webp Zane Persaud      unsplash.com/photos/r3XxZj-J4uQ
 *   floral-arch.webp     David Goldman     unsplash.com/photos/kdlfXY9rvZA
 * From Pexels (free license), chosen by the owner on December 30, 2026:
 *   couple-couch.webp    Mikhail Nilov     pexels.com/photo/6894025
 *   couple-laptop.webp   Antoni Shkraba    pexels.com/photo/6207751
 *   friends-phone.webp   Ketut Subiyanto   pexels.com/photo/4353618
 * dress-and-tux.webp is the owner's own wedding photo.
 */

export function GuestListCost() {
  return (
    <section className="bg-stone-4 py-12 lg:py-[72px]">
      <div className="mx-auto grid max-w-6xl items-center gap-x-16 gap-y-7 px-5 lg:grid-cols-2">
        <div>
          <h2 className="text-[34px] font-medium leading-[1.15] text-ink lg:text-[46px]">
            What will your guest list really cost?
          </h2>
          <HomeGuestCost />
        </div>
        <div className="relative h-[250px] overflow-hidden rounded-[28px] sm:h-[340px] lg:h-[400px]">
          <Image
            src="/media/guides/reception-table.webp"
            alt="A long wood table set with candles and roses"
            fill
            sizes="(max-width: 1024px) 100vw, 540px"
            className="object-cover object-[50%_60%]"
          />
        </div>
      </div>
    </section>
  );
}

export function WhoIsHelping() {
  return (
    <section className="bg-brand py-11 lg:py-[72px]">
      <div className="mx-auto grid max-w-6xl items-center gap-x-16 gap-y-7 px-5 lg:grid-cols-2">
        <div className="relative h-[250px] overflow-hidden rounded-[28px] sm:h-[340px] lg:h-[400px]">
          <Image
            src="/media/home/couple-laptop.webp"
            alt="A couple sits at their table looking at a laptop together"
            fill
            sizes="(max-width: 1024px) 100vw, 540px"
            className="object-cover object-[45%_30%]"
          />
        </div>
        {/* White on the brand orange needs 24px and up. */}
        <div className="text-white">
          <h2 className="text-[40px] font-medium leading-[1.15] lg:text-[54px]">Who&rsquo;s helping you plan?</h2>
          <p className="mt-4 max-w-[460px] text-2xl font-medium leading-[1.4]">
            Invite your partner, your wedding planner or a friend. They&rsquo;ll see the plan, check things off and add
            ideas.
          </p>
        </div>
      </div>
    </section>
  );
}

const IDEAS = [
  { src: "/media/home/floral-arch.webp", alt: "White fabric and red and pink flowers on a wooden wedding arch" },
  { src: "/media/home/candlelit-roses.webp", alt: "Roses and floating candles in glass vases" },
  { src: "/media/home/cake.webp", alt: "A four-layer white cake with berries and pink flowers" },
  { src: "/media/home/flowers.webp", alt: "Pink rose and white flower bouquets on a wooden table" },
];

export function LookingForIdeas() {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-14 pt-12 lg:pb-20 lg:pt-[72px]">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
        <h2 className="text-[34px] font-medium leading-[1.15] text-ink lg:text-[46px]">Looking for ideas?</h2>
        <Link
          href="/inspiration"
          className="inline-flex min-h-11 items-center text-lg font-semibold text-ink underline underline-offset-4"
        >
          See the gallery
        </Link>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-[1.4fr_1fr_1fr_1.4fr] lg:gap-[18px]">
        {IDEAS.map((photo) => (
          <Link
            key={photo.src}
            href="/inspiration"
            tabIndex={-1}
            className="relative block h-[170px] overflow-hidden rounded-[22px] sm:h-[240px] lg:h-[280px]"
          >
            <Image
              src={photo.src}
              alt={photo.alt}
              fill
              sizes="(max-width: 1024px) 50vw, 330px"
              className="object-cover"
            />
          </Link>
        ))}
      </div>
    </section>
  );
}
