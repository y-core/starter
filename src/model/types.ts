import type { content } from "./home.content";

export type HomeContent = typeof content;

/** The first primary one leads. */
export interface HeroCta {
  label: string;
  href: string;
  emphasis: "primary" | "secondary";
}
