/**
 * Limits the web and the API both enforce. The API's validators are the rule; the web uses the
 * same numbers so a form refuses what the server would, instead of failing on submit.
 *
 * Plain objects of numbers in one file, with no syntax Node cannot strip: the API loads this
 * file from source at runtime (see the package's `main`), as ESM, which would need explicit
 * extensions on any relative import. Keep it to one file.
 *
 * Lengths are in characters, sizes in bytes.
 */

const MB = 1024 * 1024

export const POST_LIMITS = {
  titleMin: 3,
  titleMax: 200,
  descriptionMax: 2000,
  externalUrlMax: 500,
  tagsMax: 5,
} as const

export const COMMENT_LIMITS = {
  contentMax: 2000,
  mentionsMax: 20,
} as const

export const REQUEST_LIMITS = {
  titleMax: 200,
  descriptionMax: 2000,
} as const

export const REPORT_LIMITS = {
  commentMax: 500,
} as const

export const DECK_LIMITS = {
  promptMin: 10,
  promptMax: 2000,
  /** See MAX_SLIDES in the API's decks.constants.ts before raising this. */
  slidesMin: 3,
  slidesMax: 14,
  instructionsMax: 1000,
  titleMax: 120,
} as const

export const NOTICE_LIMITS = {
  messageMin: 3,
  messageMax: 280,
  linkUrlMax: 500,
  linkLabelMax: 40,
} as const

export const FEEDBACK_LIMITS = {
  messageMin: 10,
  messageMax: 2000,
} as const

export const PROFILE_LIMITS = {
  nameMax: 100,
  bioMax: 300,
} as const

export const READING_LIST_LIMITS = {
  nameMax: 80,
  descriptionMax: 300,
} as const

export const DEPARTMENT_LIMITS = {
  nameMin: 2,
  nameMax: 100,
} as const

export const COURSE_LIMITS = {
  codeMin: 2,
  codeMax: 20,
  nameMin: 2,
  nameMax: 100,
  /** How many of a post's files the course suggestion reads. */
  matchFilesMax: 5,
} as const

export const EXAM_LIMITS = {
  titleMin: 2,
  titleMax: 100,
  roomMax: 100,
  notesMax: 1000,
  timetableFileBytes: 10 * MB,
} as const

export const ASSISTANT_LIMITS = {
  /** One message to Noto. */
  messageMax: 4000,
  /** A Noto chat's name. */
  titleMax: 80,
} as const

export const CHAT_LIMITS = {
  /** A group's name when it is created. */
  groupNameMax: 30,
  /** A room's name when it is renamed later. Longer than at creation, for now. */
  roomNameMax: 50,
} as const

/** Per uploaded file, by the API's upload type. */
export const UPLOAD_LIMITS = {
  documentBytes: 50 * MB,
  imageBytes: 10 * MB,
  videoBytes: 500 * MB,
  /** An encrypted chat image: the image cap plus encryption overhead. */
  encryptedBlobBytes: 10 * MB,
} as const
