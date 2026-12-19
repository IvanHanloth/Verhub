-- 公开内容的修订号。各后端实例轮询它，变化时清空公开读缓存。
CREATE TABLE "ContentRevision" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "txid" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "ContentRevision_pkey" PRIMARY KEY ("id")
);

INSERT INTO "ContentRevision" ("id") VALUES (1);

-- 同一事务只在第一次触发时写入，批量导入或级联删除不会反复更新这一行。
CREATE FUNCTION "bump_content_revision"() RETURNS trigger
LANGUAGE plpgsql
SET search_path FROM CURRENT
AS $$
BEGIN
    UPDATE "ContentRevision" SET "txid" = txid_current()
    WHERE "id" = 1 AND "txid" <> txid_current();
    RETURN NULL;
END;
$$;

-- 推迟到提交时执行：修订号与内容同时可见，且行锁只在提交瞬间持有，
-- 不会与业务语句的行锁交叉形成死锁。
DO $$
DECLARE
    tbl text;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'Project', 'ProjectAlias', 'ProjectLocale', 'ProjectTranslation',
        'Version', 'VersionTranslation',
        'Announcement', 'AnnouncementTranslation',
        'TermsDocument'
    ] LOOP
        EXECUTE format(
            'CREATE CONSTRAINT TRIGGER "content_revision" AFTER INSERT OR UPDATE OR DELETE ON %I '
            'DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "bump_content_revision"()',
            tbl
        );
    END LOOP;
END;
$$;
