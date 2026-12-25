import CoachingSessionHistoryPage from "../../../../components/CoachingSessionHistoryPage";
import { getAdminCoachingData } from "../../../../server/coaching-queries";

export default async function CoachingSessionHistoryRoute() {
  return <CoachingSessionHistoryPage data={await getAdminCoachingData()} />;
}
