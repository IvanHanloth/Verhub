import { SurveyStatus } from "@prisma/client"

export const SURVEY_STATUS_VALUES = ["draft", "active", "paused", "ended"] as const
export type SurveyStatusValue = (typeof SURVEY_STATUS_VALUES)[number]

const TRANSITIONS: Record<SurveyStatus, SurveyStatus[]> = {
  DRAFT: [SurveyStatus.ACTIVE],
  ACTIVE: [SurveyStatus.PAUSED, SurveyStatus.ENDED],
  PAUSED: [SurveyStatus.ACTIVE, SurveyStatus.ENDED],
  ENDED: [SurveyStatus.ACTIVE],
}

/** 是否允许从 from 切到 to；同状态视为允许的无操作。 */
export function canTransition(from: SurveyStatus, to: SurveyStatus): boolean {
  return from === to || TRANSITIONS[from].includes(to)
}

/** 对外的小写取值转数据库枚举。 */
export function toSurveyStatus(value: SurveyStatusValue): SurveyStatus {
  return value.toUpperCase() as SurveyStatus
}

/** 数据库枚举转对外的小写取值。 */
export function fromSurveyStatus(status: SurveyStatus): SurveyStatusValue {
  return status.toLowerCase() as SurveyStatusValue
}
