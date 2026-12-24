import type { Metadata } from "next"

import { SurveysDashboard } from "@/components/surveys/surveys-dashboard"

export const metadata: Metadata = {
  title: "快速调查",
}

export default function DashboardSurveysPage() {
  return <SurveysDashboard />
}
