/** What a model call was for. Doubles as the prompt id, since each purpose has exactly one prompt. */
export type ModelPurpose =
  'labels' | 'parties' | 'digest' | 'obligations' | 'extraction';
