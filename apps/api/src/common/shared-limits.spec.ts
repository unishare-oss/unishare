import { getMetadataStorage } from 'class-validator'
import {
  ASSISTANT_LIMITS,
  CHAT_LIMITS,
  COMMENT_LIMITS,
  COURSE_LIMITS,
  DECK_LIMITS,
  DEPARTMENT_LIMITS,
  EXAM_LIMITS,
  FEEDBACK_LIMITS,
  NOTICE_LIMITS,
  POST_LIMITS,
  PROFILE_LIMITS,
  READING_LIST_LIMITS,
  REPORT_LIMITS,
  REQUEST_LIMITS,
} from '@unishare/config'
import { CreateRoomDto } from '@/modules/chat/dto/create-room.dto'
import { UpdateChatRoomDto } from '@/modules/chat/dto/update-chat-room.dto'
import { CreateCommentDto } from '@/modules/posts/comments/dto/create-comment.dto'
import { CreateCourseDto } from '@/modules/courses/dto/create-course.dto'
import { CreateDeckDto } from '@/modules/decks/dto/create-deck.dto'
import { UpdateDeckDto } from '@/modules/decks/dto/update-deck.dto'
import { CreateDepartmentDto } from '@/modules/departments/dto/create-department.dto'
import { CreateExamDto } from '@/modules/exams/dto/create-exam.dto'
import { CreateFeedbackDto } from '@/modules/feedback/dto/create-feedback.dto'
import { CreateSiteNoticeDto } from '@/modules/notices/dto/site-notice.dto'
import { CreatePostDto } from '@/modules/posts/dto/create-post.dto'
import { CreatePostRequestDto } from '@/modules/post-requests/dto/create-post-request.dto'
import { UpdateProfileDto } from '@/modules/users/dto/update-profile.dto'
import { CreateReadingListDto } from '@/modules/reading-lists/dto/create-reading-list.dto'
import { CreateReportDto } from '@/modules/reports/dto/create-report.dto'
import { MAX_SLIDES, MIN_SLIDES } from '@/modules/decks/decks.constants'
import { SendAssistantMessageDto } from '@/modules/assistant/dto/send-assistant-message.dto'
import { RenameConversationDto } from '@/modules/assistant/dto/rename-conversation.dto'

/** The number a validator of this kind on this field was given, or undefined. */
function constraint(dto: new () => object, field: string, kind: string): number | undefined {
  const rules = getMetadataStorage().getTargetValidationMetadatas(dto, '', true, false)
  const rule = rules.find((m) => m.propertyName === field && m.name === kind)
  return rule?.constraints?.[0] as number | undefined
}

/**
 * The web's forms use @unishare/config for these, so the API's validators must say the same
 * numbers or a form would accept what the server refuses. This fails if one is hardcoded again.
 */
describe('API validators match the limits shared with the web', () => {
  it.each([
    [CreatePostDto, 'title', 'minLength', POST_LIMITS.titleMin],
    [CreatePostDto, 'title', 'maxLength', POST_LIMITS.titleMax],
    [CreatePostDto, 'description', 'maxLength', POST_LIMITS.descriptionMax],
    [CreatePostDto, 'externalUrl', 'maxLength', POST_LIMITS.externalUrlMax],
    [CreatePostDto, 'tags', 'arrayMaxSize', POST_LIMITS.tagsMax],
    [CreateCommentDto, 'content', 'maxLength', COMMENT_LIMITS.contentMax],
    [CreateCommentDto, 'mentions', 'arrayMaxSize', COMMENT_LIMITS.mentionsMax],
    [CreatePostRequestDto, 'title', 'maxLength', REQUEST_LIMITS.titleMax],
    [CreatePostRequestDto, 'description', 'maxLength', REQUEST_LIMITS.descriptionMax],
    [CreateReportDto, 'comment', 'maxLength', REPORT_LIMITS.commentMax],
    [CreateDeckDto, 'prompt', 'minLength', DECK_LIMITS.promptMin],
    [CreateDeckDto, 'prompt', 'maxLength', DECK_LIMITS.promptMax],
    [CreateDeckDto, 'slideCount', 'min', DECK_LIMITS.slidesMin],
    [CreateDeckDto, 'slideCount', 'max', DECK_LIMITS.slidesMax],
    [CreateDeckDto, 'instructions', 'maxLength', DECK_LIMITS.instructionsMax],
    [UpdateDeckDto, 'title', 'maxLength', DECK_LIMITS.titleMax],
    [CreateSiteNoticeDto, 'message', 'minLength', NOTICE_LIMITS.messageMin],
    [CreateSiteNoticeDto, 'message', 'maxLength', NOTICE_LIMITS.messageMax],
    [CreateSiteNoticeDto, 'linkUrl', 'maxLength', NOTICE_LIMITS.linkUrlMax],
    [CreateSiteNoticeDto, 'linkLabel', 'maxLength', NOTICE_LIMITS.linkLabelMax],
    [CreateFeedbackDto, 'message', 'minLength', FEEDBACK_LIMITS.messageMin],
    [CreateFeedbackDto, 'message', 'maxLength', FEEDBACK_LIMITS.messageMax],
    [UpdateProfileDto, 'name', 'maxLength', PROFILE_LIMITS.nameMax],
    [UpdateProfileDto, 'bio', 'maxLength', PROFILE_LIMITS.bioMax],
    [CreateReadingListDto, 'name', 'maxLength', READING_LIST_LIMITS.nameMax],
    [SendAssistantMessageDto, 'text', 'maxLength', ASSISTANT_LIMITS.messageMax],
    [RenameConversationDto, 'title', 'maxLength', ASSISTANT_LIMITS.titleMax],
    [CreateReadingListDto, 'description', 'maxLength', READING_LIST_LIMITS.descriptionMax],
    [CreateDepartmentDto, 'name', 'minLength', DEPARTMENT_LIMITS.nameMin],
    [CreateDepartmentDto, 'name', 'maxLength', DEPARTMENT_LIMITS.nameMax],
    [CreateCourseDto, 'code', 'minLength', COURSE_LIMITS.codeMin],
    [CreateCourseDto, 'code', 'maxLength', COURSE_LIMITS.codeMax],
    [CreateCourseDto, 'name', 'minLength', COURSE_LIMITS.nameMin],
    [CreateCourseDto, 'name', 'maxLength', COURSE_LIMITS.nameMax],
    [CreateExamDto, 'title', 'minLength', EXAM_LIMITS.titleMin],
    [CreateExamDto, 'title', 'maxLength', EXAM_LIMITS.titleMax],
    [CreateExamDto, 'examRoom', 'maxLength', EXAM_LIMITS.roomMax],
    [CreateExamDto, 'notes', 'maxLength', EXAM_LIMITS.notesMax],
    [CreateRoomDto, 'name', 'maxLength', CHAT_LIMITS.groupNameMax],
    [UpdateChatRoomDto, 'name', 'maxLength', CHAT_LIMITS.roomNameMax],
  ] as const)('%p.%s %s', (dto, field, kind, expected) => {
    expect(constraint(dto, field, kind)).toBe(expected)
  })

  it('keeps the deck constants the generator uses equal to the shared ones', () => {
    expect([MIN_SLIDES, MAX_SLIDES]).toEqual([DECK_LIMITS.slidesMin, DECK_LIMITS.slidesMax])
  })
})
