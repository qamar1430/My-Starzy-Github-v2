import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code');
  if (!code) {
    return new NextResponse('Missing code', { status: 400 });
  }

  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return new NextResponse('OAuth credentials not set up on server', { status: 500 });
  }

  try {
    const protocol = req.headers.get('x-forwarded-proto') || 'https';
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
    const redirectUri = `${protocol}://${host}/api/github/callback`;
    
    // Exchange code for token
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri
      })
    });

    const tokenData = await tokenRes.json();
    const accessToken = tokenData.access_token;

    if (!accessToken) {
        throw new Error(tokenData.error_description || 'Failed to obtain access token');
    }

    // Send success message to parent window (since we are in a popup)
    const htmlResponse = `
    <!DOCTYPE html>
    <html>
      <head>
          <title>Authentication Successful</title>
      </head>
      <body>
          <script>
             if (window.opener) {
                // Post the token securely to the opener window
                window.opener.postMessage({ type: 'GITHUB_AUTH_SUCCESS', token: '${accessToken}' }, '*');
                window.close();
             } else {
                document.body.innerHTML = 'Authentication successful! You can close this window and return to the app.';
             }
          </script>
      </body>
    </html>
    `;
    
    return new NextResponse(htmlResponse, { headers: { 'Content-Type': 'text/html' } });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    return new NextResponse(`Error: ${msg}`, { status: 500 });
  }
}
