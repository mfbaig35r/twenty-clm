import { fileExtension } from 'src/utils/file-extension.util';
import { type OnlyofficeEditorConfig } from 'src/types/onlyoffice-editor-config';

type BuildInput = {
  documentVersionId: string;
  sha256: string;
  fileName: string;
  documentUrl: string;
  callbackUrl: string;
  userName: string;
};

const DOCUMENT_TYPE_BY_EXTENSION: Record<
  string,
  OnlyofficeEditorConfig['documentType']
> = {
  docx: 'word',
  doc: 'word',
  odt: 'word',
  rtf: 'word',
  txt: 'word',
  xlsx: 'cell',
  xls: 'cell',
  csv: 'cell',
  pptx: 'slide',
  ppt: 'slide',
  pdf: 'pdf',
};

/** Document key must change whenever the bytes change: version id plus hash prefix does that. Tracked changes on by default. */
export const buildOnlyofficeConfig = (
  input: BuildInput,
): OnlyofficeEditorConfig => {
  const extension = fileExtension(input.fileName) || 'docx';

  return {
    documentType: DOCUMENT_TYPE_BY_EXTENSION[extension] ?? 'word',
    type: 'desktop',
    width: '100%',
    height: '100%',
    document: {
      fileType: extension,
      key: `${input.documentVersionId}-${input.sha256.slice(0, 10)}`,
      title: input.fileName,
      url: input.documentUrl,
      permissions: {
        edit: true,
        download: true,
        review: true,
        comment: true,
        print: true,
      },
    },
    editorConfig: {
      callbackUrl: input.callbackUrl,
      mode: 'edit',
      lang: 'en',
      user: { id: 'twenty-clm-member', name: input.userName },
      customization: {
        forcesave: true,
        compactHeader: true,
        autosave: true,
        review: {
          trackChanges: true,
          showReviewChanges: true,
          hideReviewDisplay: false,
        },
      },
    },
  };
};
