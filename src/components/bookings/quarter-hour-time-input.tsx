import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { QUARTER_HOUR_MINUTES, TIME_HOURS, updateQuarterHourTime } from "@/lib/quarter-hour-time";
import { cn } from "@/lib/utils";

export function QuarterHourTimeInput({ value, onChange, label, compact = false }: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  compact?: boolean;
}) {
  const [hour = "", minute = ""] = value.split(":");
  const triggerClass = cn("min-w-0 px-2", compact ? "h-8 text-xs" : "h-10");

  return (
    <div role="group" aria-label={label} className="grid min-w-[124px] grid-cols-[1fr_auto_1fr] items-center gap-1">
      <Select value={hour} onValueChange={(next) => onChange(updateQuarterHourTime(value, "hour", next))}>
        <SelectTrigger aria-label={`${label} hours`} className={triggerClass}><SelectValue placeholder="HH" /></SelectTrigger>
        <SelectContent>{TIME_HOURS.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent>
      </Select>
      <span className="text-muted-foreground" aria-hidden="true">:</span>
      <Select value={minute} onValueChange={(next) => onChange(updateQuarterHourTime(value, "minute", next))}>
        <SelectTrigger aria-label={`${label} minutes`} className={triggerClass}><SelectValue placeholder="MM" /></SelectTrigger>
        <SelectContent>{QUARTER_HOUR_MINUTES.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}