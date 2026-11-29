import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type { MaterialItem, StudySetup } from '../types/study';

interface StudySetupSectionProps {
  setup: StudySetup;
  materials: MaterialItem[];
  onChangeSetup: (updated: StudySetup) => void;
  onAddMaterial: (item: MaterialItem) => void;
  onRemoveMaterial: (id: string) => void;
  onProceedToAssessment: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function StudySetupSection({
  setup,
  materials,
  onChangeSetup,
  onAddMaterial,
  onRemoveMaterial,
  onProceedToAssessment,
}: StudySetupSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedTitle, setPastedTitle] = useState('');
  const [pastedBody, setPastedBody] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [expandedMaterialId, setExpandedMaterialId] = useState<string | null>(null);

  const processedMaterials = materials.filter((m) => m.status === 'processed');
  const totalHours =
    setup.daysAvailable > 0 && setup.hoursPerDay > 0
      ? Math.round(setup.daysAvailable * setup.hoursPerDay * 10) / 10
      : 0;

  const isSetupReady =
    setup.subject.trim().length > 0 &&
    setup.studyGoal.trim().length > 0 &&
    setup.daysAvailable > 0 &&
    setup.hoursPerDay > 0 &&
    processedMaterials.length > 0;

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    setIsUploading(true);

    try {
      for (const file of Array.from(fileList)) {
        const formData = new FormData();
        formData.append('file', file);

        const res = await fetch('/api/materials/upload', {
          method: 'POST',
          body: formData,
        });

        const data = await res.json();
        if (!res.ok) {
          setUploadError(data.error || `Failed to upload ${file.name}.`);
          continue;
        }
        if (data.material) {
          onAddMaterial(data.material as MaterialItem);
        }
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Network error while uploading course materials.'
      );
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function handleAddPastedNotes(e: React.FormEvent) {
    e.preventDefault();
    setPasteError(null);
    const trimmed = pastedBody.trim();
    if (trimmed.length < 20) {
      setPasteError('Please paste at least 20 characters of lecture notes or syllabus content.');
      return;
    }

    const title = pastedTitle.trim() || `Pasted Notes ${materials.length + 1}`;
    const item: MaterialItem = {
      id: crypto.randomUUID(),
      filename: title,
      fileType: 'pasted',
      sizeBytes: new Blob([trimmed]).size,
      status: 'processed',
      charCount: trimmed.length,
      extractedText: trimmed,
      uploadedAt: new Date().toISOString(),
    };
    onAddMaterial(item);
    setPastedTitle('');
    setPastedBody('');
    setShowPasteBox(false);
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Study Setup
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
          Define your subject, exam or learning goal, available schedule, and upload your lecture notes or PDFs. Study Buddy bases every question and schedule strictly on your materials.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Course & Schedule Inputs */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Course & Timeframe</h2>
            <p className="text-xs text-slate-500 mt-0.5">Required to structure your assessment and study schedule.</p>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="study-subject" className="block text-sm font-medium text-slate-800 mb-1.5">
                Subject or Topic
              </label>
              <input
                id="study-subject"
                type="text"
                value={setup.subject}
                onChange={(e) => onChangeSetup({ ...setup, subject: e.target.value })}
                placeholder="e.g., Organic Chemistry II, Linear Algebra, Macroeconomics"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label htmlFor="study-goal" className="block text-sm font-medium text-slate-800 mb-1.5">
                Study Goal
              </label>
              <textarea
                id="study-goal"
                rows={2}
                value={setup.studyGoal}
                onChange={(e) => onChangeSetup({ ...setup, studyGoal: e.target.value })}
                placeholder="e.g., Prepare for Friday's midterm covering chapters 4–7 and solve multi-step proofs confidently"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="days-available" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Days Available
                </label>
                <input
                  id="days-available"
                  type="number"
                  min={1}
                  max={60}
                  step={1}
                  value={setup.daysAvailable || ''}
                  onChange={(e) =>
                    onChangeSetup({
                      ...setup,
                      daysAvailable: Math.max(0, parseInt(e.target.value || '0', 10)),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div>
                <label htmlFor="hours-per-day" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Study Hours Per Day
                </label>
                <input
                  id="hours-per-day"
                  type="number"
                  min={0.5}
                  max={16}
                  step={0.5}
                  value={setup.hoursPerDay || ''}
                  onChange={(e) =>
                    onChangeSetup({
                      ...setup,
                      hoursPerDay: Math.max(0, parseFloat(e.target.value || '0')),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600">
              <span>Total planned budget</span>
              <span className="font-mono font-medium text-slate-900 tabular-nums">
                {totalHours > 0 ? `${totalHours} hours (${Math.round(totalHours * 60)} min)` : 'Enter days and daily hours'}
              </span>
            </div>

            <div>
              <label htmlFor="study-preferences" className="block text-sm font-medium text-slate-800 mb-1.5">
                Optional Study Preferences
              </label>
              <textarea
                id="study-preferences"
                rows={3}
                value={setup.preferences}
                onChange={(e) => onChangeSetup({ ...setup, preferences: e.target.value })}
                placeholder="e.g., Prefer active recall and short practice problems over rereading; start with conceptual questions; focus extra on Chapter 6"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>
        </section>

        {/* Right: Materials Upload & Status */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Lecture Notes & Course Materials</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload PDF, TXT, MD, CSV, or JSON files (max 15 MB each), or paste text notes directly.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-md hover:bg-blue-50 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showPasteBox ? 'Hide Paste Box' : 'Paste Notes'}</span>
            </button>
          </div>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            className={`rounded-xl border border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50/50'
                : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.txt,.md,.markdown,.csv,.json,application/pdf,text/plain,text/markdown"
              onChange={(e) => handleFiles(e.target.files)}
              className="sr-only"
              id="material-file-upload"
            />
            <div className="flex flex-col items-center gap-2.5">
              {isUploading ? (
                <Loader2 className="w-6 h-6 text-blue-600 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="w-6 h-6 text-slate-500" aria-hidden="true" />
              )}
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-800">
                  {isUploading ? 'Processing uploaded material...' : 'Drop lecture files here or choose from your device'}
                </p>
                <p className="text-xs text-slate-500">
                  PDF, TXT, Markdown, CSV, or JSON · Extracted text is checked immediately
                </p>
              </div>
              <label
                htmlFor="material-file-upload"
                className="mt-1 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer transition-colors"
              >
                <span>Select Files</span>
              </label>
            </div>
          </div>

          {uploadError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{uploadError}</span>
            </div>
          )}

          {/* Optional Paste Box */}
          {showPasteBox && (
            <form onSubmit={handleAddPastedNotes} className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div>
                <label htmlFor="pasted-title" className="block text-xs font-medium text-slate-700 mb-1">
                  Note Title
                </label>
                <input
                  id="pasted-title"
                  type="text"
                  value={pastedTitle}
                  onChange={(e) => setPastedTitle(e.target.value)}
                  placeholder="e.g., Week 4 Lecture Summary"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="pasted-body" className="block text-xs font-medium text-slate-700 mb-1">
                  Paste Lecture Notes or Syllabus Content
                </label>
                <textarea
                  id="pasted-body"
                  rows={5}
                  value={pastedBody}
                  onChange={(e) => setPastedBody(e.target.value)}
                  placeholder="Paste definitions, lecture outlines, key equations, or reading notes..."
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              {pasteError && (
                <p className="text-xs text-red-700">{pasteError}</p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPasteBox(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-md bg-blue-700 text-xs font-medium text-white hover:bg-blue-800 transition-colors"
                >
                  Add Notes
                </button>
              </div>
            </form>
          )}

          {/* Uploaded Materials List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Uploaded Materials ({materials.length})</span>
              <span className="tabular-nums">{processedMaterials.length} processed</span>
            </div>

            {materials.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                No materials uploaded yet. Upload your lecture PDFs or paste course notes to ground Study Buddy&apos;s questions.
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                {materials.map((item) => {
                  const isExpanded = expandedMaterialId === item.id;
                  return (
                    <li key={item.id} className="bg-white px-4 py-3 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                            <span className="text-sm font-medium text-slate-900 truncate">
                              {item.filename}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
                            <span>{formatBytes(item.sizeBytes)}</span>
                            {item.pageCount ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.pageCount} pages</span>
                              </>
                            ) : null}
                            {item.status === 'processed' ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.charCount.toLocaleString()} chars extracted</span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Processed</span>
                                </span>
                              </>
                            ) : (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 font-medium text-red-700">
                                  <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Processing Failed</span>
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {item.status === 'processed' && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedMaterialId(isExpanded ? null : item.id)
                              }
                              className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                              aria-label={isExpanded ? 'Hide extracted preview' : 'Preview extracted text'}
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRemoveMaterial(item.id)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 transition-colors"
                            aria-label={`Remove ${item.filename}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {item.status === 'error' && item.errorMessage && (
                        <p className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-md px-2.5 py-1.5">
                          {item.errorMessage}
                        </p>
                      )}

                      {isExpanded && item.status === 'processed' && (
                        <div className="rounded-md bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 font-mono whitespace-pre-wrap max-h-40 overflow-y-auto">
                          {item.extractedText.slice(0, 1200)}
                          {item.extractedText.length > 1200 ? '\n\n[Preview truncated — full text is used by Study Buddy]' : ''}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Bottom Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl px-6 py-4">
        <div className="text-xs text-slate-600">
          {isSetupReady ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Setup complete. Ready to start your Socratic knowledge assessment.</span>
            </span>
          ) : (
            <span>
              Complete subject, study goal, timeframe, and upload at least one processed material for the best assessment.
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onProceedToAssessment}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <span>Go to Knowledge Assessment</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
