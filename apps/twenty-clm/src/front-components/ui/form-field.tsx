import { type ReactNode } from 'react';
import { Field } from 'twenty-ui/primitives/input';

type FormFieldProps = {
  label: string;
  description?: string;
  children: ReactNode;
};

/** Label above control, optional helper text below: the one vertical rhythm every form in the app uses. */
export const FormField = ({ label, description, children }: FormFieldProps) => (
  <Field.Root>
    <Field.Label>{label}</Field.Label>
    {children}
    {description && <Field.Description>{description}</Field.Description>}
  </Field.Root>
);
