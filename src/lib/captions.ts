const margin = 0.5; // seconds

// The line to show at a moment in the video. A line stays up until the next one starts, so a short pause between signed
// sentences doesn't make the caption blink. The first may show half a second early, and the last half a second longer.
export function lineAt(lines: { start: number; end: number }[], time: number) {
  if (!lines.length || time < lines[0].start - margin || time >= lines[lines.length - 1].end + margin) return -1;
  return Math.max(
    0,
    lines.findLastIndex((line) => line.start <= time),
  );
}
