import { ComingSoon } from "../../components/ComingSoon";
import { DumbbellIcon } from "../../components/icons";
import { useT } from "../../i18n";

export default function Screen() {
  const { t } = useT();
  return <ComingSoon title={t("nav.plan")} icon={<DumbbellIcon className="h-12 w-12 text-dark-400" />} />;
}
