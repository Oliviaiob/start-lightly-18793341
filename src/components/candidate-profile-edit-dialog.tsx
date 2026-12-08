import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PROFILE_TEXT_FIELDS, profileEditValues, type ProfileEdit } from "@/lib/candidate-profile-edit";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export function CandidateProfileEditDialog({ candidate, isPerm, isTemp, onClose, onSaved }: {
  candidate: ProfileEdit & { id: string };
  isPerm: boolean;
  isTemp: boolean;
  onClose: () => void;
  onSaved: (values: ProfileEdit) => void;
}) {
  const [draft, setDraft] = useState(() => profileEditValues(candidate));
  const [saving, setSaving] = useState(false);
  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const values = profileEditValues(draft);
      // Leave type-specific pay fields untouched when they aren't shown in this form.
      const { expected_salary, hourly_rate, ...shared } = values;
      const { data, error } = await supabase.from("candidates")
        .update({ ...shared, ...(isPerm ? { expected_salary } : {}), ...(isTemp ? { hourly_rate } : {}) })
        .eq("id", candidate.id).select("*").single();
      if (error) throw error;
      if (!data) throw new Error("Candidate could not be updated. Please check your access and try again.");
      onSaved(profileEditValues(data));
      toast.success("Candidate details saved");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (error as { message?: string })?.message || "Couldn't save candidate details");
    } finally {
      setSaving(false);
    }
  };
  const inputClass = "w-full h-9 rounded-lg border bg-background px-3 text-sm";
  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Edit candidate</DialogTitle>
          <DialogDescription>Update contact details, personal information and qualifications.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-5">
          <fieldset disabled={saving} className="grid grid-cols-1 sm:grid-cols-2 gap-4 disabled:opacity-60">
            {PROFILE_TEXT_FIELDS.map(([key, label, type]) => (
              <div key={key} className="space-y-1">
                <label htmlFor={`edit-${key}`} className="text-xs font-medium text-muted-foreground">{label}</label>
                <Input id={`edit-${key}`} type={type} value={draft[key] ?? ""}
                  onChange={event => setDraft(prev => ({ ...prev, [key]: event.target.value }))} />
              </div>
            ))}
            <div className="space-y-1">
              <label htmlFor="edit-qualification" className="text-xs font-medium text-muted-foreground">Qualification level</label>
              <select id="edit-qualification" className={inputClass} value={draft.qualification_level ?? ""}
                onChange={event => setDraft(prev => ({ ...prev, qualification_level: event.target.value || null }))}>
                <option value="">— Select —</option>
                {[["unqualified", "Unqualified"], ["level_2", "Level 2"], ["level_3", "Level 3"], ["room_leader", "Room Leader"], ["deputy_manager", "Deputy Manager"], ["manager", "Manager"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                {draft.qualification_level && !["unqualified", "level_2", "level_3", "room_leader", "deputy_manager", "manager"].includes(draft.qualification_level) && <option value={draft.qualification_level}>{draft.qualification_level}</option>}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="edit-drives" className="text-xs font-medium text-muted-foreground">Has vehicle</label>
              <select id="edit-drives" className={inputClass} value={draft.drives === null ? "" : draft.drives ? "yes" : "no"}
                onChange={event => setDraft(prev => ({ ...prev, drives: event.target.value === "" ? null : event.target.value === "yes" }))}>
                <option value="">— Select —</option><option value="yes">Yes</option><option value="no">No</option>
              </select>
            </div>
            {([...(isPerm ? [["expected_salary", "Expected salary (£)"]] : []), ...(isTemp ? [["hourly_rate", "Hourly rate (£)"]] : [])] as ["expected_salary" | "hourly_rate", string][]).map(([key, label]) => (
              <div key={key} className="space-y-1">
                <label htmlFor={`edit-${key}`} className="text-xs font-medium text-muted-foreground">{label}</label>
                <Input id={`edit-${key}`} type="number" step="any" value={draft[key] ?? ""}
                  onChange={event => setDraft(prev => ({ ...prev, [key]: event.target.value === "" ? null : Number(event.target.value) }))} />
              </div>
            ))}
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="edit-languages" className="text-xs font-medium text-muted-foreground">Languages (comma-separated)</label>
              <Input id="edit-languages" value={draft.languages?.join(",") ?? ""}
                onChange={event => setDraft(prev => ({ ...prev, languages: event.target.value ? event.target.value.split(",") : null }))} />
            </div>
            {([["qualifications_text", "Qualification details"], ["experience_summary", "Experience summary"], ["profile_summary", "Profile summary"]] as const).map(([key, label]) => (
              <div key={key} className="space-y-1 sm:col-span-2">
                <label htmlFor={`edit-${key}`} className="text-xs font-medium text-muted-foreground">{label}</label>
                <Textarea id={`edit-${key}`} value={draft[key] ?? ""} rows={3}
                  onChange={event => setDraft(prev => ({ ...prev, [key]: event.target.value }))} />
              </div>
            ))}
          </fieldset>
          <div className="flex justify-end gap-2">
            <button type="button" disabled={saving} onClick={onClose} className="h-9 px-4 rounded-full border text-sm hover:bg-muted disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={saving} className="h-9 px-4 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-50">{saving ? "Saving…" : "Save changes"}</button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
