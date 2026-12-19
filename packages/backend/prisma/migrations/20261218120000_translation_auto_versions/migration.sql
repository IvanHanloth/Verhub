-- 新版本自动翻译开关，默认关闭。
ALTER TABLE "TranslationConfig" ADD COLUMN "autoTranslateVersions" BOOLEAN NOT NULL DEFAULT false;
