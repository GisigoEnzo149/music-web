import { Field } from './ui'

/** A file picker with a consistent look and a line showing what was chosen. */
export function FileInput({
  id,
  label,
  accept,
  file,
  onChange,
  hint,
  error,
}: {
  id: string
  label: string
  accept: string
  file: File | null
  onChange: (file: File | null) => void
  hint?: string
  error?: string
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint} error={error}>
      <input
        id={id}
        type="file"
        accept={accept}
        onChange={(event) => onChange(event.target.files?.[0] ?? null)}
        className="block w-full cursor-pointer rounded-xl border border-border bg-surface px-3 py-2 text-sm text-muted file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-surface-2 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-text"
      />
      {file && <p className="mt-1 truncate text-xs text-muted">Selected: {file.name}</p>}
    </Field>
  )
}
