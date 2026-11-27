import { Form, Outlet, useLoaderData } from "react-router";

import { ThemeSwitcher } from "@/components/theme-switcher";
import { Button } from "@/components/ui/button";
import type { SessionUser } from "@/features/auth/api/auth.api";

function ProtectedLayout({ logoutPath }: { logoutPath: string }) {
  const user = useLoaderData() as SessionUser;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex items-center justify-between border-b border-border px-6 py-3">
        <p className="font-medium">{user.fullName}</p>
        <div className="flex items-center gap-3">
          <ThemeSwitcher />
          <Form method="post" action={logoutPath}>
            <Button type="submit" variant="outline">
              Sign out
            </Button>
          </Form>
        </div>
      </header>
      <main className="p-6">
        <Outlet />
      </main>
    </div>
  );
}

export const UserLayout = () => <ProtectedLayout logoutPath="/logout" />;
export const AdminLayout = () => <ProtectedLayout logoutPath="/admin/logout" />;