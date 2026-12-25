import CoachingAdminPage from "../../../components/CoachingAdminPage";
import { getAdminCoachingData } from "../../../server/coaching-queries";

export default async function AdminCoachingPage() {
  return <CoachingAdminPage data={await getAdminCoachingData()} />;
}
