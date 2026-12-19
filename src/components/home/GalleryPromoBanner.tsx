import Image from "next/image";
import Link from "next/link";

/** "More Than a Portfolio. An Experience." banner. The whole banner, including
 *  its gold Step Inside button, is one link into the 3D gallery, so the button
 *  works wherever a visitor taps or clicks. Square art on phones, wide on larger
 *  screens. */
export default function GalleryPromoBanner() {
  const alt =
    "More Than a Portfolio. An Experience. A bird's-eye view of the Created by Coach B 3D gallery. Walk the galleries, watch the films, discover the hidden rooms, take on the challenge. Step inside.";
  return (
    <section aria-label="Step inside the 3D gallery" className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <Link
        href="/gallery"
        aria-label="Step inside the 3D gallery"
        className="group relative block overflow-hidden rounded-2xl border border-gallery-accent/25 shadow-[0_30px_80px_rgba(0,0,0,0.55)] transition-[border-color,transform] duration-300 hover:border-gallery-accent/70 focus-visible:border-gallery-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gallery-accent/70"
      >
        <Image
          src="/images/promo/step-inside-square.jpg"
          alt={alt}
          width={1440}
          height={1440}
          sizes="100vw"
          className="block h-auto w-full sm:hidden"
        />
        <Image
          src="/images/promo/step-inside-wide.jpg"
          alt={alt}
          width={2560}
          height={1440}
          sizes="(min-width: 1280px) 1216px, 100vw"
          className="hidden h-auto w-full transition-transform duration-700 group-hover:scale-[1.01] sm:block"
        />
      </Link>
    </section>
  );
}
