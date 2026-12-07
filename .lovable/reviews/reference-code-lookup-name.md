# Reference code lookup: add the candidate's name

## What the referee site calls

`POST https://ltpsljknjenpomsxixlx.supabase.co/functions/v1/receive-reference`

The Burro Jobs Hub code-entry page (`/references/code`) sends a lookup when a referee
submits their code and name:

```json
{ "code": "8B8660", "name_check": "Ref 3" }
```

## Observed responses (checked 2026-12-07)

Lookup, valid code and matching name — **200**:

```json
{ "ref_type": "character", "referee_name": "Ref 3", "success": true }
```

Wrong name — **422**:

```json
{ "error": "name_mismatch", "message": "The name you entered does not match our records." }
```

Unknown code — **400**:

```json
{ "error": "Code not found" }
```

The response has no candidate name, so the Jobs Hub form falls back to "the candidate".

## Required change

The lookup reply must also carry the candidate's given and family name:

```json
{
  "ref_type": "character",
  "referee_name": "Ref 3",
  "success": true,
  "candidate_first_name": "Olivia",
  "candidate_last_name": "Testing App"
}
```

`src/lib/references.ts` in the Jobs Hub already reads `candidate_first_name` and
`candidate_last_name` (it also accepts a nested `candidates` object or `candidate_name`),
and its tests assert this shape. Nothing on the site side needs changing.

Sketch of the server-side edit — look the candidate up with the reference and include
both names in the success reply:

```ts
const { data: ref } = await supabase
  .from("references")
  .select("id, ref_type, referee_name, status, candidate_id, candidates(first_name, last_name)")
  .eq("short_code", code)
  .maybeSingle();

// ... existing name_check / already_submitted checks unchanged ...

return json({
  success: true,
  ref_type: ref.ref_type,
  referee_name: ref.referee_name,
  candidate_first_name: ref.candidates?.first_name ?? null,
  candidate_last_name: ref.candidates?.last_name ?? null,
});
```

Validation, name matching, duplicate handling and the answer-submission path must stay
exactly as they are.

## Current blocker

The user supplied the complete current `receive-reference` source and asked for it to be
saved at `supabase/functions/receive-reference/index.ts`. The project editor refused that
path because this TanStack project blocks creating new local Edge Function paths, even
though `receive-reference` is already deployed. No live function change or deployment was
made. The required edit remains limited to the successful lookup-only response: read
`first_name` and `last_name` from the candidate matching `ref.candidate_id`, then return
them as `candidate_first_name` and `candidate_last_name` alongside the existing fields.
