import { EXAM_STATUS_META, type ExamStatus } from "../../../types/exam";
import { cn } from "../../../lib/utils";

interface ExamStatusBadgeProps {
  readonly status: ExamStatus;
  readonly className?: string;
}

export function ExamStatusBadge({ status, className }: ExamStatusBadgeProps) {
  const meta = EXAM_STATUS_META[status];

  return (
    <span
      title={meta.description}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset",
        meta.badgeClassName,
        className,
      )}
    >
      <span
        className={cn("h-1.5 w-1.5 shrink-0 rounded-full", meta.dotClassName)}
        aria-hidden="true"
      />
      {meta.label}
    </span>
  );
}
