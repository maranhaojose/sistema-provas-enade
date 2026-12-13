import type { AreaCategory, Difficulty } from "../types/question";

export const areaCategories: readonly AreaCategory[] = [
  "Todas as Áreas",
  "Fundamentos",
  "Desenvolvimento",
  "Infraestrutura",
  "Matemática e Teoria",
];

export const difficultyOptions: ReadonlyArray<Difficulty | "Todas"> = [
  "Todas",
  "Fácil",
  "Média",
  "Difícil",
];
