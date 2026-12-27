import type { Metadata } from "next";
import MembersHelp from "./MembersHelp";

export const metadata: Metadata = { title: "Help", robots: { index: false } };

/** /members/help: the members' Help center, modeled on Studio's (Ed, 2026-12-25). #article-id opens an article. */
export default function HelpPage() {
  return <MembersHelp />;
}
