import Link from "next/link";
import { useTranslations } from "next-intl";
import { buttonStyles } from "@/components/ui/button";

export default function NotFound() {
  const t = useTranslations("failure");
  return (
    <div className="grid max-w-prose gap-4 py-8">
      <h1>{t("notFound")}</h1>
      <p>{t("notFoundHint")}</p>
      <div>
        <Link href="/" className={buttonStyles({ variant: "secondary" })}>
          {t("home")}
        </Link>
      </div>
    </div>
  );
}
