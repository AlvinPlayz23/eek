import { Icon, Dark, Light } from "@/components/glaze/icon";
import { Button } from "@/components/glaze/ui/button";
import { setTheme, useTheme } from "@/lib/theme";

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className={className}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      onClick={() => setTheme(next)}
    >
      <Icon icon={theme === "dark" ? Light : Dark} />
    </Button>
  );
}
