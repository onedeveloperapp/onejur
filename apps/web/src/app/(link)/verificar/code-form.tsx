// The code typed to check a document (parity CA-059): a plain form that goes to /verificar with the code, which the
// page reads and sends on to the code's own address. No script needed.
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";

export function CodeForm({
  label,
  hint,
  submit,
  value,
  error,
}: {
  label: string;
  hint: string;
  submit: string;
  value?: string;
  error?: string;
}) {
  return (
    <form action="/verificar" method="get" className="flex flex-col gap-3">
      <Field
        name="codigo"
        label={label}
        hint={hint}
        error={error}
        defaultValue={value}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={20}
        required
      />
      <Button type="submit" className="self-start">
        {submit}
      </Button>
    </form>
  );
}
