import App from "../App";
import { LocaleProvider } from "../components/LocaleProvider";
import { getVipClient } from "../server/vip-auth";

export default async function Page() {
  const isCustomerLoggedIn = Boolean(await getVipClient());
  return <LocaleProvider initialLocale="en"><App isCustomerLoggedIn={isCustomerLoggedIn} /></LocaleProvider>;
}
