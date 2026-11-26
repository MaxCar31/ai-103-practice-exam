# Examen de práctica AI-103 (Edición en español)

![Examen de práctica AI-103](public/og-v2.png)

> [!NOTE]
> **Acerca de este fork y créditos originales**
>
> Este repositorio es un **fork** del proyecto original **[sefstratiou-ai/ai-103-practice-exam](https://github.com/sefstratiou-ai/ai-103-practice-exam)**. Todos los créditos por la arquitectura del simulador, la calibración del examen y el banco base de preguntas pertenecen a su autor original (**sefstratiou-ai**).
>
> Esta versión fue traducida íntegramente al español (interfaz, casos prácticos, secuencias de decisiones, explicaciones y banco de 226 preguntas) conservando la terminología oficial que Microsoft utiliza en sus exámenes en español, y sirve también como base para seguir generando y ampliando nuevas preguntas de práctica.

Entorno de práctica no oficial basado en navegador para la certificación **AI-103: Developing AI Apps and Agents on Azure**.

El simulador ofrece un intento completo de 51 preguntas, modos cronometrado y de estudio, un caso práctico, múltiples formatos de ítems, una secuencia final de decisiones sin revisión, explicaciones detalladas por opción y enlaces directos a la documentación de Microsoft Learn. Se ejecuta localmente en Windows, macOS y Linux sin requerir suscripción de Azure ni credenciales externas.

> [!IMPORTANT]
> Este proyecto es una herramienta de aprendizaje independiente. No está afiliado, respaldado ni proporcionado por Microsoft. Contiene preguntas originales de práctica basadas en documentación pública, no contenido copiado, filtrado o confidencial del examen real.

## Características

- 226 preguntas originales alineadas con la guía oficial de aptitudes
- 51 preguntas seleccionadas por cada intento
- 1 caso práctico extenso de 7 preguntas seleccionado de un banco de 7 casos
- 41 escenarios independientes seleccionados de un banco de 165
- 1 secuencia de decisiones Sí/No de 3 preguntas seleccionada de un banco de 4 secuencias
- Rotación con historial que prioriza preguntas y casos no vistos recientemente
- Orden aleatorio de preguntas y opciones en cada intento
- Cobertura exacta por dominio según los porcentajes oficiales del examen
- Reloj de 100 minutos en modo examen y modo de estudio sin límite de tiempo
- Exactamente 17 ítems interactivos o de formato especial por intento (~33%)
- Mezcla exacta por intento: 27 de opción única, 7 de selección múltiple, 9 de código con desplegables, 5 interactivos (ordenar, emparejar, matriz) y 3 de secuencia de decisiones
- Banco de 42 preguntas de código en Python, JSON, HTTP/REST y Azure CLI
- Distractores cercanos tomados del mismo servicio, SDK, rol, API o familia arquitectónica
- Marcar para revisión, notas privadas, pantallas de revisión, descansos cronometrados y bloqueos de sección
- Guardado automático de progreso en el navegador (`localStorage`)
- Explicaciones de respuesta y enlaces directos a Microsoft Learn
- Puntuación por dominio y puntuación escalada de práctica
- Sin cuentas, bases de datos, suscripción de Azure, claves de API ni telemetría
- Despliegue opcional en GitHub Pages

## Composición del examen

Cada intento contiene 51 preguntas distribuidas de la siguiente forma:

| Aptitudes medidas | Peso oficial | Preguntas por intento |
| --- | ---: | ---: |
| Planear y administrar una solución de Azure AI | 25–30% | 14 |
| Implementar soluciones de IA generativa y agénticas | 30–35% | 17 |
| Implementar soluciones de Computer Vision | 10–15% | 6 |
| Implementar soluciones de análisis de texto | 10–15% | 7 |
| Implementar soluciones de extracción de información | 10–15% | 7 |

El orden de entrega es: 41 preguntas independientes revisables, 1 caso práctico revisable de 7 preguntas (12–16 párrafos y 600–900 palabras en varias pestañas) y una secuencia final de 3 preguntas Sí/No donde cada respuesta se bloquea de forma permanente al avanzar.

## Terminología del examen (Español / Inglés)

Siguiendo el formato real de los exámenes de Microsoft en español, se tradujeron los enunciados, contextos, opciones y explicaciones manteniendo en inglés los nombres oficiales de productos, servicios, API, SDK y conceptos que Microsoft no traduce en el examen (por ejemplo: `Microsoft Foundry`, `Foundry Agent Service`, `Azure AI Search`, `Content Understanding`, `Document Intelligence`, `Prompt Shields`, `Responses API`, `OpenAPI`, `SSML`, `OCR`, `RBAC`, `PII`, `Speech SDK`, además de todo el código Python, JSON, HTTP y Azure CLI).

## Inicio rápido

### Requisitos previos

- [Node.js](https://nodejs.org/) **22.13.0 o superior**
- `npm` (incluido con Node.js)
- Un navegador web moderno

### Instalación y ejecución

Clona este repositorio y ejecuta desde la carpeta del proyecto:

```bash
npm ci
npm run dev
```

> [!TIP]
> Si en Linux/macOS falla la compilación nativa opcional de `sharp` durante `npm install` o `npm ci`, instala omitiendo scripts opcionales:
> ```bash
> npm install --ignore-scripts
> ```

Luego abre en tu navegador la URL local que aparece en la terminal (por defecto):

```text
http://localhost:3000/
```

Mantén la terminal abierta mientras usas el simulador y presiona `Ctrl+C` para detener el servidor.

### Lanzador en Windows

Después de instalar las dependencias una vez, en Windows puedes hacer doble clic en **Start Exam.cmd** para iniciar el simulador y abrir el navegador automáticamente.

## Modo producción y pruebas

```bash
npm run build
npm run start
```

Para compilar y previsualizar la versión estática de GitHub Pages:

```bash
npm run build:pages
npm run preview:pages
```

Para ejecutar la compilación completa y todas las pruebas automatizadas (validación de esquema, equilibrio de longitud de distractores, sintaxis JSON/Python en preguntas de código, casos prácticos y HTML renderizado):

```bash
npm test
```

## Comandos disponibles

| Comando | Propósito |
| --- | --- |
| `npm run dev` | Inicia el servidor de desarrollo local |
| `npm run dev:pages` | Inicia el servidor de desarrollo del sitio estático |
| `npm run build` | Genera la compilación de producción |
| `npm run build:pages` | Genera la compilación estática para GitHub Pages en `out/` |
| `npm run start` | Sirve la compilación de producción localmente |
| `npm run preview:pages` | Previsualiza localmente la compilación estática |
| `npm test` | Compila ambos objetivos y ejecuta todas las pruebas |

## Despliegue en GitHub Pages

El repositorio incluye un flujo de GitHub Actions (`.github/workflows/deploy-pages.yml`) que ejecuta las pruebas, genera la compilación estática y publica el sitio:

1. Sube el proyecto a tu repositorio de GitHub con la rama principal `main`.
2. En GitHub, abre **Settings → Pages**.
3. En **Build and deployment**, selecciona **GitHub Actions** como origen (**Source**).
4. En la pestaña **Actions**, ejecuta **Deploy to GitHub Pages** (o haz push a `main`).

## Estructura del proyecto

| Ruta | Descripción |
| --- | --- |
| `app/ExamSimulator.tsx` | Pantallas del examen, navegación, puntuación, revisión y persistencia |
| `app/questions.ts` | Tipos base, banco principal, casos prácticos y exportaciones |
| `app/questionBank/` | Expansiones modulares por dominio, casos prácticos, secuencias de decisiones, metadatos y fuentes |
| `app/questionEnhancements.ts` | Reescritura de distractores para el banco de preguntas |
| `app/questionSelection.ts` | Selección por intento equilibrada por dominio, formato, lenguaje de código e historial |
| `app/questionHistory.ts` | Historial local de exposición en el navegador |
| `app/optionShuffle.ts` | Aleatorización determinista de opciones por intento |
| `static-site/` | Punto de entrada para la compilación estática |
| `tests/` | Pruebas de banco de preguntas, selección, aleatorización, renderizado y compilación |

## Referencias oficiales

El banco está alineado con las aptitudes medidas por Microsoft a **abril de 2026**:

- [Guía de estudio oficial de AI-103](https://learn.microsoft.com/en-us/credentials/certifications/resources/study-guides/ai-103)
- [Curso oficial AI-103T00](https://learn.microsoft.com/en-us/training/courses/ai-103t00)
- [Certificación Azure AI Apps and Agents Developer Associate](https://learn.microsoft.com/en-us/credentials/certifications/azure-ai-apps-and-agents-developer-associate/)
- [Documentación de Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/)
- [Documentación de Azure AI Search](https://learn.microsoft.com/en-us/azure/search/)
- [Documentación de Azure AI services](https://learn.microsoft.com/en-us/azure/ai-services/)

## Créditos y descargo de responsabilidad

- **Repositorio original**: [sefstratiou-ai/ai-103-practice-exam](https://github.com/sefstratiou-ai/ai-103-practice-exam) — crédito completo al creador original por el simulador, su calibración y las preguntas base.
- Microsoft, Azure, Microsoft Foundry y Microsoft Learn son marcas registradas de Microsoft Corporation. Su uso aquí es exclusivamente descriptivo y no implica patrocinio ni respaldo.
- Aprobar este simulador de práctica no garantiza aprobar el examen de certificación oficial.

## Licencia

Este proyecto se distribuye bajo la [Licencia MIT](LICENSE), conservando la licencia del repositorio original.
