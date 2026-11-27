import { Link } from "react-router";

export function PortalPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-semibold">Stores Management System</h1>
      <Link to="/login/department-head">Sign in as Department Head</Link>
      <Link to="/login/staff">Sign in as Staff</Link>
    </main>
  );
}