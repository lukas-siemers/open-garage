// TypeScript mirror of the API's DTOs in src/OpenGarage.Core/Diagnosis/Diagnoser.cs.

export interface DiagnosisResult {
  /** All complaints for this vehicle. */
  totalComplaints: number;
  /** Complaints matching every answer so far. */
  matching: number;
  /** "relevance" once there are answers or words to rank by, otherwise "newest". */
  rankedBy: 'relevance' | 'newest';
  questions: QuestionResult[];
  /** The first matching complaints, best match first. */
  complaints: MatchedComplaint[];
}

export interface QuestionResult {
  id: string;
  title: string;
  hint: string;
  /** Only one answer can be picked (the area). */
  singleChoice: boolean;
  answers: AnswerResult[];
}

export interface AnswerResult {
  id: string;
  label: string;
  /** If selected: matches now. If not: how many would match if it were picked. */
  count: number;
  selected: boolean;
}

export interface MatchedComplaint {
  odiNo: number;
  components: string[];
  crash: boolean;
  fire: boolean;
  incidentDate: string | null;
  miles: number | null;
  description: string;
  /** Full-text score; only meaningful compared with the other results. */
  relevance: number;
  /** Words that matched the answers, to highlight. */
  highlights: string[];
}

export interface DiagnosisRequest {
  year: number;
  make: string;
  model: string;
  area: string | null;
  answers: string[];
  text: string;
  take: number;
}
