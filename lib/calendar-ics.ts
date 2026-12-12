import { readBatchStart } from "./batch-schedule";

export type CalendarDaySlot = {
  day: number;
  starts_at: string;
  ends_at: string;
};

export type CalendarCourseInput = {
  slug: string;
  title: string;
  batch: string;
  schedule: string;
  mode: string;
  days?: readonly (readonly [string, string])[];
  sessions?: CalendarDaySlot[];
  portalUrl: string;
};

const DEFAULT_SESSION_HOURS = 3;

function formatUtcStamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    d.getUTCFullYear() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    "T" +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds()) +
    "Z"
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function foldIcsLine(line: string): string {
  // RFC 5545 line folding at 75 octets (conservative char fold at 72 chars)
  if (line.length <= 72) return line;
  const parts: string[] = [];
  let remaining = line;
  parts.push(remaining.slice(0, 72));
  remaining = remaining.slice(72);
  while (remaining.length > 0) {
    parts.push(" " + remaining.slice(0, 71));
    remaining = remaining.slice(71);
  }
  return parts.join("\r\n");
}

function parseIstMs(localIso: string): number {
  if (!/^20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localIso)) return NaN;
  return Date.parse(localIso + ":00+05:30");
}

export type ResolvedCalendarEvent = {
  day: number;
  startMs: number;
  endMs: number;
  summary: string;
  description: string;
};

// Builds real scheduled class events from saved class_sessions rows, or falls back to
// 5 consecutive 3-hour daily sessions derived from a valid parsed batch start schedule.
// Never invents dates when no valid start time is configured.
export function resolveCalendarEvents(input: CalendarCourseInput): ResolvedCalendarEvent[] {
  const dayTopics = input.days ?? [];
  const explicit = (input.sessions ?? [])
    .filter((s) => s.starts_at && s.ends_at)
    .map((s) => ({
      day: s.day,
      startMs: parseIstMs(s.starts_at),
      endMs: parseIstMs(s.ends_at),
    }))
    .filter((s) => Number.isFinite(s.startMs) && Number.isFinite(s.endMs) && s.endMs > s.startMs)
    .sort((a, b) => a.day - b.day);

  if (explicit.length > 0) {
    return explicit.map((s) => {
      const topic = dayTopics[s.day - 1]?.[0];
      const practical = dayTopics[s.day - 1]?.[1];
      return {
        day: s.day,
        startMs: s.startMs,
        endMs: s.endMs,
        summary: `${input.title} — Day ${s.day}${topic ? `: ${topic}` : ""}`,
        description: [
          `Short Course Studio · Batch ${input.batch}`,
          topic ? `Session focus: ${topic}` : "",
          practical ? `Guided practical: ${practical}` : "",
          `Open your portal for class links and materials: ${input.portalUrl}`,
        ]
          .filter(Boolean)
          .join("\n"),
      };
    });
  }

  const batchStart = readBatchStart(input.schedule ?? "");
  if (!batchStart) return [];
  const firstStartMs = parseIstMs(batchStart);
  if (!Number.isFinite(firstStartMs)) return [];

  const dayCount = Math.max(1, Math.min(5, dayTopics.length || 5));
  const events: ResolvedCalendarEvent[] = [];
  for (let i = 0; i < dayCount; i++) {
    const startMs = firstStartMs + i * 24 * 60 * 60 * 1000;
    const endMs = startMs + DEFAULT_SESSION_HOURS * 60 * 60 * 1000;
    const topic = dayTopics[i]?.[0];
    const practical = dayTopics[i]?.[1];
    events.push({
      day: i + 1,
      startMs,
      endMs,
      summary: `${input.title} — Day ${i + 1}${topic ? `: ${topic}` : ""}`,
      description: [
        `Short Course Studio · Batch ${input.batch}`,
        topic ? `Session focus: ${topic}` : "",
        practical ? `Guided practical: ${practical}` : "",
        `Open your portal for class links and materials: ${input.portalUrl}`,
      ]
        .filter(Boolean)
        .join("\n"),
    });
  }
  return events;
}

export function buildCourseIcs(input: CalendarCourseInput, dtStampMs = Date.now()): string | null {
  const events = resolveCalendarEvents(input);
  if (events.length === 0) return null;

  const stamp = formatUtcStamp(dtStampMs);
  const safeSlug = input.slug.replace(/[^a-z0-9-]/gi, "").toLowerCase() || "course";
  const safeBatch = input.batch.replace(/[^a-z0-9-]/gi, "").toLowerCase() || "batch";
  const location = input.mode?.trim() || "Online · Short Course Studio";

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Short Course Studio//Class Schedule//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(`${input.title} (${input.batch})`)}`,
    "X-WR-TIMEZONE:Asia/Kolkata",
  ];

  for (const ev of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:scs-${safeSlug}-${safeBatch}-day${ev.day}@shortcoursestudio.org`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${formatUtcStamp(ev.startMs)}`,
      `DTEND:${formatUtcStamp(ev.endMs)}`,
      `SUMMARY:${escapeIcsText(ev.summary)}`,
      `DESCRIPTION:${escapeIcsText(ev.description)}`,
      `LOCATION:${escapeIcsText(location)}`,
      `URL:${input.portalUrl}`,
      "STATUS:CONFIRMED",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}

export function calendarFilename(slug: string, batch: string): string {
  const s = slug.replace(/[^a-z0-9-]/gi, "").toLowerCase() || "course";
  const b = batch.replace(/[^a-z0-9-]/gi, "").toLowerCase() || "batch";
  return `scs-${s}-${b}.ics`;
}
