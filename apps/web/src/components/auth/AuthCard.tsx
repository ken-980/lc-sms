import * as React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { RouteTabSwitcher, type RouteTabItem } from "../Tabs/RouteTabSwitcher";

export interface AuthCardProps {
  description: string;
  tabs: RouteTabItem[];
  children: React.ReactNode;
}

export const AuthCard = ({ description, tabs, children }: AuthCardProps) => {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="w-full max-w-xl">
        <Card className="rounded-md border-border shadow-md dark:shadow-none">
          <CardHeader className="space-y-4">
            <div className="flex flex-col space-y-2">
              {/* Left-aligned transparent emblem + adaptive HTML text */}
              <div className="flex items-center gap-3">
                <img
                  src="/logo/lc-logo-emblem.png"
                  alt="Lands Commission Crest"
                  className="h-11 w-auto object-contain"
                />
                <div className="leading-tight">
                  <span className="block text-base font-bold tracking-tight text-foreground/90">
                    Lands
                  </span>
                  <span className="block text-base font-bold tracking-tight text-foreground/90">
                    Commission
                  </span>
                </div>
              </div>

              <CardTitle className="sr-only">
                Lands Commission Portal Login
              </CardTitle>
              <CardDescription>
                Log into the{" "}
                <span className="font-medium text-primary">{description}</span>
              </CardDescription>
            </div>

            <RouteTabSwitcher tabs={tabs} />
          </CardHeader>

          <CardContent>{children}</CardContent>
        </Card>
      </div>
    </main>
  );
};
