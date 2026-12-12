import { IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min } from "class-validator"

import { MaxJsonBytes, PUBLIC_JSON_FIELD_MAX_BYTES } from "../../common/max-json-bytes.validator"

export class UploadLogDto {
  @IsInt()
  @Min(0)
  @Max(3)
  level!: number

  @IsString()
  @MaxLength(4096)
  content!: string

  @IsOptional()
  @IsObject()
  @MaxJsonBytes(PUBLIC_JSON_FIELD_MAX_BYTES)
  device_info?: Record<string, unknown>

  @IsOptional()
  @IsObject()
  @MaxJsonBytes(PUBLIC_JSON_FIELD_MAX_BYTES)
  custom_data?: Record<string, unknown>
}
