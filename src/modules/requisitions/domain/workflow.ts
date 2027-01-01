import { daysBetween } from "@/lib/dates";
import type { ErrorCode } from "@/lib/errors";
import type { Permission } from "@/modules/identity/roles";

/** Zayavka yöli. Tartibni yoki mas'ulni özgartirish uchun faqat shu faylni tahrirlash kifoya. */
export const STAGES = [
  "draft",
  "director",
  "engineer",
  "procurement",
  "finance",
  "delivery",
  "completed",
  "cancelled",
] as const;
export type Stage = (typeof STAGES)[number];

/** Odam qarori kutiladigan bosqichlar, ketma-ket. */
export const WORK_STAGES = ["draft", "director", "engineer", "procurement", "finance"] as const;
export type WorkStage = (typeof WORK_STAGES)[number];

const STAGE_PERMISSION: Record<WorkStage, Permission> = {
  draft: "requisitions.create",
  director: "requisitions.approveDirector",
  engineer: "requisitions.approveEngineer",
  procurement: "requisitions.approveProcurement",
  finance: "requisitions.approveFinance",
};

const NEXT: Record<WorkStage, Stage> = {
  draft: "director",
  director: "engineer",
  engineer: "procurement",
  procurement: "finance",
  finance: "delivery",
};

export function isWorkStage(stage: Stage): stage is WorkStage {
  return (WORK_STAGES as readonly Stage[]).includes(stage);
}

export function stagePermission(stage: Stage): Permission | null {
  return isWorkStage(stage) ? STAGE_PERMISSION[stage] : null;
}

export interface WorkflowLine {
  quantity: number;
  /** Rahbar oxirgi marta tasdiqlagan miqdor. */
  directorQuantity: number | null;
  needsDrawing: boolean;
  drawingCount: number;
  supplierId: string | null;
  unitPrice: number | null;
  leadTimeDays: number | null;
}

/** Rahbar tasdiqlagandan keyin miqdor özgarsa, pul sarfi ham özgaradi: qayta tasdiq kerak. */
export function needsReapproval(lines: WorkflowLine[]): boolean {
  return lines.some((line) => line.quantity !== line.directorQuantity);
}

export function nextStage(stage: WorkStage, lines: WorkflowLine[]): Stage {
  const pastDirector = stage === "engineer" || stage === "procurement" || stage === "finance";
  return pastDirector && needsReapproval(lines) ? "director" : NEXT[stage];
}

/** Bosqichdan ötishga xalaqit berayotgan sabab, yöq bölsa null. */
export function stageBlocker(stage: WorkStage, lines: WorkflowLine[]): ErrorCode | null {
  if (lines.length === 0) return "emptyRequisition";
  if (stage === "engineer" && lines.some((line) => line.needsDrawing && line.drawingCount === 0)) {
    return "drawingMissing";
  }
  if (
    stage === "procurement" &&
    lines.some((line) => !line.supplierId || line.unitPrice === null || !line.leadTimeDays)
  ) {
    return "quoteMissing";
  }
  return null;
}

/** Qaytarish mumkin bölgan oldingi bosqichlar, eng yaqini birinchi. */
export function returnTargets(stage: Stage): WorkStage[] {
  if (!isWorkStage(stage)) return [];
  return WORK_STAGES.slice(0, WORK_STAGES.indexOf(stage)).reverse();
}

/** Planchi öz loyihasini, rahbar esa oldiga kelgan zayavkani bekor qila oladi. */
export function canCancel(stage: Stage): boolean {
  return stage === "draft" || stage === "director";
}

export type LineField = "quantity" | "quote" | "drawing" | "list";

const EDITABLE: Record<Stage, readonly LineField[]> = {
  draft: ["list", "quantity"],
  director: [],
  engineer: ["quantity", "drawing"],
  procurement: ["quantity", "quote"],
  finance: [],
  delivery: [],
  completed: [],
  cancelled: [],
};

export function canEdit(stage: Stage, field: LineField): boolean {
  return EDITABLE[stage].includes(field);
}

/** Bosqichda necha kun turgani. Faqat odam qarorini kutayotgan zayavka "tiqilib qolishi" mumkin. */
export function stageWait(stage: Stage, enteredOn: string, today: string, stuckDays: number) {
  const days = daysBetween(enteredOn, today);
  return { days, stuck: isWorkStage(stage) && days > stuckDays };
}

export const requisitionNumber = (sequence: number) => `Z-${String(sequence).padStart(4, "0")}`;
