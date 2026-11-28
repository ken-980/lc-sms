// /SysAdminSignIn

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

export const SysAdminSignIn = () => {
  const ADMIN_AUTH_TABS: RouteTabItem[] = [
    { label: "Super Admin", to: "/admin", end: true },
    { label: "Sys Admin", to: "/admin/sys-admin" },
  ];

  const handleSysAdminLogin = (credentials: {
    identifier: string;
    password: string;
  }) => {
    // Call Sys Admin login API
    console.log("Sys Admin:", credentials);
  };

  return (
    <main className="flex items-center justify-center min-h-screen bg-background p-6 text-foreground">
      <div className="w-full max-w-md space-y-6">
        <Card className="rounded-md shadow-md border border-border">
          <CardHeader>
            <CardTitle> Log In </CardTitle>
            <CardDescription>Login in as Sys Admin</CardDescription>

            <CardAction className="space-x-4">
              <RouteTabSwitcher tabs={ADMIN_AUTH_TABS} />
            </CardAction>
          </CardHeader>
          <CardContent>
            <AdminSignInForm role="sys-admin" onSubmit={handleSysAdminLogin} />
          </CardContent>
        </Card>
      </div>
    </main>
  );
};
