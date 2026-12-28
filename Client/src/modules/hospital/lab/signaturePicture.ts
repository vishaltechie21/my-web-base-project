/** Small enough to keep with the report, large enough to print clearly. */
const WIDTH = 480;
const HEIGHT = 160;
/** The server refuses more than this many characters. */
const MAX_LENGTH = 200_000;

/** Shrinks a photo or scan of a signature to a small picture on white. */
export async function signaturePicture(file: File): Promise<string> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('Choose a picture of the signature (PNG or JPG)');
  });
  const scale = Math.min(WIDTH / image.width, HEIGHT / image.height, 1);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const png = canvas.toDataURL('image/png');
  return png.length <= MAX_LENGTH ? png : canvas.toDataURL('image/jpeg', 0.8);
}
