export const CREATIVE_WIDTH = 1200;
export const CREATIVE_HEIGHT = 630;

export function creativeCrop(width: number, height: number) {
  const targetRatio = CREATIVE_WIDTH / CREATIVE_HEIGHT;
  let sourceWidth = width;
  let sourceHeight = width / targetRatio;
  if (sourceHeight > height) {
    sourceHeight = height;
    sourceWidth = height * targetRatio;
  }
  return {
    sx: (width - sourceWidth) / 2,
    sy: (height - sourceHeight) / 2,
    sw: sourceWidth,
    sh: sourceHeight,
  };
}

/** Centers the generated image and exports the exact Facebook feed dimensions chosen by the user. */
export async function prepareFacebookCreative(base64: string): Promise<Blob> {
  const image = new Image();
  image.src = `data:image/png;base64,${base64}`;
  await image.decode();
  const crop = creativeCrop(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = CREATIVE_WIDTH;
  canvas.height = CREATIVE_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Seu navegador não conseguiu preparar a imagem. Tente novamente.");
  context.drawImage(image, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, CREATIVE_WIDTH, CREATIVE_HEIGHT);
  return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error("Não foi possível finalizar a imagem no formato 1200 × 630."));
  }, "image/png"));
}
