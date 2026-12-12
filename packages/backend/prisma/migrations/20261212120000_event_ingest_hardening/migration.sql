-- 上报侧的防伪造：事件名白名单开关，以及单个来源地址每天能带进来的新匿名标识数。
-- 白名单默认关，既有项目的自动发现行为不变；新标识限额默认 200，0 表示不限。
ALTER TABLE "Project"
  ADD COLUMN "eventAllowlistEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "eventNewIdsPerIpDaily" INTEGER NOT NULL DEFAULT 200;

-- 当天每个来源地址带进来的新匿名标识。地址只存带日期盐的哈希，隔天即无法关联，
-- 行本身由保留期任务在两天后清掉。
CREATE TABLE "EventNewIdentity" (
    "id" TEXT NOT NULL,
    "projectKey" TEXT NOT NULL,
    "dayBucket" INTEGER NOT NULL,
    "ipHash" TEXT NOT NULL,
    "distinctId" TEXT NOT NULL,

    CONSTRAINT "EventNewIdentity_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EventNewIdentity_projectKey_dayBucket_ipHash_distinctId_key" ON "EventNewIdentity"("projectKey", "dayBucket", "ipHash", "distinctId");
CREATE INDEX "EventNewIdentity_dayBucket_idx" ON "EventNewIdentity"("dayBucket");

ALTER TABLE "EventNewIdentity" ADD CONSTRAINT "EventNewIdentity_projectKey_fkey" FOREIGN KEY ("projectKey") REFERENCES "Project"("projectKey") ON DELETE CASCADE ON UPDATE CASCADE;
