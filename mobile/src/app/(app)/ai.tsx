import { ComingSoon } from "../../components/ComingSoon";
import { SparkleIcon } from "../../components/icons";
import { useT } from "../../i18n";

export default function Screen() {
  const { t } = useT();
  return <ComingSoon title={t("nav.ai")} icon={<SparkleIcon className="h-12 w-12 text-dark-400" />} />;
}
