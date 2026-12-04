/** Read the open document as a .docx (compressed OOXML) byte array through Office.js slices. */
export const readDocumentBytes = (): Promise<Uint8Array> =>
  new Promise((resolve, reject) => {
    Office.context.document.getFileAsync(Office.FileType.Compressed, { sliceSize: 65536 }, (fileResult) => {
      if (fileResult.status !== Office.AsyncResultStatus.Succeeded) return reject(new Error(fileResult.error.message));
      const file = fileResult.value;
      const parts: Uint8Array[] = [];
      const readSlice = (index: number) => {
        if (index >= file.sliceCount) {
          file.closeAsync();
          const total = parts.reduce((n, p) => n + p.length, 0);
          const out = new Uint8Array(total);
          let offset = 0;
          for (const part of parts) { out.set(part, offset); offset += part.length; }
          return resolve(out);
        }
        file.getSliceAsync(index, (sliceResult) => {
          if (sliceResult.status !== Office.AsyncResultStatus.Succeeded) { file.closeAsync(); return reject(new Error(sliceResult.error.message)); }
          const data = sliceResult.value.data as number[] | Uint8Array;
          parts.push(data instanceof Uint8Array ? data : new Uint8Array(data));
          readSlice(index + 1);
        });
      };
      readSlice(0);
    });
  });
