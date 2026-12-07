import { type ModelPurpose } from 'src/types/model-purpose';

/**
 * A system prompt with an identity. The id and version are written on every MODEL_CALL event, so a change in the
 * model's output can be traced to a prompt edit. Bump the version whenever the text changes.
 */
export type Prompt = { id: ModelPurpose; version: string; system: string };
