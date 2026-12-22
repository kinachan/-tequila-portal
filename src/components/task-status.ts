import { Circle, CircleCheck, Clock3 } from "lucide-react";
import type { TaskStatus } from "@/types/task";

export const taskStatus = {
  todo: { label: "未着手", icon: Circle, colors: "bg-subtle text-muted" },
  doing: { label: "進行中", icon: Clock3, colors: "bg-amber-soft text-amber-ink" },
  done: { label: "完了", icon: CircleCheck, colors: "bg-green-soft text-green-ink" },
} satisfies Record<TaskStatus, { label: string; icon: typeof Circle; colors: string }>;
