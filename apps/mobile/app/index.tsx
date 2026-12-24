import { Redirect } from "expo-router";
import { auth } from "../src/client";

/** Where the application starts, and where a page the person may not open falls back to. */
export default function Index() {
  const { data } = auth.useSession();
  return <Redirect href={data ? "/calendars" : "/login"} />;
}
