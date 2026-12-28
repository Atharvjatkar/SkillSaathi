# SkillSaathi — Current Features, AI Architecture & Future Scope

SkillSaathi is an AI-powered personal learning platform built to help learners master new skills through structured roadmaps, interactive lessons, hands-on exercises, adaptive quizzes, and multilingual voice tutoring.

---

## 1. Current Features

### Personalised Learning Roadmaps
- Generates custom multi-module learning paths tailored to a learner's chosen skill, experience level (`Beginner`, `Intermediate`, `Advanced`), learning goal, daily study time (`10–180` minutes/day), and preferred language.
- Organizes each course into modules with concrete milestones and bite-sized lessons with estimated durations.

### Structured Interactive Lessons
- Dynamically generates and caches lesson content per lesson and language, including:
  - **3 Learning Objectives**
  - **Concept Explanation** calibrated to the learner's skill level
  - **Practical Examples** with code or worked steps where applicable
  - **3 Key Takeaways**
  - **Hands-On Exercise** with optional hint and AI-evaluated feedback on the learner's submission
  - **Quick Knowledge Check** multiple-choice questions with instant explanations

### Conversational AI Tutor
- Context-aware tutor grounded in the learner's active course, level, goal, current lesson, and recent conversation history (`last 12 messages`).
- Supports multi-turn follow-up questions, exercise guidance, and language-matched explanations.

### Adaptive Quiz Engine & Progress Tracking
- Generates multiple-choice checkpoint quizzes (`3–6` questions) scoped to completed or selected lessons, with explanations for right and wrong options.
- Grades submissions, stores attempt history, and calculates overall completion percentage, quiz accuracy, daily study minutes, consecutive-day learning streaks, and milestone achievements (`Pathfinder`, `First Milestone`, `Sharp Recall`, `Daily Momentum`, `Skill Finisher`).

### Multilingual & Voice Learning
- Supports **11 languages** across text generation, speech recognition, and speech synthesis:
  - English (`en-IN`), Hindi (`hi-IN`), Marathi (`mr-IN`), Tamil (`ta-IN`), Telugu (`te-IN`), Bengali (`bn-IN`), Kannada (`kn-IN`), Gujarati (`gu-IN`), Punjabi (`pa-IN`), Malayalam (`ml-IN`), and Odia (`od-IN`).
- Allows learners to ask questions by voice (recorded audio transcribed to text) and listen to lessons and tutor replies aloud at adjustable speeds (`0.5x–2.0x`).

### Persistence, Privacy & Security
- **Isolated Anonymous Sessions:** HMAC-SHA256–signed `HttpOnly`, `SameSite=Lax` session cookies (`skillsaathi_sid`) isolate every visitor's courses, lessons, exercise submissions, quiz attempts, tutor chats, and daily activity logs in SQLite (`node:sqlite`).
- **API Protection:** Origin-checked CORS, per-IP and per-session sliding-window rate limiting across all AI endpoints, strict input and audio upload validation (`5 MB` upload cap, `100 KB` JSON cap), sanitized server errors, and backend-only `SARVAM_API_KEY` handling.
- **Demo Mode Fallback:** When `SARVAM_API_KEY` is unavailable, sample roadmaps, lessons, quizzes, and tutor responses are served with explicit `isDemo: true` flags, while live voice APIs return `503` without fabricating results.

---

## 2. AI Models & Agents Used

All AI integrations run server-side in `server/services/sarvam.js` and `server/routes/api.js` against `https://api.sarvam.ai`:

| Role / Agent | Sarvam Product & Model | Endpoint | Purpose |
| :--- | :--- | :--- | :--- |
| **Curriculum & Assessment Agent** | **Sarvam 105B** (`sarvam-105b`) | `POST /v1/chat/completions` | Generates structured JSON learning roadmaps, interactive lessons, and adaptive MCQ quizzes (`reasoning_effort: null` for fast structured output). |
| **Conversational Tutor & Grader Agent** | **Sarvam 105B Conversations** (`sarvam-105b-conversations`) | `POST /v1/chat/completions` | Powers multi-turn conversational tutoring and evaluates hands-on exercise submissions with constructive feedback. |
| **Speech-to-Text Agent** | **Saaras v4** (`saaras:v4`) | `POST /speech-to-text` | Transcribes spoken learner questions (`multipart/form-data`, `transcribe` mode) across supported Indian languages and English, with language auto-detection fallback (`unknown`). |
| **Text-to-Speech Agent** | **Bulbul v4 Flash** (`bulbul:v4-flash`) | `POST /text-to-speech` | Converts lesson explanations, takeaways, and tutor replies into base64 WAV audio (`22,050 Hz`) using curated language-specific speaker personas (`ritu_en_edtech`, `ishita_hi_edtech`, `ishita_mr_conversational`, `gokul_ta_narration`, `kavitha_te_conversation`, `roopa_bn_conversational`, `chaitra_kn_conversation`, `pooja_gu_conversational`, `anand_pa_conversation`, `shubh_enhi_companion`). |

---

## 3. Future Scope

- **Streaming AI & Real-Time Voice:** Stream `sarvam-105b-conversations` tokens over SSE alongside WebSocket streaming for Saaras STT and Bulbul TTS to enable low-latency, interruption-capable live voice tutoring.
- **Sandboxed Code & Query Execution:** Execute learner-written Python and SQL exercises in isolated WebAssembly/container sandboxes (e.g., Pyodide / in-browser SQLite) to combine automated test-case verification with AI tutoring hints.
- **Document & Note Ingestion:** Integrate Sarvam Document AI and Mayura translation so learners can upload PDFs, lecture slides, or syllabus notes and convert them into personalised multilingual quests.
- **Spaced-Repetition & Adaptive Mastery:** Add an SM-2 / FSRS review scheduler that resurfaces weak concepts in daily micro-quizzes based on past quiz errors and exercise feedback.
- **Cross-Device Sync & Accounts:** Add optional OAuth/magic-link sign-in backed by a managed database (PostgreSQL) so learners can sync progress across devices while preserving anonymous guest sessions.
- **Multi-Chunk Long-Form Audio:** Automatically segment lessons exceeding Bulbul's `2,500`-character REST limit into sequential audio chunks for uninterrupted full-lesson narration.
- **Cohort & Educator Mode:** Allow mentors or instructors to publish curated skill templates, track anonymized cohort completion rates, and export learner progress reports.
