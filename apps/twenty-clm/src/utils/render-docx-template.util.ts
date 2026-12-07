import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';

import { type TemplateContext } from 'src/types/template-context';

/** Fill {placeholders} in a .docx. Unknown placeholders render empty rather than failing a draft. */
export const renderDocxTemplate = (
  template: Uint8Array | Buffer,
  context: TemplateContext,
): Buffer => {
  const zip = new PizZip(template);
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => '',
  });
  doc.render(context);
  return doc
    .getZip()
    .generate({ type: 'nodebuffer', compression: 'DEFLATE' }) as Buffer;
};
