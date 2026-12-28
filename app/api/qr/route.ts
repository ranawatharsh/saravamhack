import { NextResponse } from "next/server";
import QRCode from "qrcode";

export const runtime = "nodejs";

/** GET /api/qr?text=<url> — renders a branded QR code as SVG for room signage. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const text = (url.searchParams.get("text") ?? "").trim();
  if (!text || text.length > 600) {
    return NextResponse.json({ ok: false, error: "Provide ?text= (1–600 characters)." }, { status: 400 });
  }
  try {
    const svg = await QRCode.toString(text, {
      type: "svg",
      margin: 1,
      width: 320,
      errorCorrectionLevel: "M",
      color: { dark: "#0B3A30", light: "#FFFDF8" },
    });
    return new NextResponse(svg, {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
      },
    });
  } catch (err) {
    console.error("[qr] error:", err);
    return NextResponse.json({ ok: false, error: "Couldn't generate the QR code." }, { status: 500 });
  }
}
