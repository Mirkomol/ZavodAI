import { useTranslations } from "next-intl";
import { Field, Input, Select } from "@/components/ui/field";
import { UNITS, type Unit } from "@/modules/catalog/units";

interface ItemFieldsProps {
  suppliers: { id: string; name: string }[];
  categories: string[];
  item?: {
    code: string;
    name: string;
    category: string;
    unit: Unit;
    minStock: number;
    needsDrawing: boolean;
    defaultSupplierId: string | null;
    sapCode: string | null;
  };
}

export function ItemFields({ suppliers, categories, item }: ItemFieldsProps) {
  const t = useTranslations();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("items.code")}>
        {(ids) => <Input {...ids} name="code" required minLength={2} defaultValue={item?.code} />}
      </Field>
      <Field label={t("items.name")}>
        {(ids) => <Input {...ids} name="name" required minLength={2} defaultValue={item?.name} />}
      </Field>
      <Field label={t("items.category")}>
        {(ids) => (
          <>
            <Input
              {...ids}
              name="category"
              required
              minLength={2}
              list="item-categories"
              defaultValue={item?.category}
            />
            <datalist id="item-categories">
              {categories.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </>
        )}
      </Field>
      <Field label={t("items.unit")}>
        {(ids) => (
          <Select {...ids} name="unit" defaultValue={item?.unit ?? "pcs"}>
            {UNITS.map((unit) => (
              <option key={unit} value={unit}>
                {t(`units.${unit}`)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t("items.minStock")}>
        {(ids) => (
          <Input
            {...ids}
            name="minStock"
            type="number"
            min={0}
            step="any"
            required
            defaultValue={item?.minStock ?? 0}
          />
        )}
      </Field>
      <Field label={t("items.supplier")}>
        {(ids) => (
          <Select {...ids} name="defaultSupplierId" defaultValue={item?.defaultSupplierId ?? ""}>
            <option value="">{t("common.notSet")}</option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t("items.sapCode")}>
        {(ids) => <Input {...ids} name="sapCode" defaultValue={item?.sapCode ?? ""} />}
      </Field>
      <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium text-steel-700">
        <input
          type="checkbox"
          name="needsDrawing"
          defaultChecked={item?.needsDrawing}
          className="size-4 accent-blueprint"
        />
        {t("items.needsDrawing")}
      </label>
    </div>
  );
}
