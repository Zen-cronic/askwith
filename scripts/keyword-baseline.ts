import type { ReplyKind } from "../src/lib/types.ts";

// The simple rule to compare with: any of these words means an interpreter is booked. Anything else is unclear.
export const keywordKind = (text: string): ReplyKind => (/\b(yes|sure|sorted|booked)\b/i.test(text) ? "says_booked" : "vague");
