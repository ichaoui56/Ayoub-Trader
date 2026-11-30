import { getWorkspaceOverview } from "../../../server/workspace-overview";
import WorkspaceOverview from "../../../components/WorkspaceOverview";

export default async function AnalyticsPage() {
  return <WorkspaceOverview overview={await getWorkspaceOverview()} />;
}