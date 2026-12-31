
import { NextRequest, NextResponse } from "next/server";
import { registerPesapalIpn } from "@/app/lib/payments/pesapal";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const setupSecret = process.env.PESAPAL_IPN_SETUP_SECRET;
  const suppliedSecret = request.headers.get(
    "x-oceanora-ipn-setup-secret"
  );

  if (!setupSecret || !suppliedSecret || suppliedSecret !== setupSecret) {
    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 401 }
    );
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  if (!siteUrl) {
    return NextResponse.json(
      { error: "NEXT_PUBLIC_SITE_URL is not configured." },
      { status: 503 }
    );
  }

  try {
    const parsedSiteUrl = new URL(siteUrl);

    if (parsedSiteUrl.protocol !== "https:") {
      return NextResponse.json(
        { error: "A public HTTPS site URL is required." },
        { status: 400 }
      );
    }

    const callbackUrl = new URL(
      "/api/checkout/pesapal/ipn",
      parsedSiteUrl.origin
    ).toString();

    const registration = await registerPesapalIpn(callbackUrl);

    return NextResponse.json(
      {
        success: true,
        ipn_id: registration.ipn_id,
        callback_url: callbackUrl,
        message: "Pesapal IPN registration successful.",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const diagnostic =
      error instanceof Error
        ? error.message
        : "Unknown registration error.";

    console.error("Pesapal IPN registration diagnostic:", diagnostic);

    return NextResponse.json(
      {
        success: false,
        error: "Pesapal IPN registration failed.",
        diagnostic,
      },
      {
        status: 502,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
