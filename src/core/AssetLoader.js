/**
 * Minimal async asset loader with progress callbacks for future sprites and audio files.
 */
export class AssetLoader {
  constructor() {
    /** @type {Map<string, HTMLImageElement | ArrayBuffer>} */
    this.cache = new Map();
  }

  /**
   * @param {string} key
   * @param {string} url
   * @returns {Promise<HTMLImageElement>}
   */
  loadImage(key, url) {
    if (this.cache.has(key)) {
      return Promise.resolve(/** @type {HTMLImageElement} */ (this.cache.get(key)));
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.cache.set(key, img);
        resolve(img);
      };
      img.onerror = () => reject(new Error(`Failed to load image asset: ${url}`));
      img.src = url;
    });
  }

  /**
   * @param {Array<{ key: string, type: 'image', url: string }>} manifest
   * @param {(loaded: number, total: number) => void} [onProgress]
   */
  async loadManifest(manifest, onProgress) {
    let loaded = 0;
    const total = manifest.length;
    if (total === 0) {
      onProgress?.(0, 0);
      return;
    }
    for (const item of manifest) {
      if (item.type === 'image') {
        await this.loadImage(item.key, item.url);
      }
      loaded += 1;
      onProgress?.(loaded, total);
    }
  }

  /**
   * @param {string} key
   */
  get(key) {
    return this.cache.get(key) ?? null;
  }
}
