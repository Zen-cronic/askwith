// The line to show at a moment in the video. A line stays up until the next one starts, so a short pause between
// signed sentences doesn't make the caption blink.
export function lineAt(lines: { start: number; end: number }[], time: number) {
  if (!lines.length || time >= lines[lines.length - 1].end) return -1;
  return Math.max(
    0,
    lines.findLastIndex((line) => line.start <= time),
  );
}
