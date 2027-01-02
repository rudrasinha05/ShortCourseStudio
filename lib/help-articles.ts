// Shared source of truth for existing /faq and /help content.
// Kept word-for-word identical to app/faq/page.tsx and app/help/page.tsx so text-freeze stays empty.

export const FAQ_ITEMS: readonly (readonly [question: string, answer: string, category: HelpCategory])[] = [
  [
    "How do I sign up as a student?",
    "Choose Student Login, then Create account or Continue with Google if configured. A Complete Profile popup opens for new accounts. You can update your profile later.",
    "Account & sign-in",
  ],
  [
    "How do instructors sign up?",
    "Open Instructor Login and register with an account or the available social sign-in method. Complete the private instructor profile popup. Teaching access still needs verified email and an active matching instructor record approved by the administrator.",
    "Account & sign-in",
  ],
  [
    "How long are Short Course Studio courses?",
    "Course length depends on the course and is set by its instructor. The total hours and number of days are shown on each course page. Any separate institutional programme may have a different schedule.",
    "Courses & classes",
  ],
  [
    "When can I apply?",
    "Only after the organiser announces and opens the batch. A published course listing alone does not mean its application window is open.",
    "Applications & fees",
  ],
  [
    "Do all students pay the same fee?",
    "Yes. Every student, whichever college they study in, sees the fee specified for each announced batch and completes the same billing and Razorpay checkout when payment is enabled.",
    "Applications & fees",
  ],
  [
    "Does submitting a paid application reserve a seat?",
    "No. A paid application is recorded first. Enrollment is confirmed only after the required payment is verified. Never share your payment reference or password publicly.",
    "Applications & fees",
  ],
  [
    "Where can I check my application status?",
    "Sign in to Student Portal → My applications. Keep the application reference and private tracking code to recover older records.",
    "Applications & fees",
  ],
  [
    "Can I join a course with Google sign-in?",
    "Yes, when Google sign-in is configured for the Student Portal. Google sign-in does not automatically verify your college or exempt course fees.",
    "Account & sign-in",
  ],
  [
    "How do I join live classes and access recordings?",
    "Open Student Portal → My courses after your enrollment is confirmed. Class timings, online meeting links, recordings, and resources appear when provided.",
    "Courses & classes",
  ],
  [
    "What is the difference between Regular and Exclusive courses?",
    "Regular courses focus on one subject module in sessions planned by the instructor. Exclusive courses offer intensive guided learning across five related modules in one course.",
    "Courses & classes",
  ],
  [
    "Can I update my mobile number or academic details?",
    "Yes. Open My profile → Edit your complete profile. Replacing a GL Bajaj ID starts a fresh administrator review.",
    "Account & sign-in",
  ],
  [
    "What if payment fails or I need support?",
    "Use My applications to inspect payment status or retry checkout when available. For help with an application, use Student Portal → Support or the Help page.",
    "Support",
  ],
];

export type HelpCategory =
  | "Account & sign-in"
  | "Applications & fees"
  | "Courses & classes"
  | "Support";

export const HELP_CATEGORIES: readonly HelpCategory[] = [
  "Account & sign-in",
  "Applications & fees",
  "Courses & classes",
  "Support",
];

export type HelpArticle = {
  id: string;
  title: string;
  body: string;
  category: HelpCategory;
  href: string;
  cta: string;
};

export const HELP_TOPICS: readonly HelpArticle[] = [
  {
    id: "help-application",
    title: "Questions about an application",
    body: "In the Student Portal, pick your application and request a correction, ask about payment or send another question. Replies appear in the portal.",
    category: "Support",
    href: "/student?view=support",
    cta: "Student Support",
  },
  {
    id: "help-recovery",
    title: "Recover an unlinked application",
    body: "Use your application reference and private tracking code to check status or link an application to your Student Portal.",
    category: "Applications & fees",
    href: "/application-status",
    cta: "Open Application recovery",
  },
  {
    id: "help-signin",
    title: "Sign-in help",
    body: "Students should use the email they applied with. Instructors and staff should use the email registered by the administrator. If the wrong account is shown, sign out inside the portal and sign in again.",
    category: "Account & sign-in",
    href: "/login",
    cta: "Open Sign in",
  },
  {
    id: "help-contact",
    title: "Contact the organiser",
    body: "Share your application reference when needed. Do not send your tracking code, bank credentials or UPI PIN.",
    category: "Support",
    href: "/contact",
    cta: "Contact us",
  },
];

export const ALL_HELP_ARTICLES: readonly HelpArticle[] = [
  ...HELP_TOPICS,
  ...FAQ_ITEMS.map(([question, answer, category], idx) => ({
    id: `faq-${idx + 1}`,
    title: question,
    body: answer,
    category,
    href: "/faq",
    cta: "View in FAQ",
  })),
];
