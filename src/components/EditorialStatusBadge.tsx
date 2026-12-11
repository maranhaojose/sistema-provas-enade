import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  FilePenLine,
  HelpCircle,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { EDITORIAL_STATUS_META, type EditorialStatus } from "../types/professorQuestion";
import { cn } from "../lib/utils";

const STATUS_ICONS: Record<EditorialStatus, LucideIcon> = {
  DRAFT: FilePenLine,
  PENDING: Clock3,
  PUBLISHED: CheckCircle2,
  REJECTED: XCircle,
};

interface EditorialStatusBadgeProps {
  readonly status: EditorialStatus | null;
  readonly rawStatus?: string | null;
  readonly showCode?: boolean;
  readonly size?: "sm" | "md";
  readonly className?: string;
}

export function getEditorialStatusDescription(
  status: EditorialStatus | null,
  rawStatus?: string | null,
): string {
  if (status) {
    return EDITORIAL_STATUS_META[status].description;
  }
  if (rawStatus) {
    return `Estado editorial informado pelo servidor: ${rawStatus}.`;
  }
  return "Estado editorial não informado pelo servidor.";
}

/**
 * Exibe a identificação visual (ícone + cor) e textual do estado editorial
 * estritamente a partir do valor retornado pelo backend.
 */
export function EditorialStatusBadge({
  status,
  rawStatus,
  showCode = true,
  size = "sm",
  className,
}: EditorialStatusBadgeProps) {
  if (!status) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full bg-slate-100 font-bold text-slate-600 ring-1 ring-inset ring-slate-200",
          size === "md" ? "px-3 py-1 text-xs" : "px-2.5 py-0.5 text-[11px]",
          className,
        )}
      >
        <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{rawStatus ? `Estado: ${rawStatus}` : "Estado indisponível"}</span>
      </span>
    );
  }

  const meta = EDITORIAL_STATUS_META[status];
  const Icon = STATUS_ICONS[status];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-bold ring-1 ring-inset",
        meta.badgeClassName,
        size === "md" ? "px-3 py-1 text-xs" : "px-2.5 py-0.5 text-[11px]",
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
      {showCode && <span className="font-mono text-[10px] opacity-75">({status})</span>}
    </span>
  );
}

interface RejectionReasonAlertProps {
  readonly reason: string | null;
  readonly variant?: "compact" | "detailed";
  readonly className?: string;
}

/**
 * Apresenta o motivo da rejeição para questões com status REJECTED,
 * exibindo o texto devolvido pelo backend quando disponível.
 */
export function RejectionReasonAlert({
  reason,
  variant = "compact",
  className,
}: RejectionReasonAlertProps) {
  if (variant === "detailed") {
    return (
      <div
        role="note"
        className={cn(
          "rounded-2xl border border-rose-200 bg-rose-50/80 p-4",
          className,
        )}
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
            aria-hidden="true"
          />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
              Motivo da rejeição
            </p>
            <p className="mt-1 text-sm leading-relaxed text-rose-900">
              {reason ?? "Motivo da rejeição não informado pela revisão editorial."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="note"
      className={cn(
        "flex items-start gap-2 rounded-xl border border-rose-200/90 bg-rose-50/75 px-3.5 py-2.5",
        className,
      )}
    >
      <AlertTriangle
        className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
        aria-hidden="true"
      />
      <div className="min-w-0 text-xs">
        <span className="font-bold text-rose-800">Motivo da rejeição: </span>
        <span className="text-rose-900">
          {reason ?? "Motivo não informado pela revisão editorial."}
        </span>
      </div>
    </div>
  );
}
