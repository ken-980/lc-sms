import { Form, useActionData, useNavigation } from "react-router";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { LoginActionData } from "../route-handlers";

export function LoginPage() {
  const data = useActionData() as LoginActionData | undefined;
  const navigation = useNavigation();
  const submitting = navigation.state === "submitting";

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Stores Management System</CardTitle>
          <CardDescription>
            Lands Commission of Ghana. Sign in to continue.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <Form method="post" className="space-y-4" noValidate>
            {data?.formError && (
              <Alert variant="destructive">
                <AlertDescription>{data.formError}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="identifier">Username, email, or staff ID</Label>
              <Input
                id="identifier"
                name="identifier"
                autoComplete="username"
                autoFocus
                aria-invalid={!!data?.fieldErrors?.identifier}
              />
              {data?.fieldErrors?.identifier && (
                <p className="text-sm text-destructive">
                  {data.fieldErrors.identifier[0]}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                aria-invalid={!!data?.fieldErrors?.password}
              />
              {data?.fieldErrors?.password && (
                <p className="text-sm text-destructive">
                  {data.fieldErrors.password[0]}
                </p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Signing in..." : "Sign in"}
            </Button>
          </Form>
        </CardContent>
      </Card>
    </main>
  );
}