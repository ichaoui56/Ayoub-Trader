import CustomerCoachingRedesign from "../../../components/CustomerCoachingRedesign";
import { getCustomerCoachingData } from "../../../server/coaching-queries";

export default async function CoachingPage() {
  return <CustomerCoachingRedesign data={await getCustomerCoachingData()} />;
}
