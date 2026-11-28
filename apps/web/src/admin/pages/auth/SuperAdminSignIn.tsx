// superAdminSign

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { NavLink } from "react-router";
import { AdminSignInForm } from "@/admin/components/auth/AdminSignInForm";
import {
  RouteTabSwitcher,
  type RouteTabItem,
} from "@/components/Tabs/RouteTabSwitcher";

export const SuperAdminSignIn = () => {
  const handleSuperAdminLogin = (credentials: {
    identifier: string;
    password: string;
  }) => {
    // Call Sys Admin login API
    console.log("Sys Admin:", credentials);
  };

  const ADMIN_AUTH_TABS: RouteTabItem[] = [
    { label: "Super Admin", to: "/admin", end: true },
    { label: "Sys Admin", to: "/admin/sys-admin" },
  ];

  return (
    <main className="flex items-center justify-center min-h-screen bg-background p-6 text-foreground">
      <div className="w-full max-w-md space-y-6">
        <Card className="rounded-sm shadow-md border border-border">
          <CardHeader>
            <CardTitle> Log In </CardTitle>
            <CardDescription>Login in Super Admin</CardDescription>

            <CardAction className="space-x-4">
              <RouteTabSwitcher tabs={ADMIN_AUTH_TABS} />
            </CardAction>
          </CardHeader>
          <CardContent>
            <AdminSignInForm
              role="super-admin"
              onSubmit={handleSuperAdminLogin}
            />
          </CardContent>
        </Card>
      </div>
    </main>
  );
};
