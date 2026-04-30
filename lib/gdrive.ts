/**
 * Simplistic wrapper around Google Drive API
 * using the OAuth token retrieved via Firebase Google Sign-In.
 */

export class GDriveManager {
  private token: string;

  constructor(token: string) {
    this.token = token;
  }

  /**
   * Internal wrapper to fetch Google apis
   */
  private async request(url: string, options: RequestInit = {}) {
    const headers = new Headers(options.headers || {});
    headers.set('Authorization', `Bearer ${this.token}`);
    
    const res = await fetch(url, { ...options, headers });
    if (!res.ok) {
        let errBody = res.statusText;
        try {
            const errJson = await res.json();
            errBody = JSON.stringify(errJson);
            
            // Check for API not enabled
            if (errJson.error?.message?.includes("has not been used in project") || errJson.error?.status === 'PERMISSION_DENIED') {
               throw new Error(`Google Drive API is not enabled in your Firebase/GCP project. Please enable it in the Google Cloud Console for your project, then wait a few minutes and try again. Detailed error: ${errJson.error.message}`);
            }
        } catch(e: any) {
            if (e.message.includes('Google Drive API is not enabled')) {
               throw e;
            }
            try {
               errBody = await res.text();
            } catch(e2) {}
        }
        throw new Error(`Drive API Error (${res.status}): ${errBody}`);
    }
    return res;
  }

  async findFileByName(name: string): Promise<string | null> {
    const url = new URL('https://www.googleapis.com/drive/v3/files');
    url.searchParams.append('q', `name='${name}' and trashed=false`);
    url.searchParams.append('spaces', 'drive');
    url.searchParams.append('fields', 'files(id, name)');

    const res = await this.request(url.toString());
    const data = await res.json();
    if (data.files && data.files.length > 0) {
      return data.files[0].id; // Return the first match's ID
    }
    return null;
  }

  async uploadFileContent(filename: string, content: string, mimeType: string = 'text/markdown'): Promise<string> {
    try {
        let fileId = await this.findFileByName(filename);
        let baseUrl = 'https://www.googleapis.com/upload/drive/v3/files';
        let method = 'POST';

        if (fileId) {
            // Update existing file
            baseUrl = `https://www.googleapis.com/upload/drive/v3/files/${fileId}`;
            method = 'PATCH';
        }

        const url = new URL(baseUrl);
        url.searchParams.append('uploadType', 'media');

        const headers = new Headers();
        headers.set('Content-Type', mimeType);

        const res = await this.request(url.toString(), {
            method,
            headers,
            body: content
        });

        const data = await res.json();
        
        // If it was a new file, update its name/metadata afterwards
        if (!fileId && data.id) {
            fileId = data.id;
            await this.request(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: filename })
            });
        }
        return fileId || '';
    } catch(err) {
        console.error("GDrive Upload Error:", err);
        throw err;
    }
  }
}
