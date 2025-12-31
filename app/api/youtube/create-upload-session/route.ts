import { NextResponse } from "next/server";

const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const RESUMABLE_ENDPOINT =
  "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";

async function fetchAccessToken() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Google OAuth credentials नहीं मिले। कृपया GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET और YOUTUBE_REFRESH_TOKEN सेट करें।"
    );
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token"
  });

  const response = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: body.toString(),
    cache: "no-store"
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Access token प्राप्त नहीं हुआ: ${detail}`);
  }

  const json = (await response.json()) as { access_token?: string };

  if (!json.access_token) {
    throw new Error("Google token प्रतिक्रिया में access_token अनुपलब्ध है।");
  }

  return json.access_token;
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as {
      title: string;
      description: string;
      tags?: string[];
      privacyStatus: "public" | "private" | "unlisted";
      categoryId: string;
      language?: string;
      fileSize?: number;
      mimeType?: string;
    };

    if (!payload.title || !payload.description) {
      return NextResponse.json(
        { error: "शीर्षक और विवरण अनिवार्य हैं।" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const accessToken = await fetchAccessToken();
    const snippet = {
      title: payload.title,
      description: payload.description,
      tags: payload.tags || [],
      defaultLanguage: payload.language ?? "hi"
    };

    const status = {
      privacyStatus: payload.privacyStatus,
      selfDeclaredMadeForKids: false
    };

    const uploadInit = await fetch(RESUMABLE_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": payload.mimeType ?? "video/mp4",
        ...(payload.fileSize ? { "X-Upload-Content-Length": String(payload.fileSize) } : {})
      },
      body: JSON.stringify({
        snippet,
        status,
        part: "snippet,status"
      })
    });

    if (!uploadInit.ok) {
      const detail = await uploadInit.text();
      return NextResponse.json(
        { error: `YouTube ने अनुरोध अस्वीकार किया: ${detail}` },
        { status: uploadInit.status, headers: { "Cache-Control": "no-store" } }
      );
    }

    const uploadUrl = uploadInit.headers.get("location");

    if (!uploadUrl) {
      return NextResponse.json(
        { error: "YouTube द्वारा अपलोड URL प्रदान नहीं किया गया।" },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { uploadUrl, accessToken },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
