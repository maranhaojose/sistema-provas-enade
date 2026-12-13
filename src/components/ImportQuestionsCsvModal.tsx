import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import type { QuestionCsvImportSummary } from "../services/question.service";

interface ImportQuestionsCsvModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onImport: (
    file: File,
    publishImmediately: boolean,
  ) => Promise<QuestionCsvImportSummary>;
}

const CSV_TEMPLATE = [
  "exam_title,year,course,number,area,area_slug,difficulty,context_text,support_text,prompt,alt_a,alt_b,alt_c,alt_d,alt_e,correct_letter,explanation",
  '"ENADE 2021",2021,"Tecnologia em Análise e Desenvolvimento de Sistemas",1,"Engenharia de Software","engenharia-de-software","easy","Texto de contexto da questão.","","Qual alternativa descreve corretamente um requisito funcional?","Alternativa A","Alternativa B","Alternativa C","Alternativa D","Alternativa E","C","Comentário explicativo do gabarito."',
].join("\n");

export function ImportQuestionsCsvModal({
  isOpen,
  onClose,
  onImport,
}: ImportQuestionsCsvModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleClose = () => {
    if (isSubmitting) return;
    setSelectedFile(null);
    setErrorMessage(null);
    onClose();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setErrorMessage(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!file.name.toLowerCase().endsWith(".csv") && !file.type.includes("csv")) {
      setErrorMessage("Selecione um arquivo no formato .csv.");
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([`\uFEFF${CSV_TEMPLATE}`], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-questoes-enade.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedFile) {
      setErrorMessage("Selecione um arquivo CSV antes de importar.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await onImport(selectedFile, publishImmediately);
      setSelectedFile(null);
      onClose();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Não foi possível importar o arquivo CSV.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="professor-csv-modal-title"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="professor-csv-modal-title"
                className="text-base font-extrabold text-slate-900"
              >
                Importar Questões via CSV
              </h2>
              <p className="text-xs text-slate-500">
                Envie um arquivo CSV para cadastrar suas questões em lote no banco de dados.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label="Fechar modal"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Seletor de arquivo CSV */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="professor-csv-upload-input"
                className="block text-xs font-bold text-slate-700"
              >
                Arquivo CSV *
              </label>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-600 transition hover:text-brand-700 hover:underline"
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                Baixar modelo CSV
              </button>
            </div>

            <div
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center transition hover:border-emerald-300 hover:bg-emerald-50/30"
            >
              <Upload className="h-6 w-6 text-emerald-600" aria-hidden="true" />
              {selectedFile ? (
                <div>
                  <p className="text-xs font-bold text-slate-900">{selectedFile.name}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {(selectedFile.size / 1024).toFixed(1)} KB · Clique para trocar o arquivo
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-xs font-bold text-slate-700">
                    Clique para selecionar um arquivo .csv
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Aceita separador vírgula (,) ou ponto e vírgula (;) em UTF-8
                  </p>
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              id="professor-csv-upload-input"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {/* Opção de publicação imediata */}
          <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <input
              type="checkbox"
              checked={publishImmediately}
              onChange={(event) => setPublishImmediately(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <div>
              <span className="block text-xs font-bold text-slate-800">
                Publicar questões imediatamente para os alunos
              </span>
              <span className="mt-0.5 block text-[11px] text-slate-500">
                Se desmarcado, as questões serão importadas como rascunho em &ldquo;Minhas
                questões&rdquo;.
              </span>
            </div>
          </label>

          {/* Referência rápida de colunas */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3 text-[11px] leading-relaxed text-slate-600">
            <p className="font-bold text-slate-700">Colunas esperadas:</p>
            <p className="mt-1 break-all font-mono text-[10.5px] text-slate-500">
              exam_title, year, course, number, area, area_slug, difficulty, context_text,
              support_text, prompt, alt_a, alt_b, alt_c, alt_d, alt_e, correct_letter, explanation
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !selectedFile}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Importando...
                </>
              ) : (
                <>
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  Importar CSV
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
