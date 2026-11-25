import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/theme-provider";

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="Color theme"
      className="flex flex-wrap gap-2"
    >
      {(["light", "dark", "system"] as const).map((option) => (
        <Button
          key={option}
          type="button"
          variant={theme === option ? "default" : "outline"}
          aria-pressed={theme === option}
          onClick={() => setTheme(option)}
        >
          {option.charAt(0).toUpperCase() + option.slice(1)}
        </Button>
      ))}
    </div>
  );
}