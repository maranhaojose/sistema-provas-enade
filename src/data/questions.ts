import type {
  ExamMeta,
  Question,
  SimuladoNavigationContext,
} from "../types/question";

export const DEFAULT_EXAM_META: ExamMeta = {
  title: "Simulado ENADE",
  course: "Sistemas de Computação",
  year: new Date().getFullYear(),
  totalQuestions: 0,
  durationMinutes: 120,
};

/**
 * Garante que estudantes jamais visualizem questões removidas logicamente ou em
 * rascunho, aguardando revisão ou rejeitadas. Questões do banco oficial
 * marcadas como `PUBLISHED` (ou sem status editorial explícito) permanecem
 * visíveis desde que não tenham `deletedAt`.
 */
export function isQuestionPublishedForStudents(question: Question): boolean {
  if (question.deletedAt) {
    return false;
  }
  return !question.editorialStatus || question.editorialStatus === "PUBLISHED";
}

/**
 * Filtra o banco de questões de acordo com o contexto de navegação
 * (por ano do ENADE, por tema/disciplina, categoria, dificuldade ou termo de busca).
 */
export function filterQuestionsByContext(
  allQuestions: readonly Question[],
  context?: SimuladoNavigationContext | null,
): readonly Question[] {
  const publishedQuestions = allQuestions.filter(isQuestionPublishedForStudents);

  if (!context) {
    return publishedQuestions;
  }

  const normalizedQuery = context.searchQuery?.trim().toLowerCase() ?? "";
  const isSpecificArea =
    Boolean(context.areaSlug) &&
    context.areaSlug !== "simulado-geral" &&
    !context.areaSlug?.startsWith("enade-");

  const filtered = publishedQuestions.filter((question) => {
    if (typeof context.year === "number" && question.year !== context.year) {
      return false;
    }

    if (isSpecificArea && question.areaSlug !== context.areaSlug) {
      return false;
    }

    if (
      !isSpecificArea &&
      context.category &&
      context.category !== "Todas as Áreas" &&
      question.category !== context.category
    ) {
      return false;
    }

    if (
      context.difficulty &&
      context.difficulty !== "Todas" &&
      question.difficulty !== context.difficulty
    ) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const matchesSubject = question.subject.toLowerCase().includes(normalizedQuery);
    const matchesCommand = question.command.toLowerCase().includes(normalizedQuery);
    const matchesStatement = question.statement.some((paragraph) =>
      paragraph.toLowerCase().includes(normalizedQuery),
    );
    const matchesSupport =
      question.supportBlock?.content.toLowerCase().includes(normalizedQuery) ?? false;
    const matchesYear = String(question.year).includes(normalizedQuery);

    return (
      matchesSubject || matchesCommand || matchesStatement || matchesSupport || matchesYear
    );
  });

  return filtered;
}
