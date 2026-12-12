import assert from "node:assert/strict";
import test from "node:test";
import {
  extractAnswerKeyFromText,
  extractQuestionsFromText,
} from "../src/services/pdf-extractor.js";
import {
  createAreaSchema,
  createCourseSchema,
} from "../src/schemas/academic.schema.js";
import {
  createQuestionReportSchema,
  moderateQuestionSchema,
  resolveReportSchema,
} from "../src/schemas/moderation.schema.js";
import { upsertQuestionSchema } from "../src/schemas/question.schema.js";
import { submitAnswerSchema } from "../src/schemas/attempt.schema.js";

test("extração de PDF, gestão acadêmica e moderação", async (t) => {
  await t.test("extrai gabarito de texto livre e seção GABARITO", () => {
    const raw = `
      Provas anteriores
      GABARITO OFICIAL
      01 - B
      2: D
      Questão 3) A
      04. E
    `;
    const key = extractAnswerKeyFromText(raw);
    assert.equal(key.get(1), "B");
    assert.equal(key.get(2), "D");
    assert.equal(key.get(3), "A");
    assert.equal(key.get(4), "E");
  });

  await t.test("detecta seção Formação Geral, texto de apoio e aplica gabarito inline", () => {
    const raw = `
      FORMAÇÃO GERAL
      QUESTÃO 01
      TEXTO I
      A ética profissional orienta a conduta no serviço público.

      Considere o texto acima e assinale a alternativa correta:
      (A) Primeira opção
      (B) Segunda opção
      (C) Terceira opção
      (D) Quarta opção
      (E) Quinta opção

      COMPONENTE ESPECÍFICO
      QUESTÃO 02
      Qual estrutura de dados segue o princípio FIFO?
      A) Pilha
      B) Fila
      C) Árvore B
      D) Grafo
      E) Tabela Hash

      GABARITO
      1 - C
      2 - B
    `;

    const questions = extractQuestionsFromText(raw, "Ciência da Computação");
    assert.equal(questions.length, 2);
    assert.equal(questions[0].area, "Formação Geral");
    assert.ok(questions[0].supportText?.includes("TEXTO I"));
    assert.equal(questions[0].correctLetter, "C");
    assert.equal(questions[1].area, "Ciência da Computação");
    assert.equal(questions[1].correctLetter, "B");
  });

  await t.test("valida schemas de gestão acadêmica (cursos e áreas)", () => {
    assert.equal(
      createCourseSchema.safeParse({ code: "CC", name: "Ciência da Computação" }).success,
      true,
    );
    assert.equal(createCourseSchema.safeParse({ code: "C", name: "AB" }).success, false);
    assert.equal(
      createAreaSchema.safeParse({ name: "Engenharia de Software" }).success,
      true,
    );
  });

  await t.test("valida schemas de moderação e denúncias", () => {
    assert.equal(
      createQuestionReportSchema.safeParse({
        reason: "WRONG_ANSWER_KEY",
        description: "O gabarito oficial aponta B, mas a resolução correta é C.",
      }).success,
      true,
    );
    assert.equal(
      createQuestionReportSchema.safeParse({
        reason: "OTHER",
        description: "curta",
      }).success,
      false,
    );
    assert.equal(
      moderateQuestionSchema.safeParse({
        decision: "APPROVED",
        clearFlag: true,
      }).success,
      true,
    );
    assert.equal(
      resolveReportSchema.safeParse({
        status: "RESOLVED",
        resolutionNotes: "Gabarito corrigido para C.",
      }).success,
      true,
    );
  });

  await t.test("valida schemas de autoria de questão e resposta de tentativa", () => {
    const validQuestion = upsertQuestionSchema.safeParse({
      area: "Banco de Dados",
      difficulty: "medium",
      contextText: "Considere um banco de dados relacional normalizado.",
      prompt: "Qual propriedade garante atomicidade das transações?",
      correctLetter: "A",
      submitForReview: true,
      alternatives: [
        { letter: "A", text: "ACID" },
        { letter: "B", text: "BASE" },
        { letter: "C", text: "CAP" },
        { letter: "D", text: "REST" },
        { letter: "E", text: "CRUD" },
      ],
    });
    assert.equal(validQuestion.success, true);

    assert.equal(
      submitAnswerSchema.safeParse({
        questionId: "550e8400-e29b-41d4-a716-446655440000",
        selectedLetter: "B",
      }).success,
      true,
    );
  });
});
