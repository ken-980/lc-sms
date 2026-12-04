// import { ThemeSwitcher } from "@/components/theme-switcher";
// import { Button } from "@/components/ui/button";
// import {
//   Card,
//   CardContent,
//   CardDescription,
//   CardHeader,
//   CardTitle,
// } from "@/components/ui/card";

// export default function App() {
//   return (
//     <main className="min-h-screen bg-background p-6 text-foreground">
//       <div className="mx-auto max-w-xl space-y-6">
//         <ThemeSwitcher />

//         <Card className="rounded-sm">
//           <CardHeader>
//             <CardTitle>Welcome</CardTitle>

//             <CardDescription>
//               Your custom green theme supports light and dark modes.
//             </CardDescription>
//           </CardHeader>

//           <CardContent className="space-y-6">
//             <div className="flex flex-wrap gap-3">
//               <Button>Get started</Button>

//               <Button variant="outline">
//                 Secondary
//               </Button>
//             </div>

//             <div className="rounded-md bg-success p-3 text-success-foreground">
//               Your theme is configured.
//             </div>
//           </CardContent>
//         </Card>
//       </div>
//     </main>
//   );
// }

import { RouterProvider } from "react-router";
import { router } from "@/router";
import { ThemeProvider } from "@/components/theme-provider"; // Your existing provider
import { Toaster } from "./components/ui/toast";

export function App() {
  return (
    <ThemeProvider>
      <RouterProvider router={router} />
      <Toaster />
    </ThemeProvider>
  );
}

export default App;
