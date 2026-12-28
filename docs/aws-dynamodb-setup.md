# Testimonials on AWS (DynamoDB + S3): setup guide

The testimonial section stores entries in a **DynamoDB** table and profile photos in an
**S3** bucket. The browser never talks to AWS directly: it calls the site's own API route
(`app/api/testimonials/route.ts`), which runs on Vercel and holds the AWS keys.

Do the steps in order. Use **one region** for everything. This guide uses
**Asia Pacific (Mumbai) `ap-south-1`**; if you pick another, use it everywhere below.

---

## 1. AWS account and a billing alert (do this first)

1. Sign up at https://aws.amazon.com (a card is required).
2. Open **Billing and Cost Management → Budgets → Create budget**.
3. Choose **Use a template → Zero spend budget**, enter your email, and create it.
   You'll get an email as soon as anything costs money. AWS has no hard spending cap,
   so this alert is your safety net.

> Free tier terms differ by account age. Check https://aws.amazon.com/free for what
> your account gets. DynamoDB's free allowance (25 GB, 25 read/write capacity units)
> is listed as always free; S3 photo storage may cost a few cents a month.

## 2. DynamoDB table

1. Console → **DynamoDB → Tables → Create table**.
2. **Table name:** `testimonials`
3. **Partition key:** `id`, type **String**. No sort key.
4. **Table settings:** choose **Customize settings**, then:
   - **Capacity mode:** **Provisioned** (this is what the free tier covers)
   - **Read capacity:** auto scaling **Off**, **5** units
   - **Write capacity:** auto scaling **Off**, **5** units
5. Leave the rest as is → **Create table**.
6. Open the table and copy its **ARN** from **General information**
   (looks like `arn:aws:dynamodb:ap-south-1:123456789012:table/testimonials`).

## 3. S3 bucket for photos

1. Console → **S3 → Create bucket**.
2. **Bucket name:** something unique with no dots, e.g. `yourname-portfolio-testimonials`.
3. **Region:** the same as the table.
4. **Object Ownership:** ACLs disabled (default).
5. **Block Public Access:** untick **Block all public access**, tick the acknowledgement.
   (Only the `avatars/` folder becomes public, via the policy below.)
6. **Create bucket**, open it → **Permissions → Bucket policy → Edit**, paste this
   (replace `YOUR-BUCKET`) and save:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublicReadAvatars",
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::YOUR-BUCKET/avatars/*"
    }
  ]
}
```

## 4. An IAM user the website uses

This user can only list/add testimonials and upload photos. Nothing else.

1. Console → **IAM → Users → Create user**. Name: `portfolio-testimonials`.
   Do **not** give it console access.
2. **Permissions:** choose **Attach policies directly → Create policy → JSON**, paste
   (replace the table ARN and `YOUR-BUCKET`), name it `portfolio-testimonials-access`:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "Testimonials",
      "Effect": "Allow",
      "Action": ["dynamodb:Scan", "dynamodb:PutItem"],
      "Resource": "arn:aws:dynamodb:ap-south-1:123456789012:table/testimonials"
    },
    {
      "Sid": "Avatars",
      "Effect": "Allow",
      "Action": "s3:PutObject",
      "Resource": "arn:aws:s3:::YOUR-BUCKET/avatars/*"
    }
  ]
}
```

3. Back on the user, refresh the policy list, tick `portfolio-testimonials-access`, create the user.
4. Open the user → **Security credentials → Create access key** → use case
   **Application running outside AWS**. Copy the **Access key ID** and **Secret access key**
   now (the secret is shown only once). Never commit them to git.

## 5. Add the settings to Vercel

Vercel → your project → **Settings → Environment Variables**. Add these for
Production (and Preview, if you use preview deployments):

| Name | Value |
|---|---|
| `APP_AWS_REGION` | `ap-south-1` |
| `APP_AWS_ACCESS_KEY_ID` | the access key ID |
| `APP_AWS_SECRET_ACCESS_KEY` | the secret access key |
| `DYNAMODB_TABLE` | `testimonials` |
| `S3_BUCKET` | your bucket name |

The names start with `APP_` because Vercel reserves the usual `AWS_*` names.
Then **Deployments → ⋯ → Redeploy** so the new values take effect.

None of these start with `NEXT_PUBLIC_`, so they stay on the server and never reach
the browser. The GitHub build check doesn't need them.

## 6. Run it locally

Create `.env.local` in the project folder (it's git-ignored) with the same five values
as Vercel:

```
APP_AWS_REGION=ap-south-1
APP_AWS_ACCESS_KEY_ID=...
APP_AWS_SECRET_ACCESS_KEY=...
DYNAMODB_TABLE=testimonials
S3_BUCKET=your-bucket-name
```

Then `npm run dev` and open the site. Without these values the section falls back to
the default testimonials in `Data/data.ts` and the form reports it isn't configured.

## Managing testimonials later

- **Edit or delete:** DynamoDB → **Explore table items** → select an item → **Actions**.
- **Hide one without deleting:** edit it and set `approved` to `false`.
- New submissions go live immediately (`approved: true`).
  To review before publishing, change `approved: true` to `false` in
  `app/api/testimonials/route.ts` and approve items in the console.
- The list is cached by Vercel for up to a minute, so a new entry can take that long to appear.
