import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { Type } from '@google/genai';
import { extractText } from 'unpdf';
import { createServer as createViteServer } from 'vite';
import {
  GEMINI_MODEL,
  formatGeminiError,
  getGeminiClient,
  withRetry,
} from './server/geminiClient.ts';
import {
  STUDY_BUDDY_SYSTEM_INSTRUCTIONS,
  buildAssessmentContext,
  buildChatHistoryContext,
  buildMaterialsContext,
  buildPlanContext,
  buildProgressContext,
  buildSetupContext,
} from './server/studyPrompts.ts';
import type {
  ActivityType,
  ChatMessage,
  MaterialItem,
  ProgressReport,
  StudyPlan,
  StudyPlanDay,
  StudySetup,
  TopicAssessment,
  TopicStatus,
} from './src/types/study.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB per file
  },
});

const ALLOWED_TEXT_EXTENSIONS = new Set(['.txt', '.md', '.markdown', '.csv', '.json', '.tex']);

function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || 'untitled').replace(/[^\w.\- ()]/g, '_');
  return base.slice(0, 140) || 'untitled';
}

function parseJsonSafely<T>(rawText: string | undefined): T {
  if (!rawText || !rawText.trim()) {
    throw new Error('Model returned an empty response.');
  }
  const cleaned = rawText.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned) as T;
}

const STUDY_PLAN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description: 'Concise overview of the study plan aligned with the student goal and timeframe.',
    },
    allocationExplanation: {
      type: Type.STRING,
      description:
        'Clear explanation of how demonstrated assessment performance (vs. stated preferences) influenced study time allocation.',
    },
    limitations: {
      type: Type.STRING,
      description:
        'Realistic limitations given available days/hours or limited assessment evidence. Empty string if none.',
    },
    revisionChangesSummary: {
      type: Type.STRING,
      description:
        'For plan revisions, clear explanation of what changed in the plan and which student-reported info motivated those changes. Empty string for initial plans.',
    },
    topicBreakdown: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING },
          status: {
            type: Type.STRING,
            description:
              'Must be one of: stronger, weaker, reported-improvement, unassessed',
          },
          evidenceSummary: {
            type: Type.STRING,
            description:
              'Distinguish actual conversation assessment evidence vs. student-reported progress vs. no evidence yet.',
          },
          allocatedMinutesTotal: { type: Type.INTEGER },
          rationale: { type: Type.STRING },
        },
        required: ['topic', 'status', 'evidenceSummary', 'allocatedMinutesTotal', 'rationale'],
      },
    },
    schedule: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          dayNumber: { type: Type.INTEGER },
          dayLabel: { type: Type.STRING },
          sessions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                topic: { type: Type.STRING },
                topicStatus: {
                  type: Type.STRING,
                  description: 'One of: stronger, weaker, reported-improvement, unassessed',
                },
                focus: { type: Type.STRING },
                durationMinutes: { type: Type.INTEGER },
                activityType: {
                  type: Type.STRING,
                  description:
                    'One of: diagnostic, targeted-practice, light-review, concept-building, application',
                },
                activities: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                practiceExercises: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: [
                'id',
                'topic',
                'topicStatus',
                'focus',
                'durationMinutes',
                'activityType',
                'activities',
                'practiceExercises',
              ],
            },
          },
        },
        required: ['dayNumber', 'dayLabel', 'sessions'],
      },
    },
  },
  required: ['summary', 'allocationExplanation', 'limitations', 'topicBreakdown', 'schedule'],
};

function normalizePlanSchedule(
  rawSchedule: Array<{
    dayNumber: number;
    dayLabel: string;
    sessions: Array<{
      id: string;
      topic: string;
      topicStatus: string;
      focus: string;
      durationMinutes: number;
      activityType: string;
      activities: string[];
      practiceExercises: string[];
    }>;
  }>,
  maxDailyMinutes: number
): StudyPlanDay[] {
  return rawSchedule.map((day, idx) => {
    const validStatus = (s: string): TopicStatus =>
      s === 'stronger' || s === 'weaker' || s === 'reported-improvement' || s === 'unassessed'
        ? s
        : 'unassessed';

    const validActivity = (a: string): ActivityType =>
      a === 'diagnostic' ||
      a === 'targeted-practice' ||
      a === 'light-review' ||
      a === 'concept-building' ||
      a === 'application'
        ? a
        : 'concept-building';

    let runningTotal = 0;
    const sessions = (day.sessions || []).map((session, sIdx) => {
      const requested = Math.max(10, Math.round(Number(session.durationMinutes) || 30));
      const remainingBudget = Math.max(10, maxDailyMinutes - runningTotal);
      const clampedDuration = runningTotal + requested > maxDailyMinutes ? remainingBudget : requested;
      runningTotal += clampedDuration;

      return {
        id: session.id || `day-${idx + 1}-session-${sIdx + 1}-${crypto.randomUUID().slice(0, 6)}`,
        topic: session.topic || 'General Review',
        topicStatus: validStatus(session.topicStatus),
        focus: session.focus || 'Focused study',
        durationMinutes: clampedDuration,
        activityType: validActivity(session.activityType),
        activities: Array.isArray(session.activities) ? session.activities : [],
        practiceExercises: Array.isArray(session.practiceExercises) ? session.practiceExercises : [],
        completed: false,
      };
    });

    const totalMinutes = sessions.reduce((sum, s) => sum + s.durationMinutes, 0);

    return {
      dayNumber: Number(day.dayNumber) || idx + 1,
      dayLabel: day.dayLabel || `Day ${idx + 1}`,
      totalMinutes,
      sessions,
    };
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Upload and process lecture notes / PDF materials
  app.post('/api/materials/upload', (req, res) => {
    upload.single('file')(req, res, async (uploadErr) => {
      if (uploadErr) {
        const message =
          uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE'
            ? 'File exceeds the 15 MB upload limit. Please upload a smaller file or split your notes.'
            : uploadErr.message || 'File upload failed.';
        res.status(400).json({ error: message });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file was uploaded.' });
        return;
      }

      const filename = sanitizeFilename(file.originalname);
      const ext = path.extname(filename).toLowerCase();
      const isPdf = ext === '.pdf' || file.mimetype === 'application/pdf';
      const isText = ALLOWED_TEXT_EXTENSIONS.has(ext) || file.mimetype.startsWith('text/');

      if (!isPdf && !isText) {
        res.status(400).json({
          error: `Unsupported file type (${ext || file.mimetype}). Please upload PDF, TXT, MD, CSV, or JSON files.`,
        });
        return;
      }

      const id = crypto.randomUUID();
      const uploadedAt = new Date().toISOString();

      if (isText) {
        const text = file.buffer.toString('utf8').replace(/\u0000/g, '').trim();
        if (!text) {
          const item: MaterialItem = {
            id,
            filename,
            fileType: 'text',
            sizeBytes: file.size,
            status: 'error',
            errorMessage: 'This file is empty and contains no readable text.',
            charCount: 0,
            extractedText: '',
            uploadedAt,
          };
          res.json({ material: item });
          return;
        }

        const item: MaterialItem = {
          id,
          filename,
          fileType: 'text',
          sizeBytes: file.size,
          status: 'processed',
          charCount: text.length,
          extractedText: text,
          uploadedAt,
        };
        res.json({ material: item });
        return;
      }

      // PDF processing via unpdf
      try {
        const extracted = await extractText(new Uint8Array(file.buffer), { mergePages: true });
        let text = (extracted.text || '').replace(/\u0000/g, '').trim();
        const pageCount = extracted.totalPages || undefined;

        // If unpdf extracted minimal text (e.g., scanned PDF) and size <= 4MB, try Gemini PDF text extraction
        if (text.length < 30 && file.size <= 4 * 1024 * 1024 && process.env.GEMINI_API_KEY?.trim()) {
          try {
            const ai = getGeminiClient();
            const pdfResponse = await withRetry(() =>
              ai.models.generateContent({
                model: GEMINI_MODEL,
                contents: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: 'application/pdf',
                        data: file.buffer.toString('base64'),
                      },
                    },
                    {
                      text: 'Extract all readable text and formulas from this PDF document verbatim. Do not invent or summarize anything that is not in the document. If there is no readable text, reply strictly with: NO_READABLE_TEXT',
                    },
                  ],
                },
              })
            );
            const fallbackText = (pdfResponse.text || '').trim();
            if (fallbackText && fallbackText !== 'NO_READABLE_TEXT' && fallbackText.length >= 30) {
              text = fallbackText;
            }
          } catch {
            // Keep original unpdf result if Gemini fallback fails
          }
        }

        if (text.length < 20) {
          const item: MaterialItem = {
            id,
            filename,
            fileType: 'pdf',
            sizeBytes: file.size,
            status: 'error',
            errorMessage:
              'No selectable text could be extracted from this PDF (it may be a scanned image or password-protected). Please upload a text-based PDF or paste your lecture notes directly.',
            pageCount,
            charCount: 0,
            extractedText: '',
            uploadedAt,
          };
          res.json({ material: item });
          return;
        }

        const item: MaterialItem = {
          id,
          filename,
          fileType: 'pdf',
          sizeBytes: file.size,
          status: 'processed',
          pageCount,
          charCount: text.length,
          extractedText: text,
          uploadedAt,
        };
        res.json({ material: item });
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'PDF parsing error';
        const item: MaterialItem = {
          id,
          filename,
          fileType: 'pdf',
          sizeBytes: file.size,
          status: 'error',
          errorMessage: `Failed to process PDF: ${reason}`,
          charCount: 0,
          extractedText: '',
          uploadedAt,
        };
        res.json({ material: item });
      }
    });
  });

  // Socratic Knowledge Assessment chat endpoint
  app.post('/api/chat', async (req, res) => {
    try {
      const {
        setup,
        materials = [],
        messages = [],
        userMessage = '',
        action = 'message',
        topicAssessments = [],
        currentPlan = null,
      } = req.body as {
        setup: StudySetup;
        materials: MaterialItem[];
        messages: ChatMessage[];
        userMessage: string;
        action?: 'start' | 'message' | 'hint' | 'verify-topic';
        topicAssessments: TopicAssessment[];
        currentPlan: StudyPlan | null;
      };

      if (!setup || typeof setup !== 'object') {
        res.status(400).json({ error: 'Study setup data is required.' });
        return;
      }

      if (action === 'message' && (!userMessage || !userMessage.trim())) {
        res.status(400).json({ error: 'Please enter a message or answer before sending.' });
        return;
      }

      const ai = getGeminiClient();

      const actionDirective =
        action === 'start'
          ? 'The student just clicked "Start Knowledge Assessment". Review their Study Setup and Course Materials. If required setup fields or course materials are missing/insufficient, politely ask for what is missing before starting detailed assessment. Otherwise, warmly welcome them briefly and ask your FIRST focused Socratic assessment question (e.g., foundational or multiple-choice/written-response) based directly on their uploaded materials.'
          : action === 'hint'
          ? `The student is asking for a hint on the current question: "${userMessage || 'Give me a small hint without giving away the answer.'}". Provide ONE small, helpful hint and encourage them to try answering without revealing the full answer.`
          : action === 'verify-topic'
          ? `The student wants to verify a reported improvement or newly flagged topic via diagnostic questioning: "${userMessage}". Ask a focused diagnostic question directly from their course materials to check actual understanding.`
          : `Latest student message: "${userMessage}"`;

      const prompt = `
=== CURRENT STUDY SETUP ===
${buildSetupContext(setup)}

=== PROCESSED COURSE MATERIALS ===
${buildMaterialsContext(materials)}

=== CURRENT TOPIC ASSESSMENT TRACKER ===
${buildAssessmentContext(topicAssessments)}

=== CURRENT STUDY PLAN (IF ANY) ===
${currentPlan ? 'A study plan exists. Summary: ' + currentPlan.summary : 'No study plan created yet.'}

=== CONVERSATION HISTORY SO FAR ===
${buildChatHistoryContext(messages)}

=== CURRENT TURN INSTRUCTION ===
${actionDirective}

Remember:
- Follow the Complete Study Buddy System Instructions strictly, especially the First Incorrect Answer Feedback Sequence (1. Acknowledge without confirming, 2. One small hint, 3. Exactly one focused follow-up question, 4. Stop and wait—do NOT reveal the answer or move to a new question on a first incorrect attempt).
- Use a varied mix of multiple-choice, written-response, and application-based questions grounded ONLY in the student's provided course materials.
- If questionType is "multiple-choice", populate "choices" with 3 to 5 clear answer options (without spoiling which is correct). For all other questionType values, set "choices" to [].
- Update "topicAssessments" strictly based on demonstrated evidence in the conversation so far (never fabricate results; keep unassessed topics as "unassessed" and unverified reported improvements as "reported-improvement").
`;

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction: STUDY_BUDDY_SYSTEM_INSTRUCTIONS,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: {
                  type: Type.STRING,
                  description: 'Study Buddy conversational Socratic response to the student.',
                },
                questionType: {
                  type: Type.STRING,
                  description:
                    'One of: multiple-choice, written-response, application-based, follow-up, clarification, explanation, diagnostic, general',
                },
                choices: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description:
                    'Answer choices ONLY when questionType is multiple-choice; otherwise empty array [].',
                },
                topic: {
                  type: Type.STRING,
                  description: 'The specific course topic currently being discussed or assessed.',
                },
                topicAssessments: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      topic: { type: Type.STRING },
                      status: {
                        type: Type.STRING,
                        description:
                          'Must be one of: stronger, weaker, reported-improvement, unassessed',
                      },
                      evidence: {
                        type: Type.STRING,
                        description:
                          'Factual evidence observed from student answers in this conversation.',
                      },
                      questionFormatsObserved: {
                        type: Type.STRING,
                      },
                    },
                    required: ['topic', 'status', 'evidence'],
                  },
                },
              },
              required: ['reply', 'questionType', 'choices', 'topic', 'topicAssessments'],
            },
          },
        })
      );

      const parsed = parseJsonSafely<{
        reply: string;
        questionType: ChatMessage['questionType'];
        choices: string[];
        topic: string;
        topicAssessments: TopicAssessment[];
      }>(response.text);

      if (!parsed || typeof parsed.reply !== 'string' || !parsed.reply.trim()) {
        throw new Error('Model returned an empty chat reply.');
      }

      res.json({
        reply: parsed.reply,
        questionType: parsed.questionType || 'general',
        choices: Array.isArray(parsed.choices) ? parsed.choices : [],
        topic: parsed.topic || '',
        topicAssessments: Array.isArray(parsed.topicAssessments) ? parsed.topicAssessments : topicAssessments,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Generate Personalized Study Plan
  app.post('/api/plan/generate', async (req, res) => {
    try {
      const { setup, materials = [], messages = [], topicAssessments = [] } = req.body as {
        setup: StudySetup;
        materials: MaterialItem[];
        messages: ChatMessage[];
        topicAssessments: TopicAssessment[];
      };

      const processedMaterials = materials.filter(
        (m) => m.status === 'processed' && m.extractedText.trim().length > 0
      );

      if (!setup?.subject?.trim() || !setup?.studyGoal?.trim()) {
        res.status(400).json({
          error: 'Please enter both your Subject/Topic and Study Goal in Study Setup before generating a plan.',
        });
        return;
      }
      if (!(setup.daysAvailable > 0) || !(setup.hoursPerDay > 0)) {
        res.status(400).json({
          error: 'Please provide valid available days and daily study hours in Study Setup.',
        });
        return;
      }
      if (processedMaterials.length === 0) {
        res.status(400).json({
          error: 'Please upload or paste at least one successfully processed course material first.',
        });
        return;
      }

      const maxDailyMinutes = Math.round(setup.hoursPerDay * 60);
      const totalMinutes = Math.round(setup.daysAvailable * maxDailyMinutes);
      const ai = getGeminiClient();

      const prompt = `
Create a personalized, realistic day-by-day study plan for the student based strictly on the information below.

=== STUDY SETUP ===
${buildSetupContext(setup)}

=== PROCESSED COURSE MATERIALS ===
${buildMaterialsContext(processedMaterials)}

=== KNOWLEDGE ASSESSMENT CONVERSATION ===
${buildChatHistoryContext(messages)}

=== RECORDED TOPIC ASSESSMENTS ===
${buildAssessmentContext(topicAssessments)}

=== MANDATORY PLANNING CONSTRAINTS ===
1. Generate exactly ${setup.daysAvailable} day(s) in "schedule" (unless timeframe is very large, in which case group sensibly or cover up to ${Math.min(setup.daysAvailable, 30)} days while accounting for total time).
2. Each day's sessions MUST sum to at most ${maxDailyMinutes} minutes (${setup.hoursPerDay} hours/day). Total available time is ${totalMinutes} minutes.
3. Base strengths and weaknesses ONLY on actual student responses in the conversation above:
   - Topics where the student consistently struggled -> status: "weaker", receive noticeably MORE study time and targeted practice.
   - Topics where the student demonstrated strong understanding -> status: "stronger", receive noticeably LESS review time (brief reinforcement only).
   - Topics from the materials NOT yet assessed in the conversation -> status: "unassessed", include a short diagnostic activity ("activityType": "diagnostic") and acknowledge uncertainty. NEVER claim unassessed topics are mastered.
   - If no assessment questions have been answered yet, mark all topics as "unassessed" and start Day 1 with diagnostic activities.
4. Make the difference in study time between stronger and weaker topics clearly visible.
5. Distinguish in "allocationExplanation" between conclusions supported by the student's answers and recommendations based only on stated preferences.
6. Set "revisionChangesSummary" to "".
`;

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction: STUDY_BUDDY_SYSTEM_INSTRUCTIONS,
            responseMimeType: 'application/json',
            responseSchema: STUDY_PLAN_SCHEMA,
          },
        })
      );

      const parsed = parseJsonSafely<{
        summary: string;
        allocationExplanation: string;
        limitations: string;
        revisionChangesSummary?: string;
        topicBreakdown: StudyPlan['topicBreakdown'];
        schedule: Array<{
          dayNumber: number;
          dayLabel: string;
          sessions: Array<{
            id: string;
            topic: string;
            topicStatus: string;
            focus: string;
            durationMinutes: number;
            activityType: string;
            activities: string[];
            practiceExercises: string[];
          }>;
        }>;
      }>(response.text);

      const normalizedSchedule = normalizePlanSchedule(parsed.schedule || [], maxDailyMinutes);
      if (
        !parsed ||
        typeof parsed.summary !== 'string' ||
        !parsed.summary.trim() ||
        typeof parsed.allocationExplanation !== 'string' ||
        !parsed.allocationExplanation.trim() ||
        normalizedSchedule.length === 0 ||
        normalizedSchedule.every((day) => day.sessions.length === 0)
      ) {
        throw new Error('Model returned an incomplete study plan.');
      }

      const plan: StudyPlan = {
        generatedAt: new Date().toISOString(),
        isRevision: false,
        summary: parsed.summary,
        allocationExplanation: parsed.allocationExplanation,
        limitations: parsed.limitations || '',
        topicBreakdown: Array.isArray(parsed.topicBreakdown) ? parsed.topicBreakdown : [],
        schedule: normalizedSchedule,
      };

      res.json({ plan });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Revise Existing Study Plan based on Progress Report
  app.post('/api/plan/revise', async (req, res) => {
    try {
      const {
        setup,
        materials = [],
        messages = [],
        topicAssessments = [],
        currentPlan,
        progressReports = [],
        progressInput,
      } = req.body as {
        setup: StudySetup;
        materials: MaterialItem[];
        messages: ChatMessage[];
        topicAssessments: TopicAssessment[];
        currentPlan: StudyPlan;
        progressReports: ProgressReport[];
        progressInput: {
          completedDaysCount: number;
          completedSessionNotes: string;
          reportedImprovements: string;
          newDifficulties: string;
          remainingDays: number;
          updatedHoursPerDay: number;
        };
      };

      if (!currentPlan) {
        res.status(400).json({ error: 'Generate an initial study plan before revising it.' });
        return;
      }

      if (!progressInput || !(progressInput.remainingDays > 0) || !(progressInput.updatedHoursPerDay > 0)) {
        res.status(400).json({
          error: 'Please enter valid remaining study days and daily study hours.',
        });
        return;
      }

      const maxDailyMinutes = Math.round(progressInput.updatedHoursPerDay * 60);
      const ai = getGeminiClient();

      const prompt = `
Revise the existing study plan based on the student's reported progress and remaining timeframe.

=== ORIGINAL STUDY SETUP ===
${buildSetupContext(setup)}

=== PROCESSED COURSE MATERIALS ===
${buildMaterialsContext(materials)}

=== KNOWLEDGE ASSESSMENT CONVERSATION ===
${buildChatHistoryContext(messages)}

=== RECORDED TOPIC ASSESSMENTS ===
${buildAssessmentContext(topicAssessments)}

=== EXISTING STUDY PLAN ===
${buildPlanContext(currentPlan)}

=== PRIOR PROGRESS REPORTS ===
${buildProgressContext(progressReports)}

=== NEW STUDENT PROGRESS REPORT ===
- Completed Study Days Count: ${progressInput.completedDaysCount}
- Completed Sessions / Notes: ${progressInput.completedSessionNotes || 'None noted'}
- Student-Reported Improvements: ${progressInput.reportedImprovements || 'None reported'}
- Newly Reported Difficulties: ${progressInput.newDifficulties || 'None reported'}
- Updated Remaining Days: ${progressInput.remainingDays}
- Updated Hours Per Day: ${progressInput.updatedHoursPerDay} (${maxDailyMinutes} minutes/day max)

=== MANDATORY REPORTED PROGRESS VERIFICATION RULES ===
1. Distinguish strictly between student-reported progress and understanding demonstrated through answered questions in the Knowledge Assessment conversation above.
2. If the student reports improvement on a topic WITHOUT new supporting assessment answers in the conversation, label that topic's status as "reported-improvement" (Reported Improvement / Not Yet Verified). NEVER label it "stronger" or claim it is "Mastered".
3. Include a short diagnostic activity ("activityType": "diagnostic") in the revised schedule for every topic marked "reported-improvement" to verify whether the reported improvement reflects actual understanding.
4. For newly reported difficulties, prioritize those topics in the schedule and explicitly state in "evidenceSummary" and "rationale" that the difficulty is based on the student's report unless also confirmed by assessment answers.
5. Preserve the student's original study goals and course materials.
6. Build the revised schedule strictly for the ${progressInput.remainingDays} remaining day(s) (starting at Day ${progressInput.completedDaysCount + 1} or clearly labeled remaining days), do NOT repeat completed study days, and do NOT exceed ${maxDailyMinutes} minutes per day.
7. In "revisionChangesSummary", clearly explain what changed in the study plan and which student-reported information motivated those changes.
`;

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction: STUDY_BUDDY_SYSTEM_INSTRUCTIONS,
            responseMimeType: 'application/json',
            responseSchema: STUDY_PLAN_SCHEMA,
          },
        })
      );

      const parsed = parseJsonSafely<{
        summary: string;
        allocationExplanation: string;
        limitations: string;
        revisionChangesSummary?: string;
        topicBreakdown: StudyPlan['topicBreakdown'];
        schedule: Array<{
          dayNumber: number;
          dayLabel: string;
          sessions: Array<{
            id: string;
            topic: string;
            topicStatus: string;
            focus: string;
            durationMinutes: number;
            activityType: string;
            activities: string[];
            practiceExercises: string[];
          }>;
        }>;
      }>(response.text);

      const normalizedSchedule = normalizePlanSchedule(parsed.schedule || [], maxDailyMinutes);
      if (
        !parsed ||
        typeof parsed.summary !== 'string' ||
        !parsed.summary.trim() ||
        typeof parsed.allocationExplanation !== 'string' ||
        !parsed.allocationExplanation.trim() ||
        typeof parsed.revisionChangesSummary !== 'string' ||
        !parsed.revisionChangesSummary.trim() ||
        normalizedSchedule.length === 0 ||
        normalizedSchedule.every((day) => day.sessions.length === 0)
      ) {
        throw new Error('Model returned an incomplete revised study plan.');
      }

      const revisedPlan: StudyPlan = {
        generatedAt: new Date().toISOString(),
        isRevision: true,
        summary: parsed.summary,
        allocationExplanation: parsed.allocationExplanation,
        limitations: parsed.limitations || '',
        revisionChangesSummary: parsed.revisionChangesSummary,
        topicBreakdown: Array.isArray(parsed.topicBreakdown) ? parsed.topicBreakdown : [],
        schedule: normalizedSchedule,
      };

      res.json({ plan: revisedPlan });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Vite dev middleware or production static serving
  if (!IS_PRODUCTION) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Study Buddy server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Study Buddy server:', err);
  process.exit(1);
});
