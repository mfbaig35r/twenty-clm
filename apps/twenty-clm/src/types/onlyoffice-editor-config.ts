/** The subset of the OnlyOffice DocsAPI config we produce. */
export type OnlyofficeEditorConfig = {
  documentType: 'word' | 'cell' | 'slide' | 'pdf';
  type: 'desktop';
  width: '100%';
  height: '100%';
  document: {
    fileType: string;
    key: string;
    title: string;
    url: string;
    permissions: {
      edit: boolean;
      download: boolean;
      review: boolean;
      comment: boolean;
      print: boolean;
    };
  };
  editorConfig: {
    callbackUrl: string;
    mode: 'edit' | 'view';
    lang: string;
    user: { id: string; name: string };
    customization: Record<string, unknown>;
  };
  token?: string;
};
