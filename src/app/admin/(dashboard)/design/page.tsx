import { getSiteSettings } from "@/lib/db";
import SettingsForm from "./SettingsForm";

export default async function DesignTab() {
  const settings = await getSiteSettings();
  return <SettingsForm initial={settings} />;
}
