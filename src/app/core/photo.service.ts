import { Injectable } from '@angular/core';
import { Camera } from '@capacitor/camera';

/** Takes or picks a photo and returns it as a JPEG no wider/taller than 1600px. */
@Injectable({ providedIn: 'root' })
export class PhotoService {
  async take(): Promise<Blob | null> {
    const res = await Camera.takePhoto({ quality: 75, targetWidth: 1600, targetHeight: 1600, correctOrientation: true });
    return res.webPath ? this.toJpeg(res.webPath) : null;
  }

  async pick(): Promise<Blob | null> {
    const res = await Camera.chooseFromGallery({ quality: 75, targetWidth: 1600, targetHeight: 1600, correctOrientation: true });
    const first = res.results[0];
    return first?.webPath ? this.toJpeg(first.webPath) : null;
  }

  /** Re-encodes in the WebView so every upload is a small JPEG, whatever the source format. */
  private async toJpeg(webPath: string): Promise<Blob> {
    const src = await (await fetch(webPath)).blob();
    const bmp = await createImageBitmap(src);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('Could not read photo'))), 'image/jpeg', 0.8));
  }
}
