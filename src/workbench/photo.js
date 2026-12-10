export function photoCanvas(model, video, mirrored) {
  if (!video) return model;
  if (!video.videoWidth || !video.videoHeight) throw new Error('No camera frame is available');

  const photo = document.createElement('canvas');
  const { width, height } = model;
  photo.width = width;
  photo.height = height;
  const ctx = photo.getContext('2d');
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
  ctx.drawImage(model, 0, 0);
  return photo;
}
