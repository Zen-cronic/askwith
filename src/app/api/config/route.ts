import { mostBytes, mostSeconds, mostSigned } from "@/server/clips";
import { reply, route, switches } from "@/server/http";
import { mostMeetings } from "@/lib/series";

export const dynamic = "force-dynamic";

// What the page may show. A part that is switched off is hidden there and refused here.
export const GET = route(async () => reply({ ...switches(), limits: { seconds: mostSeconds, bytes: mostBytes, signedCharacters: mostSigned, meetings: mostMeetings } }));
