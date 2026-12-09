import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { tags?: string[]; secret?: string };
    const expected = process.env.REVALIDATE_SECRET;
    if (expected && body.secret !== expected) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const tags = Array.isArray(body.tags) ? body.tags : ["courses", "batches", "cms", "trainers", "testimonials"];
    for (const tag of tags) {
      revalidateTag(tag);
    }
    revalidatePath("/", "layout");
    revalidatePath("/courses", "page");

    return NextResponse.json({ success: true, revalidated: tags });
  } catch {
    return NextResponse.json({ success: false, message: "Invalid revalidation payload" }, { status: 400 });
  }
}
