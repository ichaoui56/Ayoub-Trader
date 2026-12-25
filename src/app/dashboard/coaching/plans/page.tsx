import CoachingPlansPage from "../../../../components/CoachingPlansPage";
import { getAdminCoachingData } from "../../../../server/coaching-queries";

export default async function CoachingPlansRoute() {
  const { plans } = await getAdminCoachingData();
  return <CoachingPlansPage plans={plans} />;
}