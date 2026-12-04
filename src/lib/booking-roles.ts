export const BOOKING_ROLE_OPTIONS = [
  { value: "level_2", label: "Level 2" },
  { value: "level_3", label: "Level 3" },
  { value: "room_leader", label: "Room Leader" },
  { value: "deputy_manager", label: "Deputy Manager" },
  { value: "manager", label: "Manager" },
  { value: "unqualified", label: "Unqualified" },
  { value: "nursery_practitioner", label: "Nursery Practitioner" },
  { value: "early_years_teacher", label: "Early Years Teacher" },
  { value: "primary_teacher", label: "Primary Teacher" },
  { value: "secondary_teacher", label: "Secondary Teacher" },
  { value: "teaching_assistant", label: "Teaching Assistant" },
  { value: "higher_level_teaching_assistant", label: "Higher Level Teaching Assistant" },
  { value: "learning_support_assistant", label: "Learning Support Assistant" },
  { value: "send_practitioner", label: "SEND Practitioner" },
  { value: "send_teacher", label: "SEND Teacher" },
  { value: "senco", label: "SENCO" },
  { value: "nanny", label: "Nanny" },
  { value: "maternity_nurse", label: "Maternity Nurse" },
  { value: "tutor", label: "Tutor" },
  { value: "pastoral_support_worker", label: "Pastoral Support Worker" },
  { value: "behaviour_support_worker", label: "Behaviour Support Worker" },
  { value: "childrens_therapist", label: "Children’s Therapist" },
  { value: "sports_coach", label: "Sports Coach" },
  { value: "activity_leader", label: "Activity Leader" },
  { value: "workshop_facilitator", label: "Workshop Facilitator" },
  { value: "trainer", label: "Trainer" },
];

export const OTHER_ROLE_PREFIX = "__other__:";

export function bookingRoleToStorage(value: string): string | null {
  if (value === "__none__") return null;
  const role = value.startsWith(OTHER_ROLE_PREFIX) ? value.slice(OTHER_ROLE_PREFIX.length).trim() : value;
  if (!role) throw new Error("Enter a role for Other");
  return role;
}