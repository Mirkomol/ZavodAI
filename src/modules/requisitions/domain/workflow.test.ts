import { describe, expect, it } from "vitest";
import { ROLES, rolesWith } from "@/modules/identity/roles";
import {
  canEdit,
  nextStage,
  requisitionNumber,
  returnTargets,
  type Stage,
  stageBlocker,
  stagePermission,
  WORK_STAGES,
  type WorkflowLine,
} from "./workflow";

const line = (values: Partial<WorkflowLine> = {}): WorkflowLine => ({
  quantity: 5,
  directorQuantity: 5,
  needsDrawing: false,
  drawingCount: 0,
  supplierId: "s",
  unitPrice: 10,
  leadTimeDays: 15,
  ...values,
});

describe("zayavka yöli", () => {
  it("planchidan yetkazishgacha kelishilgan tartibda yuradi", () => {
    const path: Stage[] = ["draft"];
    for (const stage of WORK_STAGES) path.push(nextStage(stage, [line()]));
    expect(path).toEqual(["draft", "director", "engineer", "procurement", "finance", "delivery"]);
  });

  it("har bosqichga javob beradigan kamida bitta rol bor", () => {
    for (const stage of WORK_STAGES) {
      const permission = stagePermission(stage);
      expect(permission && rolesWith(permission).length, stage).toBeGreaterThan(0);
    }
    expect(ROLES.length).toBe(7);
  });

  it("rahbardan keyin miqdor özgarsa unga qaytadi", () => {
    const changed = [line(), line({ quantity: 6 })];
    expect(nextStage("engineer", changed)).toBe("director");
    expect(nextStage("procurement", changed)).toBe("director");
    expect(nextStage("finance", changed)).toBe("director");
    expect(nextStage("director", changed)).toBe("engineer");
  });

  it("bösh zayavka hech qaerga ötmaydi", () => {
    for (const stage of WORK_STAGES) expect(stageBlocker(stage, [])).toBe("emptyRequisition");
  });

  it("chizma faqat nostandart detaldan talab qilinadi", () => {
    expect(stageBlocker("engineer", [line()])).toBeNull();
    expect(stageBlocker("engineer", [line({ needsDrawing: true })])).toBe("drawingMissing");
    expect(stageBlocker("engineer", [line({ needsDrawing: true, drawingCount: 1 })])).toBeNull();
  });

  it("snabjeniye yetkazuvchi, narx va muddatsiz ötkaza olmaydi; nol narx yaroqli", () => {
    expect(stageBlocker("procurement", [line({ supplierId: null })])).toBe("quoteMissing");
    expect(stageBlocker("procurement", [line({ unitPrice: null })])).toBe("quoteMissing");
    expect(stageBlocker("procurement", [line({ leadTimeDays: null })])).toBe("quoteMissing");
    expect(stageBlocker("procurement", [line({ unitPrice: 0 })])).toBeNull();
  });

  it("faqat orqaga qaytariladi", () => {
    expect(returnTargets("draft")).toEqual([]);
    expect(returnTargets("finance")).toEqual(["procurement", "engineer", "director", "draft"]);
    expect(returnTargets("delivery")).toEqual([]);
  });

  it("rahbar va finans miqdorni özgartira olmaydi", () => {
    expect(canEdit("director", "quantity")).toBe(false);
    expect(canEdit("finance", "quantity")).toBe(false);
    expect(canEdit("procurement", "quote")).toBe(true);
  });

  it("raqam körinishi", () => expect(requisitionNumber(7)).toBe("Z-0007"));
});
