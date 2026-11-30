import { useActionData, Form } from "react-router";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AdminSignInForm } from "@/admin/components/auth/AdminSignInForm";
import {
  RouteTabSwitcher,
  type RouteTabItem,
} from "@/components/Tabs/RouteTabSwitcher";

export const SuperAdminSignIn = () => {
  const actionData = useActionData() as { error?: string } | undefined;

  const ADMIN_AUTH_TABS: RouteTabItem[] = [
    { label: "Super Admin", to: "/admin", end: true },
    { label: "Sys Admin", to: "/admin/sys-admin" },
  ];

  return (
    <main className="flex items-center justify-center min-h-screen bg-background p-6 text-foreground">
      <div className="w-full max-w-md space-y-6">
        <Card className="rounded-sm shadow-md border border-border">
          <CardHeader>
            <CardTitle>Log In</CardTitle>
            <CardDescription>Login as Super Admin</CardDescription>
            <CardAction className="space-x-4">
              <RouteTabSwitcher tabs={ADMIN_AUTH_TABS} />
            </CardAction>
          </CardHeader>
          <CardContent>
            {/* React Router Form submits to the route action */}
            <Form method="post" className="space-y-4">
              <input type="hidden" name="roleType" value="super-admin" />
              <AdminSignInForm role="super-admin" />
              {actionData?.error && (
                <p className="text-sm font-medium text-destructive">
                  {actionData.error}
                </p>
              )}
            </Form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
};
