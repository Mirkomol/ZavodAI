import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { buttonStyles } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page";
import { AppError } from "@/lib/errors";
import { loadById } from "@/lib/page-params";
import { getImport, reviewImport } from "@/modules/excel/service";
import { requireCtx } from "@/modules/identity/session";
import { discardImportAction } from "../actions";
import { MappingStep } from "./mapping-step";
import { ReviewStep } from "./review-step";

interface ImportPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ kind?: string; sheet?: string; headerRow?: string }>;
}

export default async function ImportPage({ params, searchParams }: ImportPageProps) {
  const ctx = await requireCtx();
  const row = await loadById((await params).id, (id) => getImport(ctx, id));
  const t = await getTranslations();

  // Zayavka boshqa bosqichga ötgan bölsa fayl yöqolmaydi, sababi körsatiladi.
  const review =
    row.status === "review"
      ? await reviewImport(ctx, row.id).catch((error: unknown) => {
          if (error instanceof AppError) return error.code;
          throw error;
        })
      : null;

  return (
    <>
      <PageHeader title={t(`excel.${row.status === "mapping" ? "mapping" : "review"}.title`)}>
        {row.status === "applied" ? null : (
          <ActionForm
            action={discardImportAction}
            submitLabel={t("excel.review.discard")}
            variant="secondary"
          >
            <input type="hidden" name="id" value={row.id} />
          </ActionForm>
        )}
      </PageHeader>
      <p className="-mt-4 mb-6 text-steel-700">
        {row.fileName}
        {row.kind ? `, ${t(`excel.kinds.${row.kind}`)}` : null}
      </p>
      {row.status === "applied" ? (
        <div className="grid justify-items-start gap-4">
          <p>{t("excel.review.done")}</p>
          <Link href={row.resultHref ?? "/excel"} className={buttonStyles()}>
            {t("excel.review.open")}
          </Link>
        </div>
      ) : row.status === "mapping" ? (
        <MappingStep id={row.id} choice={await searchParams} />
      ) : typeof review === "string" ? (
        <p className="text-late">{t(`errors.${review}`)}</p>
      ) : review ? (
        <ReviewStep id={row.id} review={review} />
      ) : null}
    </>
  );
}
