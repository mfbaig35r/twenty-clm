/** The bytes of a stored object. S3 types the body as optional; a stored file without one is an error, not an empty file. */
export const readObjectBytes = async (
  object: { Body?: { transformToByteArray(): Promise<Uint8Array> } },
  key: string,
): Promise<Buffer> => {
  if (!object.Body) throw new Error(`Stored object ${key} has no body`);
  return Buffer.from(await object.Body.transformToByteArray());
};
