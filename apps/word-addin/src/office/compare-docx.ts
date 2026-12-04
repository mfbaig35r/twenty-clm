import { bytesToBase64 } from '../utils/base64';

export const canCompare = (): boolean =>
  typeof Office !== 'undefined' && Office.context?.requirements?.isSetSupported('WordApiDesktop', '1.1') === true;

/** Word's own Compare, with the stored version as the baseline and the open document as the revised copy. Desktop Word only. */
export const compareWithDocx = async (baselineBytes: Uint8Array, authorName: string): Promise<void> => {
  const base64 = bytesToBase64(baselineBytes);
  await Word.run(async (context) => {
    context.document.compareFromBase64(base64, { compareTarget: Word.CompareTarget.compareTargetNew, authorName, detectFormatChanges: true });
    await context.sync();
  });
};
