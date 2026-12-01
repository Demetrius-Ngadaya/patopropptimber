import { SeedQuery } from "@/components/providers/SeedQuery";
import { apiUrl } from "@/lib/server/backend";
import { currentBusiness } from "@/lib/server/business";
import type { LoginSlide } from "@/features/auth/components/LoginSlider";

/** The login pictures, fetched on the server (cached a minute) so the first one starts loading with the page. */
async function loginSlides(business: string | null): Promise<{ success: boolean; data: LoginSlide[] } | undefined> {
  try {
    const res = await fetch(apiUrl("public/login-slides") + (business ? `?business=${encodeURIComponent(business)}` : ""), {
      headers: { Accept: "application/json" },
      next: { revalidate: 60, tags: ["login-slides"] },
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return undefined;
    return (await res.json()) as { success: boolean; data: LoginSlide[] };
  } catch {
    return undefined; // the slider asks again from the browser
  }
}

export default async function LoginLayout({ children }: { children: React.ReactNode }) {
  const slides = await loginSlides(await currentBusiness());
  const first = slides?.data?.[0];
  const poster = !first;
  return (
    <>
      {slides && <SeedQuery queryKey={["public/login-slides", {}]} data={slides} />}
      {/* The first picture downloads with the page, not after it. */}
      <link
        rel="preload"
        as="image"
        href={poster ? "/images/posters/patopro-voice-1200.webp" : first.image_url}
        imageSrcSet={poster ? "/images/posters/patopro-voice-640.webp 640w, /images/posters/patopro-voice-1200.webp 1200w" : first.image_small_url && first.image_small_url !== first.image_url ? `${first.image_small_url} 960w, ${first.image_url} 1920w` : undefined}
        imageSizes={poster ? "45vw" : "55vw"}
        media="(min-width: 1024px)"
        fetchPriority="high"
      />
      {children}
    </>
  );
}
