const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const ApiError = require('../utils/ApiError');
const { cloudinary, configured } = require('../config/cloudinary');

const signatures = [
  { ext: 'jpg', mime: 'image/jpeg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    ext: 'png',
    mime: 'image/png',
    test: (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  },
  {
    ext: 'gif',
    mime: 'image/gif',
    test: (b) => ['GIF87a', 'GIF89a'].includes(b.subarray(0, 6).toString('ascii')),
  },
  {
    ext: 'webp',
    mime: 'image/webp',
    test: (b) =>
      b.subarray(0, 4).toString('ascii') === 'RIFF' &&
      b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
];
function detectImage(file) {
  if (!file?.buffer?.length) throw new ApiError(400, 'Uploaded image is empty');
  const detected = signatures.find((item) => item.test(file.buffer));
  if (!detected || file.mimetype !== detected.mime) {
    throw new ApiError(400, 'Only valid JPG, PNG, GIF or WebP images are allowed');
  }
  return detected;
}
async function uploadImage(file) {
  const detected = detectImage(file);
  const publicId = `findit/items/${crypto.randomUUID()}`;
  if (configured) {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { public_id: publicId, resource_type: 'image', overwrite: false },
        (error, uploaded) => (error ? reject(error) : resolve(uploaded)),
      );
      stream.end(file.buffer);
    });
    return { url: result.secure_url, publicId: result.public_id };
  }
  const filename = `${crypto.randomUUID()}.${detected.ext}`;
  const directory = path.resolve(__dirname, '../../uploads/items');
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, filename), file.buffer, { flag: 'wx' });
  return { url: `/uploads/items/${filename}`, publicId: `local:${filename}` };
}
async function uploadImages(files = []) {
  const uploaded = [];
  try {
    for (const file of files) uploaded.push(await uploadImage(file));
    return uploaded;
  } catch (error) {
    await deleteImages(uploaded);
    throw error;
  }
}
async function deleteImages(images = []) {
  await Promise.allSettled(
    images.map(async (image) => {
      if (!image?.publicId) return;
      if (image.publicId.startsWith('local:')) {
        const filename = path.basename(image.publicId.slice(6));
        await fs.unlink(path.resolve(__dirname, '../../uploads/items', filename));
      } else if (configured) {
        await cloudinary.uploader.destroy(image.publicId, { resource_type: 'image' });
      }
    }),
  );
}
module.exports = { detectImage, uploadImage, uploadImages, deleteImages };
