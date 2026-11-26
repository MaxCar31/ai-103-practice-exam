"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  caseStudies as caseStudyPool,
  domainWeights,
  domains,
  questions as questionPool,
  type Question,
  type SectionId,
} from "./questions";
import {
  createAttemptSeed,
  createOptionOrderMap,
  orderByIds,
  type OptionOrder,
} from "./optionShuffle";
import {
  createExamSelection,
  createExamSelectionFromIds,
  EXAM_QUESTION_COUNT,
} from "./questionSelection";
import {
  countSeenQuestionIds,
  createEmptySelectionHistory,
  HISTORY_STORAGE_KEY,
  parseSelectionHistory,
  recordExamSelection,
  type SelectionHistory,
} from "./questionHistory";

type ExamScreen =
  | "welcome"
  | "theory"
  | "agreement"
  | "overview"
  | "exam"
  | "review"
  | "results";
type ExamMode = "timed" | "study";
type QuestionAnswer = string | string[] | Record<string, string>;

type SavedAttempt = {
  version: 4;
  optionSeed: number;
  questionIds: number[];
  screen: ExamScreen;
  mode: ExamMode;
  accepted: boolean;
  currentId: number;
  currentSection: SectionId;
  reviewSection: SectionId;
  answers: Record<number, QuestionAnswer>;
  marked: number[];
  comments: Record<number, string>;
  viewed: number[];
  lockedQuestions: number[];
  lockedSections: SectionId[];
  deadline: number;
  startedAt: number;
  finishedAt: number;
};

const STORAGE_KEY = "ai103-practice-attempt-v1";
const EXAM_SECONDS = 100 * 60;
const initialQuestionIds = createExamSelection(
  questionPool,
  caseStudyPool,
  1,
).questions.map((question) => question.id);

const learnLinks = [
  {
    label: "Guía de estudio de AI-103",
    description: "Aptitudes medidas oficiales y ponderación de dominios",
    url: "https://learn.microsoft.com/en-us/credentials/certifications/resources/study-guides/ai-103",
    keywords: "blueprint skills exam domains guía estudio aptitudes dominios",
  },
  {
    label: "Documentación de Microsoft Foundry",
    description: "Modelos, proyectos, implementaciones y operaciones",
    url: "https://learn.microsoft.com/en-us/azure/foundry/",
    keywords: "foundry model deployment quota project modelos proyectos implementaciones cuota",
  },
  {
    label: "Foundry Agent Service",
    description: "Agentes, conversaciones, respuestas, herramientas y flujos de trabajo",
    url: "https://learn.microsoft.com/en-us/azure/foundry/agents/",
    keywords: "agents conversation response tools workflow memory agentes conversaciones herramientas",
  },
  {
    label: "Azure AI Search",
    description: "Búsqueda vectorial, híbrida, semántica, indexación y enriquecimiento",
    url: "https://learn.microsoft.com/en-us/azure/search/",
    keywords: "search vector hybrid semantic indexer skillset rag búsqueda vectorial híbrida semántica",
  },
  {
    label: "Azure AI Content Understanding",
    description: "Analizadores multimodales y extracción estructurada",
    url: "https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/",
    keywords: "content understanding analyzer document image audio video markdown json multimodal",
  },
  {
    label: "Azure AI Content Safety",
    description: "Filtros, Prompt Shields, fundamentación y cumplimiento de tareas",
    url: "https://learn.microsoft.com/en-us/azure/ai-services/content-safety/",
    keywords: "safety prompt shields jailbreak harm groundedness task adherence seguridad filtros",
  },
  {
    label: "Azure Speech",
    description: "Voz a texto, texto a voz, traducción y SSML",
    url: "https://learn.microsoft.com/en-us/azure/ai-services/speech-service/",
    keywords: "speech transcription synthesis translation ssml voice voz transcripción síntesis traducción",
  },
  {
    label: "Memoria de agentes y búsqueda de archivos",
    description: "Memoria por usuario, archivos cargados, almacenes vectoriales y recuperación",
    url: "https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/memory-usage?view=foundry",
    keywords: "memory user scope file search vector store conversation memoria archivos almacén vectorial",
  },
  {
    label: "Azure AI Language y Translator",
    description: "Detección y censura de PII, análisis de texto y traducción",
    url: "https://learn.microsoft.com/en-us/azure/ai-services/language-service/",
    keywords: "pii redaction translator mixed language text analysis censura idioma traducción",
  },
  {
    label: "Vectorización integrada",
    description: "Fragmentación controlada por indexador, incrustaciones y vectorizadores de consultas",
    url: "https://learn.microsoft.com/en-us/azure/search/vector-search-integrated-vectorization",
    keywords: "text split embedding normalized images ocr indexer vectorización fragmentación",
  },
];

function formatClock(totalSeconds: number) {
  const safe = Math.max(0, totalSeconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
    2,
    "0",
  )}:${String(seconds).padStart(2, "0")}`;
}

function answerIsComplete(question: Question, answer?: QuestionAnswer) {
  if (answer == null) return false;
  if (question.type === "single" || question.type === "decision") {
    return typeof answer === "string" && !!answer;
  }
  if (question.type === "multi") {
    return Array.isArray(answer) && answer.length === question.selectCount;
  }
  if (question.type === "order") {
    return Array.isArray(answer) && answer.length === question.options.length;
  }
  if (typeof answer !== "object" || Array.isArray(answer)) return false;
  if (question.type === "code") {
    return question.blanks.every((blank) => !!answer[blank.id]);
  }
  const expected =
    question.type === "match" ? question.prompts.length : question.rows.length;
  return Object.keys(answer).length === expected;
}

function answerIsCorrect(question: Question, answer?: QuestionAnswer) {
  if (!answerIsComplete(question, answer)) return false;
  if (question.type === "single" || question.type === "decision") {
    return answer === question.correct;
  }
  if (question.type === "multi") {
    const selected = [...(answer as string[])].sort();
    return selected.join("|") === [...question.correct].sort().join("|");
  }
  if (question.type === "order") {
    return (answer as string[]).every((value, index) => value === question.correct[index]);
  }
  const map = answer as Record<string, string>;
  return Object.entries(question.correct).every(([key, value]) => map[key] === value);
}

function optionText(question: Question, id: string) {
  if (question.type === "decision") return id === "yes" ? "Sí" : "No";
  if (question.type === "code") {
    return question.blanks
      .flatMap((blank) => blank.options)
      .find((option) => option.id === id)?.text ?? id;
  }
  if (question.type === "single" || question.type === "multi" || question.type === "order") {
    return question.options.find((option) => option.id === id)?.text ?? id;
  }
  if (question.type === "match") {
    return question.choices.find((option) => option.id === id)?.text ?? id;
  }
  return question.columns.find((option) => option.id === id)?.text ?? id;
}

function correctAnswerText(question: Question) {
  if (question.type === "single" || question.type === "decision") {
    return optionText(question, question.correct);
  }
  if (question.type === "multi") {
    return question.correct.map((id) => optionText(question, id)).join(" · ");
  }
  if (question.type === "order") {
    return question.correct
      .map((id, index) => `${index + 1}. ${optionText(question, id)}`)
      .join("\n");
  }
  if (question.type === "code") {
    return question.blanks
      .map((blank) => {
        const correctOption = blank.options.find(
          (option) => option.id === question.correct[blank.id],
        );
        return `${blank.label}: ${correctOption?.text ?? question.correct[blank.id]}`;
      })
      .join("\n");
  }
  const rows = question.type === "match" ? question.prompts : question.rows;
  return rows
    .map((row) => `${row.text} → ${optionText(question, question.correct[row.id])}`)
    .join("\n");
}

function selectedAnswerText(question: Question, answer?: QuestionAnswer) {
  if (!answerIsComplete(question, answer)) return "No se envió una respuesta completa";
  if (question.type === "single" || question.type === "decision") {
    return optionText(question, answer as string);
  }
  if (question.type === "multi") {
    return (answer as string[]).map((id) => optionText(question, id)).join(" · ");
  }
  if (question.type === "order") {
    return (answer as string[])
      .map((id, index) => `${index + 1}. ${optionText(question, id)}`)
      .join("\n");
  }
  const map = answer as Record<string, string>;
  if (question.type === "code") {
    return question.blanks
      .map((blank) => `${blank.label}: ${optionText(question, map[blank.id])}`)
      .join("\n");
  }
  const rows = question.type === "match" ? question.prompts : question.rows;
  return rows
    .map((row) => `${row.text} → ${optionText(question, map[row.id])}`)
    .join("\n");
}

function answerRationales(question: Question, answer?: QuestionAnswer) {
  if (question.type === "single") {
    return question.options
      .filter((option) => option.id === answer || option.id === question.correct)
      .map((option) => ({
        label: `${option.id === answer ? "Tu elección" : "Elección correcta"}: ${option.text}`,
        rationale: option.rationale ?? question.explanation,
        correct: option.id === question.correct,
      }));
  }

  if (question.type === "multi") {
    const selected = new Set(Array.isArray(answer) ? answer : []);
    const correct = new Set(question.correct);
    return question.options
      .filter((option) => selected.has(option.id) || correct.has(option.id))
      .map((option) => ({
        label: `${selected.has(option.id) ? "Seleccionada" : "Omitida"}: ${option.text}`,
        rationale: option.rationale ?? question.explanation,
        correct: correct.has(option.id),
      }));
  }

  if (question.type === "code") {
    const map = answer && typeof answer === "object" && !Array.isArray(answer)
      ? answer as Record<string, string>
      : {};
    return question.blanks.flatMap((blank) => {
      const selectedId = map[blank.id];
      const correctId = question.correct[blank.id];
      return blank.options
        .filter((option) => option.id === selectedId || option.id === correctId)
        .map((option) => ({
          label: `${blank.label} · ${option.id === selectedId ? "Tu elección" : "Elección correcta"}: ${option.text}`,
          rationale: option.rationale ?? question.explanation,
          correct: option.id === correctId,
        }));
    });
  }

  return [];
}

function questionTypeLabel(question: Question) {
  switch (question.type) {
    case "single":
      return "Elegir una";
    case "multi":
      return `Elegir ${question.selectCount}`;
    case "order":
      return "Ordenar lista";
    case "match":
      return "Emparejar elementos";
    case "matrix":
      return "Sí / No";
    case "decision":
      return "Sí / No · sin revisión";
    case "code":
      return "Completar el código";
  }
}

function MicrosoftMark() {
  return (
    <span className="ms-mark" aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}

export default function ExamSimulator() {
  const [hydrated, setHydrated] = useState(false);
  const [savedAttempt, setSavedAttempt] = useState<SavedAttempt | null>(null);
  const [selectionHistory, setSelectionHistory] = useState<SelectionHistory>(
    createEmptySelectionHistory,
  );
  const [historyNotice, setHistoryNotice] = useState("");
  const [screen, setScreen] = useState<ExamScreen>("welcome");
  const [mode, setMode] = useState<ExamMode>("timed");
  const [accepted, setAccepted] = useState(false);
  const [currentId, setCurrentId] = useState(initialQuestionIds[0]);
  const [currentSection, setCurrentSection] = useState<SectionId>("general");
  const [reviewSection, setReviewSection] = useState<SectionId>("general");
  const [answers, setAnswers] = useState<Record<number, QuestionAnswer>>({});
  const [marked, setMarked] = useState<number[]>([]);
  const [comments, setComments] = useState<Record<number, string>>({});
  const [viewed, setViewed] = useState<number[]>([]);
  const [lockedQuestions, setLockedQuestions] = useState<number[]>([]);
  const [lockedSections, setLockedSections] = useState<SectionId[]>([]);
  const [deadline, setDeadline] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(EXAM_SECONDS);
  const [startedAt, setStartedAt] = useState(0);
  const [finishedAt, setFinishedAt] = useState(0);
  const [optionSeed, setOptionSeed] = useState(1);
  const [questionIds, setQuestionIds] = useState(initialQuestionIds);
  const [learnOpen, setLearnOpen] = useState(false);
  const [learnQuery, setLearnQuery] = useState("");
  const [casePaneOpen, setCasePaneOpen] = useState(true);
  const [caseTab, setCaseTab] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const [breakDialogOpen, setBreakDialogOpen] = useState(false);
  const [onBreak, setOnBreak] = useState(false);
  const [finishDialog, setFinishDialog] = useState<"section" | "exam" | null>(null);
  const [commentOpen, setCommentOpen] = useState(false);
  const [resultFilter, setResultFilter] = useState<"all" | "incorrect" | "marked">("incorrect");
  const [expandedResult, setExpandedResult] = useState<number | null>(null);
  const [notice, setNotice] = useState("");

  const examSelection = useMemo(
    () => createExamSelectionFromIds(questionPool, caseStudyPool, questionIds),
    [questionIds],
  );
  const examQuestions = examSelection.questions;
  const attemptCaseStudies = examSelection.caseStudies;
  const sectionOrder = examSelection.sectionOrder;
  const currentQuestion =
    examQuestions.find((question) => question.id === currentId) ?? examQuestions[0];
  const optionOrderMap = useMemo(
    () => createOptionOrderMap(examQuestions, optionSeed),
    [examQuestions, optionSeed],
  );
  const activeCase = attemptCaseStudies.find((item) => item.id === currentSection);
  const sectionQuestions = useMemo(
    () => examQuestions.filter((question) => question.section === currentSection),
    [currentSection, examQuestions],
  );
  const reviewQuestions = useMemo(
    () => examQuestions.filter((question) => question.section === reviewSection),
    [examQuestions, reviewSection],
  );
  const currentSectionIndex = sectionQuestions.findIndex((question) => question.id === currentId);
  const currentGlobalIndex = examQuestions.findIndex((question) => question.id === currentId);
  const answeredCount = examQuestions.filter((question) =>
    answerIsComplete(question, answers[question.id]),
  ).length;
  const questionsToLockOnBreak = examQuestions.filter(
    (question) =>
      viewed.includes(question.id) &&
      !lockedQuestions.includes(question.id) &&
      !lockedSections.includes(question.section),
  );
  const unansweredBeforeBreak = questionsToLockOnBreak.filter(
    (question) => !answerIsComplete(question, answers[question.id]),
  ).length;
  const markedBeforeBreak = questionsToLockOnBreak.filter(
    (question) => marked.includes(question.id),
  ).length;
  const inDecisionSequence = currentSection === "decision";
  const seenQuestionCount = countSeenQuestionIds(
    selectionHistory,
    questionPool.map((question) => question.id),
  );
  const decisionSetCount = new Set(
    questionPool
      .filter((question) => question.type === "decision")
      .map((question) => question.decisionSetId ?? "secure-agent-rollout"),
  ).size;
  const seenCaseStudyCount = caseStudyPool.filter(
    (caseStudy) => selectionHistory.caseStudies[caseStudy.id],
  ).length;
  const seenDecisionSetCount = Object.keys(selectionHistory.decisionSets).filter(
    (id) =>
      questionPool.some(
        (question) =>
          question.type === "decision" &&
          (question.decisionSetId ?? "secure-agent-rollout") === id,
      ),
  ).length;

  function getSectionLabel(section: SectionId) {
    if (section === "general") return "General";
    if (section === "decision") return "Secuencia de decisiones";
    const position = attemptCaseStudies.findIndex((caseStudy) => caseStudy.id === section);
    return `Caso práctico ${position + 1}`;
  }

  const attemptState = useMemo<SavedAttempt>(
    () => ({
      version: 4,
      optionSeed,
      questionIds,
      screen,
      mode,
      accepted,
      currentId,
      currentSection,
      reviewSection,
      answers,
      marked,
      comments,
      viewed,
      lockedQuestions,
      lockedSections,
      deadline,
      startedAt,
      finishedAt,
    }),
    [
      screen,
      optionSeed,
      questionIds,
      mode,
      accepted,
      currentId,
      currentSection,
      reviewSection,
      answers,
      marked,
      comments,
      viewed,
      lockedQuestions,
      lockedSections,
      deadline,
      startedAt,
      finishedAt,
    ],
  );

  useEffect(() => {
    let restoredAttempt: SavedAttempt | null = null;
    let restoredHistory = createEmptySelectionHistory();
    try {
      restoredHistory = parseSelectionHistory(
        window.localStorage.getItem(HISTORY_STORAGE_KEY),
      );
    } catch {
      // Storage can be unavailable in restrictive browser modes. A fresh local
      // rotation still leaves the exam fully usable.
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Omit<
          SavedAttempt,
          "version" | "questionIds"
        > & {
          version: number;
          questionIds?: number[];
        };
        if (
          parsed.version === 4 &&
          parsed.screen !== "welcome" &&
          parsed.screen !== "theory" &&
          parsed.questionIds?.length === EXAM_QUESTION_COUNT
        ) {
          restoredAttempt = {
            ...parsed,
            version: 4,
            questionIds: parsed.questionIds,
          };
        }
      }
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
    }

    const hydrationFrame = window.requestAnimationFrame(() => {
      setSavedAttempt(restoredAttempt);
      setSelectionHistory(restoredHistory);
      setHydrated(true);
    });
    return () => window.cancelAnimationFrame(hydrationFrame);
  }, []);

  useEffect(() => {
    if (!hydrated || screen === "welcome" || screen === "theory" || screen === "agreement") return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(attemptState));
  }, [attemptState, hydrated, screen]);

  const finishExam = useCallback(() => {
    const finished = Date.now();
    setFinishedAt(finished);
    setScreen("results");
    setLearnOpen(false);
    setOnBreak(false);
    setFinishDialog(null);
  }, []);

  useEffect(() => {
    if (!deadline || mode !== "timed" || (screen !== "exam" && screen !== "review")) {
      return;
    }
    const update = () => {
      const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemainingSeconds(next);
      if (next === 0) finishExam();
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [deadline, finishExam, mode, screen]);

  const goToQuestion = useCallback(
    (id: number) => {
      const target = examQuestions.find((question) => question.id === id);
      if (!target || lockedQuestions.includes(id) || lockedSections.includes(target.section)) return;
      setCurrentId(id);
      setCurrentSection(target.section);
      setReviewSection(target.section);
      setScreen("exam");
      setViewed((previous) =>
        previous.includes(id) ? previous : [...previous, id],
      );
      setCaseTab(0);
      setNotice("");
    },
    [examQuestions, lockedQuestions, lockedSections],
  );

  const goPrevious = useCallback(() => {
    if (currentSection === "decision" || currentSectionIndex <= 0) return;
    const target = sectionQuestions[currentSectionIndex - 1];
    if (!lockedQuestions.includes(target.id)) goToQuestion(target.id);
  }, [currentSection, currentSectionIndex, goToQuestion, lockedQuestions, sectionQuestions]);

  const goNext = useCallback(() => {
    const nextInSection = sectionQuestions[currentSectionIndex + 1];
    if (currentSection === "decision") {
      if (!answerIsComplete(currentQuestion, answers[currentId])) {
        setNotice("Elige Sí o No antes de continuar. Tu respuesta quedará bloqueada al avanzar.");
        return;
      }
      setLockedQuestions((previous) =>
        previous.includes(currentId) ? previous : [...previous, currentId],
      );
      if (nextInSection) {
        goToQuestion(nextInSection.id);
      } else {
        finishExam();
      }
      return;
    }
    if (nextInSection) {
      goToQuestion(nextInSection.id);
      return;
    }
    setReviewSection(currentSection);
    setScreen("review");
  }, [answers, currentId, currentQuestion, currentSection, currentSectionIndex, finishExam, goToQuestion, sectionQuestions]);

  useEffect(() => {
    if (screen !== "exam" || helpOpen || breakDialogOpen || onBreak || finishDialog) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey) return;
      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        goNext();
      }
      if (event.key.toLowerCase() === "p") {
        event.preventDefault();
        goPrevious();
      }
      if (event.key.toLowerCase() === "r" && currentSection !== "decision") {
        event.preventDefault();
        setMarked((previous) =>
          previous.includes(currentId)
            ? previous.filter((id) => id !== currentId)
            : [...previous, currentId],
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [breakDialogOpen, currentId, currentSection, finishDialog, goNext, goPrevious, helpOpen, onBreak, screen]);

  function resetAttempt(nextMode: ExamMode = mode) {
    const nextSeed = createAttemptSeed();
    const nextSelection = createExamSelection(
      questionPool,
      caseStudyPool,
      nextSeed,
      selectionHistory,
    );
    const nextHistory = recordExamSelection(selectionHistory, nextSelection);
    setSelectionHistory(nextHistory);
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(nextHistory));
    setOptionSeed(nextSeed);
    setQuestionIds(nextSelection.questions.map((question) => question.id));
    setMode(nextMode);
    setAccepted(false);
    setCurrentId(nextSelection.questions[0].id);
    setCurrentSection(nextSelection.sectionOrder[0]);
    setReviewSection(nextSelection.sectionOrder[0]);
    setAnswers({});
    setMarked([]);
    setComments({});
    setViewed([]);
    setLockedQuestions([]);
    setLockedSections([]);
    setDeadline(0);
    setRemainingSeconds(EXAM_SECONDS);
    setStartedAt(0);
    setFinishedAt(0);
    setLearnOpen(false);
    setCasePaneOpen(true);
    setCaseTab(0);
    setOnBreak(false);
    setResultFilter("incorrect");
    setExpandedResult(null);
    setSavedAttempt(null);
    setNotice("");
    setHistoryNotice("");
    window.localStorage.removeItem(STORAGE_KEY);
  }

  function resetQuestionHistory() {
    const emptyHistory = createEmptySelectionHistory();
    setSelectionHistory(emptyHistory);
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
    setHistoryNotice("Historial de preguntas restablecido. Tu próximo intento iniciará una nueva rotación.");
  }

  function startNew(nextMode: ExamMode) {
    resetAttempt(nextMode);
    setScreen("agreement");
  }

  function resumeAttempt(saved: SavedAttempt) {
    setOptionSeed(saved.optionSeed ?? createAttemptSeed());
    setQuestionIds(saved.questionIds);
    setMode(saved.mode);
    setAccepted(saved.accepted);
    setCurrentId(saved.currentId);
    setCurrentSection(saved.currentSection);
    setReviewSection(saved.reviewSection);
    setAnswers(saved.answers ?? {});
    setMarked(saved.marked ?? []);
    setComments(saved.comments ?? {});
    setViewed(
      (saved.viewed ?? []).includes(saved.currentId)
        ? saved.viewed ?? []
        : [...(saved.viewed ?? []), saved.currentId],
    );
    setLockedQuestions(saved.lockedQuestions ?? []);
    setLockedSections(saved.lockedSections ?? []);
    setDeadline(saved.deadline ?? 0);
    setStartedAt(saved.startedAt ?? Date.now());
    setFinishedAt(saved.finishedAt ?? 0);
    setRemainingSeconds(
      saved.deadline ? Math.max(0, Math.ceil((saved.deadline - Date.now()) / 1000)) : EXAM_SECONDS,
    );
    setScreen(saved.screen === "agreement" ? "overview" : saved.screen);
  }

  function beginExam() {
    const now = Date.now();
    setStartedAt(now);
    setDeadline(mode === "timed" ? now + EXAM_SECONDS * 1000 : 0);
    setRemainingSeconds(EXAM_SECONDS);
    setScreen("exam");
    setCurrentId(examQuestions[0].id);
    setViewed([examQuestions[0].id]);
    setCurrentSection(sectionOrder[0]);
    setReviewSection(sectionOrder[0]);
  }

  function setAnswer(answer: QuestionAnswer) {
    setAnswers((previous) => ({ ...previous, [currentId]: answer }));
    setNotice("");
  }

  function toggleMulti(id: string, limit: number) {
    const selected = Array.isArray(answers[currentId])
      ? (answers[currentId] as string[])
      : [];
    if (selected.includes(id)) {
      setAnswer(selected.filter((item) => item !== id));
      return;
    }
    if (selected.length >= limit) {
      setNotice(`Solo puedes seleccionar ${limit} respuestas.`);
      return;
    }
    setAnswer([...selected, id]);
  }

  function moveOrder(question: Extract<Question, { type: "order" }>, index: number, delta: number) {
    const current = Array.isArray(answers[currentId])
      ? [...(answers[currentId] as string[])]
      : question.options.map((option) => option.id);
    const target = index + delta;
    if (target < 0 || target >= current.length) return;
    [current[index], current[target]] = [current[target], current[index]];
    setAnswer(current);
  }

  function setMapAnswer(key: string, value: string) {
    const current =
      answers[currentId] && !Array.isArray(answers[currentId]) && typeof answers[currentId] === "object"
        ? (answers[currentId] as Record<string, string>)
        : {};
    setAnswer({ ...current, [key]: value });
  }

  function toggleMarked() {
    if (currentSection === "decision") return;
    setMarked((previous) =>
      previous.includes(currentId)
        ? previous.filter((id) => id !== currentId)
        : [...previous, currentId],
    );
  }

  function completeSection() {
    const sectionIndex = sectionOrder.indexOf(reviewSection);
    const nextSection = sectionOrder[sectionIndex + 1];
    setLockedSections((previous) =>
      previous.includes(reviewSection) ? previous : [...previous, reviewSection],
    );
    if (!nextSection) {
      finishExam();
      return;
    }
    setCurrentSection(nextSection);
    setReviewSection(nextSection);
    const first = examQuestions.find((question) => question.section === nextSection);
    if (first) {
      setCurrentId(first.id);
      setViewed((previous) =>
        previous.includes(first.id) ? previous : [...previous, first.id],
      );
    }
    setCaseTab(0);
    setCasePaneOpen(true);
    setScreen("exam");
    setFinishDialog(null);
  }

  function startBreak() {
    if (mode === "timed") {
      setLockedQuestions((previous) => Array.from(new Set([...previous, ...viewed])));
    }
    setBreakDialogOpen(false);
    setOnBreak(true);
  }

  function resumeFromBreak() {
    setOnBreak(false);
    if (mode === "study") return;
    const currentPosition = examQuestions.findIndex((question) => question.id === currentId);
    const target = examQuestions
      .slice(currentPosition + 1)
      .find(
        (question) =>
          !lockedQuestions.includes(question.id) && !lockedSections.includes(question.section),
      );
    if (target) {
      setCurrentId(target.id);
      setViewed((previous) =>
        previous.includes(target.id) ? previous : [...previous, target.id],
      );
      setCurrentSection(target.section);
      setReviewSection(target.section);
      setScreen("exam");
    } else {
      setReviewSection(currentSection);
      setScreen("review");
    }
  }

  const correctCount = examQuestions.filter((question) =>
    answerIsCorrect(question, answers[question.id]),
  ).length;
  const scaledScore = Math.round((correctCount / examQuestions.length) * 1000);
  const passed = scaledScore >= 700;
  const elapsedSeconds = startedAt && finishedAt
    ? Math.max(0, Math.round((finishedAt - startedAt) / 1000))
    : 0;

  const domainScores = domains.map((domain) => {
    const domainQuestions = examQuestions.filter((question) => question.domain === domain);
    const correct = domainQuestions.filter((question) =>
      answerIsCorrect(question, answers[question.id]),
    ).length;
    return {
      domain,
      correct,
      total: domainQuestions.length,
      percent: Math.round((correct / domainQuestions.length) * 100),
    };
  });

  const filteredResultQuestions = examQuestions.filter((question) => {
    if (resultFilter === "incorrect") return !answerIsCorrect(question, answers[question.id]);
    if (resultFilter === "marked") return marked.includes(question.id);
    return true;
  });

  const filteredLearnLinks = learnLinks.filter((link) => {
    const query = learnQuery.trim().toLowerCase();
    if (!query) return true;
    return `${link.label} ${link.description} ${link.keywords}`.toLowerCase().includes(query);
  });

  if (!hydrated) {
    return (
      <main className="loading-screen" aria-live="polite">
        <MicrosoftMark />
        <p>Preparando tu entorno de práctica…</p>
      </main>
    );
  }

  if (screen === "welcome") {
    return (
      <main className="entry-shell">
        <header className="entry-header">
          <a className="brand-lockup" href="#main-content" aria-label="Ir al contenido principal">
            <MicrosoftMark />
            <span>Entorno de práctica estilo Microsoft</span>
          </a>
          <span className="header-code">AI-103</span>
        </header>
        <section id="main-content" className="welcome-layout">
          <div className="welcome-copy">
            <span className="eyebrow">Azure AI Apps and Agents Developer Associate</span>
            <h1>Practica bajo presión.<br />Aprende de cada elección.</h1>
            <p>
              Una simulación completa de AI-103 elaborada con el mayor rigor a partir de la guía oficial
              de aptitudes de abril de 2026 y las pautas públicas de examen. Cada intento genera un
              examen nuevo equilibrado según el esquema oficial.
            </p>
            <div className="blueprint-strip" aria-label="Resumen del esquema del examen">
              <div><strong>{questionPool.length}</strong><span>banco de preguntas originales</span></div>
              <div><strong>100</strong><span>minutos de examen</span></div>
              <div><strong>5</strong><span>dominios de aptitudes</span></div>
              <div><strong>{caseStudyPool.length}</strong><span>banco de casos prácticos</span></div>
            </div>
          </div>
          <div className="start-card">
            <div className="practice-badge">Simulador de práctica no oficial</div>
            <h2>Elige tu experiencia</h2>
            <p className="muted">
              Las preguntas son originales y están alineadas con el esquema oficial. No están copiadas del examen real.
            </p>
            <button className="mode-card selected" onClick={() => startNew("timed")}>
              <span className="mode-icon">100</span>
              <span><strong>Simulación de examen completa</strong><small>Cronometrado · reglas estrictas de secciones y descansos</small></span>
              <span className="mode-arrow">→</span>
            </button>
            <button className="mode-card" onClick={() => startNew("study")}>
              <span className="mode-icon light">∞</span>
              <span><strong>Modo de estudio</strong><small>Sin límite de tiempo · retroalimentación inmediata y explicaciones</small></span>
              <span className="mode-arrow">→</span>
            </button>
            <div className="theory-section">
              <div className="theory-section-label">Material de consulta</div>
              <button className="mode-card theory-card" type="button" onClick={() => setScreen("theory")}>
                <span className="mode-icon theory" aria-hidden="true">📘</span>
                <span><strong>Estudiar teoría · Ver CheatSheet</strong><small>Consulta la guía visual completa de AI-103 antes de practicar</small></span>
                <span className="mode-arrow">→</span>
              </button>
            </div>
            {savedAttempt && (
              <button className="resume-button" onClick={() => resumeAttempt(savedAttempt)}>
                <span>Reanudar intento guardado</span>
                <small>
                  {savedAttempt.mode === "timed" ? "Simulación cronometrada" : "Modo de estudio"} · pregunta {savedAttempt.currentId}
                </small>
              </button>
            )}
            <div className="coverage-summary" aria-label="Cobertura de rotación de preguntas">
              <div className="coverage-summary-row">
                <span>Rotación de preguntas</span>
                <strong>{seenQuestionCount} / {questionPool.length} vistas</strong>
              </div>
              <progress max={questionPool.length} value={seenQuestionCount} />
              <small>
                {seenCaseStudyCount}/{caseStudyPool.length} casos prácticos · {seenDecisionSetCount}/{decisionSetCount} secuencias de decisiones
              </small>
              <button
                className="history-reset-button"
                type="button"
                onClick={resetQuestionHistory}
                disabled={selectionHistory.attemptsStarted === 0}
              >
                Restablecer historial de preguntas
              </button>
              {historyNotice && <span className="history-notice" role="status">{historyNotice}</span>}
            </div>
            <p className="privacy-note">Sin inicio de sesión. Ningún dato sale de tu navegador.</p>
          </div>
        </section>
        <footer className="entry-footer">
          <span>Laboratorio de práctica AI-103</span>
          <span>Esquema: aptitudes medidas al 16 de abril de 2026</span>
        </footer>
      </main>
    );
  }

  if (screen === "theory") {
    return (
      <main className="theory-shell">
        <header className="setup-header theory-header">
          <div className="brand-lockup">
            <MicrosoftMark />
            <span>AI-103 · Guía de teoría y CheatSheet</span>
          </div>
          <div className="theory-actions">
            <a
              className="secondary-button theory-link-button"
              href="AI-103_CheatSheet.html"
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir en nueva pestaña ↗
            </a>
            <button className="primary-button" type="button" onClick={() => setScreen("welcome")}>
              ← Volver al menú principal
            </button>
          </div>
        </header>
        <iframe
          className="theory-frame"
          src="AI-103_CheatSheet.html"
          title="AI-103 Hoja de repaso completa"
        />
      </main>
    );
  }

  if (screen === "agreement") {
    return (
      <main className="setup-shell">
        <header className="setup-header">
          <div className="brand-lockup"><MicrosoftMark /><span>Examen de práctica AI-103</span></div>
          <span>Paso 1 de 2</span>
        </header>
        <section className="setup-card legal-card">
          <span className="eyebrow">Antes de comenzar</span>
          <h1>Acuerdo de integridad de la práctica</h1>
          <p>
            Este simulador independiente utiliza preguntas originales basadas en los objetivos públicos
            del examen de Microsoft. No contiene, solicita ni reproduce contenido confidencial del examen real.
          </p>
          <div className="agreement-grid">
            <div><span>01</span><p>Usa el simulador para el aprendizaje personal y la evaluación de aptitudes.</p></div>
            <div><span>02</span><p>Ten en cuenta que los servicios y objetivos evolucionan a medida que Microsoft actualiza el examen.</p></div>
            <div><span>03</span><p>Considera la puntuación escalada como una estimación de práctica, no como una puntuación oficial del examen.</p></div>
          </div>
          <label className="agreement-check">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
            />
            <span>Entiendo y deseo continuar.</span>
          </label>
          <div className="setup-actions">
            <button className="secondary-button" onClick={() => setScreen("welcome")}>Atrás</button>
            <button className="primary-button" disabled={!accepted} onClick={() => setScreen("overview")}>
              Continuar
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (screen === "overview") {
    return (
      <main className="setup-shell">
        <header className="setup-header">
          <div className="brand-lockup"><MicrosoftMark /><span>Examen de práctica AI-103</span></div>
          <span>Paso 2 de 2</span>
        </header>
        <section className="setup-card overview-card">
          <div className="overview-heading">
            <div>
              <span className="eyebrow">Información general del examen</span>
              <h1>Desarrollo de aplicaciones y agentes de IA en Azure</h1>
            </div>
            <div className="exam-code-box"><strong>AI-103</strong><span>{mode === "timed" ? "Cronometrado" : "Estudio"}</span></div>
          </div>
          <div className="overview-stats">
            <div><span>Reloj del examen</span><strong>{mode === "timed" ? "100 minutos" : "Sin límite"}</strong></div>
            <div><span>Preguntas</span><strong>{EXAM_QUESTION_COUNT}</strong></div>
            <div><span>Secciones</span><strong>3</strong></div>
            <div><span>Aprobado de práctica</span><strong>700 / 1000</strong></div>
          </div>
          <p className="overview-note">
            Microsoft indica una ventana de cita de 120 minutos para los exámenes Associate sin laboratorios;
            la parte puntuada del examen es de 100 minutos. Este simulador comienza directamente en el reloj del examen.
          </p>
          <div className="overview-columns">
            <div>
              <h2>Qué esperar</h2>
              <ul className="check-list">
                <li>41 escenarios independientes, un caso práctico extenso de siete preguntas y luego tres elementos finales de decisión</li>
                <li>27 de selección única, 7 de respuesta múltiple, 9 de completar código, 5 interactivas de otro tipo y 3 elementos de decisión</li>
                <li>El caso práctico seleccionado contiene 15 párrafos distribuidos en varias pestañas, así que administra tu tiempo para leer con atención</li>
                <li>No hay sección de laboratorio en esta calibración; Microsoft puede variar los formatos del examen real</li>
                <li>Las respuestas del caso práctico se bloquean al finalizar esa sección; cada respuesta final de Sí/No se bloquea al avanzar</li>
                <li>Las referencias de Microsoft Learn están disponibles durante la prueba y el reloj del examen sigue corriendo mientras las consultas</li>
                {mode === "timed" && <li>El reloj continúa durante los descansos. Todas las preguntas vistas, incluida la pregunta actual, se bloquean al iniciar un descanso; al reanudar pasarás a la siguiente pregunta disponible.</li>}
              </ul>
            </div>
            <div className="domain-list-card">
              <h2>Aptitudes medidas</h2>
              {domains.map((domain) => (
                <div key={domain}><span>{domain}</span><strong>{domainWeights[domain]}</strong></div>
              ))}
            </div>
          </div>
          <div className="setup-actions">
            <button className="secondary-button" onClick={() => setScreen("agreement")}>Atrás</button>
            <button className="primary-button launch-button" onClick={beginExam}>Iniciar examen</button>
          </div>
        </section>
      </main>
    );
  }

  if (screen === "results") {
    return (
      <main className="results-shell">
        <header className="results-header">
          <div className="brand-lockup"><MicrosoftMark /><span>Examen de práctica AI-103</span></div>
          <button className="text-button light-text" onClick={() => { resetAttempt(mode); setScreen("welcome"); }}>Salir del informe</button>
        </header>
        <section className="score-hero">
          <div className="score-copy">
            <span className={`result-status ${passed ? "pass" : "review"}`}>
              {passed ? "Objetivo de práctica alcanzado" : "Se recomienda más preparación"}
            </span>
            <h1>Tu puntuación de práctica</h1>
            <p>
              Esta estimación asigna el mismo peso a cada elemento. El examen real de Microsoft utiliza
              su propio modelo de puntuación escalada, así que usa el diagnóstico por dominios como guía de estudio.
            </p>
          </div>
          <div className="score-ring" style={{ "--score": `${Math.min(100, scaledScore / 10) * 3.6}deg` } as React.CSSProperties}>
            <div><strong>{scaledScore}</strong><span>de 1000</span></div>
          </div>
          <div className="score-facts">
            <div><span>Correctas</span><strong>{correctCount} / {examQuestions.length}</strong></div>
            <div><span>Respondidas</span><strong>{answeredCount} / {examQuestions.length}</strong></div>
            <div><span>Tiempo</span><strong>{formatClock(elapsedSeconds)}</strong></div>
          </div>
        </section>
        <section className="results-content">
          <div className="domain-report">
            <div className="section-title-row"><div><span className="eyebrow">Perfil de rendimiento</span><h2>Aptitudes medidas</h2></div><span className="muted">Rango oficial mostrado junto a cada dominio</span></div>
            <div className="domain-bars">
              {domainScores.map((item) => (
                <div className="domain-bar-row" key={item.domain}>
                  <div className="domain-bar-label"><span>{item.domain}</span><small>{domainWeights[item.domain]}</small></div>
                  <div className="bar-track" aria-label={`${item.domain}: ${item.percent}%`}>
                    <span style={{ width: `${item.percent}%` }} />
                  </div>
                  <strong>{item.correct}/{item.total}</strong>
                </div>
              ))}
            </div>
          </div>
          <div className="coverage-report">
            <div>
              <span className="eyebrow">Rotación de preguntas</span>
              <h2>{seenQuestionCount} de {questionPool.length} preguntas vistas</h2>
              <p>
                Los nuevos intentos priorizan elementos no vistos y los vistos hace más tiempo, manteniendo el esquema del examen.
              </p>
            </div>
            <div className="coverage-report-facts">
              <span><strong>{seenCaseStudyCount}/{caseStudyPool.length}</strong> casos</span>
              <span><strong>{seenDecisionSetCount}/{decisionSetCount}</strong> secuencias de decisiones</span>
            </div>
          </div>
          <div className="review-report">
            <div className="section-title-row">
              <div><span className="eyebrow">Aprende del intento</span><h2>Revisión de respuestas</h2></div>
              <div className="filter-tabs" role="group" aria-label="Filtrar revisión de respuestas">
                {(["incorrect", "all", "marked"] as const).map((filter) => (
                  <button key={filter} className={resultFilter === filter ? "active" : ""} onClick={() => setResultFilter(filter)}>
                    {filter === "incorrect" ? "Incorrectas" : filter === "all" ? "Todas" : "Marcadas"}
                  </button>
                ))}
              </div>
            </div>
            <div className="result-question-list">
              {filteredResultQuestions.length === 0 && (
                <div className="empty-state">Ninguna pregunta coincide con este filtro.</div>
              )}
              {filteredResultQuestions.map((question) => {
                const correct = answerIsCorrect(question, answers[question.id]);
                const expanded = expandedResult === question.id;
                return (
                  <article className={`result-question ${correct ? "correct" : "incorrect"}`} key={question.id}>
                    <button className="result-question-header" onClick={() => setExpandedResult(expanded ? null : question.id)} aria-expanded={expanded}>
                      <span className="result-number">{correct ? "✓" : "×"}</span>
                      <span><small>Pregunta {question.id} · {question.domain}</small><strong>{question.stem}</strong></span>
                      <span className="expand-symbol">{expanded ? "−" : "+"}</span>
                    </button>
                    {expanded && (
                      <div className="result-detail">
                        <div><span>Tu respuesta</span><pre>{selectedAnswerText(question, answers[question.id])}</pre></div>
                        <div><span>Respuesta correcta</span><pre>{correctAnswerText(question)}</pre></div>
                        {answerRationales(question, answers[question.id]).length > 0 && (
                          <div className="answer-rationales">
                            <span>Análisis de opciones</span>
                            {answerRationales(question, answers[question.id]).map((item, index) => (
                              <div className={item.correct ? "rationale correct" : "rationale incorrect"} key={`${item.label}-${index}`}>
                                <strong>{item.label}</strong>
                                <p>{item.rationale}</p>
                              </div>
                            ))}
                          </div>
                        )}
                        <div><span>Explicación</span><p>{question.explanation}</p></div>
                        <div className="result-meta">
                          <span>{question.objective}</span>
                          <a href={question.source.url} target="_blank" rel="noreferrer">Abrir {question.source.label} ↗</a>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
          <div className="results-actions">
            <button className="secondary-button" onClick={() => window.print()}>Imprimir informe</button>
            <button className="primary-button" onClick={() => { resetAttempt(mode); setScreen("agreement"); }}>Iniciar un nuevo intento</button>
          </div>
        </section>
      </main>
    );
  }

  if (screen === "review") {
    const unanswered = reviewQuestions.filter((question) => !answerIsComplete(question, answers[question.id]));
    const markedInSection = reviewQuestions.filter((question) => marked.includes(question.id));
    const nextSection = sectionOrder[sectionOrder.indexOf(reviewSection) + 1];
    const submitsExam = !nextSection;
    return (
      <main className="exam-shell review-shell">
        <ExamHeader
          current={currentGlobalIndex + 1}
          total={examQuestions.length}
          remaining={remainingSeconds}
          mode={mode}
          answered={answeredCount}
        />
        <div className="review-page">
          <div className="review-heading">
            <span className="eyebrow">Revisa tus respuestas</span>
            <h1>{getSectionLabel(reviewSection)}</h1>
            <p>
              {reviewSection === "general"
                ? "Revisa cualquier elemento antes de continuar. No podrás volver a estas preguntas independientes después de salir de la sección."
                : "Cuando finalices esta sección, no podrás volver a estas preguntas del caso práctico."}
            </p>
          </div>
          <div className="review-summary">
            <div><strong>{reviewQuestions.length - unanswered.length}</strong><span>Respondidas</span></div>
            <div className={unanswered.length ? "attention" : ""}><strong>{unanswered.length}</strong><span>Sin responder</span></div>
            <div><strong>{markedInSection.length}</strong><span>Marcadas para revisión</span></div>
          </div>
          <div className="review-table" role="table" aria-label="Lista de revisión de preguntas">
            <div className="review-table-head" role="row"><span>Pregunta</span><span>Estado</span><span>Revisión</span></div>
            {reviewQuestions.map((question, index) => {
              const isLocked = lockedQuestions.includes(question.id) || lockedSections.includes(question.section);
              return (
                <div className={`review-row ${isLocked ? "locked" : ""}`} role="row" key={question.id}>
                  <span><strong>{index + 1}</strong><small>{questionTypeLabel(question)}</small></span>
                  <span className={answerIsComplete(question, answers[question.id]) ? "status-answered" : "status-unanswered"}>
                    {answerIsComplete(question, answers[question.id]) ? "Respondida" : "Sin responder"}
                  </span>
                  <span>
                    {marked.includes(question.id) && <span className="flag-label">⚑ Marcada</span>}
                    <button disabled={isLocked} onClick={() => goToQuestion(question.id)}>{isLocked ? "Bloqueada" : "Revisar"}</button>
                  </span>
                </div>
              );
            })}
          </div>
          <div className="review-actions">
            <button className="secondary-button" onClick={() => goToQuestion(currentId)} disabled={lockedQuestions.includes(currentId)}>
              Volver a las preguntas
            </button>
            <button className="primary-button" onClick={() => setFinishDialog(submitsExam ? "exam" : "section")}>
              {submitsExam ? "Finalizar examen" : "Finalizar sección"}
            </button>
          </div>
        </div>
        {finishDialog && (
          <ConfirmDialog
            title={
              finishDialog === "exam"
                ? "¿Enviar tu examen?"
                : reviewSection === "general"
                  ? "¿Finalizar la sección general?"
                  : "¿Finalizar este caso práctico?"
            }
            body={
              finishDialog === "exam"
                ? `Tienes ${unanswered.length} pregunta${unanswered.length === 1 ? "" : "s"} sin responder en esta sección. El envío finaliza el intento.`
                : `Tienes ${unanswered.length} pregunta${unanswered.length === 1 ? "" : "s"} sin responder. No podrás volver después de continuar.`
            }
            confirmLabel={finishDialog === "exam" ? "Enviar examen" : "Finalizar sección"}
            onCancel={() => setFinishDialog(null)}
            onConfirm={completeSection}
          />
        )}
      </main>
    );
  }

  return (
    <main className={`exam-shell ${learnOpen ? "learn-open" : ""}`}>
      <ExamHeader
        current={currentGlobalIndex + 1}
        total={examQuestions.length}
        remaining={remainingSeconds}
        mode={mode}
        answered={answeredCount}
      />
      <aside className="exam-tools" aria-label="Herramientas del examen">
        <button disabled={inDecisionSequence} title={inDecisionSequence ? "No disponible durante la secuencia de decisiones final" : undefined} onClick={() => setBreakDialogOpen(true)}><span>Ⅱ</span><small>Tomar un descanso</small></button>
        <button className={learnOpen ? "active" : ""} onClick={() => setLearnOpen((value) => !value)}><span>L</span><small>Microsoft Learn</small></button>
        <button disabled={inDecisionSequence} title={inDecisionSequence ? "Estas respuestas no se pueden revisar" : undefined} onClick={() => { setReviewSection(currentSection); setScreen("review"); }}><span>≡</span><small>Revisar</small></button>
        <button onClick={() => setHelpOpen(true)}><span>?</span><small>Ayuda</small></button>
      </aside>
      <div className="exam-main">
        {activeCase && casePaneOpen && (
          <aside className="case-pane">
            <div className="case-pane-header">
              <div><span>{getSectionLabel(currentSection)}</span><strong>{activeCase.title.replace(/^(Case study|Caso práctico):\s*/i, "")}</strong></div>
              <button aria-label="Contraer caso práctico" onClick={() => setCasePaneOpen(false)}>‹</button>
            </div>
            <div className="case-tabs" role="tablist">
              {activeCase.tabs.map((tab, index) => (
                <button key={tab.label} role="tab" aria-selected={caseTab === index} className={caseTab === index ? "active" : ""} onClick={() => setCaseTab(index)}>
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="case-content">
              <h2>{activeCase.tabs[caseTab].label}</h2>
              {activeCase.tabs[caseTab].content.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </div>
          </aside>
        )}
        <section className="question-pane">
          {activeCase && !casePaneOpen && (
            <button className="reopen-case" onClick={() => setCasePaneOpen(true)}>› Ver caso práctico</button>
          )}
          <div className="question-scroll">
            <div className="question-meta-row">
              <span>{getSectionLabel(currentSection)} · Pregunta {currentSectionIndex + 1} de {sectionQuestions.length}</span>
              <span className="question-type">{questionTypeLabel(currentQuestion)}</span>
            </div>
            <article className="question-card">
              {inDecisionSequence && (
                <div className="decision-notice" role="note">
                  Secuencia de decisiones final: elige Sí o No. Tu respuesta se bloqueará al seleccionar
                  Siguiente y no podrás volver a este elemento.
                </div>
              )}
              {currentQuestion.context && <div className="question-context">{currentQuestion.context}</div>}
              <h1>{currentQuestion.stem}</h1>
              <QuestionInput
                question={currentQuestion}
                answer={answers[currentId]}
                optionOrder={optionOrderMap[currentQuestion.id]}
                onSetAnswer={setAnswer}
                onToggleMulti={toggleMulti}
                onMoveOrder={moveOrder}
                onSetMapAnswer={setMapAnswer}
              />
              {notice && <div className="inline-notice" role="status">{notice}</div>}
              {mode === "study" && !inDecisionSequence && answerIsComplete(currentQuestion, answers[currentId]) && (
                <div className={`study-feedback result-detail ${answerIsCorrect(currentQuestion, answers[currentId]) ? "correct" : "incorrect"}`} role="status">
                  <div className="study-feedback-header">
                    <span className="result-number">{answerIsCorrect(currentQuestion, answers[currentId]) ? "✓" : "×"}</span>
                    <strong>{answerIsCorrect(currentQuestion, answers[currentId]) ? "Correcto" : "No exactamente"}</strong>
                  </div>
                  <div><span>Respuesta correcta</span><pre>{correctAnswerText(currentQuestion)}</pre></div>
                  {answerRationales(currentQuestion, answers[currentId]).length > 0 && (
                    <div className="answer-rationales">
                      <span>Análisis de opciones</span>
                      {answerRationales(currentQuestion, answers[currentId]).map((item, index) => (
                        <div className={item.correct ? "rationale correct" : "rationale incorrect"} key={`${item.label}-${index}`}>
                          <strong>{item.label}</strong>
                          <p>{item.rationale}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  <div><span>Explicación</span><p>{currentQuestion.explanation}</p></div>
                  <div className="result-meta">
                    <span>{currentQuestion.objective}</span>
                    <a href={currentQuestion.source.url} target="_blank" rel="noreferrer">Abrir {currentQuestion.source.label} ↗</a>
                  </div>
                </div>
              )}
              <div className="question-extras">
                {!inDecisionSequence && (
                  <button className={marked.includes(currentId) ? "marked" : ""} onClick={toggleMarked}>
                    <span>⚑</span>{marked.includes(currentId) ? "Marcada para revisión" : "Marcar para revisión"}
                  </button>
                )}
                <button onClick={() => setCommentOpen((value) => !value)}><span>▤</span>Comentar este elemento</button>
              </div>
              {commentOpen && (
                <div className="comment-box">
                  <label htmlFor="item-comment">Nota privada de práctica</label>
                  <textarea
                    id="item-comment"
                    value={comments[currentId] ?? ""}
                    onChange={(event) => setComments((previous) => ({ ...previous, [currentId]: event.target.value }))}
                    placeholder="Anota qué te pareció poco claro o qué quieres repasar después…"
                  />
                </div>
              )}
            </article>
          </div>
          <footer className="exam-navigation">
            <button className="nav-button" onClick={goPrevious} disabled={inDecisionSequence || currentSectionIndex <= 0}>← Anterior <kbd>Alt+P</kbd></button>
            <div className="progress-dots" aria-label={`${answeredCount} de ${examQuestions.length} preguntas respondidas`}>
              <span style={{ width: `${(answeredCount / examQuestions.length) * 100}%` }} />
            </div>
            <button className="nav-button next" onClick={goNext}>
              {inDecisionSequence
                ? currentSectionIndex === sectionQuestions.length - 1
                  ? "Enviar examen"
                  : "Bloquear respuesta y continuar"
                : currentSectionIndex === sectionQuestions.length - 1
                  ? "Revisar sección"
                  : "Siguiente"} → <kbd>Alt+N</kbd>
            </button>
          </footer>
        </section>
        {learnOpen && (
          <aside className="learn-pane">
            <div className="learn-header">
              <div><strong>Microsoft Learn</strong><span>Accesos directos a documentación oficial</span></div>
              <button aria-label="Cerrar panel de Microsoft Learn" onClick={() => setLearnOpen(false)}>×</button>
            </div>
            <div className="learn-search">
              <label htmlFor="learn-search">Buscar en esta lista de referencias</label>
              <input id="learn-search" value={learnQuery} onChange={(event) => setLearnQuery(event.target.value)} placeholder="Buscar agentes, RAG, Speech…" />
            </div>
            <div className="learn-note">El examen real abre learn.microsoft.com en un panel dividido y el temporizador continúa. Estos accesos directos abren el mismo dominio oficial en una pestaña nueva.</div>
            <div className="learn-results">
              {filteredLearnLinks.map((link) => (
                <a href={link.url} target="_blank" rel="noreferrer" key={link.label}>
                  <strong>{link.label}</strong><span>{link.description}</span><small>learn.microsoft.com ↗</small>
                </a>
              ))}
              {!filteredLearnLinks.length && <p className="empty-state">Ningún acceso directo coincide con tu búsqueda.</p>}
            </div>
          </aside>
        )}
      </div>
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
      {breakDialogOpen && (
        <ConfirmDialog
          title="¿Tomar un descanso?"
          body={
            mode === "timed"
              ? `El reloj del examen seguirá corriendo. Iniciar este descanso bloqueará de forma permanente ${questionsToLockOnBreak.length} pregunta${questionsToLockOnBreak.length === 1 ? "" : "s"} vista${questionsToLockOnBreak.length === 1 ? "" : "s"}, incluida tu pregunta actual. Sin responder: ${unansweredBeforeBreak}. Marcadas para revisión: ${markedBeforeBreak}. Responde o revisa estas preguntas antes de iniciar tu descanso. Al reanudar, pasarás a la siguiente pregunta disponible o a la revisión de la sección si no hay más preguntas posteriores.`
              : "Tu modo de estudio no tiene límite de tiempo y las preguntas seguirán disponibles. Al reanudar, volverás a tu pregunta actual."
          }
          confirmLabel="Iniciar descanso"
          onCancel={() => setBreakDialogOpen(false)}
          onConfirm={startBreak}
        />
      )}
      {onBreak && (
        <div className="break-overlay" role="dialog" aria-modal="true" aria-labelledby="break-title">
          <div className="break-card">
            <span className="break-symbol">Ⅱ</span>
            <span className="eyebrow">Descanso en curso</span>
            <h1 id="break-title">{mode === "timed" ? "El reloj del examen sigue corriendo" : "Tu modo de estudio está en pausa"}</h1>
            <div className="break-clock">{mode === "timed" ? formatClock(remainingSeconds) : "SIN LÍMITE"}</div>
            <p>{mode === "timed"
              ? "Todas las preguntas vistas antes de este descanso, incluida tu pregunta actual, ahora están bloqueadas. Al reanudar, pasarás a la siguiente pregunta disponible o a la revisión de la sección si no hay más preguntas posteriores."
              : "Tus preguntas siguen disponibles. Al reanudar, volverás a tu pregunta actual."}</p>
            <button className="primary-button" onClick={resumeFromBreak}>Reanudar examen</button>
          </div>
        </div>
      )}
    </main>
  );
}

function ExamHeader({ current, total, remaining, mode, answered }: { current: number; total: number; remaining: number; mode: ExamMode; answered: number }) {
  return (
    <header className="exam-header">
      <div className="exam-brand"><MicrosoftMark /><span><strong>AI-103</strong><small>Examen de práctica</small></span></div>
      <div className="exam-title">Desarrollo de aplicaciones y agentes de IA en Azure</div>
      <div className="exam-status">
        <div><span>Pregunta</span><strong>{current} de {total}</strong></div>
        <div><span>Respondidas</span><strong>{answered}</strong></div>
        <div className={mode === "timed" && remaining < 600 ? "time-warning" : ""}><span>Tiempo restante</span><strong>{mode === "timed" ? formatClock(remaining) : "Sin límite"}</strong></div>
      </div>
    </header>
  );
}

function QuestionInput({
  question,
  answer,
  optionOrder,
  onSetAnswer,
  onToggleMulti,
  onMoveOrder,
  onSetMapAnswer,
}: {
  question: Question;
  answer?: QuestionAnswer;
  optionOrder?: OptionOrder;
  onSetAnswer: (answer: QuestionAnswer) => void;
  onToggleMulti: (id: string, limit: number) => void;
  onMoveOrder: (question: Extract<Question, { type: "order" }>, index: number, delta: number) => void;
  onSetMapAnswer: (key: string, value: string) => void;
}) {
  if (question.type === "code") {
    const map = answer && typeof answer === "object" && !Array.isArray(answer)
      ? answer as Record<string, string>
      : {};
    const blankOrders = optionOrder && !Array.isArray(optionOrder) ? optionOrder : {};
    const parts = question.code.split(/(\{\{[^}]+\}\})/g);

    return (
      <div className="code-answer">
        <div className="code-language">{question.language === "azurecli" ? "Azure CLI" : question.language.toUpperCase()}</div>
        <pre><code>
          {parts.map((part, index) => {
            const match = part.match(/^\{\{([^}]+)\}\}$/);
            if (!match) return part;
            const blank = question.blanks.find((item) => item.id === match[1]);
            if (!blank) return part;
            const options = orderByIds(blank.options, blankOrders[blank.id]);
            return (
              <select
                aria-label={blank.label}
                key={`${blank.id}-${index}`}
                value={map[blank.id] ?? ""}
                onChange={(event) => onSetMapAnswer(blank.id, event.target.value)}
              >
                <option value="">Seleccionar…</option>
                {options.map((option) => (
                  <option value={option.id} key={option.id}>{option.text}</option>
                ))}
              </select>
            );
          })}
        </code></pre>
        <p className="answer-instruction">Completa cada menú desplegable en el ejemplo de código.</p>
      </div>
    );
  }

  if (question.type === "decision") {
    return (
      <fieldset className="answer-options decision-options">
        <legend>Selecciona una respuesta.</legend>
        {([
          { id: "yes", text: "Sí" },
          { id: "no", text: "No" },
        ] as const).map((option) => (
          <label className={answer === option.id ? "selected" : ""} key={option.id}>
            <input
              type="radio"
              name={`question-${question.id}`}
              checked={answer === option.id}
              onChange={() => onSetAnswer(option.id)}
            />
            <span className="choice-letter">{option.id === "yes" ? "S" : "N"}</span>
            <span>{option.text}</span>
          </label>
        ))}
      </fieldset>
    );
  }

  if (question.type === "single") {
    const orderedOptions = orderByIds(
      question.options,
      Array.isArray(optionOrder) ? optionOrder : undefined,
    );
    return (
      <fieldset className="answer-options">
        <legend>Selecciona una respuesta.</legend>
        {orderedOptions.map((option, index) => (
          <label className={answer === option.id ? "selected" : ""} key={option.id}>
            <input type="radio" name={`question-${question.id}`} checked={answer === option.id} onChange={() => onSetAnswer(option.id)} />
            <span className="choice-letter">{String.fromCharCode(65 + index)}</span>
            <span>{option.text}</span>
          </label>
        ))}
      </fieldset>
    );
  }

  if (question.type === "multi") {
    const selected = Array.isArray(answer) ? answer : [];
    const orderedOptions = orderByIds(
      question.options,
      Array.isArray(optionOrder) ? optionOrder : undefined,
    );
    return (
      <fieldset className="answer-options multi-options">
        <legend>Selecciona {question.selectCount} respuestas.</legend>
        {orderedOptions.map((option, index) => (
          <label className={selected.includes(option.id) ? "selected" : ""} key={option.id}>
            <input type="checkbox" checked={selected.includes(option.id)} onChange={() => onToggleMulti(option.id, question.selectCount)} />
            <span className="choice-letter">{String.fromCharCode(65 + index)}</span>
            <span>{option.text}</span>
          </label>
        ))}
        <div className="selection-count">Seleccionadas {selected.length} de {question.selectCount}</div>
      </fieldset>
    );
  }

  if (question.type === "order") {
    const current = Array.isArray(answer) ? answer : question.options.map((option) => option.id);
    return (
      <div className="order-answer">
        <p className="answer-instruction">Mueve los elementos hasta que estén en el orden correcto y luego confirma la lista.</p>
        <ol>
          {current.map((id, index) => (
            <li key={id}>
              <span className="order-number">{index + 1}</span>
              <span>{optionText(question, id)}</span>
              <div>
                <button aria-label={`Mover el elemento ${index + 1} hacia arriba`} disabled={index === 0} onClick={() => onMoveOrder(question, index, -1)}>↑</button>
                <button aria-label={`Mover el elemento ${index + 1} hacia abajo`} disabled={index === current.length - 1} onClick={() => onMoveOrder(question, index, 1)}>↓</button>
              </div>
            </li>
          ))}
        </ol>
        {!Array.isArray(answer) && <button className="confirm-order" onClick={() => onSetAnswer(current)}>Confirmar este orden</button>}
        {Array.isArray(answer) && <span className="order-confirmed">✓ Orden registrado</span>}
      </div>
    );
  }

  if (question.type === "match") {
    const map = answer && typeof answer === "object" && !Array.isArray(answer) ? answer as Record<string, string> : {};
    const orderedChoices = orderByIds(
      question.choices,
      Array.isArray(optionOrder) ? optionOrder : undefined,
    );
    return (
      <div className="match-answer">
        <p className="answer-instruction">Elige una coincidencia para cada fila.</p>
        {question.prompts.map((prompt) => (
          <label key={prompt.id}>
            <span>{prompt.text}</span>
            <select value={map[prompt.id] ?? ""} onChange={(event) => onSetMapAnswer(prompt.id, event.target.value)} aria-label={`Emparejamiento para ${prompt.text}`}>
              <option value="">Selecciona una respuesta</option>
              {orderedChoices.map((choice) => <option value={choice.id} key={choice.id}>{choice.text}</option>)}
            </select>
          </label>
        ))}
      </div>
    );
  }

  const map = answer && typeof answer === "object" && !Array.isArray(answer) ? answer as Record<string, string> : {};
  return (
    <fieldset className="matrix-answer">
      <legend>Selecciona una respuesta para cada fila.</legend>
      <div className="matrix-head"><span>Afirmación</span>{question.columns.map((column) => <span key={column.id}>{column.text}</span>)}</div>
      {question.rows.map((row) => (
        <div className="matrix-row" key={row.id}>
          <span>{row.text}</span>
          {question.columns.map((column) => (
            <label key={column.id}>
              <input type="radio" name={`${question.id}-${row.id}`} checked={map[row.id] === column.id} onChange={() => onSetMapAnswer(row.id, column.id)} />
              <span className="sr-only">{column.text}</span>
            </label>
          ))}
        </div>
      ))}
    </fieldset>
  );
}

function ConfirmDialog({ title, body, confirmLabel, onCancel, onConfirm }: { title: string; body: string; confirmLabel: string; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <div className="modal-card">
        <span className="modal-symbol">!</span>
        <h2 id="confirm-title">{title}</h2>
        <p>{body}</p>
        <div className="modal-actions">
          <button className="secondary-button" onClick={onCancel}>Cancelar</button>
          <button className="primary-button" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="help-title">
      <div className="modal-card help-card">
        <button className="modal-close" aria-label="Cerrar ayuda" onClick={onClose}>×</button>
        <span className="eyebrow">Ayuda del examen</span>
        <h2 id="help-title">Navegar por la simulación</h2>
        <div className="help-grid">
          <div><kbd>Alt+N</kbd><span>Siguiente pregunta</span></div>
          <div><kbd>Alt+P</kbd><span>Pregunta anterior</span></div>
          <div><kbd>Alt+R</kbd><span>Marcar para revisión</span></div>
        </div>
        <ul>
          <li>Tus selecciones se guardan automáticamente en este navegador.</li>
          <li>Usa Revisar para localizar los elementos sin responder y marcados.</li>
          <li>Al finalizar una sección de caso práctico, esta se bloquea de forma permanente.</li>
          <li>Los tres elementos finales de Sí/No se bloquean uno por uno y no se pueden revisar.</li>
          <li>En el modo cronometrado, iniciar un descanso bloquea de forma permanente todas las preguntas vistas, incluida tu pregunta actual, aunque estén sin responder o marcadas para revisión. Al reanudar, pasarás a la siguiente pregunta disponible o a la revisión de la sección si no hay más preguntas posteriores.</li>
          <li>El reloj del examen sigue corriendo mientras las referencias de Microsoft Learn están abiertas.</li>
          <li>Las explicaciones aparecen solo después de enviar el intento completo.</li>
        </ul>
        <button className="primary-button" onClick={onClose}>Volver al examen</button>
      </div>
    </div>
  );
}
