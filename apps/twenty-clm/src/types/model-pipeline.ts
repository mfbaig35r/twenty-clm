/** A model step after cutting: labels and subjects, parties, digest (with its field proposals). */
export type ModelStep = 'labels' | 'parties' | 'digest';

/** The model steps after cutting: done, or which ones failed (each is also a failed model-call event). */
export type ModelPipeline = {
  status: 'done' | 'failed' | 'off';
  failed: ModelStep[];
};
