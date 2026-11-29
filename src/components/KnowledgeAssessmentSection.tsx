import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  HelpCircle,
  Lightbulb,
  Loader2,
  MessageSquare,
  Send,
} from 'lucide-react';
import type {
  ChatMessage,
  MaterialItem,
  QuestionType,
  StudySetup,
  TopicAssessment,
} from '../types/study';
import { TopicStatusLabel } from './TopicStatusLabel';

interface KnowledgeAssessmentSectionProps {
  setup: StudySetup;
  materials: MaterialItem[];
  messages: ChatMessage[];
  topicAssessments: TopicAssessment[];
  isLoading: boolean;
  error: string | null;
  onSendMessage: (
    text: string,
    action?: 'start' | 'message' | 'hint' | 'verify-topic'
  ) => Promise<boolean>;
  onDismissError: () => void;
  onGoToSetup: () => void;
  onGoToPlan: () => void;
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  'multiple-choice': 'Multiple Choice',
  'written-response': 'Written Response',
  'application-based': 'Application-Based',
  'follow-up': 'Follow-Up Question',
  clarification: 'Clarification',
  explanation: 'Guided Explanation',
  diagnostic: 'Diagnostic Check',
  general: 'Study Dialogue',
};

export function KnowledgeAssessmentSection({
  setup,
  materials,
  messages,
  topicAssessments,
  isLoading,
  error,
  onSendMessage,
  onDismissError,
  onGoToSetup,
  onGoToPlan,
}: KnowledgeAssessmentSectionProps) {
  const [input, setInput] = useState('');
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const processedCount = materials.filter((m) => m.status === 'processed').length;
  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null;
  const activeChoices =
    lastMessage?.role === 'assistant' &&
    Array.isArray(lastMessage.choices) &&
    lastMessage.choices.length > 0
      ? lastMessage.choices
      : [];

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isLoading]);

  useEffect(() => {
    setSelectedChoice(null);
  }, [messages.length]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLoading) return;
    const textToSend = input.trim() || selectedChoice || '';
    if (!textToSend) return;
    const succeeded = await onSendMessage(textToSend, 'message');
    if (succeeded) {
      setInput('');
      setSelectedChoice(null);
    }
  }

  async function handleSelectChoice(choice: string) {
    setSelectedChoice(choice);
    if (!input.trim()) {
      setInput(choice);
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Knowledge Assessment
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Study Buddy uses Socratic questions—multiple-choice, written-response, and application-based—to explore your reasoning and identify stronger and weaker topics.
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Chat Area */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[540px] max-h-[680px]">
          {/* Chat Header */}
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 text-xs text-slate-600">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
              <span className="font-medium text-slate-900 truncate">
                {setup.subject.trim() || 'Untitled Study Session'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0 tabular-nums">
                {processedCount} {processedCount === 1 ? 'material' : 'materials'} loaded
              </span>
            </div>
            {messages.length > 0 && (
              <span className="text-slate-500 tabular-nums shrink-0">
                {messages.length} {messages.length === 1 ? 'message' : 'messages'}
              </span>
            )}
          </div>

          {/* Messages List */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4 max-w-md mx-auto space-y-4">
                <div className="w-11 h-11 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700">
                  <BookOpen className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-base font-semibold text-slate-900">
                    Ready to check what you know?
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {processedCount > 0 && setup.subject.trim()
                      ? `Study Buddy will ask focused questions based on your ${processedCount} uploaded material(s) for ${setup.subject}. If you get stuck, you'll get a hint before any full explanation.`
                      : 'Add your subject, goal, timeframe, and lecture materials in Study Setup first—or start now and Study Buddy will ask for any missing details.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => onSendMessage('', 'start')}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Starting Assessment...</span>
                      </>
                    ) : (
                      <span>Start Knowledge Assessment</span>
                    )}
                  </button>

                  {processedCount === 0 && (
                    <button
                      type="button"
                      onClick={onGoToSetup}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      <span>Back to Study Setup</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5 px-1">
                        <span className="font-medium text-slate-700">
                          {isUser ? 'You' : 'Study Buddy'}
                        </span>
                        {!isUser && msg.questionType && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{QUESTION_TYPE_LABELS[msg.questionType] || 'Dialogue'}</span>
                          </>
                        )}
                        {!isUser && msg.topic && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{msg.topic}</span>
                          </>
                        )}
                      </div>

                      <div
                        className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                          isUser
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-50 border border-slate-200 text-slate-900'
                        }`}
                      >
                        {msg.content}
                      </div>
                    </div>
                  );
                })}

                {activeChoices.length > 0 && !isLoading && (
                  <div className="pl-1 space-y-2 max-w-[85%]">
                    <p className="text-xs font-medium text-slate-600">
                      Select an option or type your reasoning below:
                    </p>
                    <div className="space-y-1.5">
                      {activeChoices.map((choice, idx) => {
                        const isSelected = selectedChoice === choice;
                        return (
                          <button
                            key={`${idx}-${choice}`}
                            type="button"
                            onClick={() => handleSelectChoice(choice)}
                            className={`w-full text-left rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                              isSelected
                                ? 'border-blue-600 bg-blue-50 text-blue-950 font-medium'
                                : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {choice}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {isLoading && (
                  <div className="flex items-start gap-2.5 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 w-fit">
                    <Loader2 className="w-4 h-4 text-blue-700 animate-spin shrink-0" aria-hidden="true" />
                    <span>Study Buddy is reviewing your answer...</span>
                  </div>
                )}

                <div ref={chatEndRef} />
              </>
            )}
          </div>

          {error && (
            <div className="mx-5 mb-3 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={onDismissError}
                className="font-medium underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Composer */}
          <form onSubmit={handleSubmit} className="border-t border-slate-200 p-4 space-y-3 bg-slate-50/50 rounded-b-xl">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isLoading || messages.length === 0}
                  onClick={() => onSendMessage('Could you give me a small hint without revealing the answer?', 'hint')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  <span>Request Hint</span>
                </button>
                <button
                  type="button"
                  disabled={isLoading || messages.length === 0}
                  onClick={() => onSendMessage('I am stuck—please explain this concept step by step.', 'message')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>Request Explanation</span>
                </button>
              </div>
              <span className="text-xs text-slate-500">Explain your thinking, not just the final answer</span>
            </div>

            <div className="flex gap-2.5 items-end">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmit(e);
                  }
                }}
                placeholder={
                  messages.length === 0
                    ? 'Click "Start Knowledge Assessment" above, or type a question to begin...'
                    : 'Type your answer or reasoning (Enter to send, Shift+Enter for new line)...'
                }
                disabled={isLoading}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-100"
              />
              <button
                type="submit"
                disabled={isLoading || (!input.trim() && !selectedChoice)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 transition-colors shrink-0 h-[42px]"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Send</span>
              </button>
            </div>
          </form>
        </section>

        {/* Right Sidebar: Live Assessment Evidence */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Observed Topic Standing</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Based strictly on your answers in this conversation—never guessed or fabricated.
              </p>
            </div>

            {topicAssessments.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-4 text-xs text-slate-600 leading-relaxed">
                No topic assessment evidence yet. Answer questions in the dialogue so Study Buddy can identify your stronger and weaker areas.
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                {topicAssessments.map((item) => (
                  <li key={item.topic} className="p-3.5 bg-white space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900">{item.topic}</span>
                    </div>
                    <TopicStatusLabel status={item.status} />
                    <p className="text-xs text-slate-600 leading-relaxed">{item.evidence}</p>
                    {item.questionFormatsObserved && (
                      <p className="text-[11px] text-slate-500">
                        Formats: {item.questionFormatsObserved}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Session Snapshot</h3>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Subject</dt>
                <dd className="font-medium text-slate-900 text-right truncate max-w-[190px]">
                  {setup.subject.trim() || 'Not set'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Timeframe</dt>
                <dd className="font-mono text-slate-900 tabular-nums">
                  {setup.daysAvailable > 0 && setup.hoursPerDay > 0
                    ? `${setup.daysAvailable}d × ${setup.hoursPerDay}h/day`
                    : 'Not set'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Processed Materials</dt>
                <dd className="font-mono text-slate-900 tabular-nums">{processedCount}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
