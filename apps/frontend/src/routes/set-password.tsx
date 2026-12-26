import { createFileRoute } from "@tanstack/react-router";
import { SetPassword } from "@/components/account/set-password";
import { FrontDoor } from "@/components/brand/front-door";

export const Route = createFileRoute("/set-password")({
  head: () => ({ meta: [{ title: "Choose a password · Laundy" }] }),
  component: SetPasswordPage,
});

function SetPasswordPage() {
  return (
    <FrontDoor>
      <h1 className="text-3xl font-bold">Choose a password</h1>
      <SetPassword />
    </FrontDoor>
  );
}
