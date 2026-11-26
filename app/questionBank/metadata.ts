import type { Domain, Question } from "../questions";

export const skillCatalog = {
  "plan.services": "Elegir los servicios y modelos adecuados de Microsoft Foundry",
  "plan.security": "Proteger los recursos y conexiones de Azure AI",
  "plan.deployment": "Planear implementaciones, capacidad y ciclo de vida",
  "plan.observability": "Implementar evaluación, supervisión y gobernanza",
  "genai.application": "Compilar y configurar aplicaciones de IA generativa",
  "genai.rag": "Implementar generación aumentada por recuperación (RAG)",
  "genai.agents": "Crear agentes, conversaciones y memoria",
  "genai.tools": "Integrar herramientas, API y flujos de trabajo con protección",
  "genai.evaluation": "Evaluar y optimizar sistemas generativos",
  "vision.understanding": "Analizar imágenes con modelos multimodales",
  "vision.generation": "Generar y editar imágenes y video",
  "vision.safety": "Aplicar IA responsable al contenido multimodal",
  "text.language": "Analizar y clasificar lenguaje natural",
  "text.speech": "Implementar reconocimiento y síntesis de voz",
  "text.translation": "Implementar traducción de texto y voz",
  "extraction.documents": "Extraer campos y estructura de documentos",
  "extraction.content": "Crear analizadores de Content Understanding",
  "extraction.search": "Crear canalizaciones de enriquecimiento, indexación y fundamentación (grounding)",
} as const;

export type SkillId = keyof typeof skillCatalog;

const defaultSkillByDomain: Record<Domain, SkillId> = {
  "Planear y administrar una solución de Azure AI": "plan.services",
  "Implementar soluciones de IA generativa y agénticas": "genai.application",
  "Implementar soluciones de Computer Vision": "vision.understanding",
  "Implementar soluciones de análisis de texto": "text.language",
  "Implementar soluciones de extracción de información": "extraction.documents",
};

function inferSkillId(question: Question): SkillId {
  if (question.skillId && question.skillId in skillCatalog) {
    return question.skillId as SkillId;
  }

  const text = `${question.objective} ${question.stem} ${question.source.label}`.toLowerCase();
  if (question.domain === "Planear y administrar una solución de Azure AI") {
    if (/role|rol|identity|identidad|credential|credencial|private|privad|network|red|security|seguridad|connection|conexi/.test(text)) return "plan.security";
    if (/deploy|implementa|quota|cuota|capacity|capacidad|throughput|rendimiento|lifecycle|ciclo de vida|region|regi/.test(text)) return "plan.deployment";
    if (/evaluat|evalua|monitor|supervis|trace|traza|audit|auditor|provenance|procedencia|govern|gobern/.test(text)) return "plan.observability";
  }
  if (question.domain === "Implementar soluciones de IA generativa y agénticas") {
    if (/retriev|recupera|rag|search|búsqu|ground|fundament|vector|chunk|fragment/.test(text)) return "genai.rag";
    if (/tool|herramienta|function|funci|openapi|mcp|workflow|flujo|approval|aprobaci/.test(text)) return "genai.tools";
    if (/agent|agente|conversation|conversaci|memory|memoria|multi-agent|multiagente/.test(text)) return "genai.agents";
    if (/evaluat|evalua|reflect|reflexi|critique|crítica|optimi|trace|traza/.test(text)) return "genai.evaluation";
  }
  if (question.domain === "Implementar soluciones de Computer Vision") {
    if (/generat|genera|edit|edita|mask|máscara|inpaint|video|vídeo/.test(text)) return "vision.generation";
    if (/safety|seguridad|harm|dañ|prompt shield|attack|ataque|moder/.test(text)) return "vision.safety";
  }
  if (question.domain === "Implementar soluciones de análisis de texto") {
    if (/speech|voz|transcri|synthesi|síntesis|ssml|audio/.test(text)) return "text.speech";
    if (/translat|traduc|language pair|par de idiomas|locale|configuración regional/.test(text)) return "text.translation";
  }
  if (question.domain === "Implementar soluciones de extracción de información") {
    if (/search|búsqu|index|índic|skillset|vector|chunk|fragment|ocr|normalized|normalizad/.test(text)) return "extraction.search";
    if (/content understanding|analyzer|analizador|multimodal/.test(text)) return "extraction.content";
  }
  return defaultSkillByDomain[question.domain];
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72);
}

export function withQuestionMetadata(question: Question): Question {
  const skillId = inferSkillId(question);
  const lifecycle = question.lifecycle ??
    (question.source.url.includes("/agents/concepts/workflow") ||
    question.source.label.toLowerCase().includes("preview")
      ? "preview"
      : "ga");

  return {
    ...question,
    skillId,
    topicTags: question.topicTags?.length ? question.topicTags : [skillId],
    lastVerified: question.lastVerified ?? "2026-09-01",
    variantGroup: question.variantGroup ?? `${skillId}:${slugify(question.objective)}`,
    lifecycle,
    ...(question.type === "decision"
      ? { decisionSetId: question.decisionSetId ?? "secure-agent-rollout" }
      : {}),
  };
}
