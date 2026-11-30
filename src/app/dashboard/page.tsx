import { getWorkspaceOverview } from "../../server/workspace-overview";
import WorkspaceOverview from "../../components/WorkspaceOverview";

export default async function DashboardOverviewPage({ searchParams }: { searchParams: Promise<{ period?: string; room?: string; currency?: string }> }) {
  await searchParams;
  return <WorkspaceOverview overview={await getWorkspaceOverview()} />;
}
