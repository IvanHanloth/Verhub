-- 事件明细记下上报方的应用版本，供「按版本对比」筛选与分组。
-- 只加在明细表：小时汇总再乘一个自由文本维度会成倍放大行数。
ALTER TABLE "EventRecord" ADD COLUMN "appVersion" TEXT;

-- 历史数据从 User-Agent 回填。SDK 的默认 UA 形如 `verhub-sdk-rust/0.2.9 ZoneDeck/3.2.0`，
-- 应用标识里带着版本。规则须与 src/events/app-version.ts 的 APP_VERSION_IN_USER_AGENT 一致。
UPDATE "EventRecord"
SET "appVersion" = substring("userAgent" from '^verhub-sdk-[a-z]+/[^ ]+ +[^/]+/v?([0-9A-Za-z][0-9A-Za-z.+_-]{0,63})( |$)')
WHERE "userAgent" LIKE 'verhub-sdk-%';

CREATE INDEX "EventRecord_projectKey_appVersion_occurredAt_idx" ON "EventRecord"("projectKey", "appVersion", "occurredAt");
