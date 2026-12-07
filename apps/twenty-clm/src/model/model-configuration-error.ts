/**
 * AI_PROVIDER names a model but AI_API_KEY is empty. Thrown rather than treated as "off" so a half-configured
 * workspace hears about it: the routes answer 409 with this message and the indexing pipeline records one failed
 * model pass, instead of every model feature silently doing nothing.
 */
export class ModelConfigurationError extends Error {
  constructor(provider: string) {
    super(
      `AI_PROVIDER is ${provider} but AI_API_KEY is not set. Set it under Settings > Apps > Twenty CLM > Variables.`,
    );
    this.name = 'ModelConfigurationError';
  }
}
