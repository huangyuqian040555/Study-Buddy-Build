import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckSquare,
  Clock,
  Info,
  Loader2,
  RefreshCw,
  Square,
  Stethoscope,
} from 'lucide-react';
import type {
  ActivityType,
  ChatMessage,
  MaterialItem,
  StudyPlan,
  StudySetup,
} from '../types/study';
import { TopicStatusLabel } from './TopicStatusLabel';

interface StudyPlanSectionProps {
  setup: StudySetup;
  materials: MaterialItem[];
  messages: ChatMessage[];
  studyPlan: StudyPlan | null;
  isGenerating: boolean;
  error: string | null;
  onGeneratePlan: () => Promise<void>;
  onToggleSessionComplete: (dayNumber: number, sessionId: string) => void;
  onVerifyTopicInChat: (topic: string) => void;
  onGoToSetup: () => void;
  onGoToAssessment: () => void;
  onGoToProgress: () => void;
  onDismissError: () => void;
}

const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  diagnostic: 'Diagnostic Activity',
  'targeted-practice': 'Targeted Practice',
  'light-review': 'Light Reinforcement',
  'concept-building': 'Concept Building',
  application: 'Application Practice',
};

function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hrs} hr` : `${hrs} hr ${rem} min`;
}

export function StudyPlanSection({
  setup,
  materials,
  messages,
  studyPlan,
  isGenerating,
  error,
  onGeneratePlan,
  onToggleSessionComplete,
  onVerifyTopicInChat,
  onGoToSetup,
  onGoToAssessment,
  onGoToProgress,
  onDismissError,
}: StudyPlanSectionProps) {
  const processedCount = materials.filter((m) => m.status === 'processed').length;
  const userMessageCount = messages.filter((m) => m.role === 'user').length;
  const isReadyToGenerate =
    setup.subject.trim().length > 0 &&
    setup.studyGoal.trim().length > 0 &&
    setup.daysAvailable > 0 &&
    setup.hoursPerDay > 0 &&
    processedCount > 0;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Personalized Study Plan
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Day-by-day study allocation tailored to your available hours, demonstrated strengths and weaknesses, and unassessed topics requiring diagnostic checks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {studyPlan && (
            <button
              type="button"
              onClick={onGoToProgress}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <span>Report Progress</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            disabled={isGenerating || !isReadyToGenerate}
            onClick={() => void onGeneratePlan()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Generating Plan...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>{studyPlan ? 'Regenerate Plan' : 'Generate Study Plan'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={onDismissError} className="text-xs font-medium underline shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* Empty State */}
      {!studyPlan ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl mx-auto text-center space-y-5">
          <div className="w-12 h-12 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto text-slate-700">
            <Calendar className="w-5 h-5" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-slate-900">
              No study plan generated yet
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isReadyToGenerate
                ? userMessageCount > 0
                  ? 'Your setup, course materials, and assessment responses are ready. Generate your personalized day-by-day study schedule now.'
                  : 'Your setup and materials are ready, though you have not answered assessment questions yet. You can answer a few Socratic questions first so Study Buddy prioritizes weaker topics, or generate a diagnostic-first schedule now.'
                : 'Complete your Study Setup (subject, goal, timeframe, and at least one processed course material) before generating a study plan.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {!isReadyToGenerate ? (
              <button
                type="button"
                onClick={onGoToSetup}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 transition-colors"
              >
                <span>Complete Study Setup</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <>
                {userMessageCount === 0 && (
                  <button
                    type="button"
                    onClick={onGoToAssessment}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
                  >
                    <span>Start Assessment First</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => void onGeneratePlan()}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Building Study Plan...</span>
                    </>
                  ) : (
                    <span>Generate Study Plan</span>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Revision Change Banner if Revised */}
          {studyPlan.isRevision && studyPlan.revisionChangesSummary && (
            <section className="rounded-xl border border-sky-200 bg-sky-50/70 p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-sky-900">
                <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>What Changed in This Plan Revision</span>
              </div>
              <p className="text-sm text-sky-950 leading-relaxed whitespace-pre-wrap">
                {studyPlan.revisionChangesSummary}
              </p>
            </section>
          )}

          {/* Plan Summary & Allocation Rationale */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
                <span>{studyPlan.isRevision ? 'Revised Plan Overview' : 'Plan Overview'}</span>
                <span className="tabular-nums">
                  Updated {new Date(studyPlan.generatedAt).toLocaleString()}
                </span>
              </div>
              <p className="text-sm text-slate-800 leading-relaxed">{studyPlan.summary}</p>
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-900">
                  How Performance & Preferences Shaped Time Allocation
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {studyPlan.allocationExplanation}
                </p>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <Info className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                <span>Scope & Realistic Limitations</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {studyPlan.limitations ||
                  'Your available study time aligns with the scope of the uploaded course materials.'}
              </p>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 tabular-nums">
                <span>Scheduled days</span>
                <span className="font-mono font-medium text-slate-900">
                  {studyPlan.schedule.length} {studyPlan.schedule.length === 1 ? 'day' : 'days'}
                </span>
              </div>
            </div>
          </section>

          {/* Topic Priority & Standing Breakdown */}
          {studyPlan.topicBreakdown.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  Topic Standing & Time Allocation
                </h2>
                <span className="text-xs text-slate-500">
                  Weaker topics receive deeper targeted practice than stronger topics
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {studyPlan.topicBreakdown.map((item) => (
                  <div
                    key={item.topic}
                    className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-slate-900">{item.topic}</h3>
                        <span className="font-mono text-xs font-medium text-slate-700 tabular-nums shrink-0">
                          {formatMinutes(item.allocatedMinutesTotal)}
                        </span>
                      </div>

                      <TopicStatusLabel status={item.status} />

                      <p className="text-xs text-slate-600 leading-relaxed">
                        {item.evidenceSummary}
                      </p>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {item.rationale}
                      </p>
                    </div>

                    {(item.status === 'reported-improvement' || item.status === 'unassessed') && (
                      <button
                        type="button"
                        onClick={() => onVerifyTopicInChat(item.topic)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors w-full"
                      >
                        <Stethoscope className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
                        <span>
                          {item.status === 'reported-improvement'
                            ? 'Verify Improvement in Chat'
                            : 'Run Diagnostic Question'}
                        </span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Day-by-Day Schedule */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Day-by-Day Study Schedule
              </h2>
              <span className="text-xs text-slate-500">
                Check off sessions as you complete them
              </span>
            </div>

            <div className="space-y-4">
              {studyPlan.schedule.map((day) => {
                const completedCount = day.sessions.filter((s) => s.completed).length;
                return (
                  <div
                    key={`${day.dayNumber}-${day.dayLabel}`}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                  >
                    <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {day.dayLabel}
                        </h3>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {completedCount}/{day.sessions.length} completed
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs font-mono text-slate-700 tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        <span>{formatMinutes(day.totalMinutes)} total</span>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-200">
                      {day.sessions.map((session) => (
                        <div
                          key={session.id}
                          className={`p-5 transition-colors ${
                            session.completed ? 'bg-slate-50/70' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-start gap-3.5">
                            <button
                              type="button"
                              onClick={() => onToggleSessionComplete(day.dayNumber, session.id)}
                              className="mt-0.5 text-slate-500 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                              aria-label={
                                session.completed
                                  ? `Mark ${session.topic} session incomplete`
                                  : `Mark ${session.topic} session complete`
                              }
                            >
                              {session.completed ? (
                                <CheckSquare className="w-5 h-5 text-emerald-600" />
                              ) : (
                                <Square className="w-5 h-5" />
                              )}
                            </button>

                            <div className="flex-1 min-w-0 space-y-2.5">
                              <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                  <span
                                    className={`text-sm font-semibold ${
                                      session.completed ? 'line-through text-slate-500' : 'text-slate-900'
                                    }`}
                                  >
                                    {session.topic}
                                  </span>
                                  <span className="text-xs text-slate-400" aria-hidden="true">
                                    ·
                                  </span>
                                  <TopicStatusLabel status={session.topicStatus} />
                                  <span className="text-xs text-slate-400" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-xs text-slate-600">
                                    {ACTIVITY_TYPE_LABELS[session.activityType] || 'Study Session'}
                                  </span>
                                </div>

                                <span className="font-mono text-xs font-medium text-slate-800 tabular-nums">
                                  {formatMinutes(session.durationMinutes)}
                                </span>
                              </div>

                              <p className="text-sm text-slate-700">{session.focus}</p>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                                {session.activities.length > 0 && (
                                  <div className="space-y-1">
                                    <h4 className="text-xs font-semibold text-slate-700">
                                      Suggested Study Activities
                                    </h4>
                                    <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600">
                                      {session.activities.map((act, i) => (
                                        <li key={i}>{act}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                {session.practiceExercises.length > 0 && (
                                  <div className="space-y-1">
                                    <h4 className="text-xs font-semibold text-slate-700">
                                      Practice Exercises
                                    </h4>
                                    <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600">
                                      {session.practiceExercises.map((ex, i) => (
                                        <li key={i}>{ex}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
