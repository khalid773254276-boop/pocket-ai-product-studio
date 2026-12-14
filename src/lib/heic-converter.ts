export function isHeicLikeFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  return (
    mime.includes('heic') ||
    mime.includes('heif') ||
    name.endsWith('.heic') ||
    name.endsWith('.heif')
  );
}

async function canBrowserDecodeFileDirectly(file: File): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      bitmap.close();
      return true;
    } catch {
      return false;
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<boolean>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function normalizeUploadFileForBrowser(
  file: File
): Promise<{ blob: Blob; convertedFromHeic: boolean }> {
  const heicCandidate = isHeicLikeFile(file);

  if (!heicCandidate) {
    const directOk = await canBrowserDecodeFileDirectly(file);
    if (directOk) {
      return { blob: file, convertedFromHeic: false };
    }
  }

  try {
    const heic2anyModule = await import('heic2any');
    const heic2any = heic2anyModule.default;
    const conversionResult = await heic2any({
      blob: file,
      toType: 'image/jpeg',
      quality: 0.92,
    });

    const convertedBlob = Array.isArray(conversionResult)
      ? conversionResult[0]
      : conversionResult;

    if (!convertedBlob || !(convertedBlob instanceof Blob)) {
      throw new Error('Empty HEIC conversion output.');
    }

    return {
      blob: convertedBlob,
      convertedFromHeic: true,
    };
  } catch {
    throw new Error(
      'تعذّر تحويل صورة HEIC في المتصفح؛ جرّب التقاط الصورة بالكاميرا أو اختيار صورة JPG/PNG.'
    );
  }
}
