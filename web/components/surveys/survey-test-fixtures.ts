import type { SurveyItem, SurveyResults } from "@/lib/surveys-api"

/** 测试用：含评分、单选、多选、是否、文本的调查数据，按接口返回的形状构造。 */
export function buildSurvey(overrides: Partial<SurveyItem> = {}): SurveyItem {
  return {
    id: "survey-1",
    key: "nps",
    title: "满意度调查",
    description: null,
    status: "draft",
    questions: [
      {
        key: "score",
        type: "rating",
        title: "打几分？",
        description: null,
        required: true,
        min: 0,
        max: 10,
        min_label: "差",
        max_label: null,
      },
      {
        key: "features",
        type: "multiple_choice",
        title: "常用哪些功能？",
        description: "可多选",
        required: false,
        options: [
          { key: "sync", label: "同步" },
          { key: "export", label: "导出" },
        ],
        shuffle: true,
        max_selections: 2,
      },
      {
        key: "comment",
        type: "text",
        title: "还有什么建议？",
        description: null,
        required: false,
        max_length: 300,
        placeholder: "随便写写",
      },
    ],
    trigger: { type: "manual", event: null, count: 1, properties: null, delay_seconds: 0 },
    platforms: [],
    min_comparable_version: null,
    max_comparable_version: null,
    locales: [],
    countries: [],
    sample_percent: 100,
    max_responses: null,
    starts_at: null,
    ends_at: null,
    response_count: 0,
    questions_locked: false,
    translations: [],
    published_at: null,
    created_at: 1774076400,
    updated_at: 1774076400,
    ...overrides,
  }
}

export function buildResults(overrides: Partial<SurveyResults> = {}): SurveyResults {
  return {
    survey_id: "survey-1",
    total_responses: 20,
    shown: 80,
    dismissed: 30,
    questions: [
      {
        key: "score",
        type: "rating",
        title: "打几分？",
        answered: 20,
        average: 8.256,
        nps: 45,
        distribution: [
          { value: 9, label: "9", count: 5 },
          { value: 10, label: "10", count: 15 },
        ],
      },
      {
        key: "comment",
        type: "text",
        title: "还有什么建议？",
        answered: 1,
        average: null,
        nps: null,
        distribution: [],
      },
    ],
    dimensions: {
      platforms: [{ value: "windows", count: 12 }],
      app_versions: [{ value: "2.1.0", count: 20 }],
      countries: [{ value: "CN", label: "中国", count: 18 }],
    },
    ...overrides,
  }
}
