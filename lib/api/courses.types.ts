export type CourseLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";

export type CourseCategory =
  | "DEVELOPMENT"
  | "BUSINESS"
  | "FINANCE_ACCOUNTING"
  | "IT_SOFTWARE"
  | "OFFICE_PRODUCTIVITY"
  | "PERSONAL_DEVELOPMENT"
  | "DESIGN"
  | "MARKETING"
  | "HEALTH_FITNESS"
  | "MUSIC"
  | "TEACHING_ACADEMICS"
  | "PHOTOGRAPHY_VIDEO"
  | "LIFESTYLE"
  | "LANGUAGE";

export type CourseItemType = "VIDEO" | "DOCUMENT" | "ASSESSMENT" | "LINKS" | "LIVE_SESSION" | "SCORM";

export type AssessmentType = "QUIZ" | "ESSAY" | "QUIZ_GROUP";
export type EssaySubmissionMode = "TEXT" | "DOCUMENT";

export type VideoStatus = "PENDING" | "PROCESSING" | "READY" | "FAILED";

export type AccessMode = "SELF_PACED" | "SCHEDULED";

export interface CourseInstructorReadDTO {
  user_id: string | null;
  name: string;
  profile_picture_url?: string | null;
  is_guest?: boolean;
}

export interface CourseInstructorInputDTO {
  user_id?: string | null;
  name: string;
}


export interface Course {
  id: string;
  title: string;
  slug: string;
  description: string;
  prerequisite: string | null;
  level: CourseLevel;
  what_you_will_learn: string[];
  category: CourseCategory;
  material_includes: string[];
  requirements: string[];
  is_free: boolean;
  price: number | null;
  thumbnail_url: string | null;
  instructor_id: string;
  is_coming_soon?: boolean;
  is_published: boolean;
  is_exclusive: boolean;
  average_rating?: number;
  total_reviews?: number;
  access_mode: AccessMode;
  access_start_date: string | null;
  access_end_date: string | null;
  instructors: CourseInstructorReadDTO[];
  certificate_enabled?: boolean;
  certificate_pass_mark_percentage?: number;
  governance_status?: "DRAFT" | "PUBLISHED" | "ARCHIVED" | string;
  current_version_label?: string | null;
}

export interface FeaturedCourse extends Course {
  is_featured: boolean;
  featured_order: number;
  is_enrolled: boolean;
  has_access: boolean;
}

export interface CourseVideo {
  status: VideoStatus;
  playback_url: string | null;
  thumbnail_url: string | null;
  duration_seconds: number | null;
  bunny_video_guid?: string;
}

export interface CourseDocument {
  file_name: string;
  mime_type: string | null;
  file_size_bytes: number | null;
  is_uploaded: boolean;
  downloadable?: boolean;
  storage_key?: string;
}

export interface CourseLink {
  url: string;
  label: string | null;
  description: string | null;
}

export type LiveSessionStatus = "SCHEDULED" | "LIVE" | "ENDED" | "CANCELLED";

export interface CourseLiveSession {
  scheduled_start_at: string;
  duration_minutes: number;
  guest_name: string | null;
  guest_title: string | null;
  status: LiveSessionStatus;
  recording_status: VideoStatus | null;
}

/** A guest invite grants call access to someone without a platform account, for one session occurrence. */
export interface LiveSessionGuestInvite {
  id: string;
  live_session_id: string;
  email: string;
  name: string | null;
  invited_by_id: string;
  expires_at: string;
  revoked_at: string | null;
  last_joined_at: string | null;
  join_count: number;
  created_at: string;
}

export interface GuestInviteInput {
  email: string;
  name?: string;
}

export interface CreateLiveSessionGuestInvitesPayload {
  invites: GuestInviteInput[];
}

/** What GET /courses/live-session/guest-join returns — same shape as the authenticated join response, minus is_owner. */
export interface GuestJoinCredentials {
  join_url: string;
  expires_at: string;
}

/**
 * Partial shape of GET /learning/courses/{course_id}/items/{item_id} — the
 * student-facing single-item endpoint. daily.co only issues short-lived signed
 * recording links, so there's no stored playback URL; this is minted fresh on
 * every call and must be fetched on demand, never cached.
 */
export interface LearningItemDetail {
  id: string;
  live_session_recording_url?: string | null;
}

export interface CourseQuizOption {
  id: string;
  text: string;
  order_index: number;
  is_correct?: boolean;
}

export interface CourseQuizQuestion {
  id: string;
  text: string;
  order_index: number;
  allow_multiple_answers: boolean;
  multi_answer_mode?: "AND" | "OR" | null;
  options: CourseQuizOption[];
}

export interface CourseQuizSettings {
  max_attempts: number | null;
  pass_mark_percentage: number;
  show_result_to_student: boolean;
  questions: CourseQuizQuestion[];
}

export interface CourseEssaySettings {
  question: string;
  description: string;
  submission_mode: EssaySubmissionMode;
  pass_mark_percentage: number;
  max_attempts: number | null;
  requires_moderation?: boolean;
}

export interface CourseQuizGroupSection {
  id: string;
  title: string;
  order_index: number;
  questions_to_ask: number | null;
  questions: CourseQuizQuestion[];
}

export interface CourseQuizGroupSettings {
  max_attempts: number | null;
  pass_mark_percentage: number;
  show_result_to_student: boolean;
  time_limit_seconds: number | null;
  sections: CourseQuizGroupSection[];
}

export interface CourseAssessment {
  id: string;
  assessment_type: AssessmentType;
  due_date: string | null;
  is_final_assessment?: boolean;
  quiz?: CourseQuizSettings;
  essay?: CourseEssaySettings;
  quiz_group?: CourseQuizGroupSettings;
}

export interface CourseItem {
  id: string;
  title: string;
  item_type: CourseItemType;
  order_index: number;
  is_preview: boolean;
  estimated_minutes: number | null;
  item_description?: string | null;
  video: CourseVideo | null;
  document: CourseDocument | null;
  assessment: CourseAssessment | null;
  link: CourseLink | null;
  live_session: CourseLiveSession | null;
}

export interface CourseSection {
  id: string;
  title: string;
  order_index: number;
  items: CourseItem[];
  guest_instructors: CourseInstructorReadDTO[];
}

export interface CourseDetail extends Course {
  sections: CourseSection[];
  governance?: {
    governance_enabled: boolean;
    lifecycle: "DRAFT" | "PUBLISHED" | "ARCHIVED" | string;
    current_version_label?: string | null;
    layer?: "auto" | "live" | "draft" | string;
    open_revision?: {
      id: string;
      kind: string;
      status: string;
      round?: number;
      is_editable?: boolean;
    } | null;
  };
}

// Request payloads

export interface CreateCoursePayload {
  title: string;
  description: string;
  prerequisite: string | null;
  level: CourseLevel;
  what_you_will_learn: string[];
  category: CourseCategory;
  material_includes: string[];
  requirements: string[];
  is_free: boolean;
  price: number | null;
  thumbnail_url: string | null;
  is_exclusive: boolean;
  instructors?: CourseInstructorInputDTO[];
  access_mode?: AccessMode;
  access_start_date?: string | null;
  access_end_date?: string | null;
  certificate_enabled?: boolean;
  certificate_pass_mark_percentage?: number;
}

export type UpdateCoursePayload = Partial<CreateCoursePayload> & { is_exclusive?: boolean };

export interface CreateSectionPayload {
  title: string;
  order_index: number;
  guest_instructors?: string[];
}

export interface UpdateSectionPayload {
  title?: string;
  order_index?: number;
  guest_instructors?: string[];
}

export interface ReorderSectionsPayload {
  sections: { id: string; order_index: number }[];
}

export type CreateEssaySettingsPayload = Pick<
  CourseEssaySettings,
  "question" | "description" | "submission_mode"
> &
  Partial<Pick<CourseEssaySettings, "pass_mark_percentage" | "max_attempts">>;

export interface CreateItemPayload {
  title: string;
  item_type: CourseItemType;
  order_index: number;
  is_preview: boolean;
  estimated_minutes?: number | null;
  item_description?: string | null;
  file_name?: string | null;
  assessment_type?: AssessmentType;
  due_date?: string | null;
  is_final_assessment?: boolean;
  quiz_settings?: Partial<Omit<CourseQuizSettings, "questions">>;
  essay_settings?: CreateEssaySettingsPayload;
  quiz_group_settings?: Partial<Omit<CourseQuizGroupSettings, "sections">>;
  downloadable?: boolean;
  url?: string;
  label?: string | null;
  description?: string | null;
  scheduled_start_at?: string;
  duration_minutes?: number;
  guest_name?: string | null;
  guest_title?: string | null;
}

export interface UpdateItemPayload {
  title?: string;
  order_index?: number;
  is_preview?: boolean;
  estimated_minutes?: number | null;
  item_description?: string | null;
  downloadable?: boolean;
  url?: string;
  label?: string | null;
  description?: string | null;
  scheduled_start_at?: string;
  duration_minutes?: number;
  guest_name?: string | null;
  guest_title?: string | null;
}

export interface UpdateAssessmentPayload {
  due_date?: string | null;
  is_final_assessment?: boolean | null;
  quiz_settings?: Partial<Omit<CourseQuizSettings, "questions">> | null;
  essay_settings?: Partial<CourseEssaySettings> | null;
  quiz_group_settings?: Partial<Omit<CourseQuizGroupSettings, "sections">> | null;
}

export interface ReorderItemsPayload {
  items: { id: string; order_index: number }[];
}

export interface VideoUploadCredentials {
  tus_endpoint: string;
  library_id: string;
  video_id: string;
  authorization_signature: string;
  authorization_expire: number;
}

export interface DocumentUploadCredentials {
  upload_url: string;
  storage_key: string;
}

export interface CreateItemResult extends CourseItem {
  video_upload: VideoUploadCredentials | null;
  document_upload: DocumentUploadCredentials | null;
}

export interface FinalizeDocumentPayload {
  mime_type: string;
  file_size_bytes: number;
}

export interface CreateQuizOptionPayload {
  text: string;
  is_correct: boolean;
  order_index: number;
}

export interface CreateQuizQuestionPayload {
  text: string;
  order_index: number;
  allow_multiple_answers: boolean;
  multi_answer_mode?: "AND" | "OR" | null;
  options: CreateQuizOptionPayload[];
}

export interface GeneratedQuizQuestion {
  text: string;
  order_index: number;
  allow_multiple_answers: boolean;
  multi_answer_mode?: "AND" | "OR" | null;
  options: CreateQuizOptionPayload[];
}

export interface GenerateQuizFromDocumentPayload {
  file?: File;
  prompt?: string;
  question_count: number;
  options_per_question: number;
  persist: boolean;
  provider?: "GEMINI" | "OPENAI" | "DEEPSEEK";
  model?: string;
}

export interface GenerateQuizFromDocumentResult {
  source_file_name?: string;
  source_mime_type?: string;
  source_prompt?: string;
  extracted_text_preview?: string;
  provider: string;
  model: string;
  persisted: boolean;
  generated_questions: GeneratedQuizQuestion[];
  created_questions?: CourseQuizQuestion[];
}

export interface GenerateQuizFromPromptPayload {
  prompt: string;
  question_count: number;
  options_per_question: number;
  persist: boolean;
  provider?: "GEMINI" | "OPENAI" | "DEEPSEEK";
  model?: string;
}

export interface GenerateQuizFromPromptResult {
  prompt: string;
  provider: string;
  model: string;
  persisted: boolean;
  generated_questions: GeneratedQuizQuestion[];
  created_questions?: CourseQuizQuestion[];
}

export interface UpdateQuizQuestionPayload {
  text?: string;
  order_index?: number;
  allow_multiple_answers?: boolean;
  multi_answer_mode?: "AND" | "OR" | null;
}

export interface UpdateQuizOptionPayload {
  text?: string;
  is_correct?: boolean;
  order_index?: number;
}

export interface CreateQuizGroupSectionPayload {
  title: string;
  order_index?: number;
  questions_to_ask?: number | null;
}

export interface UpdateQuizGroupSectionPayload {
  title?: string;
  order_index?: number;
  questions_to_ask?: number | null;
}

export interface EssaySubmission {
  user_id: string;
  user_full_name: string;
  user_email: string;
  content_text: string | null;
  document_file_name: string | null;
  document_download_url: string | null;
  submitted_at: string;
  score: number | null;
  is_published: boolean;
  feedback: string | null;
  result_status?: string | null;
  current_mark_id?: string | null;
  working_score?: number | null;
}

/** One learner's quiz attempt as they saw it: AI-reworded wording on retries. */
export interface QuizAttemptReviewOption {
  id: string;
  text: string;
  original_text: string;
  is_correct: boolean;
  selected: boolean;
}

export interface QuizAttemptReviewQuestion {
  id: string;
  section_title?: string | null;
  text: string;
  original_text: string;
  allow_multiple_answers: boolean;
  options: QuizAttemptReviewOption[];
  /** 0-1; partial credit on "any of" multi-answer questions. */
  earned: number;
}

export interface QuizAttemptReview {
  attempt_id: string;
  user_id: string;
  user_full_name: string;
  user_email: string;
  attempt_number: number;
  status: "SUBMITTED" | "IN_PROGRESS";
  started_at?: string | null;
  submitted_at?: string | null;
  score?: number | null;
  passed?: boolean | null;
  auto_submitted: boolean;
  is_reset: boolean;
  paraphrased: boolean;
  paraphrase_model?: string | null;
  version_recorded: boolean;
  questions: QuizAttemptReviewQuestion[];
}

export interface GradeEssayPayload {
  score: number;
  feedback?: string | null;
  is_published?: boolean;
  recommendation?: "PASS" | "FAIL";
  submit_for_moderation?: boolean;
}

export interface ManagedCourseListParams {
  page?: number;
  page_size?: number;
  category?: CourseCategory;
  level?: CourseLevel;
  is_free?: boolean;
  search?: string;
  is_published?: boolean;
  instructor_id?: string;
  instructor_name?: string;
}

export interface PaginatedMeta {
  page: number;
  page_size: number;
  total_items: number;
  total_pages: number;
  has_next: boolean;
  has_previous: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginatedMeta;
}

/** Payload for PUT /courses/featured */
export interface SetFeaturedCoursesPayload {
  course_ids: string[];
}

/** Response from GET /courses/featured (flat pagination, not ApiEnvelope) */
export interface FeaturedCoursesResponse {
  items: FeaturedCourse[] | null;
  total_items: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface CourseCatalog {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  slug: string;
  categories: CourseCategory[];
  icon_name?: string | null;
  description?: string | null;
  total_courses?: number;
}

export interface CreateCatalogPayload {
  name: string;
  categories: CourseCategory[];
  icon_name?: string;
  description?: string;
}

/** Partial: omit a field to leave it alone; send "" for icon_name/description to clear it. */
export interface UpdateCatalogPayload {
  name?: string;
  categories?: CourseCategory[];
  icon_name?: string;
  description?: string;
}

export interface CourseReview {
  id: string;
  course_id: string;
  user_id: string;
  rating: number;
  review_text: string | null;
  is_hidden: boolean;
  reply_text: string | null;
  reply_created_at: string | null;
  created_at: string;
  updated_at: string;
  user: {
    id: string;
    first_name: string;
    last_name: string;
    [key: string]: unknown;
  };
  course?: {
    id: string;
    title: string;
    slug: string;
  };
}

export interface ReplyToReviewPayload {
  reply_text: string;
}

export interface HideReviewPayload {
  is_hidden: boolean;
}
