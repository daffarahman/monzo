import logoUrl from '../assets/logo.svg';

async function drawWatermark(ctx, shortEdge) {
  const logo = new Image();
  logo.src = logoUrl;
  await logo.decode();

  const mark = document.createElement('canvas');
  mark.width = Math.round(shortEdge * 0.18);
  mark.height = Math.round(mark.width * logo.naturalHeight / logo.naturalWidth);
  const artwork = mark.getContext('2d');
  artwork.drawImage(logo, 0, 0, mark.width, mark.height);
  artwork.globalCompositeOperation = 'source-in';
  artwork.fillStyle = '#ffffff';
  artwork.fillRect(0, 0, mark.width, mark.height);

  const inset = Math.round(shortEdge * 0.02);
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.drawImage(mark, inset, inset);
  ctx.restore();
}

export async function photoCanvas(model, video, mirrored) {
  const photo = document.createElement('canvas');
  const { width, height } = model;
  photo.width = width;
  photo.height = height;
  const ctx = photo.getContext('2d');
  if (video) {
    if (!video.videoWidth || !video.videoHeight) throw new Error('No camera frame is available');

    // Match the preview's centered object-fit: cover at the export resolution.
    const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
    const cropWidth = width / scale;
    const cropHeight = height / scale;
    ctx.save();
    if (mirrored) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, (video.videoWidth - cropWidth) / 2, (video.videoHeight - cropHeight) / 2,
      cropWidth, cropHeight, 0, 0, width, height);
    ctx.restore();
  }
  ctx.drawImage(model, 0, 0);
  await drawWatermark(ctx, Math.min(width, height));
  return photo;
}
