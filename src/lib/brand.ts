import icon from "@/assets/burro-icon.png.asset.json";
import lightLogo from "@/assets/burro-logo-light.png.asset.json";
import darkLogo from "@/assets/burro-logo-dark.png.asset.json";
import wordmark from "@/assets/burro-logo-full.png.asset.json";

export const brand = {
  name: "Burro Staffing",
  tagline: "Bringing the right people into every child's world.",
  email: "hello@burrostaffing.co.uk",
  website: "www.burrostaffing.co.uk",
  icon: icon.url,
  wordmark: wordmark.url,
  lightLogo: lightLogo.url,
  darkLogo: darkLogo.url,
};

export function brandHead(page: string) {
  const title = `${page} | ${brand.name}`;
  const description = `${brand.name} — ${page}. ${brand.tagline}`;
  return { meta: [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] };
}