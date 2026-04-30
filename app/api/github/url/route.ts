import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  // Construct the base URL from the incoming request to handle AI Studio dynamic URLs
  const protocol = req.headers.get('x-forwarded-proto') || 'https';
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const redirectUri = `${protocol}://${host}/api/github/callback`;

  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) {
      return NextResponse.json({ error: "GITHUB_CLIENT_ID is not configured in the environment settings." }, { status: 500 });
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'read:user public_repo', // We only need to read public repositories and stars
    response_type: 'code',
  });

  const authUrl = `https://github.com/login/oauth/authorize?${params.toString()}`;
  return NextResponse.json({ url: authUrl });
}
