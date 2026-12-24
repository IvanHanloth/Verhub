import { PartialType } from "@nestjs/mapped-types"

import { CreateSurveyDto } from "./create-survey.dto"

/** 部分更新。不可空的字段传 null 会被拒绝，而不是当作没传。 */
export class UpdateSurveyDto extends PartialType(CreateSurveyDto, { skipNullProperties: false }) {}
