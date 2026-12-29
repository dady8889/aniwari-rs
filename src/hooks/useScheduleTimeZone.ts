import { useUserStore } from "@/hooks/useUserStore";
import { DEFAULT_SCHEDULE_TIME_ZONE } from "@/lib/broadcast";

/** The time zone that the user wants broadcast days to be shown in. */
export const useScheduleTimeZone = () =>
  useUserStore().userStore?.scheduleTimeZone ?? DEFAULT_SCHEDULE_TIME_ZONE;
