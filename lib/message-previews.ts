import { formatClassTime } from "./class-sessions";
import { defaultLifecycleMessage } from "./batch-operations";

export type ReminderPreviewInput = {
  title: string;
  batch: string;
  day: number;
  startsAt: string; // YYYY-MM-DDTHH:MM IST
  mode: string;
  role: "student" | "faculty";
  siteOrigin: string;
  whatsappTemplateName?: string;
  whatsappTemplateLanguage?: string;
};

export type EmailReminderPreview = {
  subject: string;
  body: string;
};

export type WhatsAppReminderPreview = {
  templateName: string;
  languageCode: string;
  parameters: [string, string, string];
  renderedSummary: string;
};

// Mirrors the exact Resend email & Meta WhatsApp Cloud API payloads in lib/class-reminders.ts.
export function buildClassReminderPreviews(input: ReminderPreviewInput): {
  email: EmailReminderPreview;
  whatsapp: WhatsAppReminderPreview;
} {
  const time = input.startsAt ? `${formatClassTime(input.startsAt)} IST` : "To be announced (IST)";
  const site =
    input.siteOrigin.replace(/\/$/, "") +
    (input.role === "faculty" ? "/faculty?view=teaching" : "/student?view=courses");
  const headerLine = `${input.title} · ${input.batch} · Day ${input.day}`;

  const email: EmailReminderPreview = {
    subject: `Class reminder: ${input.title}`,
    body: `${headerLine}\nStarts ${time}${input.mode ? ` · ${input.mode}` : ""}\nYour class details: ${site}`,
  };

  const parameters: [string, string, string] = [headerLine, time, site];
  const templateName = input.whatsappTemplateName?.trim() || "(WHATSAPP_TEMPLATE_NAME not configured)";
  const languageCode = input.whatsappTemplateLanguage?.trim() || "(WHATSAPP_TEMPLATE_LANGUAGE not configured)";

  const whatsapp: WhatsAppReminderPreview = {
    templateName,
    languageCode,
    parameters,
    renderedSummary: [
      `Template: ${templateName} (${languageCode})`,
      `{{1}} Course & session: ${parameters[0]}`,
      `{{2}} Start time: ${parameters[1]}`,
      `{{3}} Portal link: ${parameters[2]}`,
    ].join("\n"),
  };

  return { email, whatsapp };
}

// Mirrors the exact OTP email & SMS verification copy in lib/contact-otp.ts (using a placeholder code).
export function buildOtpPreviews(): {
  emailSubject: string;
  body: string;
} {
  return {
    emailSubject: "Your Short Course Studio verification code",
    body: "Your Short Course Studio verification code is 123456. It expires in 10 minutes. Do not share it with anyone.",
  };
}

// Mirrors defaultLifecycleMessage() in lib/batch-operations.ts.
export function buildLifecyclePreviews(title: string, newSchedule: string) {
  return {
    postpone: defaultLifecycleMessage(
      "postpone",
      title,
      newSchedule || "Starts 20 December 2026 at 6:00 PM IST",
      "Instructor schedule adjustment",
    ),
    cancel: defaultLifecycleMessage("cancel", title, "", "Minimum batch size not met"),
  };
}
