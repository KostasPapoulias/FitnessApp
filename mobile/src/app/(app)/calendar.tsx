import { ComingSoon } from "../../components/ComingSoon";
import { CalendarIcon } from "../../components/icons";
import { useT } from "../../i18n";

export default function Screen() {
  const { t } = useT();
  return <ComingSoon title={t("nav.calendar")} icon={<CalendarIcon className="h-12 w-12 text-dark-400" />} />;
}
