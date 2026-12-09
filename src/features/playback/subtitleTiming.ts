const timestamp = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/;

function milliseconds(value: string) {
  const match = timestamp.exec(value);
  if (!match) return NaN;
  return (
    Number(match[1] ?? 0) * 3600000 +
    Number(match[2]) * 60000 +
    Number(match[3]) * 1000 +
    Number(match[4])
  );
}

function formatTimestamp(value: number) {
  const hours = Math.floor(value / 3600000);
  const minutes = Math.floor(value / 60000) % 60;
  const seconds = Math.floor(value / 1000) % 60;
  return (
    [hours, minutes, seconds]
      .map((part) => String(part).padStart(2, "0"))
      .join(":") +
    "." +
    String(value % 1000).padStart(3, "0")
  );
}

export function shiftSubtitleTiming(text: string, offset: number) {
  if (offset === 0) return text;
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .flatMap((block, index) => {
      if (
        index === 0 ||
        /^(NOTE(?:[ \t]|\n|$)|STYLE(?:\n|$)|REGION(?:\n|$))/.test(block)
      )
        return [block];
      const lines = block.split("\n");
      const timingIndex = lines[0].includes("-->") ? 0 : 1;
      const timing = /^(\S+)[ \t]+-->[ \t]+(\S+)(.*)$/.exec(
        lines[timingIndex] ?? "",
      );
      if (!timing) return [block];
      const start = milliseconds(timing[1]) + offset;
      const end = milliseconds(timing[2]) + offset;
      if (!Number.isFinite(start) || !Number.isFinite(end)) return [block];
      if (end <= 0) return [];
      lines[timingIndex] =
        `${formatTimestamp(Math.max(0, start))} --> ${formatTimestamp(end)}${timing[3]}`;
      return [lines.join("\n")];
    })
    .join("\n\n");
}
