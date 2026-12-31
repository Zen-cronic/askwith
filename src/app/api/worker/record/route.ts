import { recordAsCsv } from "@/lib/record";
import { file, open, route } from "@/server/http";

export const GET = route(async (request) => {
  const { saved, events } = await open(request, "worker");
  return file(`\uFEFF${recordAsCsv(saved.meetings, events, saved.timeZone)}`, "text/csv; charset=utf-8", "still-asking-record.csv");
});
