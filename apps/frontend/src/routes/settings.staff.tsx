import { createFileRoute } from "@tanstack/react-router";
import { Staff } from "@/components/staff/staff";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { t } from "@/lib/i18n";

export const Route = createFileRoute("/settings/staff")({
  head: () => ({ meta: [{ title: `${t("Staff")} · Laundy` }] }),
  component: StaffPage,
});

function StaffPage() {
  return (
    <SettingsFrame>
      {({ shop, membershipId, secondFactor }) => (
        <Staff
          membershipId={membershipId}
          hasSecondFactor={secondFactor}
          timeZone={shop.timeZone}
        />
      )}
    </SettingsFrame>
  );
}
