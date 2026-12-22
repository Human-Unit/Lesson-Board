const MAX_GIF_BYTES = 3_000_000;
const MAX_GIF_DIMENSION = 2048;

function readImageData(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error('Image could not be read'));
    reader.readAsDataURL(blob);
  });
}

export async function decodeImage(file, maxSide) {
  let url;
  try {
    const header = await file.slice(0, 10).arrayBuffer();
    const signature = new TextDecoder().decode(header.slice(0, 6));
    const gif = signature === 'GIF89a' || signature === 'GIF87a';
    if (!gif && (file.type === 'image/gif' || /\.gif$/i.test(file.name))) {
      throw Error('This file is not a valid GIF');
    }
    if (gif) {
      if (file.size > MAX_GIF_BYTES) throw Error('Choose a GIF of 3 MB or smaller');
      if (header.byteLength < 10) throw Error('This GIF is incomplete');
      const view = new DataView(header);
      const width = view.getUint16(6, true),
        height = view.getUint16(8, true);
      if (!width || !height) throw Error('This GIF has invalid dimensions');
      if (Math.max(width, height) > MAX_GIF_DIMENSION) {
        throw Error('Choose a GIF no larger than 2048 pixels on either side');
      }
    }

    const source = gif ? new Blob([file], { type: 'image/gif' }) : file;
    url = URL.createObjectURL(source);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw Error('Image could not be loaded');
    }
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const w = Math.max(1, Math.round(image.naturalWidth * scale));
    const h = Math.max(1, Math.round(image.naturalHeight * scale));

    let src;
    if (gif) {
      src = await readImageData(source);
    } else {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(image, 0, 0, w, h);
      src = canvas.toDataURL('image/webp', 0.86);
      if (src.length > 3500000) src = canvas.toDataURL('image/jpeg', 0.72);
    }
    return { src, w, h, gif };
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}
