import { util } from '@kit.ArkTS';
import { resourceManager } from '@kit.LocalizationKit';

const ORIGIN: string = 'https://falcon.invalid/';
export const START_PAGE: string = ORIGIN + 'index.html';

// Blazor compiles its WebAssembly and JS bindings at runtime. Neither its
// dynamic imports nor the model's embedded texture blobs require a network.
const POLICY: string = "default-src 'none'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; " +
  "style-src 'self' 'unsafe-inline'; connect-src 'self' data: blob:; img-src 'self' data: blob:; " +
  "worker-src 'self' blob:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; " +
  "frame-src 'none'; base-uri 'none'; form-action 'none'";

const TYPES: Map<string, string> = new Map([
  ['html', 'text/html'], ['css', 'text/css'], ['js', 'text/javascript'],
  ['json', 'application/json'], ['wasm', 'application/wasm'], ['glb', 'model/gltf-binary'],
  ['jpg', 'image/jpeg'], ['png', 'image/png'], ['wav', 'audio/wav'], ['txt', 'text/plain']
]);

export class OfflineGame {
  private readonly files: Set<string> = new Set<string>();

  load(manager: resourceManager.ResourceManager): boolean {
    try {
      const names = manager.getRawFileContentSync('game-files.txt');
      const text = util.TextDecoder.create('utf-8').decodeToString(names);
      text.split('\n').forEach((path: string) => {
        if (path.length > 0) {
          this.files.add(path);
        }
      });
      return this.files.has('index.html');
    } catch {
      return false;
    }
  }

  // Every request receives a response, including misses. No path obtained
  // from the page is ever opened unless it exactly matches the build index.
  respond(request: WebResourceRequest): WebResourceResponse {
    const url = request.getRequestUrl().split('?')[0];
    const path = url.startsWith(ORIGIN) ? url.slice(ORIGIN.length) : '';
    const mime = TYPES.get(path.slice(path.lastIndexOf('.') + 1));
    const result = new WebResourceResponse();
    if (request.getRequestMethod() !== 'GET' || !this.files.has(path) || !mime) {
      result.setResponseCode(404);
      result.setReasonMessage('Not Found');
      result.setResponseMimeType('text/plain');
      result.setResponseEncoding('utf-8');
      result.setResponseData('Not found');
      return result;
    }
    const headers: Header[] = [
      { headerKey: 'Content-Type', headerValue: mime },
      { headerKey: 'X-Content-Type-Options', headerValue: 'nosniff' },
      { headerKey: 'Cache-Control', headerValue: 'no-store' }
    ];
    if (mime === 'text/html') {
      headers.push({ headerKey: 'Content-Security-Policy', headerValue: POLICY });
    }
    result.setResponseHeader(headers);
    result.setResponseCode(200);
    result.setReasonMessage('OK');
    result.setResponseMimeType(mime);
    if (mime.startsWith('text/') || mime === 'application/json') {
      result.setResponseEncoding('utf-8');
    }
    result.setResponseData($rawfile('game/' + path));
    return result;
  }
}
