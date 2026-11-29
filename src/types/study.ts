export type TopicStatus =
  | 'stronger'
  | 'weaker'
  | 'reported-improvement'
  | 'unassessed';

export type QuestionType =
  | 'multiple-choice'
  | 'written-response'
  | 'application-based'
  | 'follow-up'
  | 'clarification'
  | 'explanation'
  | 'diagnostic'
  | 'general';

export type ActivityType =
  | 'diagnostic'
  | 'targeted-practice'
  | 'light-review'
  | 'concept-building'
  | 'application';

export interface MaterialItem {
  id: string;
  filename: string;
  fileType: 'pdf' | 'text' | 'pasted';
  sizeBytes: number;
  status: 'processed' | 'error';
  errorMessage?: string;
  pageCount?: number;
  charCount: number;
  extractedText: string;
  uploadedAt: string;
}

export interface StudySetup {
  subject: string;
  studyGoal: string;
  daysAvailable: number;
  hoursPerDay: number;
  preferences: string;
}

export interface TopicAssessment {
  topic: string;
  status: TopicStatus;
  evidence: string;
  questionFormatsObserved?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  questionType?: QuestionType;
  choices?: string[];
  topic?: string;
}

export interface StudySessionActivity {
  id: string;
  topic: string;
  topicStatus: TopicStatus;
  focus: string;
  durationMinutes: number;
  activityType: ActivityType;
  activities: string[];
  practiceExercises: string[];
  completed: boolean;
}

export interface StudyPlanDay {
  dayNumber: number;
  dayLabel: string;
  totalMinutes: number;
  sessions: StudySessionActivity[];
}

export interface TopicPlanBreakdown {
  topic: string;
  status: TopicStatus;
  evidenceSummary: string;
  allocatedMinutesTotal: number;
  rationale: string;
}

export interface StudyPlan {
  generatedAt: string;
  isRevision: boolean;
  summary: string;
  allocationExplanation: string;
  limitations: string;
  revisionChangesSummary?: string;
  topicBreakdown: TopicPlanBreakdown[];
  schedule: StudyPlanDay[];
}

export interface ProgressReport {
  id: string;
  reportedAt: string;
  completedDaysCount: number;
  completedSessionNotes: string;
  reportedImprovements: string;
  newDifficulties: string;
  remainingDays: number;
  updatedHoursPerDay: number;
  changesSummary: string;
}

export type ActiveTab = 'setup' | 'assessment' | 'plan' | 'progress';

export interface StudySessionState {
  setup: StudySetup;
  materials: MaterialItem[];
  messages: ChatMessage[];
  topicAssessments: TopicAssessment[];
  studyPlan: StudyPlan | null;
  progressReports: ProgressReport[];
}
