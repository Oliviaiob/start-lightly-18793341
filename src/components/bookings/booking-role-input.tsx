import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BOOKING_ROLE_OPTIONS, OTHER_ROLE_PREFIX } from "@/lib/booking-roles";

export function BookingRoleInput({ value, onChange, label = "Qualification or role required" }: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const known = value === "__none__" || BOOKING_ROLE_OPTIONS.some((option) => option.value === value);
  const other = !known;
  const customText = value.startsWith(OTHER_ROLE_PREFIX) ? value.slice(OTHER_ROLE_PREFIX.length) : value;

  return (
    <div className="min-w-0 space-y-2">
      <Select value={other ? "__other__" : value} onValueChange={(next) => onChange(next === "__other__" ? OTHER_ROLE_PREFIX : next)}>
        <SelectTrigger aria-label={label} className="h-10 w-full min-w-0 [&>span]:truncate"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="__none__">— Any —</SelectItem>
          {BOOKING_ROLE_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
          <SelectItem value="__other__">Other</SelectItem>
        </SelectContent>
      </Select>
      {other && <Input aria-label={`${label} — Other`} value={customText} onChange={(event) => onChange(OTHER_ROLE_PREFIX + event.target.value)} placeholder="Please specify the role" className="h-10" />}
    </div>
  );
}