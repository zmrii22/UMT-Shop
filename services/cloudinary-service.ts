import * as Crypto from 'expo-crypto';

const cloudName = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME ?? '';
const apiKey = process.env.EXPO_PUBLIC_CLOUDINARY_API_KEY ?? '';
const apiSecret = process.env.EXPO_PUBLIC_CLOUDINARY_API_SECRET ?? '';
const folder = process.env.EXPO_PUBLIC_CLOUDINARY_FOLDER ?? 'umtshop';
const uploadPreset = process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET ?? '';

export const isCloudinaryConfigured = Boolean(cloudName && uploadPreset) || Boolean(cloudName && apiKey && apiSecret);

type UploadSource = {
  uri: string;
  name?: string;
  type?: string;
};

function getFileName(uri: string) {
  const parts = uri.split('/');
  return parts[parts.length - 1] || `upload-${Date.now()}.jpg`;
}

export async function uploadImagesToCloudinary(files: UploadSource[]) {
  if (!isCloudinaryConfigured) {
    throw new Error('Cloudinary upload needs a cloud name and either an unsigned upload preset or signed API credentials.');
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature =
    apiKey && apiSecret
      ? await Crypto.digestStringAsync(
          Crypto.CryptoDigestAlgorithm.SHA1,
          `folder=${folder}&timestamp=${timestamp}${apiSecret}`
        )
      : '';

  const results = await Promise.all(
    files.map(async (file) => {
      const formData = new FormData();
      formData.append('file', {
        uri: file.uri,
        name: file.name ?? getFileName(file.uri),
        type: file.type ?? 'image/jpeg',
      } as unknown as Blob);
      formData.append('folder', folder);

      if (uploadPreset) {
        formData.append('upload_preset', uploadPreset);
      } else {
        formData.append('timestamp', String(timestamp));
        formData.append('api_key', apiKey);
        formData.append('signature', signature);
      }

      const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Cloudinary upload failed.');
      }

      const data = (await response.json()) as { secure_url?: string };

      if (!data.secure_url) {
        throw new Error('Cloudinary did not return an uploaded image URL.');
      }

      return data.secure_url;
    })
  );

  return results;
}
