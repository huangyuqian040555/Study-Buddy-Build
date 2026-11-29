import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { KnowledgeAssessmentSection } from './components/KnowledgeAssessmentSection';
import { ProgressRevisionSection } from './components/ProgressRevisionSection';
import { StudyPlanSection } from './components/StudyPlanSection';
import { StudySetupSection } from './components/StudySetupSection';
import type {
  ActiveTab,
  ChatMessage,
  MaterialItem,
  ProgressReport,
  StudyPlan,
  StudySessionState,
  StudySetup,
  TopicAssessment,
} from './types/study';

const STORAGE_KEY = 'study_buddy_active_session_v1';

const DEFAULT_SETUP: StudySetup = {
  subject: '',
  studyGoal: '',
  daysAvailable: 5,
  hoursPerDay: 2,
  preferences: '',
};

function createEmptySession(): StudySessionState {
  return {
    setup: { ...DEFAULT_SETUP },
    materials: [],
    messages: [],
    topicAssessments: [],
    studyPlan: null,
    progressReports: [],
  };
}

function loadSavedSession(): StudySessionState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptySession();
    const parsed = JSON.parse(raw) as Partial<StudySessionState>;
    return {
      setup: { ...DEFAULT_SETUP, ...(parsed.setup || {}) },
      materials: Array.isArray(parsed.materials) ? parsed.materials : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      topicAssessments: Array.isArray(parsed.topicAssessments) ? parsed.topicAssessments : [],
      studyPlan: parsed.studyPlan || null,
      progressReports: Array.isArray(parsed.progressReports) ? parsed.progressReports : [],
    };
  } catch {
    return createEmptySession();
  }
}

const NAV_TABS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'setup', label: 'Study Setup' },
  { id: 'assessment', label: 'Assessment' },
  { id: 'plan', label: 'Study Plan' },
  { id: 'progress', label: 'Progress & Revision' },
];

export default function App() {
  const [session, setSession] = useState<StudySessionState>(() => loadSavedSession());
  const [activeTab, setActiveTab] = useState<ActiveTab>('setup');
  const [showNewSessionModal, setShowNewSessionModal] = useState(false);

  const [isChatLoading, setIsChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [isPlanGenerating, setIsPlanGenerating] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const [isRevising, setIsRevising] = useState(false);
  const [revisionError, setRevisionError] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [session]);

  const hasActiveSessionData =
    session.setup.subject.trim().length > 0 ||
    session.setup.studyGoal.trim().length > 0 ||
    session.materials.length > 0 ||
    session.messages.length > 0 ||
    session.studyPlan !== null;

  function handleResetSession() {
    const fresh = createEmptySession();
    setSession(fresh);
    setChatError(null);
    setPlanError(null);
    setRevisionError(null);
    setShowNewSessionModal(false);
    setActiveTab('setup');
  }

  function handleRequestNewSession() {
    if (!hasActiveSessionData) {
      handleResetSession();
      return;
    }
    setShowNewSessionModal(true);
  }

  async function parseApiJson<T>(res: Response): Promise<{ ok: boolean; data: T | null; errorMessage: string }> {
    let parsed: (T & { error?: string }) | null = null;
    try {
      const rawText = await res.text();
      if (rawText) {
        parsed = JSON.parse(rawText) as T & { error?: string };
      }
    } catch {
      parsed = null;
    }

    if (!res.ok) {
      if (res.status === 503 || res.status === 502 || res.status === 504) {
        return {
          ok: false,
          data: null,
          errorMessage:
            parsed?.error ||
            'Study Buddy is temporarily unavailable because the AI service is busy. Please wait a moment and try again—your progress and materials are saved.',
        };
      }
      return {
        ok: false,
        data: null,
        errorMessage:
          parsed?.error ||
          'Study Buddy could not complete this request right now. Please try again—your existing session data has been preserved.',
      };
    }

    return { ok: true, data: parsed, errorMessage: '' };
  }

  function isValidStudyPlan(plan: unknown): plan is StudyPlan {
    if (!plan || typeof plan !== 'object') return false;
    const candidate = plan as Partial<StudyPlan>;
    return (
      typeof candidate.summary === 'string' &&
      candidate.summary.trim().length > 0 &&
      typeof candidate.allocationExplanation === 'string' &&
      candidate.allocationExplanation.trim().length > 0 &&
      Array.isArray(candidate.schedule) &&
      candidate.schedule.length > 0 &&
      candidate.schedule.some((day) => Array.isArray(day.sessions) && day.sessions.length > 0)
    );
  }

  async function handleSendChatMessage(
    text: string,
    action: 'start' | 'message' | 'hint' | 'verify-topic' = 'message'
  ): Promise<boolean> {
    setChatError(null);
    setIsChatLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          setup: session.setup,
          materials: session.materials,
          messages: session.messages,
          userMessage: text,
          action,
          topicAssessments: session.topicAssessments,
          currentPlan: session.studyPlan,
        }),
      });

      const { ok, data, errorMessage } = await parseApiJson<{
        reply?: string;
        questionType?: ChatMessage['questionType'];
        choices?: string[];
        topic?: string;
        topicAssessments?: TopicAssessment[];
      }>(res);

      if (!ok || !data || typeof data.reply !== 'string' || !data.reply.trim()) {
        setChatError(
          errorMessage ||
            'Study Buddy did not receive a valid response. Your assessment history is unchanged—please try again.'
        );
        return false;
      }

      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: data.reply,
        timestamp: new Date().toISOString(),
        questionType: data.questionType,
        choices: Array.isArray(data.choices) ? data.choices : [],
        topic: data.topic || undefined,
      };

      setSession((prev) => {
        const nextMessages = [...prev.messages];
        if (action !== 'start' && text.trim()) {
          nextMessages.push({
            id: crypto.randomUUID(),
            role: 'user',
            content: text.trim(),
            timestamp: new Date().toISOString(),
          });
        }
        nextMessages.push(assistantMsg);

        return {
          ...prev,
          messages: nextMessages,
          topicAssessments: Array.isArray(data.topicAssessments)
            ? (data.topicAssessments as TopicAssessment[])
            : prev.topicAssessments,
        };
      });
      return true;
    } catch {
      setChatError(
        'Unable to reach Study Buddy right now. Please try again in a moment—your assessment history has been preserved.'
      );
      return false;
    } finally {
      setIsChatLoading(false);
    }
  }

  async function handleGeneratePlan() {
    setPlanError(null);
    setIsPlanGenerating(true);

    try {
      const res = await fetch('/api/plan/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          setup: session.setup,
          materials: session.materials,
          messages: session.messages,
          topicAssessments: session.topicAssessments,
        }),
      });

      const { ok, data, errorMessage } = await parseApiJson<{ plan?: unknown }>(res);
      if (!ok || !data || !isValidStudyPlan(data.plan)) {
        setPlanError(
          errorMessage ||
            'Study Buddy could not generate a valid study plan right now. Please try again—your existing session data is unchanged.'
        );
        return;
      }

      const validPlan = data.plan;
      setSession((prev) => ({
        ...prev,
        studyPlan: validPlan,
      }));
    } catch {
      setPlanError(
        'Unable to reach Study Buddy right now. Please try again in a moment—your existing materials and session data are unchanged.'
      );
    } finally {
      setIsPlanGenerating(false);
    }
  }

  async function handleRevisePlan(progressInput: {
    completedDaysCount: number;
    completedSessionNotes: string;
    reportedImprovements: string;
    newDifficulties: string;
    remainingDays: number;
    updatedHoursPerDay: number;
  }): Promise<boolean> {
    setRevisionError(null);
    setIsRevising(true);

    try {
      const res = await fetch('/api/plan/revise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          setup: session.setup,
          materials: session.materials,
          messages: session.messages,
          topicAssessments: session.topicAssessments,
          currentPlan: session.studyPlan,
          progressReports: session.progressReports,
          progressInput,
        }),
      });

      const { ok, data, errorMessage } = await parseApiJson<{ plan?: unknown }>(res);
      if (!ok || !data || !isValidStudyPlan(data.plan)) {
        setRevisionError(
          errorMessage ||
            'Study Buddy could not revise your study plan right now. Your entered progress and existing study plan have been kept unchanged.'
        );
        return false;
      }

      const changesSummary =
        typeof data.plan.revisionChangesSummary === 'string'
          ? data.plan.revisionChangesSummary.trim()
          : '';
      if (!changesSummary) {
        setRevisionError(
          'Study Buddy could not revise your study plan right now. Your entered progress and existing study plan have been kept unchanged.'
        );
        return false;
      }

      const revisedPlan = data.plan;
      const newReport: ProgressReport = {
        id: crypto.randomUUID(),
        reportedAt: new Date().toISOString(),
        ...progressInput,
        changesSummary,
      };

      setSession((prev) => ({
        ...prev,
        studyPlan: revisedPlan,
        progressReports: [newReport, ...prev.progressReports],
      }));
      return true;
    } catch {
      setRevisionError(
        'Unable to reach Study Buddy right now. Your entered progress and existing study plan have been kept unchanged.'
      );
      return false;
    } finally {
      setIsRevising(false);
    }
  }

  function handleToggleSessionComplete(dayNumber: number, sessionId: string) {
    setSession((prev) => {
      if (!prev.studyPlan) return prev;
      return {
        ...prev,
        studyPlan: {
          ...prev.studyPlan,
          schedule: prev.studyPlan.schedule.map((day) =>
            day.dayNumber === dayNumber
              ? {
                  ...day,
                  sessions: day.sessions.map((s) =>
                    s.id === sessionId ? { ...s, completed: !s.completed } : s
                  ),
                }
              : day
          ),
        },
      };
    });
  }

  function handleVerifyTopicInChat(topic: string) {
    setActiveTab('assessment');
    void handleSendChatMessage(
      `Please ask me a diagnostic question on "${topic}" to verify my understanding.`,
      'verify-topic'
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('setup')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            Study Buddy
          </button>

          {/* Zone 2: 4 Single-line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Study Buddy sections">
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isActive
                      ? 'border-blue-700 text-blue-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleRequestNewSession}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Session</span>
            </button>
          </div>
        </div>

        {/* Mobile Tab Navigation */}
        <nav
          className="md:hidden border-t border-slate-200 bg-white px-4 flex items-center gap-4 overflow-x-auto"
          aria-label="Study Buddy mobile sections"
        >
          {NAV_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {activeTab === 'setup' && (
          <StudySetupSection
            setup={session.setup}
            materials={session.materials}
            onChangeSetup={(updated) => setSession((prev) => ({ ...prev, setup: updated }))}
            onAddMaterial={(item: MaterialItem) =>
              setSession((prev) => ({ ...prev, materials: [...prev.materials, item] }))
            }
            onRemoveMaterial={(id) =>
              setSession((prev) => ({
                ...prev,
                materials: prev.materials.filter((m) => m.id !== id),
              }))
            }
            onProceedToAssessment={() => setActiveTab('assessment')}
          />
        )}

        {activeTab === 'assessment' && (
          <KnowledgeAssessmentSection
            setup={session.setup}
            materials={session.materials}
            messages={session.messages}
            topicAssessments={session.topicAssessments}
            isLoading={isChatLoading}
            error={chatError}
            onSendMessage={handleSendChatMessage}
            onDismissError={() => setChatError(null)}
            onGoToSetup={() => setActiveTab('setup')}
            onGoToPlan={() => setActiveTab('plan')}
          />
        )}

        {activeTab === 'plan' && (
          <StudyPlanSection
            setup={session.setup}
            materials={session.materials}
            messages={session.messages}
            studyPlan={session.studyPlan}
            isGenerating={isPlanGenerating}
            error={planError}
            onGeneratePlan={handleGeneratePlan}
            onToggleSessionComplete={handleToggleSessionComplete}
            onVerifyTopicInChat={handleVerifyTopicInChat}
            onGoToSetup={() => setActiveTab('setup')}
            onGoToAssessment={() => setActiveTab('assessment')}
            onGoToProgress={() => setActiveTab('progress')}
            onDismissError={() => setPlanError(null)}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressRevisionSection
            setup={session.setup}
            studyPlan={session.studyPlan}
            progressReports={session.progressReports}
            isRevising={isRevising}
            error={revisionError}
            onRevisePlan={handleRevisePlan}
            onGoToPlan={() => setActiveTab('plan')}
            onGoToAssessment={() => setActiveTab('assessment')}
            onDismissError={() => setRevisionError(null)}
          />
        )}
      </main>

      {/* New Session Confirmation Modal */}
      {showNewSessionModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-session-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 id="new-session-title" className="text-base font-semibold text-slate-900">
              Start a new study session?
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              This will clear your current study setup, uploaded materials, assessment conversation, and study plan so you can begin a fresh subject or session.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowNewSessionModal(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Keep Current Session
              </button>
              <button
                type="button"
                onClick={handleResetSession}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors"
              >
                Start New Session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
