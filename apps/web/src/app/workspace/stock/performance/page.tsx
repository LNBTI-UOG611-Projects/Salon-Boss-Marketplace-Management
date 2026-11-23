import { redirect } from "next/navigation";

export default function PerformanceGoalsPage() {
  redirect("/workspace/stock/reports?view=performance");
}
