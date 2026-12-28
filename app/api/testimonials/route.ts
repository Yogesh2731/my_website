import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { PutCommand, ScanCommand, type ScanCommandOutput } from "@aws-sdk/lib-dynamodb";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { dynamo, s3, TABLE_NAME, BUCKET_NAME, isAwsConfigured, publicS3Url } from "@/lib/aws";
import type { TestimonialRow } from "@/lib/testimonials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};
const LIMITS = { name: 80, role: 80, company: 80, quote: 1000 } as const;

/* GET /api/testimonials → approved testimonials, newest first */
export async function GET() {
  if (!isAwsConfigured) return NextResponse.json([], { status: 200 });

  try {
    const items: TestimonialRow[] = [];
    let lastKey: ScanCommandOutput["LastEvaluatedKey"];
    do {
      const res = await dynamo.send(
        new ScanCommand({
          TableName: TABLE_NAME,
          FilterExpression: "approved = :yes",
          ExpressionAttributeValues: { ":yes": true },
          ExclusiveStartKey: lastKey,
        }),
      );
      items.push(...((res.Items ?? []) as TestimonialRow[]));
      lastKey = res.LastEvaluatedKey;
    } while (lastKey);

    items.sort((a, b) => b.created_at.localeCompare(a.created_at));

    // Let Vercel's CDN cache the list for a minute so visits don't each hit DynamoDB
    return NextResponse.json(items, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
    });
  } catch (err) {
    console.error("Failed to list testimonials", err);
    return NextResponse.json({ error: "Could not load testimonials" }, { status: 500 });
  }
}

/* POST /api/testimonials (multipart form) → stores a new testimonial */
export async function POST(req: Request) {
  if (!isAwsConfigured) {
    return NextResponse.json({ error: "Testimonials are not configured yet." }, { status: 503 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form submission." }, { status: 400 });
  }

  // Honeypot: real visitors never see or fill this field
  if (String(form.get("website") ?? "").trim()) {
    return NextResponse.json({ ok: true });
  }

  const fields = {} as Record<keyof typeof LIMITS, string>;
  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const value = String(form.get(key) ?? "").trim();
    if (!value) {
      return NextResponse.json({ error: `Please fill in ${key}.` }, { status: 400 });
    }
    if (value.length > LIMITS[key]) {
      return NextResponse.json(
        { error: `${key} must be at most ${LIMITS[key]} characters.` },
        { status: 400 },
      );
    }
    fields[key] = value;
  }

  let image_url: string | null = null;
  const image = form.get("image");
  if (image instanceof File && image.size > 0) {
    const ext = IMAGE_TYPES[image.type];
    if (!ext) {
      return NextResponse.json({ error: "Photo must be JPG, PNG, WebP or GIF." }, { status: 400 });
    }
    if (image.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "Image must be under 2MB." }, { status: 400 });
    }
    const key = `avatars/${randomUUID()}.${ext}`;
    try {
      await s3.send(
        new PutObjectCommand({
          Bucket: BUCKET_NAME,
          Key: key,
          Body: Buffer.from(await image.arrayBuffer()),
          ContentType: image.type,
          CacheControl: "public, max-age=31536000, immutable",
        }),
      );
      image_url = publicS3Url(key);
    } catch (err) {
      console.error("Avatar upload failed", err);
      return NextResponse.json(
        { error: "Image upload failed. Please try without a photo." },
        { status: 502 },
      );
    }
  }

  const item: TestimonialRow = {
    id: randomUUID(),
    ...fields,
    image_url,
    approved: true, // same as before: new testimonials go live immediately
    created_at: new Date().toISOString(),
  };

  try {
    await dynamo.send(new PutCommand({ TableName: TABLE_NAME, Item: item }));
  } catch (err) {
    console.error("Failed to save testimonial", err);
    return NextResponse.json({ error: "Submission failed. Please try again." }, { status: 500 });
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
