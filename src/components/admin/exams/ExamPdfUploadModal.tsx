import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, FileUp, Loader2, Upload, X } from "lucide-react";
import {
  uploadExamPdfSchema,
  type UploadExamPdfFormValues,
} from "../../../schemas/exam.schema";
import { cn } from "../../../lib/utils";

interface ExamPdfUploadModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onUpload: (values: UploadExamPdfFormValues) => Promise<void>;
}

export function ExamPdfUploadModal({
  isOpen,
  onClose,
  onUpload,
}: ExamPdfUploadModalProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UploadExamPdfFormValues>({
    resolver: zodResolver(uploadExamPdfSchema),
    defaultValues: {
      title: "",
      year: new Date().getFullYear(),
      course: "Ciência da Computação",
      description: "",
      file: undefined,
    },
  });

  const selectedFile = watch("file");

  useEffect(() => {
    if (!isOpen) return;
    setSubmitError(null);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const handleFileSelection = (file: File | undefined) => {
    setValue("file", file, { shouldValidate: true, shouldDirty: true });
  };

  const handleFormSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await onUpload(values);
      reset();
      onClose();
    } catch (error: unknown) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Não foi possível enviar o arquivo PDF da prova.",
      );
    }
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-upload-modal-title"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
              <FileUp className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="exam-upload-modal-title"
                className="text-base font-extrabold tracking-tight text-slate-900"
              >
                Importar Prova Oficial (PDF)
              </h2>
              <p className="text-xs text-slate-500">
                PB03 · Envie o caderno de prova em PDF para extração automática das questões.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Fechar modal de envio de PDF"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} noValidate className="space-y-4 p-6">
          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Área de upload PDF */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Arquivo PDF da prova *
            </label>
            <label
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                const droppedFile = event.dataTransfer.files?.[0];
                handleFileSelection(droppedFile);
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition",
                isDragging
                  ? "border-brand-500 bg-brand-50/70"
                  : errors.file
                    ? "border-rose-300 bg-rose-50/40"
                    : "border-slate-200 bg-slate-50/70 hover:border-brand-300 hover:bg-brand-50/30",
              )}
            >
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  handleFileSelection(file);
                }}
              />
              <Upload className="h-6 w-6 text-brand-600" aria-hidden="true" />
              {selectedFile ? (
                <div className="mt-2">
                  <p className="text-xs font-bold text-slate-900">{selectedFile.name}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · Clique para trocar
                  </p>
                </div>
              ) : (
                <div className="mt-2">
                  <p className="text-xs font-bold text-slate-700">
                    Arraste o arquivo PDF aqui ou clique para selecionar
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Apenas arquivos `.pdf` de até 25 MB
                  </p>
                </div>
              )}
            </label>
            {errors.file && (
              <p className="mt-1.5 text-xs font-semibold text-rose-600">
                {errors.file.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="exam-title"
                className="mb-1.5 block text-xs font-bold text-slate-700"
              >
                Título da prova *
              </label>
              <input
                id="exam-title"
                type="text"
                placeholder="Ex.: ENADE 2021 · Ciência da Computação"
                {...register("title")}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
              {errors.title && (
                <p className="mt-1 text-xs font-semibold text-rose-600">
                  {errors.title.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="exam-year"
                className="mb-1.5 block text-xs font-bold text-slate-700"
              >
                Ano *
              </label>
              <input
                id="exam-year"
                type="number"
                {...register("year", { valueAsNumber: true })}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium tabular-nums text-slate-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
              {errors.year && (
                <p className="mt-1 text-xs font-semibold text-rose-600">
                  {errors.year.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="exam-course"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Curso / Área *
            </label>
            <input
              id="exam-course"
              type="text"
              placeholder="Ex.: Ciência da Computação"
              {...register("course")}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
            {errors.course && (
              <p className="mt-1 text-xs font-semibold text-rose-600">
                {errors.course.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="exam-description"
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Observações / Descrição (opcional)
            </label>
            <textarea
              id="exam-description"
              rows={2}
              placeholder="Notas sobre a edição, caderno ou critérios de extração..."
              {...register("description")}
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs font-medium text-slate-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
            {errors.description && (
              <p className="mt-1 text-xs font-semibold text-rose-600">
                {errors.description.message}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Enviando PDF...
                </>
              ) : (
                <>
                  <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Enviar e extrair questões
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
