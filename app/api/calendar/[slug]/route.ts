import { courseCalendarFile } from "@/lib/course-calendar";
import { cDayNumber, registrationSlug } from "@/lib/courses";
import { db, lookup } from "@/lib/enrollment";
import { flagEnabled } from "@/lib/feature-flags";

export const dynamic = "force-dynamic";

const COMMON_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "private, no-store",
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> },
) {
  if (!(await flagEnabled(db(), "calendar_ics"))) {
    return Response.json({ error: "Not found." }, { status: 404, headers: COMMON_HEADERS });
  }
  const { slug: rawSlug } = await context.params;
  const slug = typeof rawSlug === "string" ? rawSlug.trim().toLowerCase() : "";
  if (!/^[a-z0-9][a-z0-9-]{0,89}$/.test(slug)) {
    return Response.json({ error: "Invalid course identifier." }, { status: 400, headers: COMMON_HEADERS });
  }

  const targetSlug = cDayNumber(slug) ? registrationSlug(slug) : slug;
  const course = await lookup(targetSlug);
  if (!course || (course.visibility && course.visibility !== "published")) {
    return Response.json({ error: "Course not found." }, { status: 404, headers: COMMON_HEADERS });
  }

  const file = await courseCalendarFile(course);
  if (!file) {
    return Response.json(
      { error: "Class schedule has not been announced for this batch yet." },
      { status: 404, headers: COMMON_HEADERS },
    );
  }

  return new Response(file.ics, {
    status: 200,
    headers: {
      ...COMMON_HEADERS,
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file.filename}"`,
    },
  });
}
