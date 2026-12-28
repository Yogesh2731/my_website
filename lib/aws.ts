// Server-only AWS clients. Never import this file from a "use client" component:
// it reads the secret access key.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { S3Client } from "@aws-sdk/client-s3";

// Read a setting, ignoring stray spaces/newlines or quotes pasted into the dashboard
const read = (name: string) => process.env[name]?.trim().replace(/^["']|["']$/g, "") || undefined;

// Vercel reserves the standard AWS_* variable names, so these use an APP_ prefix.
// Accept "ap-south-1" as well as things like "Asia Pacific (Mumbai) ap-south-1";
// anything without a region code falls back to Mumbai, where the table and bucket live.
const DEFAULT_REGION = "ap-south-1";
const rawRegion = read("APP_AWS_REGION");
const region = rawRegion?.toLowerCase().match(/[a-z]{2}(?:-gov)?-[a-z]+-\d/)?.[0] ?? DEFAULT_REGION;
if (rawRegion && rawRegion.toLowerCase() !== region) {
  console.warn(`APP_AWS_REGION "${rawRegion}" is not a region code; using "${region}".`);
}
const accessKeyId = read("APP_AWS_ACCESS_KEY_ID");
const secretAccessKey = read("APP_AWS_SECRET_ACCESS_KEY");

const credentials =
  accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined;

export const TABLE_NAME = read("DYNAMODB_TABLE") ?? "testimonials";
export const BUCKET_NAME = read("S3_BUCKET") ?? "";
export const AWS_REGION = region;

export const isAwsConfigured = Boolean(credentials && BUCKET_NAME);

export const dynamo = DynamoDBDocumentClient.from(
  new DynamoDBClient({ region, credentials }),
  { marshallOptions: { removeUndefinedValues: true } },
);

export const s3 = new S3Client({ region, credentials });

export const publicS3Url = (key: string) =>
  `https://${BUCKET_NAME}.s3.${region}.amazonaws.com/${key}`;
