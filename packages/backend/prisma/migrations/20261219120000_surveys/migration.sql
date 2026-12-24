-- 快速调查：定义、译文与答卷。
CREATE TYPE "SurveyStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'ENDED');

CREATE TYPE "SurveyTrigger" AS ENUM ('MANUAL', 'STARTUP', 'EVENT');

ALTER TYPE "PublicEndpoint" ADD VALUE 'SURVEY_LIST';
ALTER TYPE "PublicEndpoint" ADD VALUE 'SURVEY_SUBMIT';

ALTER TABLE "Project" ADD COLUMN "surveyCooldownDays" INTEGER NOT NULL DEFAULT 7;

CREATE TABLE "Survey" (
    "id" TEXT NOT NULL,
    "projectKey" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "SurveyStatus" NOT NULL DEFAULT 'DRAFT',
    "questions" JSONB NOT NULL,
    "trigger" "SurveyTrigger" NOT NULL DEFAULT 'MANUAL',
    "triggerEvent" TEXT,
    "triggerCount" INTEGER NOT NULL DEFAULT 1,
    "triggerProperties" JSONB,
    "delaySeconds" INTEGER NOT NULL DEFAULT 0,
    "platforms" "Platform"[] DEFAULT ARRAY[]::"Platform"[],
    "minComparableVersion" TEXT,
    "maxComparableVersion" TEXT,
    "minComparableVersionSort" TEXT,
    "maxComparableVersionSort" TEXT,
    "locales" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "countries" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "samplePercent" INTEGER NOT NULL DEFAULT 100,
    "maxResponses" INTEGER,
    "startsAt" INTEGER,
    "endsAt" INTEGER,
    "publishedAt" INTEGER,
    "createdAt" INTEGER NOT NULL DEFAULT CAST(EXTRACT(EPOCH FROM now()) AS INTEGER),
    "updatedAt" INTEGER NOT NULL DEFAULT CAST(EXTRACT(EPOCH FROM now()) AS INTEGER),

    CONSTRAINT "Survey_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SurveyTranslation" (
    "surveyId" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "questions" JSONB,
    "createdAt" INTEGER NOT NULL DEFAULT CAST(EXTRACT(EPOCH FROM now()) AS INTEGER),
    "updatedAt" INTEGER NOT NULL DEFAULT CAST(EXTRACT(EPOCH FROM now()) AS INTEGER),

    CONSTRAINT "SurveyTranslation_pkey" PRIMARY KEY ("surveyId","locale")
);

CREATE TABLE "SurveyResponse" (
    "id" TEXT NOT NULL,
    "surveyId" TEXT NOT NULL,
    "projectKey" TEXT NOT NULL,
    "distinctId" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "locale" TEXT,
    "appVersion" TEXT,
    "platform" "Platform",
    "platformVersion" TEXT,
    "countryCode" TEXT,
    "countryName" TEXT,
    "regionName" TEXT,
    "createdAt" INTEGER NOT NULL DEFAULT CAST(EXTRACT(EPOCH FROM now()) AS INTEGER),

    CONSTRAINT "SurveyResponse_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Survey_projectKey_status_idx" ON "Survey"("projectKey", "status");

CREATE UNIQUE INDEX "Survey_projectKey_key_key" ON "Survey"("projectKey", "key");

CREATE INDEX "SurveyResponse_surveyId_createdAt_idx" ON "SurveyResponse"("surveyId", "createdAt");

CREATE INDEX "SurveyResponse_projectKey_distinctId_idx" ON "SurveyResponse"("projectKey", "distinctId");

CREATE UNIQUE INDEX "SurveyResponse_surveyId_distinctId_key" ON "SurveyResponse"("surveyId", "distinctId");

ALTER TABLE "Survey" ADD CONSTRAINT "Survey_projectKey_fkey" FOREIGN KEY ("projectKey") REFERENCES "Project"("projectKey") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SurveyTranslation" ADD CONSTRAINT "SurveyTranslation_surveyId_fkey" FOREIGN KEY ("surveyId") REFERENCES "Survey"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SurveyResponse" ADD CONSTRAINT "SurveyResponse_surveyId_fkey" FOREIGN KEY ("surveyId") REFERENCES "Survey"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SurveyResponse" ADD CONSTRAINT "SurveyResponse_projectKey_fkey" FOREIGN KEY ("projectKey") REFERENCES "Project"("projectKey") ON DELETE CASCADE ON UPDATE CASCADE;

-- 调查定义会出现在公开响应里，变更时要推进公开内容的修订号；答卷不会，故不挂。
CREATE CONSTRAINT TRIGGER "content_revision" AFTER INSERT OR UPDATE OR DELETE ON "Survey"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "bump_content_revision"();

CREATE CONSTRAINT TRIGGER "content_revision" AFTER INSERT OR UPDATE OR DELETE ON "SurveyTranslation"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "bump_content_revision"();
