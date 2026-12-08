import type { Metadata } from "next";
import { PublicShell } from "@/components/layout/public-shell";
import { ArchiveTeaserSection } from "@/features/landing/archive-teaser-section";
import { FinalCtaSection } from "@/features/landing/final-cta-section";
import { HeroSection } from "@/features/landing/hero-section";
import { LoyaltyPreviewSection } from "@/features/landing/loyalty-preview-section";
import { MarqueeStrip } from "@/features/landing/marquee-strip";
import { PillarsSection } from "@/features/landing/pillars-section";
import { StorySection } from "@/features/landing/story-section";

export const metadata: Metadata = {
  title: "FROG Coffee Club — Gauthier, Casablanca",
  description:
    "Two Moroccans. Two cities. One local coffee club. Specialty coffee, matcha, vinyl listening, workshops & member rewards in Gauthier, Casablanca.",
  openGraph: {
    title: "FROG Coffee Club — Gauthier, Casablanca",
    description:
      "Parisian design. New York coffee culture. Moroccan roots. Join FROG Coffee Club in Gauthier, Casablanca.",
    type: "website",
    locale: "fr_MA",
  },
};

export default function HomePage() {
  return (
    <PublicShell>
      <HeroSection />
      <MarqueeStrip />
      <StorySection />
      <PillarsSection />
      <LoyaltyPreviewSection />
      <ArchiveTeaserSection />
      <FinalCtaSection />
    </PublicShell>
  );
}
