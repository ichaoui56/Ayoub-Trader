import CoachingSubscriptionsPage from "../../../../components/CoachingSubscriptionsPage";
import { getAdminCoachingData } from "../../../../server/coaching-queries";

export default async function CoachingSubscriptionsRoute() {
  return <CoachingSubscriptionsPage data={await getAdminCoachingData()} />;
}
