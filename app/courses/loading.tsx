import { KCardListSkeleton } from "@/components/platform/empty-and-skeleton";

export default function CoursesLoading() {
  return <KCardListSkeleton cards={6} label="Loading course catalogue" />;
}
