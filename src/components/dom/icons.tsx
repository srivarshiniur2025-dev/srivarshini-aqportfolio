import {
  AppWindow,
  BookOpen,
  Brain,
  Code,
  Database,
  Film,
  FlaskConical,
  Layers,
  Lightbulb,
  Monitor,
  Palette,
  PersonStanding,
  ShieldAlert,
  Target,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  "app-window": AppWindow,
  "book-open": BookOpen,
  brain: Brain,
  code: Code,
  database: Database,
  film: Film,
  "flask-conical": FlaskConical,
  layers: Layers,
  lightbulb: Lightbulb,
  monitor: Monitor,
  palette: Palette,
  "person-standing": PersonStanding,
  "shield-alert": ShieldAlert,
  target: Target,
  "trending-up": TrendingUp,
  users: Users,
};

export function SpecIcon({ name, size = 28, strokeWidth = 1.5 }: { name: string; size?: number; strokeWidth?: number }) {
  const I = ICONS[name] ?? AppWindow;
  return <I size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
}
