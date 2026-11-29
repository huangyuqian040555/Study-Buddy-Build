import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import type { ProgressReport, StudyPlan, StudySetup } from '../types/study';

interface ProgressRevisionSectionProps {
  setup: StudySetup;
  studyPlan: StudyPlan | null;
  progressReports: ProgressReport[];
  isRevising: boolean;
  error: string | null;
  onRevisePlan: (input: {
    completedDaysCount: number;
    completedSessionNotes: string;
    reportedImprovements: string;
    newDifficulties: string;
    remainingDays: number;
    updatedHoursPerDay: number;
  }) => Promise<boolean>;
  onGoToPlan: () => void;
  onGoToAssessment: () => void;
  onDismissError: () => void;
}

export function ProgressRevisionSection({
  setup,
  studyPlan,
  progressReports,
  isRevising,
  error,
  onRevisePlan,
  onGoToPlan,
  onGoToAssessment,
  onDismissError,
}: ProgressRevisionSectionProps) {
  const checkedDaysCount = studyPlan
    ? studyPlan.schedule.filter(
        (day) => day.sessions.length > 0 && day.sessions.every((s) => s.completed)
      ).length
    : 0;

  const [completedDaysCount, setCompletedDaysCount] = useState<number>(checkedDaysCount);
  const [remainingDays, setRemainingDays] = useState<number>(
    Math.max(1, (setup.daysAvailable || 1) - checkedDaysCount)
  );
  const [updatedHoursPerDay, setUpdatedHoursPerDay] = useState<number>(setup.hoursPerDay || 2);
  const [completedSessionNotes, setCompletedSessionNotes] = useState('');
  const [reportedImprovements, setReportedImprovements] = useState('');
  const [newDifficulties, setNewDifficulties] = useState('');
  const [revisionSuccessMessage, setRevisionSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    setCompletedDaysCount(checkedDaysCount);
    setRemainingDays(Math.max(1, (studyPlan?.schedule.length || setup.daysAvailable || 1) - checkedDaysCount));
    setUpdatedHoursPerDay(setup.hoursPerDay || 2);
  }, [checkedDaysCount, setup.daysAvailable, setup.hoursPerDay, studyPlan?.schedule.length]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setRevisionSuccessMessage(null);
    const ok = await onRevisePlan({
      completedDaysCount,
      completedSessionNotes,
      reportedImprovements,
      newDifficulties,
      remainingDays,
      updatedHoursPerDay,
    });
    if (ok) {
      setCompletedSessionNotes('');
      setReportedImprovements('');
      setNewDifficulties('');
      setRevisionSuccessMessage(
        'Your study plan has been updated. Reported improvements are marked as Not Yet Verified and paired with diagnostic activities.'
      );
    }
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Progress & Plan Revision
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Log completed study sessions, improvements, or new difficulties. Study Buddy updates your remaining schedule while keeping self-reported progress distinct from verified mastery.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToPlan}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <span>View Study Plan</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {!studyPlan ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl mx-auto text-center space-y-4">
          <div className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto text-slate-700">
            <ClipboardCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            Generate a Study Plan Before Revising
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Once you have an active Personalized Study Plan, you can log completed sessions, report improvements or new difficulties, and revise your remaining days here.
          </p>
          <button
            type="button"
            onClick={onGoToPlan}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 transition-colors"
          >
            <span>Go to Study Plan</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Progress Submission Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Report Session Progress & Changes
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Any reported improvement without new assessment answers will be flagged as &ldquo;Reported · Not Yet Verified&rdquo; with a short diagnostic activity.
              </p>
            </div>

            {error && (
              <div className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
                <button type="button" onClick={onDismissError} className="font-medium underline shrink-0">
                  Dismiss
                </button>
              </div>
            )}

            {revisionSuccessMessage && (
              <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
                <div className="space-y-2">
                  <p>{revisionSuccessMessage}</p>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={onGoToPlan}
                      className="font-semibold text-emerald-800 underline hover:text-emerald-950"
                    >
                      Review Updated Study Plan
                    </button>
                    <button
                      type="button"
                      onClick={onGoToAssessment}
                      className="font-semibold text-sky-800 underline hover:text-sky-950"
                    >
                      Verify in Knowledge Assessment
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="completed-days" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Completed Days
                </label>
                <input
                  id="completed-days"
                  type="number"
                  min={0}
                  max={60}
                  value={completedDaysCount}
                  onChange={(e) => setCompletedDaysCount(Math.max(0, parseInt(e.target.value || '0', 10)))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="remaining-days" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Remaining Days
                </label>
                <input
                  id="remaining-days"
                  type="number"
                  min={1}
                  max={60}
                  value={remainingDays || ''}
                  onChange={(e) => setRemainingDays(Math.max(0, parseInt(e.target.value || '0', 10)))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="updated-hours" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Hours / Day Remaining
                </label>
                <input
                  id="updated-hours"
                  type="number"
                  min={0.5}
                  max={16}
                  step={0.5}
                  value={updatedHoursPerDay || ''}
                  onChange={(e) => setUpdatedHoursPerDay(Math.max(0, parseFloat(e.target.value || '0')))}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="completed-notes" className="block text-sm font-medium text-slate-800 mb-1.5">
                Completed Study Sessions
              </label>
              <textarea
                id="completed-notes"
                rows={2}
                value={completedSessionNotes}
                onChange={(e) => setCompletedSessionNotes(e.target.value)}
                placeholder="e.g., Finished Day 1 practice problems on equilibrium constants and reviewed Chapter 4 notes"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label htmlFor="reported-improvements" className="block text-sm font-medium text-slate-800 mb-1.5">
                Reported Improvements
              </label>
              <textarea
                id="reported-improvements"
                rows={2}
                value={reportedImprovements}
                onChange={(e) => setReportedImprovements(e.target.value)}
                placeholder="e.g., Feeling much more confident with Le Chatelier's principle after doing textbook problems"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label htmlFor="new-difficulties" className="block text-sm font-medium text-slate-800 mb-1.5">
                New Difficulties or Confusing Topics
              </label>
              <textarea
                id="new-difficulties"
                rows={2}
                value={newDifficulties}
                onChange={(e) => setNewDifficulties(e.target.value)}
                placeholder="e.g., Struggling to set up ICE tables when initial concentrations are non-zero"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div className="pt-2 flex items-center justify-end">
              <button
                type="submit"
                disabled={isRevising || remainingDays <= 0 || updatedHoursPerDay <= 0}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 transition-colors"
              >
                {isRevising ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Revising Study Plan...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    <span>Revise Study Plan</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Revision History */}
          <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Plan Revision Log</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Every revision records what changed and which reported progress motivated it.
              </p>
            </div>

            {progressReports.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                No plan revisions submitted yet. Submit your progress on the left whenever your schedule or confidence shifts.
              </div>
            ) : (
              <ul className="space-y-3">
                {progressReports.map((report) => (
                  <li
                    key={report.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 text-slate-500 tabular-nums">
                      <span>{new Date(report.reportedAt).toLocaleString()}</span>
                      <span className="font-mono">
                        {report.remainingDays}d × {report.updatedHoursPerDay}h/day
                      </span>
                    </div>
                    <p className="text-slate-900 font-medium leading-relaxed">
                      {report.changesSummary}
                    </p>
                    {report.reportedImprovements && (
                      <p className="text-slate-600">
                        <span className="font-medium text-slate-700">Reported improvement:</span>{' '}
                        {report.reportedImprovements}
                      </p>
                    )}
                    {report.newDifficulties && (
                      <p className="text-slate-600">
                        <span className="font-medium text-slate-700">New difficulty:</span>{' '}
                        {report.newDifficulties}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
