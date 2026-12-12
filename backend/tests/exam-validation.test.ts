import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bulkAnswerKeySchema,
  updateExamQuestionSchema,
  uploadExamMetadataSchema,
} from "../src/schemas/exam.schema.js";
import { buildExamValidationReport } from "../src/services/exam-validation.js";
import {
  extractQuestionsFromText,
  isValidPdfBuffer,
} from "../src/services/pdf-extractor.js";

describe("validação de provas e schemas administrativos", () => {
  it("valida metadados de upload do PDF", () => {
    const valid = uploadExamMetadataSchema.safeParse({
      title: "ENADE 2021 · Computação",
      year: "2021",
      course: "Ciência da Computação",
    });
    assert.equal(valid.success, true);

    const invalidYear = uploadExamMetadataSchema.safeParse({
      title: "ENADE 1990",
      year: "1990",
      course: "Computação",
    });
    assert.equal(invalidYear.success, false);
  });

  it("verifica assinatura mágica de buffer PDF", () => {
    assert.equal(isValidPdfBuffer(Buffer.from("%PDF-1.7\n...")), true);
    assert.equal(isValidPdfBuffer(Buffer.from("NOT-A-PDF")), false);
  });

  it("rejeita questão sem 5 alternativas distintas A-E", () => {
    const result = updateExamQuestionSchema.safeParse({
      number: 1,
      area: "Banco de Dados",
      difficulty: "medium",
      contextText: "Contexto suficientemente longo para validação.",
      prompt: "Qual é a resposta correta?",
      correctLetter: "A",
      explanation: "",
      alternatives: [
        { letter: "A", text: "Opção 1" },
        { letter: "A", text: "Opção 2" },
        { letter: "C", text: "Opção 3" },
        { letter: "D", text: "Opção 4" },
        { letter: "E", text: "Opção 5" },
      ],
    });
    assert.equal(result.success, false);
  });

  it("exige UUID válido e alternativa A-E no gabarito em lote", () => {
    const valid = bulkAnswerKeySchema.safeParse({
      items: [
        {
          questionId: "11111111-1111-4111-8111-111111111111",
          correctLetter: "C",
        },
      ],
    });
    assert.equal(valid.success, true);

    const invalid = bulkAnswerKeySchema.safeParse({ items: [] });
    assert.equal(invalid.success, false);
  });

  it("bloqueia validação de prova vazia ou com questão sem gabarito", () => {
    const emptyReport = buildExamValidationReport("exam-1", []);
    assert.equal(emptyReport.isValid, false);

    const missingKeyReport = buildExamValidationReport("exam-1", [
      {
        id: "q-1",
        number: 1,
        contextText: "Contexto",
        prompt: "Comando",
        correctLetter: null,
        explanation: "",
        alternatives: [
          { letter: "A", text: "A" },
          { letter: "B", text: "B" },
          { letter: "C", text: "C" },
          { letter: "D", text: "D" },
          { letter: "E", text: "E" },
        ],
      },
    ]);
    assert.equal(missingKeyReport.isValid, false);
    assert.equal(missingKeyReport.missingAnswerKeyCount, 1);

    const validReport = buildExamValidationReport("exam-1", [
      {
        id: "q-1",
        number: 1,
        contextText: "Contexto",
        prompt: "Comando",
        correctLetter: "B",
        explanation: "",
        alternatives: [
          { letter: "A", text: "A" },
          { letter: "B", text: "B" },
          { letter: "C", text: "C" },
          { letter: "D", text: "D" },
          { letter: "E", text: "E" },
        ],
      },
    ]);
    assert.equal(validReport.isValid, true);
    assert.equal(validReport.validQuestions, 1);
    assert.equal(validReport.issues.length, 1);
    assert.equal(validReport.issues[0]?.severity, "warning");
  });

  it("extrai questão e alternativas A-E no fallback Node.js", () => {
    const sample = [
      "QUESTAO 01",
      "Uma árvore AVL mantém fator de balanceamento entre -1 e 1.",
      "",
      "Qual a complexidade de busca?",
      "A) O(1)",
      "B) O(log n)",
      "C) O(n)",
      "D) O(n log n)",
      "E) O(n²)",
    ].join("\n");

    const extracted = extractQuestionsFromText(sample, "Algoritmos");
    assert.equal(extracted.length, 1);
    assert.equal(extracted[0]?.number, 1);
    assert.equal(extracted[0]?.area, "Algoritmos");
    assert.equal(extracted[0]?.alternatives[1]?.text, "O(log n)");
  });
});
