import { redirect } from "next/navigation";

export default function GoalHistoryAnalyticsPage() {
  redirect("/workspace/stock/reports?view=history");
}
