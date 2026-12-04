import { bytesToBase64 } from '../utils/base64';

/**
 * Load a stored .docx into the current Word document (replacing its body) and switch tracked changes on.
 * This is the one honest compromise of the add-in: Office.js cannot open a new window on a file,
 * so the version is inserted into the document the user has open. Headers and footers are not carried over.
 */
export const insertDocx = async (bytes: Uint8Array): Promise<void> => {
  const base64 = bytesToBase64(bytes);
  await Word.run(async (context) => {
    context.document.body.insertFileFromBase64(base64, Word.InsertLocation.replace);
    await context.sync();
    if (Office.context.requirements.isSetSupported('WordApi', '1.4')) {
      context.document.changeTrackingMode = Word.ChangeTrackingMode.trackAll;
      await context.sync();
    }
  });
};
