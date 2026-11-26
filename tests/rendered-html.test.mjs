import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { caseStudies, questions } from "../app/questions.ts";

async function readDirectoryIfPresent(url) {
  try {
    return await readdir(url);
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
}

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html", host: "localhost" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the AI-103 practice entry screen", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Examen de práctica AI-103 \| Aplicaciones y agentes de Azure AI<\/title>/i);
  assert.match(html, /Preparando tu entorno de práctica/);
  assert.match(html, /ExamSimulator-/);
  assert.match(html, /226 preguntas originales · 51 por intento · 9 desplegables de código/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("question bank has the intended blueprint distribution", () => {
  const ids = questions.map((question) => question.id);

  assert.deepEqual(ids, Array.from({ length: 226 }, (_, index) => index + 1));

  const expected = new Map([
    ["Planear y administrar una solución de Azure AI", 61],
    ["Implementar soluciones de IA generativa y agénticas", 68],
    ["Implementar soluciones de Computer Vision", 31],
    ["Implementar soluciones de análisis de texto", 30],
    ["Implementar soluciones de extracción de información", 36],
  ]);

  for (const [domain, count] of expected) {
    assert.equal(
      questions.filter((question) => question.domain === domain).length,
      count,
      `${domain} should have ${count} questions`,
    );
  }

  for (const caseStudy of caseStudies) {
    assert.equal(
      questions.filter((question) => question.section === caseStudy.id).length,
      7,
    );
  }
  assert.equal(questions.filter((question) => question.section === "general").length, 165);
  assert.equal(questions.filter((question) => question.section === "decision").length, 12);
  assert.doesNotMatch(JSON.stringify(questions), /examtopics|actual exam dump|braindump/i);
});

test("starter preview is fully removed and the social card exists", async () => {
  assert.deepEqual(
    await readDirectoryIfPresent(new URL("../app/_sites-preview", import.meta.url)),
    [],
  );
  await access(new URL("../public/og-v2.png", import.meta.url));

  const [page, layout, packageJson, simulator] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../app/ExamSimulator.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(page, /<ExamSimulator \/>/);
  assert.match(layout, /Examen de práctica AI-103/);
  assert.match(layout, /og-v2\.png/);
  assert.match(simulator, /Elige tu experiencia/);
  assert.match(simulator, /Simulación de examen completa/);
  assert.match(simulator, /Simulador de práctica no oficial/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton|site-creator-vinext-starter/);
});
