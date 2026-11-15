import { SetupNotice, AccountNotice } from "@/components/notices";
import { PluginHost } from "@/plugins/plugin-host";

export default function Overview({ demo = false }: { demo?: boolean }) {
  return (
    <div className="space-y-6">
      {demo && <AccountNotice />}
      {!demo && <SetupNotice />}
      <PluginHost variant="dashboard" readOnly={demo} />
      {!demo && <AccountNotice />}
    </div>
  );
}
