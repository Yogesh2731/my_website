// Shape of a testimonial as stored in DynamoDB and returned by /api/testimonials
export type TestimonialRow = {
  id: string;
  name: string;
  role: string;
  company: string;
  quote: string;
  image_url: string | null;
  approved: boolean;
  created_at: string; // ISO 8601
};
