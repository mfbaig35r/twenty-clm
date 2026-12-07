import { createContext, type ReactNode, useContext, useId } from 'react';
import { Field } from 'twenty-ui/primitives/input';

type FormFieldProps = {
  label: string;
  description?: string;
  /** A validation message; shown under the control and marks the field invalid. */
  error?: string;
  children: ReactNode;
};

/**
 * The id of the enclosing FormField's label, for controls that are not a Field control themselves
 * (a date picker behind a button, say) and need aria-labelledby to be named by the visible label.
 * Inputs and selects from twenty-ui pick the label up through the Field context on their own.
 */
const FormFieldLabelContext = createContext<string | null>(null);

export const useFormFieldLabelId = (): string | null =>
  useContext(FormFieldLabelContext);

/** Label above control, optional helper text or validation message below: the one vertical rhythm every form in the app uses. */
export const FormField = ({
  label,
  description,
  error,
  children,
}: FormFieldProps) => {
  const labelId = useId();
  return (
    <Field.Root invalid={Boolean(error)}>
      <Field.Label id={labelId}>{label}</Field.Label>
      <FormFieldLabelContext.Provider value={labelId}>
        {children}
      </FormFieldLabelContext.Provider>
      {error ? (
        <Field.Error match>{error}</Field.Error>
      ) : (
        description && <Field.Description>{description}</Field.Description>
      )}
    </Field.Root>
  );
};
